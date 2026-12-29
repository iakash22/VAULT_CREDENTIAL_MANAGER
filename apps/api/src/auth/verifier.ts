import type { PrismaClient } from "@prisma/client";
import { deriveKey, fromBase64, generateSalt, toBase64, timingSafeEqual } from "@vault/crypto";

import type { AppConfig } from "../config.js";
import { HttpError } from "../httpError.js";
import { recordFailedLogin, resetFailedLogins, type UserRecord } from "./users.js";

const SERVER_HASH_PARAMS = {
  memoryKiB: 19_456,
  iterations: 2,
  parallelism: 1,
  hashLength: 32,
} as const;

/** Hash the client auth verifier. The encryption key is never an input here. */
export async function hashAuthVerifier(authVerifierB64: string, saltB64?: string) {
  const verifier = fromBase64(authVerifierB64);
  const salt = saltB64 ? fromBase64(saltB64) : generateSalt();
  const hash = await deriveKey(verifier, salt, SERVER_HASH_PARAMS);
  return {
    hash: toBase64(hash),
    salt: saltB64 ?? toBase64(salt),
  };
}

/** False when the password is wrong. Wrong attempts count towards locking the account, wherever they are made. */
export async function checkPassword(
  db: PrismaClient,
  user: UserRecord | null,
  authVerifier: string,
  config: Pick<AppConfig, "AUTH_LOCKOUT_THRESHOLD" | "AUTH_LOCKOUT_MINUTES">,
): Promise<boolean> {
  // Hashed even without a user, so the time taken doesn't reveal which usernames exist.
  const { hash } = await hashAuthVerifier(authVerifier, user?.authSalt);
  if (!user) {
    return false;
  }
  if (user.lockedUntil && user.lockedUntil.getTime() > Date.now()) {
    throw new HttpError(423, "Account is locked. Try again later.");
  }
  if (!verifiersMatch(hash, user.authHash)) {
    await recordFailedLogin(db, user.id, config.AUTH_LOCKOUT_THRESHOLD, config.AUTH_LOCKOUT_MINUTES);
    return false;
  }
  await resetFailedLogins(db, user.id);
  return true;
}

export function verifiersMatch(computedHash: string, storedHash: string): boolean {
  return timingSafeEqual(fromBase64(computedHash), fromBase64(storedHash));
}
