import { SECRET_TYPE_LABELS } from "@vault/types";
import { useState } from "react";
import { documentFile, downloadFile } from "../lib/documentFile";
import { timeAgo } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { envFile, fieldsFor, sshCommand } from "../lib/secretFields";
import { useOpenSecret } from "../lib/useOpenSecret";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";
import { deleteSecretConfirm } from "../navigation/sensitiveActions";
import { FieldRow } from "./FieldRow";
import { canRotate } from "./rotation";
import { RotationPanel } from "./RotationPanel";
import { SecretHistory } from "./SecretHistory";
import { ActionButton } from "./ui/ActionButton";
import { useConfirm } from "./ui/ConfirmDialog";
import { Icon, TypeMark } from "./ui/Icon";
import { Skeleton } from "./ui/Skeleton";
import { ErrorNote } from "./ui/Surface";
import { useToast } from "./ui/Toast";

/** Give this a `key` of the secret id, so decrypted values never outlive the secret on screen. */
export function SecretDetail({ secretId, onClose }: { secretId: string; onClose: () => void }) {
  const { opened, error, retry } = useOpenSecret(secretId, { follow: true });
  const { folders, removeSecret } = useLibrary();
  const { navigate, openEditSecret, openRotateSecret } = useApp();
  const { copyValue } = useSecretCopy();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [deleting, setDeleting] = useState(false);

  if (error) {
    return (
      <div className="grid gap-4 p-5">
        <BackButton onClose={onClose} />
        <ErrorNote message={error} onRetry={retry} />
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

  const { detail, payload, pending } = opened;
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
            {SECRET_TYPE_LABELS[detail.secretType]}, updated {timeAgo(detail.updatedAt)}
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
      {pending ? <RotationPanel opened={opened} pending={pending} /> : null}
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
      <SecretHistory detail={detail} />
      <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-[13px] text-faint">
        <span>Created {new Date(detail.createdAt).toLocaleDateString(undefined, { dateStyle: "medium" })}</span>
        <div className="flex flex-wrap gap-1">
          <button type="button" onClick={() => openEditSecret(secretId)} className="btn btn-glass btn-sm">
            <Icon name="edit" className="h-4 w-4" />
            Edit
          </button>
          {canRotate(detail.secretType) && !pending ? (
            <button type="button" onClick={() => openRotateSecret(secretId)} className="btn btn-glass btn-sm">
              <Icon name="rotate" className="h-4 w-4" />
              Rotate
            </button>
          ) : null}
          <ActionButton pending={deleting} pendingLabel="Deleting…" onClick={() => void onDelete()} className="btn btn-sm text-coral-300 hover:bg-coral-400/15">
            <Icon name="trash" className="h-4 w-4" />
            Delete
          </ActionButton>
        </div>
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
