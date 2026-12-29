import type { SecretPayload } from "@vault/types";

export interface DocumentFile {
  name: string;
  bytes: Uint8Array<ArrayBuffer>;
  /** The contents as text, or null for a binary file such as a PDF. */
  text: string | null;
}

/** A chosen file is stored as base64 together with its name. Pasted text has no name and is stored as it is. */
export function documentFile(payload: SecretPayload): DocumentFile | null {
  if (payload.type !== "document" || !payload.filename) {
    return null;
  }
  try {
    const bytes = Uint8Array.from(atob(payload.body ?? ""), (char) => char.charCodeAt(0));
    return { name: payload.filename, bytes, text: readText(bytes) };
  } catch {
    return null;
  }
}

function readText(bytes: Uint8Array): string | null {
  if (bytes.includes(0)) {
    return null;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

export function downloadFile({ name, bytes }: DocumentFile): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers start the download a moment after the click.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
