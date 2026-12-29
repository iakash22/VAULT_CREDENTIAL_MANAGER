import type { Prisma, PrismaClient } from "@prisma/client";
import type { EncryptedPayload } from "@vault/types";
import { HttpError } from "../httpError.js";
import { signAccessToken } from "./jwt.js";
import { swapInCopies } from "../vault/keyChange.js";
import { passwordColumns, type PasswordRecord } from "./users.js";

/**
 * WHY a table: a signed token alone can't be cancelled. Each token names a row here,
 * so deleting the row ends the session at once, on every request.
 */
export interface SessionLimits {
  JWT_SECRET: string;
  JWT_EXPIRES_SEC: number;
  SESSION_MAX_HOURS: number;
}

interface SessionUser {
  id: string;
  username: string;
}

async function issue(sessionId: string, expiresAt: Date, user: SessionUser, limits: SessionLimits) {
  // A token never outlives its session, however often it is refreshed.
  const left = Math.floor((expiresAt.getTime() - Date.now()) / 1000);
  const expiresIn = Math.min(limits.JWT_EXPIRES_SEC, left);
  if (expiresIn < 1) {
    throw new HttpError(401, "Unauthorized");
  }
  const token = await signAccessToken({ ...user, sessionId }, limits.JWT_SECRET, expiresIn);
  return { token, expiresIn, sessionExpiresIn: left, user: { id: user.id, username: user.username } };
}

function createSession(db: Pick<PrismaClient, "session">, userId: string, limits: SessionLimits) {
  return db.session.create({
    data: { userId, expiresAt: new Date(Date.now() + limits.SESSION_MAX_HOURS * 3_600_000) },
  });
}

/** `authHash` is the one the password was checked against. If it has changed since, that password is no longer valid. */
export async function startSession(db: PrismaClient, user: SessionUser & { authHash: string }, limits: SessionLimits) {
  await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
  const session = await db.$transaction(async (tx) => {
    // Waits for a password change in progress, so signing in with the old one can't slip past it.
    const [current] = await tx.$queryRaw<Array<{ hash: string }>>`SELECT auth_hash AS hash FROM users WHERE id = ${user.id}::uuid FOR SHARE`;
    if (current?.hash !== user.authHash) {
      throw new HttpError(401, "Invalid username or password");
    }
    return createSession(tx, user.id, limits);
  });
  return issue(session.id, session.expiresAt, user, limits);
}

/** Copies prepared by this session for a new vault key. */
export interface PreparedKeyChange {
  id: string;
  sessionId: string;
}

/**
 * Replaces the password, the locked vault key and every session, or nothing at all.
 * With a prepared key change, everything encrypted is replaced too. The new session is the only one left.
 */
export async function changePassword(
  db: PrismaClient,
  user: SessionUser & { authHash: string },
  next: PasswordRecord & { wrappedKey: EncryptedPayload },
  limits: SessionLimits,
  keyChange?: PreparedKeyChange,
) {
  const session = await db.$transaction(async (tx) => {
    // Not FOR UPDATE: that would also block saves, which only need the user to exist.
    const [current] = await tx.$queryRaw<Array<{ hash: string }>>`SELECT auth_hash AS hash FROM users WHERE id = ${user.id}::uuid FOR NO KEY UPDATE`;
    if (current?.hash !== user.authHash) {
      throw new HttpError(409, "The master password was just changed on another device.");
    }
    if (keyChange) {
      // Waits for saves in progress and holds back new ones. See holdSession.
      await tx.$queryRaw`SELECT 1 FROM sessions WHERE user_id = ${user.id}::uuid FOR UPDATE`;
      await swapInCopies(tx, keyChange.id, user.id, keyChange.sessionId);
    }
    await tx.user.update({ where: { id: user.id }, data: passwordColumns(next) });
    const { count } = await tx.userVaultKey.updateMany({ where: { userId: user.id }, data: { wrappedKey: next.wrappedKey as object } });
    if (count === 0) {
      throw new HttpError(409, "This vault has no key. Restore the database from a backup.");
    }
    await tx.session.deleteMany({ where: { userId: user.id } });
    return createSession(tx, user.id, limits);
    // A large vault takes a while to swap. The web server gives up after 60 seconds.
  }, { timeout: 50_000 });
  return issue(session.id, session.expiresAt, user, limits);
}

/**
 * Call this first in a transaction that saves anything encrypted. Replacing the vault key ends every
 * session, so a save still on its way with the old key finds its session gone and is refused.
 * Otherwise the key can't be replaced until that save is done.
 */
export async function holdSession(tx: Prisma.TransactionClient, sessionId: string): Promise<void> {
  const held = await tx.$queryRaw<unknown[]>`SELECT 1 FROM sessions WHERE id = ${sessionId}::uuid FOR SHARE`;
  if (held.length === 0) {
    throw new HttpError(401, "Unauthorized");
  }
}

/** Null when the session was ended, has run out, or its user no longer exists. */
export async function findActiveSession(db: PrismaClient, sessionId: string, userId: string) {
  return db.session.findFirst({
    where: { id: sessionId, userId, expiresAt: { gt: new Date() } },
    include: { user: { select: { id: true, username: true } } },
  });
}

export async function renewSession(db: PrismaClient, sessionId: string, userId: string, limits: SessionLimits) {
  const session = await findActiveSession(db, sessionId, userId);
  if (!session) {
    throw new HttpError(401, "Unauthorized");
  }
  return issue(session.id, session.expiresAt, session.user, limits);
}

export async function endSession(db: PrismaClient, sessionId: string, userId: string): Promise<void> {
  await db.session.deleteMany({ where: { id: sessionId, userId } });
}

export async function endAllSessions(db: PrismaClient, userId: string): Promise<void> {
  await db.session.deleteMany({ where: { userId } });
}
