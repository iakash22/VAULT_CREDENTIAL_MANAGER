import { decryptJson, deriveMasterKeySet, encryptJson, generateVaultKey, toBase64, unwrapKey, type MasterKeySet } from "@vault/crypto";
import type { AuthSessionResponse, KeyChangeCopy, KeyChangeItem } from "@vault/types";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Session } from "../auth/authContext";
import { ApiError } from "./api";
import { changePassword, fetchKdfParams, loginAccount } from "./authApi";
import { changeMasterPassword, type ChangeProgress } from "./masterPassword";
import { cancelKeyChange, sendCopies, startKeyChange } from "./vaultApi";

vi.mock("./authApi", () => ({ changePassword: vi.fn(), fetchKdfParams: vi.fn(), loginAccount: vi.fn() }));
vi.mock("./vaultApi", () => ({ cancelKeyChange: vi.fn(), sendCopies: vi.fn(), startKeyChange: vi.fn() }));

const response = { token: "new" } as AuthSessionResponse;
const oldKey = generateVaultKey();
let items: KeyChangeItem[];
let copies: Map<string, KeyChangeCopy>;
let abort: AbortController;
let progress: ChangeProgress["step"][];

const item = async (id: string, revision = 1, key = oldKey): Promise<KeyChangeItem> => ({
  kind: "secret",
  id,
  revision,
  title: id,
  encryptedPayload: await encryptJson({ type: "password", password: `${id}${revision}` }, key, "secret-password-v1"),
});
const page = () => {
  const left = items.filter(({ id, revision }) => copies.get(id)?.revision !== revision);
  return { id: "change", total: items.length, remaining: left.length, items: left.slice(0, 2) };
};
const run = (newVaultKey = true) =>
  changeMasterPassword({
    session: () => ({ token: "old", vaultKey: oldKey, user: { id: "1", username: "me" } }) as Session,
    current: "the old password",
    next: "the new password",
    newVaultKey,
    signal: abort.signal,
    onProgress: ({ step }) => progress.push(step),
  });

describe("changeMasterPassword", () => {
  let old: MasterKeySet;

  beforeAll(async () => {
    old = await deriveMasterKeySet("the old password");
    // Waiting between attempts would only slow the tests down.
    vi.stubGlobal("window", { setTimeout: (done: () => void) => setTimeout(done, 0), addEventListener: vi.fn(), removeEventListener: vi.fn() });
  });

  beforeEach(async () => {
    items = await Promise.all(["a", "b", "c"].map((id) => item(id)));
    copies = new Map();
    abort = new AbortController();
    progress = [];
    vi.mocked(fetchKdfParams).mockResolvedValue({ kdf: old.kdf });
    vi.mocked(changePassword).mockResolvedValue(response);
    vi.mocked(cancelKeyChange).mockResolvedValue(undefined);
    vi.mocked(startKeyChange).mockImplementation(async () => page());
    vi.mocked(sendCopies).mockImplementation(async (_token, _id, body) => {
      for (const copy of body.copies) {
        copies.set(copy.id, copy);
      }
      return page();
    });
  });

  afterEach(() => vi.resetAllMocks());

  it("keeps the vault key, and copies nothing, in the simple version", async () => {
    const changed = await run(false);
    const [, body] = vi.mocked(changePassword).mock.calls[0]!;
    expect(changed.vaultKey).toBe(oldKey);
    expect(await unwrapKey(body.wrappedKey, changed.encryptionKey)).toEqual(oldKey);
    expect(body.keyChangeId).toBeUndefined();
    expect(startKeyChange).not.toHaveBeenCalled();
    expect(JSON.stringify(body)).not.toMatch(/the (old|new) password/);
    expect(JSON.stringify(body)).not.toContain(toBase64(changed.encryptionKey));
  });

  it("encrypts everything again before it switches", async () => {
    const changed = await run();
    expect(changed.vaultKey).not.toEqual(oldKey);
    expect([...copies.keys()].sort()).toEqual(["a", "b", "c"]);
    expect(await decryptJson(copies.get("c")!.encryptedPayload, changed.vaultKey)).toMatchObject({ password: "c1" });
    expect(vi.mocked(changePassword).mock.calls[0]![1].keyChangeId).toBe("change");
    expect(progress.at(-1)).toBe("switch");
    expect(cancelKeyChange).not.toHaveBeenCalled();
  });

  it("copies what another device changed, then switches", async () => {
    vi.mocked(changePassword).mockImplementationOnce(async () => {
      items[1] = await item("b", 2);
      throw new ApiError(409, "changed");
    });
    const changed = await run();
    expect(await decryptJson(copies.get("b")!.encryptedPayload, changed.vaultKey)).toMatchObject({ password: "b2" });
    expect(changePassword).toHaveBeenCalledTimes(2);
  });

  it("waits for a busy server or a dropped connection while copying", async () => {
    vi.mocked(sendCopies).mockRejectedValueOnce(new ApiError(429, "busy")).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    expect((await run()).response).toBe(response);
  });

  it("stops at a damaged secret and drops the copies", async () => {
    items[2] = await item("c", 1, generateVaultKey());
    await expect(run()).rejects.toThrow(/“c” is damaged/);
    expect(changePassword).not.toHaveBeenCalled();
    expect(cancelKeyChange).toHaveBeenCalledWith("old", "change");
  });

  it("stops when asked, before the switch", async () => {
    vi.mocked(sendCopies).mockImplementationOnce(async () => {
      abort.abort();
      return page();
    });
    await expect(run()).rejects.toHaveProperty("name", "AbortError");
    expect(changePassword).not.toHaveBeenCalled();
    expect(cancelKeyChange).toHaveBeenCalled();
  });

  it("finds out what happened when the answer to the switch is lost", async () => {
    const found = {} as AuthSessionResponse;
    vi.mocked(changePassword).mockRejectedValue(new TypeError("Failed to fetch"));
    vi.mocked(loginAccount).mockRejectedValueOnce(new TypeError("Failed to fetch")).mockResolvedValueOnce(found);
    expect((await run()).response).toBe(found);
    expect(vi.mocked(loginAccount).mock.calls[0]![1]).toBe(vi.mocked(changePassword).mock.calls[0]![1].authVerifier);

    vi.mocked(loginAccount).mockRejectedValueOnce(new ApiError(401, "no"));
    await expect(run()).rejects.toThrow(/current password still works/);
  });
});
