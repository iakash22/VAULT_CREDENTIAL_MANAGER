import { deriveMasterKeySet, encodeAuthVerifier, generateVaultKey, timingSafeEqual, unwrapKey, wrapKey } from "@vault/crypto";
import type { AuthSessionResponse, KeyChangePage, SendCopiesRequest } from "@vault/types";
import type { Session } from "../auth/authContext";
import { ApiError } from "./api";
import { changePassword, fetchKdfParams, loginAccount } from "./authApi";
import { inBatches, reencrypt } from "./reencrypt";
import { cancelKeyChange, sendCopies, startKeyChange } from "./vaultApi";

export interface ChangedPassword {
  response: AuthSessionResponse;
  encryptionKey: Uint8Array;
  vaultKey: Uint8Array;
}

export type ChangeProgress = { step: "keys" } | { step: "copies"; done: number; total: number } | { step: "switch" };

interface ChangeOptions {
  /** A function, because the token is renewed now and then. */
  session: () => Session;
  current: string;
  next: string;
  /** Also make a new vault key and encrypt everything again with it. */
  newVaultKey: boolean;
  /** Stops the change up to the switch. After that it is too late. */
  signal: AbortSignal;
  onProgress: (progress: ChangeProgress) => void;
}

const SWITCH_ATTEMPTS = 5;
const RETRY_DELAYS_MS = [1_000, 3_000, 10_000, 20_000];

/** Ends early when the change is stopped. */
const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => resolve(), { once: true });
  });

export async function changeMasterPassword({ session, current, next, newVaultKey, signal, onProgress }: ChangeOptions): Promise<ChangedPassword> {
  onProgress({ step: "keys" });
  const { username } = session().user;
  const { kdf } = await fetchKdfParams(username);
  const oldKeys = await deriveMasterKeySet(current, kdf);
  // A new salt, and today's settings even if the account was made with weaker ones.
  const newKeys = await deriveMasterKeySet(next);
  const oldVaultKey = session().vaultKey;
  const vaultKey = newVaultKey ? generateVaultKey() : oldVaultKey;
  const wrappedKey = await wrapKey(vaultKey, newKeys.encryptionKey);
  // Checked before anything is replaced: the new password has to open the vault.
  if (!timingSafeEqual(await unwrapKey(wrappedKey, newKeys.encryptionKey), vaultKey)) {
    throw new Error("The new key didn't work, so nothing was changed. Try again.");
  }
  signal.throwIfAborted();

  const currentVerifier = encodeAuthVerifier(oldKeys.authVerifier);
  const authVerifier = encodeAuthVerifier(newKeys.authVerifier);
  const body = { currentVerifier, authVerifier, kdf: newKeys.kdf, wrappedKey };
  const changed = (response: AuthSessionResponse) => ({ response, encryptionKey: newKeys.encryptionKey, vaultKey });

  if (!newVaultKey) {
    onProgress({ step: "switch" });
    return changed(await switchOver(session, username, body));
  }

  let page = await startKeyChange(session().token, currentVerifier);
  const { id } = page;
  // Best effort: the server also drops the copies when this session ends.
  const cancel = () => void cancelKeyChange(session().token, id).catch(() => undefined);
  window.addEventListener("pagehide", cancel);
  const send = (body: SendCopiesRequest) => retrying(() => sendCopies(session().token, id, body), signal);
  try {
    for (let attempt = 1; ; attempt += 1) {
      page = await copyEverything(page, oldVaultKey, vaultKey, send, signal, onProgress);
      onProgress({ step: "switch" });
      try {
        return changed(await switchOver(session, username, { ...body, keyChangeId: id }));
      } catch (cause) {
        if (!(cause instanceof ApiError && cause.status === 409) || attempt === SWITCH_ATTEMPTS) {
          throw cause;
        }
        // Another device saved something. Copy just that, then try again.
        page = await send({ copies: [] });
        if (page.remaining === 0) {
          throw cause;
        }
      }
    }
  } catch (cause) {
    cancel();
    throw cause;
  } finally {
    window.removeEventListener("pagehide", cancel);
  }
}

async function copyEverything(
  page: KeyChangePage,
  oldKey: Uint8Array,
  newKey: Uint8Array,
  send: (body: SendCopiesRequest) => Promise<KeyChangePage>,
  signal: AbortSignal,
  onProgress: ChangeOptions["onProgress"],
): Promise<KeyChangePage> {
  for (;;) {
    onProgress({ step: "copies", done: page.total - page.remaining, total: page.total });
    signal.throwIfAborted();
    if (page.items.length === 0) {
      return page;
    }
    const copies = await Promise.all(page.items.map((item) => reencrypt(item, oldKey, newKey)));
    const batches = inBatches(copies);
    for (const [index, batch] of batches.entries()) {
      signal.throwIfAborted();
      page = await send({ copies: batch, more: index < batches.length - 1 });
      onProgress({ step: "copies", done: page.total - page.remaining, total: page.total });
    }
  }
}

/** Nothing has been replaced yet, so a dropped connection or a busy server is worth waiting for. */
async function retrying<T>(run: () => Promise<T>, signal: AbortSignal): Promise<T> {
  for (const delay of RETRY_DELAYS_MS) {
    signal.throwIfAborted();
    try {
      return await run();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status < 500 && cause.status !== 429) {
        throw cause;
      }
    }
    await wait(delay, signal);
  }
  signal.throwIfAborted();
  return run();
}

async function switchOver(session: () => Session, username: string, body: Parameters<typeof changePassword>[1]): Promise<AuthSessionResponse> {
  try {
    return await changePassword(session().token, body);
  } catch (cause) {
    if (cause instanceof ApiError && cause.status < 500) {
      throw cause;
    }
    return signInToFindOut(username, body.authVerifier);
  }
}

/** The answer got lost, so ask the only question that settles it: does the new password work? */
async function signInToFindOut(username: string, authVerifier: string): Promise<AuthSessionResponse> {
  for (const delay of [2_000, 4_000, 8_000]) {
    await wait(delay);
    try {
      return await loginAccount(username, authVerifier);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        throw new Error("The connection dropped before the change was made. Your current password still works. Try again.");
      }
    }
  }
  throw new Error("The connection dropped, and the server can't be reached to check. Try your new password first. If it doesn't work, the old one still does.");
}
