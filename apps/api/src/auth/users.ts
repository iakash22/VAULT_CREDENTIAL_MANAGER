import type { EncryptedPayload, PublicKdfParams } from "@vault/types";
import type { PrismaClient } from "@prisma/client";

export interface UserRecord {
  id: string;
  username: string;
  authHash: string;
  authSalt: string;
  kdf: PublicKdfParams;
  failedLogins: number;
  lockedUntil: Date | null;
}

function mapUser(row: {
  id: string;
  username: string;
  authHash: string;
  authSalt: string;
  kdfAlgorithm: string;
  kdfSalt: string;
  kdfMemoryKib: number;
  kdfIterations: number;
  kdfParallelism: number;
  kdfHashLength: number;
  failedLogins: number;
  lockedUntil: Date | null;
}): UserRecord {
  return {
    id: row.id,
    username: row.username,
    authHash: row.authHash,
    authSalt: row.authSalt,
    failedLogins: row.failedLogins,
    lockedUntil: row.lockedUntil,
    kdf: {
      algorithm: "argon2id",
      salt: row.kdfSalt,
      memoryKiB: row.kdfMemoryKib,
      iterations: row.kdfIterations,
      parallelism: row.kdfParallelism,
      hashLength: row.kdfHashLength,
    },
  };
}

export async function countUsers(db: PrismaClient): Promise<number> {
  return db.user.count();
}

export async function findUserByUsername(db: PrismaClient, username: string): Promise<UserRecord | null> {
  const row = await db.user.findUnique({ where: { username } });
  return row ? mapUser(row) : null;
}

export interface PasswordRecord {
  authHash: string;
  authSalt: string;
  kdf: PublicKdfParams;
}

export function passwordColumns({ authHash, authSalt, kdf }: PasswordRecord) {
  return {
    authHash,
    authSalt,
    kdfAlgorithm: kdf.algorithm,
    kdfSalt: kdf.salt,
    kdfMemoryKib: kdf.memoryKiB,
    kdfIterations: kdf.iterations,
    kdfParallelism: kdf.parallelism,
    kdfHashLength: kdf.hashLength,
  };
}

/** Saves the account and its wrapped vault key in one transaction: both exist or neither does. */
export async function insertUser(
  db: Pick<PrismaClient, "user">,
  input: PasswordRecord & { username: string; wrappedKey: EncryptedPayload },
): Promise<UserRecord> {
  const row = await db.user.create({
    data: {
      username: input.username,
      ...passwordColumns(input),
      vaultKey: { create: { wrappedKey: input.wrappedKey as object } },
    },
  });
  return mapUser(row);
}

export async function recordFailedLogin(
  db: PrismaClient,
  userId: string,
  threshold: number,
  lockMinutes: number,
): Promise<void> {
  const user = await db.user.findUniqueOrThrow({ where: { id: userId } });
  const failedLogins = user.failedLogins + 1;
  await db.user.update({
    where: { id: userId },
    data: {
      failedLogins,
      lockedUntil:
        failedLogins >= threshold ? new Date(Date.now() + lockMinutes * 60_000) : user.lockedUntil,
    },
  });
}

export async function resetFailedLogins(db: PrismaClient, userId: string): Promise<void> {
  await db.user.update({
    where: { id: userId },
    data: { failedLogins: 0, lockedUntil: null },
  });
}

export async function deleteUserByUsername(db: PrismaClient, username: string): Promise<void> {
  await db.user.deleteMany({ where: { username } });
}
