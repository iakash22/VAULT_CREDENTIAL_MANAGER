/** OpenSSH-style SHA256 fingerprint of a public key line. Computed only in the browser. */
export async function fingerprintPublicKey(publicKey: string): Promise<string | null> {
  const blob = opensshKeyBlob(publicKey);
  if (!blob) {
    return null;
  }
  const digest = await crypto.subtle.digest("SHA-256", copyBytes(blob));
  const bytes = new Uint8Array(digest);
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return `SHA256:${btoa(binary).replace(/=+$/, "")}`;
}

export function publicKeyAlgorithm(publicKey: string): string | null {
  const line = publicKey.trim().split(/\s+/)[0];
  if (!line || line.startsWith("-----")) {
    return null;
  }
  return line;
}

function copyBytes(bytes: Uint8Array): ArrayBuffer {
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return copy;
}

function opensshKeyBlob(publicKey: string): Uint8Array | null {
  const parts = publicKey.trim().split(/\s+/);
  const encoded = parts.find((part) => part.length > 20 && !part.startsWith("ssh-") && !part.startsWith("ecdsa-") && !part.startsWith("sk-"));
  if (!encoded) {
    return null;
  }
  try {
    const binary = atob(encoded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) {
      bytes[index] = binary.charCodeAt(index);
    }
    return bytes;
  } catch {
    return null;
  }
}
