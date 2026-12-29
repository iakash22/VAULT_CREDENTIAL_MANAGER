import type { SecretPayload } from "@vault/types";
import { useState, type FormEvent } from "react";
import { ApiError } from "../lib/api";
import { useLibrary } from "../lib/libraryContext";
import { useOpenSecret, type OpenedSecret } from "../lib/useOpenSecret";
import { useApp } from "../navigation/appContext";
import { discardChangesConfirm } from "../navigation/sensitiveActions";
import { KeyMaterialField } from "./KeyMaterialField";
import { PasswordField } from "./PasswordField";
import { PasswordGenerator } from "./PasswordGenerator";
import { canGenerate, mergePending, pendingPayload, rotationFields, rotationProblem, swapPassword } from "./rotation";
import { draftFrom, MAX_SECRET_BYTES, payloadBytes, type Draft, type FormField } from "./secretForm";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { Dialog } from "./ui/Dialog";
import { Icon } from "./ui/Icon";
import { RowsSkeleton } from "./ui/Skeleton";
import { ErrorNote } from "./ui/Surface";

/** Step one of a rotation: save the new value beside the current one. The secret's page has the other two steps. */
export function RotateDialog({ secretId, onClose }: { secretId: string; onClose: () => void }) {
  const { opened, error, retry } = useOpenSecret(secretId);
  const { navigate } = useApp();
  if (opened && !opened.pending) {
    return <RotateForm opened={opened} onClose={onClose} />;
  }
  return (
    <Dialog label="Rotate secret" onClose={onClose} className="gap-4 p-6 sm:max-w-xl">
      {error ? <ErrorNote message={error} onRetry={retry} /> : opened ? <p>A rotation of {opened.detail.title} is already under way. Finish or cancel it first.</p> : <RowsSkeleton count={2} />}
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onClose} className="btn btn-glass">Cancel</button>
        {opened ? (
          <button type="button" onClick={() => { onClose(); navigate({ page: "secrets", secretId }); }} className="btn btn-primary">Open it</button>
        ) : null}
      </div>
    </Dialog>
  );
}

