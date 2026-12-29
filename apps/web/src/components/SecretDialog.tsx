import { SECRET_TYPES, SECRET_TYPE_LABELS, type SecretPayload, type SecretType } from "@vault/types";
import { useMemo, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { ApiError } from "../lib/api";
import type { SshKeyKind } from "../lib/sshKeyMaterial";
import { useLibrary } from "../lib/libraryContext";
import { useOpenSecret, type OpenedSecret } from "../lib/useOpenSecret";
import { mergeTags } from "../lib/tags";
import { useApp } from "../navigation/appContext";
import { discardChangesConfirm, discardDraftConfirm } from "../navigation/sensitiveActions";
import { FileField } from "./FileField";
import { KeyMaterialField } from "./KeyMaterialField";
import { PasswordField } from "./PasswordField";
import { PasswordGenerator } from "./PasswordGenerator";
import { buildPayload, draftFrom, draftValue, FORMS, mainValueChanged, MAX_SECRET_BYTES, payloadBytes, TYPE_HINTS, type Draft, type FormField } from "./secretForm";
import { TagField } from "./TagField";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { Dialog } from "./ui/Dialog";
import { Icon, TypeMark } from "./ui/Icon";
import { Select } from "./ui/Select";
import { RowsSkeleton } from "./ui/Skeleton";
import { ErrorNote } from "./ui/Surface";
import { TextField } from "./ui/TextField";
import { useToast } from "./ui/Toast";

export function AddSecretDialog(props: { initialFolderId?: string; onClose: () => void }) {
  return <SecretForm {...props} />;
}

export function EditSecretDialog({ secretId, onClose }: { secretId: string; onClose: () => void }) {
  const { opened, error, retry } = useOpenSecret(secretId);
  if (opened) {
    return <SecretForm editing={opened} initialFolderId={opened.detail.collectionId ?? undefined} onClose={onClose} />;
  }
  return (
    <Dialog label="Edit secret" onClose={onClose} className="p-6 sm:max-w-xl">
      {error ? <ErrorNote message={error} onRetry={retry} /> : <RowsSkeleton count={4} />}
      <button type="button" onClick={onClose} className="btn btn-glass mt-4 self-end">Cancel</button>
    </Dialog>
  );
}

interface SecretFormProps {
  /** The saved secret to change. Without it, the form adds a new one. */
  editing?: OpenedSecret;
  initialFolderId?: string;
  onClose: () => void;
}

function SecretForm({ editing, initialFolderId, onClose }: SecretFormProps) {
  const { folders, secrets, workspace, addSecret, updateSecret } = useLibrary();
  const { route, navigate } = useApp();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const formRef = useRef<HTMLFormElement>(null);
  const [type, setType] = useState<SecretType>(editing?.detail.secretType ?? "password");
  const [title, setTitle] = useState(editing?.detail.title ?? "");
  const [tags, setTags] = useState<string[]>(editing?.detail.tags ?? []);
  const [tagText, setTagText] = useState("");
  const [firstFolderId] = useState(folders.some((folder) => folder.id === initialFolderId) ? (initialFolderId ?? "") : "");
  const [folderId, setFolderId] = useState(firstFolderId);
  const firstDraft = useMemo<Draft>(() => (editing ? draftFrom(editing.payload) : {}), [editing]);
  const [draft, setDraft] = useState<Draft>(firstDraft);
  const [showExtra, setShowExtra] = useState(FORMS[type].some((field) => field.extra && firstDraft[field.key]));
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [keyNotice, setKeyNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const fields = FORMS[type];
  const extras = fields.filter((field) => field.extra);
  const set = (key: string, value: string) => setDraft((current) => ({ ...current, [key]: value }));

  const contentsChanged = () => JSON.stringify(buildPayload(type, firstDraft)) !== JSON.stringify(buildPayload(type, draft));
  const labelsChanged = ({ detail }: OpenedSecret) =>
    title.trim() !== detail.title || folderId !== firstFolderId || mergeTags(tags, tagText).join() !== detail.tags.join();

  async function requestClose() {
    if (busy) {
      return;
    }
    const dirty = editing
      ? contentsChanged() || labelsChanged(editing)
      : title.trim() || tags.length > 0 || tagText.trim() || Object.values(draft).some((value) => value.trim());
    if (!dirty || (await confirm(editing ? discardChangesConfirm : discardDraftConfirm))) {
      onClose();
    }
  }

  function acceptKeys(target: "private" | "public", materials: Array<{ kind: SshKeyKind; text: string }>) {
    setKeyNotice(null);
    for (const { kind, text } of materials) {
      const actual = kind === "unknown" ? target : kind;
      set(actual === "private" ? "privateKey" : "publicKey", text);
      if (actual === "public") {
        setShowExtra(true);
      }
      if (actual !== target) {
        setKeyNotice(`That is a ${actual} key, so it went into the ${actual} key field.`);
      }
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    if (!title.trim()) {
      setTitleError("Give it a name so you can find it later.");
      document.getElementById("secret-title")?.focus();
      return;
    }
    // Anything saved by another version of the app that this form doesn't show is kept.
    const payload = { ...editing?.payload, ...buildPayload(type, draft) } as SecretPayload;
    if (payloadBytes(payload) > MAX_SECRET_BYTES) {
      setError("This is too large to save. Keep the whole secret under about 45 KB.");
      return;
    }
    if (editing && !contentsChanged() && !labelsChanged(editing)) {
      onClose();
      return;
    }
    setBusy(true);
    try {
      if (editing) {
        await updateSecret(editing.detail, {
          title: title.trim(),
          tags: mergeTags(tags, tagText),
          folderId: folderId || null,
          ...(contentsChanged() ? { payload, rotated: mainValueChanged(buildPayload(type, firstDraft), payload) } : {}),
        });
        onClose();
        if (route.secretId !== editing.detail.id) {
          navigate({ page: "secrets", secretId: editing.detail.id });
        }
        pushToast(`${title.trim()} was updated.`, "success");
        return;
      }
      const id = await addSecret({ title: title.trim(), tags: mergeTags(tags, tagText), secretType: type, folderId: folderId || null, payload });
      onClose();
      navigate({ page: "secrets", secretId: id });
      pushToast(`${title.trim()} is sealed in your vault.`, "success");
    } catch (cause) {
      const conflict = editing && cause instanceof ApiError && cause.status === 409;
      const message = cause instanceof Error ? cause.message : "Could not save this secret. Try again.";
      setError(conflict ? `${message} Nothing was overwritten. Copy anything you need from here, close this, then edit the latest version.` : message);
      setBusy(false);
    }
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      formRef.current?.requestSubmit();
    }
  }

  function renderField(field: FormField) {
    const id = `secret-${field.key}`;
    const value = draftValue(field, draft);
    const onChange = (next: string) => set(field.key, next);
    switch (field.kind) {
      case "select":
        return <Select label={field.label} value={value} onChange={onChange} options={Array.from(new Set([...(field.options ?? []), ...(value ? [value] : [])])).map((item) => ({ value: item, label: item }))} />;
      case "password":
        return (
          <>
            <PasswordField id={id} label={field.label} value={value} onChange={onChange} autoComplete="new-password" />
            {field.key === "password" ? <PasswordGenerator onGenerate={onChange} /> : null}
          </>
        );
      case "area":
        return (
          <div>
            <label htmlFor={id} className="label">{field.label}</label>
            <textarea id={id} value={value} rows={type === "env" ? 7 : 3} spellCheck={false} placeholder={field.placeholder} onChange={(event) => onChange(event.target.value)} className={`field resize-y ${field.mono ? "font-mono !text-[13px] leading-6" : ""}`} />
          </div>
        );
      case "privateKey":
      case "publicKey": {
        const kind = field.kind === "privateKey" ? "private" : "public";
        return <KeyMaterialField id={id} label={field.label} expected={kind} value={value} onChange={onChange} onMaterials={(materials) => acceptKeys(kind, materials)} />;
      }
      case "file":
        return <FileField id={id} label={field.label} value={value} filename={draft.filename ?? ""} onChange={(body, filename) => setDraft((current) => ({ ...current, body, filename }))} />;
      default:
        return <TextField id={id} label={field.label} type={field.kind === "date" ? "date" : "text"} value={value} placeholder={field.placeholder} autoComplete="off" spellCheck={false} className={field.mono ? "font-mono !text-sm" : ""} onChange={onChange} />;
    }
  }

  const renderGrid = (list: FormField[]) => (
    <div className="grid grid-cols-2 gap-x-3 gap-y-5">
      {list.map((field) => (
        <div key={`${type}-${field.key}`} className={field.half ? "col-span-1 min-w-0" : "col-span-2 min-w-0"}>
          {renderField(field)}
        </div>
      ))}
    </div>
  );

  return (
    <Dialog labelledBy="add-secret-title" onClose={() => void requestClose()} className="sm:max-w-xl">
      <form ref={formRef} onSubmit={(event) => void onSubmit(event)} onKeyDown={onKeyDown} onDragOver={(event) => event.preventDefault()} onDrop={(event) => event.preventDefault()} noValidate className="flex min-h-0 flex-col">
        <div className="flex items-center justify-between gap-3 px-6 pb-4 pt-5">
          <h2 id="add-secret-title" className="min-w-0 truncate text-xl font-semibold tracking-tight">{editing ? `Edit ${editing.detail.title}` : "Add a secret"}</h2>
          <button type="button" aria-label="Close" onClick={() => void requestClose()} className="icon-btn -mr-2">
            <Icon name="close" />
          </button>
        </div>
        {editing ? null : <div role="group" aria-label="Type of secret" className="no-bar flex shrink-0 gap-1 overflow-x-auto px-5 pb-5 pt-1">
          {SECRET_TYPES.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === type}
              onClick={() => {
                setType(item);
                setShowExtra(false);
                setError(null);
              }}
              className={`flex min-w-[4.5rem] flex-1 flex-col items-center gap-2 rounded-2xl py-2.5 text-xs font-medium transition-colors ${item === type ? "row-active text-fg" : "text-mute hover:bg-white/[0.06] hover:text-fg"}`}
            >
              <TypeMark type={item} />
              {item === "env" ? ".env" : SECRET_TYPE_LABELS[item]}
            </button>
          ))}
        </div>}
        <div className="scroll grid flex-1 content-start gap-5 border-t border-white/10 px-6 py-5">
          <TextField
            id="secret-title"
            data-autofocus
            label="Name"
            value={title}
            maxLength={200}
            placeholder={TYPE_HINTS[type]}
            autoComplete="off"
            error={titleError}
            onChange={(value) => {
              setTitle(value);
              setTitleError(null);
            }}
          />
          {renderGrid(fields.filter((field) => !field.extra))}
          {keyNotice ? <p role="status" className="text-sm text-accent-300">{keyNotice}</p> : null}
          {extras.length > 0 ? (
            <>
              <button type="button" aria-expanded={showExtra} onClick={() => setShowExtra((current) => !current)} className="flex items-center gap-2 justify-self-start rounded-lg text-left text-sm font-semibold text-accent-300 hover:text-accent-200">
                <Icon name="chevron" className={`h-4 w-4 transition-transform ${showExtra ? "rotate-90" : ""}`} />
                {showExtra ? "Fewer details" : `Add ${extras.map((field) => field.label.split(",")[0]!.replace(/^[A-Z](?=[a-z])/, (letter) => letter.toLowerCase())).join(", ")}`}
              </button>
              {showExtra ? renderGrid(extras) : null}
            </>
          ) : null}
          <div>
            <label htmlFor="secret-notes" className="label">Notes</label>
            <textarea id="secret-notes" value={draft.notes ?? ""} rows={2} onChange={(event) => set("notes", event.target.value)} className="field resize-y" />
          </div>
          <div className="grid gap-5 rounded-3xl bg-white/[0.04] p-4">
            <Select
              label={`Folder in ${workspace?.name ?? "this workspace"}`}
              value={folderId}
              onChange={setFolderId}
              options={[{ value: "", label: "No folder" }, ...folders.map((folder) => ({ value: folder.id, label: folder.path.join(" / ") }))]}
            />
            <TagField tags={tags} known={Array.from(new Set(secrets.flatMap((secret) => secret.tags))).sort()} onChange={setTags} text={tagText} onTextChange={setTagText} />
            <p className="text-sm leading-6 text-faint">The name and tags stay readable on the server so search works. Everything else is encrypted.</p>
          </div>
          {error ? <ErrorNote message={error} /> : null}
        </div>
        <div className="flex shrink-0 justify-end gap-2 border-t border-white/10 px-6 py-4">
          <button type="button" onClick={() => void requestClose()} className="btn btn-glass">Cancel</button>
          <ActionButton type="submit" pending={busy} pendingLabel="Encrypting…" className="btn btn-primary">{editing ? "Save changes" : "Save secret"}</ActionButton>
        </div>
      </form>
    </Dialog>
  );
}
