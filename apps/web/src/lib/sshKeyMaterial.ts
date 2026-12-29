/** Largest key file we will read into the form. OpenSSH keys are far smaller than this. */
export const SSH_KEY_MAX_BYTES = 64 * 1024;

/** Extensions shown in the system file dialog for each key field. */
export const SSH_KEY_FILE_ACCEPT = {
  private: ".pem,.key,.ppk,.p8",
  public: ".pub,.pem",
} as const;

export const SSH_KEY_FILE_LABELS = {
  private: ".pem, .key, .ppk",
  public: ".pub, .pem",
} as const;

export type SshKeyKind = "private" | "public" | "unknown";

const PUBLIC_LINE =
  /^(ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+|sk-ssh-ed25519@openssh\.com|sk-ecdsa-sha2-\S+)/m;

export function normalizeKeyText(text: string): string {
  return text.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").trim();
}

/** OpenSSH refuses a private key file that doesn't end with a newline. */
export function finishPrivateKey(text: string): string {
  const key = text.trimEnd();
  return key ? `${key}\n` : "";
}

export function classifySshKey(text: string): SshKeyKind {
  const normalized = normalizeKeyText(text);
  if (!normalized) {
    return "unknown";
  }
  const upper = normalized.toUpperCase();
  if (upper.includes("PRIVATE KEY") || upper.includes("PUTTY-USER-KEY-FILE-")) {
    return "private";
  }
  if (upper.includes("PUBLIC KEY") || PUBLIC_LINE.test(normalized)) {
    return "public";
  }
  return "unknown";
}

/** True when two files would land in the same field, so one would silently replace the other. */
export function repeatsKeyKind(kinds: SshKeyKind[], expected: "private" | "public"): boolean {
  const fields = kinds.map((kind) => (kind === "unknown" ? expected : kind));
  return new Set(fields).size < fields.length;
}

export function assertKeyMaterial(text: string): string {
  if (text.includes("\0")) {
    throw new Error("That file is not a text key. Drop a .pem, .pub, or OpenSSH key file.");
  }
  const normalized = normalizeKeyText(text);
  if (!normalized) {
    throw new Error("That key file is empty.");
  }
  if (new TextEncoder().encode(normalized).byteLength > SSH_KEY_MAX_BYTES) {
    throw new Error("Key files must be 64 KB or smaller.");
  }
  return normalized;
}

/** Read a dropped or chosen file in the browser. Nothing is uploaded. */
export async function readKeyFile(file: File): Promise<string> {
  if (file.size > SSH_KEY_MAX_BYTES) {
    throw new Error("Key files must be 64 KB or smaller.");
  }
  return assertKeyMaterial(await file.text());
}
