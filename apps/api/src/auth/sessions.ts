import type { PrismaClient } from "@prisma/client";
import { HttpError } from "../httpError.js";
import { signAccessToken } from "./jwt.js";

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

export async function startSession(db: PrismaClient, user: SessionUser, limits: SessionLimits) {
  await db.session.deleteMany({ where: { userId: user.id, expiresAt: { lte: new Date() } } });
  const session = await db.session.create({
    data: { userId: user.id, expiresAt: new Date(Date.now() + limits.SESSION_MAX_HOURS * 3_600_000) },
  });
  return issue(session.id, session.expiresAt, user, limits);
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
