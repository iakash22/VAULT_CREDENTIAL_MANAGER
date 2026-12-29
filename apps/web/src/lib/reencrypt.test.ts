import { decryptJson, encryptJson, generateVaultKey } from "@vault/crypto";
import type { KeyChangeCopy, KeyChangeItem } from "@vault/types";
import { describe, expect, it } from "vitest";
import { BATCH_BYTES, inBatches, reencrypt } from "./reencrypt";

const [oldKey, newKey] = [generateVaultKey(), generateVaultKey()];
const item = async (kind: KeyChangeItem["kind"] = "secret", key = oldKey): Promise<KeyChangeItem> => ({
  kind,
  id: "1",
  revision: 3,
  title: "Mail",
  encryptedPayload: await encryptJson({ type: "password", password: "pä🔑" }, key, "secret-password-v1"),
});

describe("reencrypt", () => {
  it("keeps the contents and opens with the new key only", async () => {
    const before = await item();
    const copy = await reencrypt(before, oldKey, newKey);
    expect(copy).toMatchObject({ kind: "secret", id: "1", revision: 3 });
    expect(copy.encryptedPayload.aad).toBe(before.encryptedPayload.aad);
    expect(copy.encryptedPayload.iv).not.toBe(before.encryptedPayload.iv);
    expect(await decryptJson(copy.encryptedPayload, newKey)).toEqual({ type: "password", password: "pä🔑" });
    await expect(decryptJson(copy.encryptedPayload, oldKey)).rejects.toThrow();
  });

  it("names what is damaged", async () => {
    await expect(reencrypt(await item("secret", newKey), oldKey, newKey)).rejects.toThrow(/^“Mail” is damaged/);
    await expect(reencrypt(await item("version", newKey), oldKey, newKey)).rejects.toThrow(/older version of “Mail”/);
    await expect(reencrypt(await item("pending", newKey), oldKey, newKey)).rejects.toThrow(/unfinished rotation of “Mail”/);
  });
});

describe("inBatches", () => {
  const copy = (size: number) => ({ kind: "secret", id: "x".repeat(size), revision: 1 }) as unknown as KeyChangeCopy;

  it("keeps the order and stays under the limit", () => {
    const copies = Array.from({ length: 50 }, (_, index) => copy(90_000 + index));
    const batches = inBatches(copies);
    expect(batches.flat()).toEqual(copies);
    expect(batches.length).toBeGreaterThan(1);
    expect(batches.every((batch) => JSON.stringify({ copies: batch }).length < BATCH_BYTES + 1_000)).toBe(true);
  });

  it("sends one oversized item alone, and nothing for nothing", () => {
    expect(inBatches([copy(10), copy(500), copy(10)], 100).map((batch) => batch.length)).toEqual([1, 1, 1]);
    expect(inBatches([])).toEqual([]);
  });
});
