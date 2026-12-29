import type { SecretDetail, SecretPayload, SecretVersion } from "@vault/types";
import { KEPT_VERSIONS } from "@vault/types";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { documentFile, downloadFile } from "../lib/documentFile";
import { useLibrary } from "../lib/libraryContext";
import { fieldsFor } from "../lib/secretFields";
import { deleteVersion, getVersion, listVersions } from "../lib/secretsApi";
import { useSecretCopy } from "../lib/useSecretCopy";
import { decryptSecretPayload } from "../lib/vaultCrypto";
import { deleteVersionConfirm } from "../navigation/sensitiveActions";
import { FieldRow } from "./FieldRow";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { Icon } from "./ui/Icon";
import { RowsSkeleton } from "./ui/Skeleton";
import { ErrorNote } from "./ui/Surface";
import { useToast } from "./ui/Toast";

const when = (version: SecretVersion) => new Date(version.replacedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });

/** Older contents of a secret. Nothing is fetched until this is opened. */
export function SecretHistory({ detail }: { detail: SecretDetail }) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const [versions, setVersions] = useState<SecretVersion[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [openId, setOpenId] = useState<string | null>(null);
  const token = session?.token;
  const { id, revision } = detail;

  useEffect(() => {
    if (!open || !token || versions) {
      return undefined;
    }
    let cancelled = false;
    setError(null);
    listVersions(token, id)
      .then((next) => !cancelled && setVersions(next.versions))
      .catch((cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : "Could not load the history."));
    return () => {
      cancelled = true;
    };
  }, [attempt, id, open, token, versions]);

  // A save adds a version, so load the list again.
  useEffect(() => {
    setVersions(null);
    setOpenId(null);
  }, [revision]);

  return (
    <section aria-label="History" className="mt-8 border-t border-white/10 pt-5">
      <button type="button" aria-expanded={open} onClick={() => setOpen((current) => !current)} className="flex items-center gap-2 rounded-lg text-left font-semibold">
        <Icon name="chevron" className={`h-4 w-4 text-faint transition-transform ${open ? "rotate-90" : ""}`} />
        History
      </button>
      {!open ? null : error ? (
        <div className="mt-3"><ErrorNote message={error} onRetry={() => setAttempt((count) => count + 1)} /></div>
      ) : !versions ? (
        <RowsSkeleton count={2} />
      ) : versions.length === 0 ? (
        <p className="mt-2 text-sm leading-6 text-mute">Nothing yet. When you change what is inside this secret, the last {KEPT_VERSIONS} versions are kept here.</p>
      ) : (
        <ul className="mt-3 grid gap-2">
          {versions.map((version) => (
            <li key={version.id} className="rounded-2xl bg-white/[0.04]">
              <button type="button" aria-expanded={openId === version.id} onClick={() => setOpenId((current) => (current === version.id ? null : version.id))} className="flex w-full items-center gap-3 rounded-2xl px-4 py-3 text-left text-sm hover:bg-white/[0.05]">
                <Icon name="clock" className="h-4 w-4 text-faint" />
                <span className="min-w-0 flex-1">Replaced {when(version)}</span>
                <Icon name="chevron" className={`h-4 w-4 text-faint transition-transform ${openId === version.id ? "rotate-90" : ""}`} />
              </button>
              {openId === version.id ? <VersionBody detail={detail} version={version} onDeleted={() => setVersions((current) => current?.filter((item) => item.id !== version.id) ?? null)} /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function VersionBody({ detail, version, onDeleted }: { detail: SecretDetail; version: SecretVersion; onDeleted: () => void }) {
  const { session } = useAuth();
  const { restoreVersion } = useLibrary();
  const { copyValue } = useSecretCopy();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [payload, setPayload] = useState<SecretPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<"restore" | "delete" | null>(null);
  const token = session?.token;
  const vaultKey = session?.vaultKey;

  useEffect(() => {
    if (!token || !vaultKey || payload) {
      return undefined;
    }
    let cancelled = false;
    setError(null);
    getVersion(token, detail.id, version.id)
      .then((next) => decryptSecretPayload(vaultKey, next.encryptedPayload))
      .then((next) => !cancelled && setPayload(next))
      .catch((cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : "Could not open this version."));
    return () => {
      cancelled = true;
    };
  }, [attempt, detail.id, payload, token, vaultKey, version.id]);

  if (error) {
    return <div className="p-3"><ErrorNote message={error} onRetry={() => setAttempt((count) => count + 1)} /></div>;
  }
  if (!payload) {
    return <RowsSkeleton count={1} />;
  }

  const file = documentFile(payload);

  async function onRestore() {
    setBusy("restore");
    try {
      await restoreVersion(detail, version.id);
      pushToast("Older version restored. What it replaced is in History.", "success");
    } catch (cause) {
      setBusy(null);
      pushToast(cause instanceof Error ? cause.message : "Could not restore this version.");
    }
  }

  async function onDelete() {
    if (!token || !(await confirm(deleteVersionConfirm(when(version))))) {
      return;
    }
    setBusy("delete");
    try {
      await deleteVersion(token, detail.id, version.id);
      onDeleted();
    } catch (cause) {
      setBusy(null);
      pushToast(cause instanceof Error ? cause.message : "Could not delete this version.");
    }
  }

  return (
    <div className="grid gap-3 px-3 pb-3">
      <dl className="grid grid-cols-1 gap-2">
        {fieldsFor(payload).map((field, index) => (
          <FieldRow key={`${index}-${field.label}`} field={field} onCopy={() => void copyValue(field.label, field.value)} />
        ))}
      </dl>
      <div className="flex flex-wrap gap-2">
        <ActionButton pending={busy === "restore"} pendingLabel="Restoring…" disabled={busy !== null} onClick={() => void onRestore()} className="btn btn-glass btn-sm">Restore</ActionButton>
        {file ? <button type="button" onClick={() => downloadFile(file)} className="btn btn-glass btn-sm">Download</button> : null}
        <ActionButton pending={busy === "delete"} pendingLabel="Deleting…" disabled={busy !== null} onClick={() => void onDelete()} className="btn btn-sm text-coral-300 hover:bg-coral-400/15">Delete version</ActionButton>
      </div>
    </div>
  );
}