function RotateForm({ opened: { detail, payload }, onClose }: { opened: OpenedSecret; onClose: () => void }) {
  const { startRotation } = useLibrary();
  const { route, navigate } = useApp();
  const confirm = useConfirm();
  // Follows the new password until someone types in it.
  const [ownConnection, setOwnConnection] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fields = rotationFields(payload);
  const saved = draftFrom(payload);
  const canSwap = Boolean(saved.password && saved.connectionString && swapPassword(saved.connectionString, saved.password, "x"));
  // A connection string without the password in it may not need changing, so it starts as it is.
  const firstDraft: Draft = saved.password && saved.connectionString && !canSwap ? { connectionString: saved.connectionString } : {};
  const [draft, setDraft] = useState<Draft>(firstDraft);
  const dirty = Object.entries(draft).some(([key, value]) => value.trim() && value !== firstDraft[key]);

  function set(key: string, value: string) {
    setError(null);
    if (key === "connectionString") {
      setOwnConnection(true);
    }
    setDraft((current) => {
      const next = { ...current, [key]: value };
      if (key === "password" && canSwap && !ownConnection) {
        next.connectionString = value ? (swapPassword(saved.connectionString ?? "", saved.password ?? "", value) ?? "") : "";
      }
      return next;
    });
  }

  async function requestClose() {
    if (!busy && (!dirty || (await confirm(discardChangesConfirm)))) {
      onClose();
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const pending = pendingPayload(payload, draft);
    const tooLarge = payloadBytes(mergePending(payload, pending)) > MAX_SECRET_BYTES;
    const problem = rotationProblem(payload, draft) ?? (tooLarge ? "This is too large to save. Keep the whole secret under about 45 KB." : null);
    setError(problem);
    if (problem) {
      return;
    }
    setBusy(true);
    try {
      await startRotation(detail, pending);
      onClose();
      if (route.secretId !== detail.id) {
        navigate({ page: "secrets", secretId: detail.id });
      }
    } catch (cause) {
      const conflict = cause instanceof ApiError && cause.status === 409;
      const message = cause instanceof Error ? cause.message : "Could not save the new value. Try again.";
      setError(conflict ? `${message} Copy the new value if you need it, close this, then start again.` : message);
      setBusy(false);
    }
  }

  return (
    <Dialog labelledBy="rotate-title" onClose={() => void requestClose()} className="sm:max-w-xl">
      <form onSubmit={(event) => void onSubmit(event)} noValidate className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 px-6 pb-3 pt-5">
          <h2 id="rotate-title" className="min-w-0 truncate text-xl font-semibold tracking-tight">Rotate {detail.title}</h2>
          <button type="button" aria-label="Close" onClick={() => void requestClose()} className="icon-btn -mr-2">
            <Icon name="close" />
          </button>
        </div>
        <div className="scroll grid flex-1 content-start gap-5 border-t border-white/10 px-6 py-5">
          <p className="text-sm leading-6 text-mute">
            The new value is saved next to the current one. You then change it at the service, and finish here once it works. Nothing is replaced until then.
          </p>
          {fields.map((field) => (
            <div key={field.key}>
              <RotateField field={field} payload={payload} value={draft[field.key] ?? ""} onChange={(value) => set(field.key, value)} onKeys={(values, message) => { setNotice(message); setError(null); setDraft((current) => ({ ...current, ...values })); }} />
              {field.key === "connectionString" && !canSwap && saved.password ? (
                <p className="mt-2 text-sm text-mute">This doesn't contain the saved password, so check whether it needs changing too.</p>
              ) : null}
            </div>
          ))}
          {notice ? <p role="status" className="text-sm text-accent-300">{notice}</p> : null}
          {payload.type === "ssh" ? <p className="text-sm leading-6 text-mute">Make the new key pair on your own computer. A passphrase or public key you leave empty here is removed when you finish.</p> : null}
          {error ? <ErrorNote message={error} /> : null}
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-white/10 px-6 py-4">
          <button type="button" onClick={() => void requestClose()} className="btn btn-glass">Cancel</button>
          <ActionButton type="submit" pending={busy} pendingLabel="Encrypting…" className="btn btn-primary">Save new value</ActionButton>
        </div>
      </form>
    </Dialog>
  );
}

interface RotateFieldProps {
  field: FormField;
  payload: SecretPayload;
  value: string;
  onChange: (value: string) => void;
  onKeys: (values: Draft, notice: string | null) => void;
}

function RotateField({ field, payload, value, onChange, onKeys }: RotateFieldProps) {
  const id = `rotate-${field.key}`;
  const label = `New ${field.label.charAt(0).toLowerCase()}${field.label.slice(1)}`;
  if (field.kind === "privateKey" || field.kind === "publicKey") {
    const expected = field.kind === "privateKey" ? "private" : "public";
    return (
      <KeyMaterialField
        id={id}
        label={label}
        expected={expected}
        value={value}
        onChange={onChange}
        onMaterials={(materials) => {
          const kinds = materials.map(({ kind, text }) => ({ kind: kind === "unknown" ? expected : kind, text }));
          const moved = kinds.find(({ kind }) => kind !== expected);
          onKeys(
            Object.fromEntries(kinds.map(({ kind, text }) => [`${kind}Key`, text])),
            moved ? `That is a ${moved.kind} key, so it went into the ${moved.kind} key field.` : null,
          );
        }}
      />
    );
  }
  return (
    <>
      <PasswordField id={id} label={label} value={value} onChange={onChange} autoComplete="new-password" />
      {canGenerate(payload, field) ? <PasswordGenerator onGenerate={onChange} /> : null}
    </>
  );
}
