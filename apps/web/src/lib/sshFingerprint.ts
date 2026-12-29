const ALGORITHM = /^(ssh-|ecdsa-sha2-|sk-ssh-|sk-ecdsa-)/;

/** OpenSSH-style SHA256 fingerprint of a public key line. Computed only in the browser. */
export async function fingerprintPublicKey(publicKey: string): Promise<string | null> {
  const key = parsePublicKeyLine(publicKey);
  if (!key) {
    return null;
  }
  const digest = await crypto.subtle.digest("SHA-256", key.blob);
  const binary = String.fromCharCode(...new Uint8Array(digest));
  return `SHA256:${btoa(binary).replace(/=+$/, "")}`;
}

export function publicKeyAlgorithm(publicKey: string): string | null {
  return parsePublicKeyLine(publicKey)?.algorithm ?? null;
}

/**
 * Reads the one-line OpenSSH format, "ssh-ed25519 AAAA… comment". PEM and RFC 4716 files
 * wrap their data differently, so they return null rather than a wrong fingerprint.
 */
function parsePublicKeyLine(publicKey: string): { algorithm: string; blob: Uint8Array<ArrayBuffer> } | null {
  const words = publicKey.trim().split(/\s+/);
  for (const [index, algorithm] of words.entries()) {
    const blob = ALGORITHM.test(algorithm) ? decode(words[index + 1] ?? "") : null;
    if (blob && startsWithName(blob, algorithm)) {
      return { algorithm, blob };
    }
  }
  return null;
}

function decode(base64: string): Uint8Array<ArrayBuffer> | null {
  try {
    return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Key data begins with its algorithm's name, after a 4-byte length. */
function startsWithName(blob: Uint8Array, algorithm: string): boolean {
  return (
    blob.length > 4 + algorithm.length &&
    new DataView(blob.buffer).getUint32(0) === algorithm.length &&
    String.fromCharCode(...blob.slice(4, 4 + algorithm.length)) === algorithm
  );
}
