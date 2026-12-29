import { SECRET_TYPE_LABELS, type SecretDetail as SecretRecord, type SecretPayload } from "@vault/types";
import { useEffect, useState } from "react";
import { useAuth } from "../auth/useAuth";
import { documentFile, downloadFile } from "../lib/documentFile";
import { timeAgo } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { envFile, fieldsFor, sshCommand, websiteUrl, type SecretField } from "../lib/secretFields";
import { getSecret } from "../lib/secretsApi";
import { useSecretCopy } from "../lib/useSecretCopy";
import { decryptSecretPayload } from "../lib/vaultCrypto";
import { useApp } from "../navigation/appContext";
import { deleteSecretConfirm } from "../navigation/sensitiveActions";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { Icon, TypeMark } from "./ui/Icon";
import { Skeleton } from "./ui/Skeleton";
import { ErrorNote } from "./ui/Surface";
import { useToast } from "./ui/Toast";

const REVEAL_MS = 30_000;

interface Opened {
  detail: SecretRecord;
  payload: SecretPayload;
}

/** Give this a `key` of the secret id, so decrypted values never outlive the secret on screen. */
export function SecretDetail({ secretId, onClose }: { secretId: string; onClose: () => void }) {
  const { session } = useAuth();
  const { folders, removeSecret } = useLibrary();
  const { navigate } = useApp();
  const { copyValue } = useSecretCopy();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [opened, setOpened] = useState<Opened | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const token = session?.token;
  const vaultKey = session?.vaultKey;

  useEffect(() => {
    if (!token || !vaultKey || opened) {
      return undefined;
    }
    let cancelled = false;
    setError(null);
    getSecret(token, secretId)
      .then(async (detail) => ({ detail, payload: await decryptSecretPayload(vaultKey, detail.encryptedPayload) }))
      .then((next) => !cancelled && setOpened(next))
      .catch((cause: unknown) => !cancelled && setError(cause instanceof Error ? cause.message : "Could not open this secret."));
    return () => {
      cancelled = true;
    };
  }, [attempt, opened, secretId, token, vaultKey]);

  if (error) {
    return (
      <div className="grid gap-4 p-5">
        <BackButton onClose={onClose} />
        <ErrorNote message={error} onRetry={() => setAttempt((current) => current + 1)} />
      </div>
    );
  }
  if (!opened) {
    return (
      <div className="grid gap-4 p-5 md:p-7" role="status" aria-label="Decrypting">
        <Skeleton className="h-14 w-14 !rounded-[1.15rem]" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="mt-4 h-16 w-full !rounded-2xl" />
        <Skeleton className="h-16 w-full !rounded-2xl" />
      </div>
    );
  }

  const { detail, payload } = opened;
  const folder = folders.find((item) => item.id === detail.collectionId);
  const fields = fieldsFor(payload);
  const command = payload.type === "ssh" ? sshCommand(payload) : null;
  const file = documentFile(payload);

  async function onDelete() {
    if (!(await confirm(deleteSecretConfirm(detail.title)))) {
      return;
    }
    setDeleting(true);
    try {
      await removeSecret(secretId);
      onClose();
      pushToast(`${detail.title} was deleted.`, "success");
    } catch (cause) {
      setDeleting(false);
      pushToast(cause instanceof Error ? cause.message : "Could not delete this secret.");
    }
  }

  return (
    <article className="rise flex flex-col p-5 md:p-7">
      <BackButton onClose={onClose} />
      <header className="flex flex-wrap items-center gap-4">
        <TypeMark type={detail.secretType} size="lg" />
        <div className="min-w-0 flex-1">
          <h2 className="break-words text-2xl font-semibold tracking-[-0.02em]">{detail.title}</h2>
          <p className="mt-1 text-sm text-mute">
            {SECRET_TYPE_LABELS[detail.secretType]}, saved {timeAgo(detail.updatedAt)}
            {folder ? (
              <>
                {" in "}
                <button type="button" onClick={() => navigate({ page: "folders", folderId: folder.id })} className="rounded font-medium text-fg underline decoration-white/30 underline-offset-4 hover:decoration-accent-300">
                  {folder.path.join(" / ")}
                </button>
              </>
            ) : null}
          </p>
        </div>
      </header>
      {detail.tags.length > 0 ? (
        <ul aria-label="Tags" className="mt-4 flex flex-wrap gap-1.5">
          {detail.tags.map((tag) => (
            <li key={tag} className="rounded-full bg-white/[0.09] px-3 py-1 text-[13px] text-mute">{tag}</li>
          ))}
        </ul>
      ) : null}
      {command ? (
        <button type="button" onClick={() => void copyValue("SSH command", command)} className="mt-6 flex items-center gap-3 rounded-2xl bg-black/40 px-4 py-3.5 text-left font-mono text-sm text-accent-200 transition-colors hover:bg-black/55">
          <span aria-hidden="true" className="text-faint">$</span>
          <span className="min-w-0 flex-1 break-all">{command}</span>
          <Icon name="copy" />
          <span className="sr-only">Copy SSH command</span>
        </button>
      ) : null}
      {payload.type === "env" && fields.length > 0 ? (
        <ActionButton onClick={() => void copyValue(".env file", envFile(payload.entries ?? []))} className="btn btn-primary mt-6 self-start">
          <Icon name="copy" />
          Copy as .env
        </ActionButton>
      ) : null}
      {file ? (
        <button type="button" onClick={() => downloadFile(file)} className="btn btn-primary mt-6 max-w-full self-start">
          <Icon name="document" />
          <span className="truncate">Download {file.name}</span>
        </button>
      ) : null}
      <dl className="mt-6 grid grid-cols-1 gap-2">
        {fields.map((field, index) => (
          <FieldRow key={`${index}-${field.label}`} field={field} onCopy={() => void copyValue(field.label, field.value)} />
        ))}
      </dl>
      {fields.length === 0 ? <p className="text-[15px] text-mute">Nothing was saved inside this secret besides its name.</p> : null}
      <footer className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[13px] text-faint">
        <span>Created {new Date(detail.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</span>
        <ActionButton pending={deleting} pendingLabel="Deleting…" onClick={() => void onDelete()} className="btn btn-sm text-coral-300 hover:bg-coral-400/15">
          <Icon name="trash" className="h-4 w-4" />
          Delete
        </ActionButton>
      </footer>
    </article>
  );
}

function BackButton({ onClose }: { onClose: () => void }) {
  return (
    <button type="button" onClick={onClose} className="btn btn-glass btn-sm mb-5 self-start justify-self-start lg:hidden">
      <Icon name="back" className="h-4 w-4" />
      Back
    </button>
  );
}

function FieldRow({ field, onCopy }: { field: SecretField; onCopy: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const hidden = field.sensitive && !revealed;
  const url = field.label === "Website" ? websiteUrl(field.value) : null;

  useEffect(() => {
    if (!revealed) {
      return undefined;
    }
    const timer = window.setTimeout(() => setRevealed(false), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealed]);

  return (
    <div className="flex items-start gap-1 rounded-2xl bg-white/[0.05] py-2.5 pl-4 pr-2 transition-colors hover:bg-white/[0.08]">
      <div className="min-w-0 flex-1 py-0.5">
        <dt className="text-[13px] text-faint">{field.label}</dt>
        <dd className={`mt-0.5 whitespace-pre-wrap break-words ${field.sensitive ? "max-h-56 overflow-y-auto font-mono text-sm leading-6 [overflow-wrap:anywhere]" : "text-[15px]"}`}>
          {hidden ? (
            <>
              <span aria-hidden="true" className="tracking-[0.2em] text-mute">••••••••••••</span>
              <span className="sr-only">Hidden</span>
            </>
          ) : (
            field.value
          )}
        </dd>
      </div>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open website" title="Open website" className="icon-btn">
          <Icon name="external" />
        </a>
      ) : null}
      {field.sensitive ? (
        <button type="button" aria-pressed={revealed} aria-label={`${hidden ? "Show" : "Hide"} ${field.label}`} title={hidden ? "Show for 30 seconds" : "Hide"} onClick={() => setRevealed(hidden)} className="icon-btn">
          <Icon name={hidden ? "eye" : "eyeOff"} />
        </button>
      ) : null}
      <button type="button" aria-label={`Copy ${field.label}`} title="Copy" onClick={onCopy} className="icon-btn">
        <Icon name="copy" />
      </button>
    </div>
  );
}
