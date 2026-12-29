import { decryptAesGcm, encryptAesGcm, fromBase64, timingSafeEqual } from "@vault/crypto";
import type { KeyChangeCopy, KeyChangeItem } from "@vault/types";

/** Batches stay well under the 1 MB a request may be. One item is at most about 90 KB. */
export const BATCH_BYTES = 700_000;

/** Encrypts one item again with the new key, and opens the result to be sure before anything is replaced. */
export async function reencrypt({ kind, id, revision, title, encryptedPayload }: KeyChangeItem, oldKey: Uint8Array, newKey: Uint8Array): Promise<KeyChangeCopy> {
  const contents = await decryptAesGcm(encryptedPayload, oldKey).catch(() => {
    const what = kind === "version" ? `An older version of “${title}”` : kind === "pending" ? `The unfinished rotation of “${title}”` : `“${title}”`;
    throw new Error(`${what} is damaged and can't be opened, so nothing was changed. Delete it, or change the password without a new vault key.`);
  });
  const copy = await encryptAesGcm(contents, newKey, encryptedPayload.aad ? fromBase64(encryptedPayload.aad) : undefined);
  if (!timingSafeEqual(await decryptAesGcm(copy, newKey), contents)) {
    throw new Error("A new copy didn't open correctly, so nothing was changed. Try again.");
  }
  return { kind, id, revision, encryptedPayload: copy };
}

export function inBatches(copies: KeyChangeCopy[], limit = BATCH_BYTES): KeyChangeCopy[][] {
  const batches: KeyChangeCopy[][] = [];
  let size = 0;
  for (const copy of copies) {
    const bytes = JSON.stringify(copy).length;
    const last = batches[batches.length - 1];
    if (last && size + bytes <= limit) {
      last.push(copy);
      size += bytes;
    } else {
      batches.push([copy]);
      size = bytes;
    }
  }
  return batches;
}
