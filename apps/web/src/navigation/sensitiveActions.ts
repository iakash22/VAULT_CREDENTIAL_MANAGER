import type { ConfirmRequest } from "../components/ui/ConfirmDialog";


export const discardDraftConfirm: ConfirmRequest = {
  title: "Discard this secret?",
  message: "What you entered will be cleared. Nothing has been saved.",
  confirmLabel: "Discard",
  cancelLabel: "Keep editing",
  tone: "danger",
};

export function deleteFolderConfirm(name: string, folders: number, secrets: number): ConfirmRequest {
  const nested = folders > 1 ? `${folders - 1} nested folder${folders - 1 === 1 ? "" : "s"} and ` : "";
  const files = `${secrets} secret${secrets === 1 ? "" : "s"}`;
  return {
    title: `Delete “${name}”?`,
    message: `This removes the folder, ${nested}${files} inside it. Encrypted secrets in that folder are deleted and cannot be restored.`,
    confirmLabel: "Delete folder",
    cancelLabel: "Keep",
    tone: "danger",
  };
}

export function deleteSecretConfirm(title: string): ConfirmRequest {
  return {
    title: "Delete this secret?",
    message: `"${title}" will be removed permanently. This cannot be undone.`,
    confirmLabel: "Delete",
    cancelLabel: "Keep",
    tone: "danger",
  };
}
