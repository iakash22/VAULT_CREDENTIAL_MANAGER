import { KEPT_VERSIONS, type EncryptedPayload, type SecretDetail, type SecretSummary, type SecretType, type SecretVersion, type SecretVersionDetail } from "@vault/types";
import { Prisma, type PrismaClient, type Secret } from "@prisma/client";
import { holdSession } from "../auth/sessions.js";
import { HttpError } from "../httpError.js";

function mapSecret(row: Secret): SecretDetail {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    collectionId: row.collectionId,
    secretType: row.secretType,
    title: row.title,
    tags: row.tags,
    encryptedPayload: row.encryptedPayload as unknown as EncryptedPayload,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    rotatedAt: row.rotatedAt.toISOString(),
    rotating: row.pendingPayload !== null,
    revision: row.revision,
    pending: row.pendingPayload as unknown as EncryptedPayload | null,
  };
}

export function toSummary(row: SecretSummary): SecretSummary {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    collectionId: row.collectionId,
    secretType: row.secretType,
    title: row.title,
    tags: row.tags,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    rotatedAt: row.rotatedAt,
    rotating: row.rotating,
  };
}

export async function createSecret(
  db: PrismaClient,
  sessionId: string,
  input: {
    workspaceId: string;
    userId: string;
    collectionId?: string | null;
    secretType: SecretType;
    title: string;
    tags: string[];
    encryptedPayload: EncryptedPayload;
  },
): Promise<SecretDetail> {
  return db.$transaction(async (tx) => {
    await holdSession(tx, sessionId);
    const row = await tx.secret.create({
      data: {
        workspaceId: input.workspaceId,
        userId: input.userId,
        collectionId: input.collectionId ?? null,
        secretType: input.secretType,
        title: input.title,
        tags: input.tags,
        encryptedPayload: input.encryptedPayload as object,
      },
    });
    return mapSecret(row);
  });
}

export async function findSecretForUser(
  db: PrismaClient,
  secretId: string,
  userId: string,
): Promise<SecretDetail | null> {
  const row = await db.secret.findFirst({
    where: { id: secretId, userId },
  });
  return row ? mapSecret(row) : null;
}

/** A secret, and the revision the browser's copy was based on. */
export interface SecretTarget {
  secretId: string;
  userId: string;
  sessionId: string;
  revision: number;
}

const CHANGED_ELSEWHERE = "This secret was changed somewhere else since you opened it.";

/**
 * Every change goes through here. It is refused if the secret changed since the browser read it,
 * and new contents move the old ones into the history. Either all of it happens or none of it.
 */
async function changeSecret(
  db: PrismaClient,
  { secretId, userId, sessionId, revision }: SecretTarget,
  plan: (tx: Prisma.TransactionClient, current: Secret) => Promise<Prisma.SecretUncheckedUpdateManyInput>,
): Promise<SecretDetail> {
  return db.$transaction(async (tx) => {
    await holdSession(tx, sessionId);
    const current = await tx.secret.findFirst({ where: { id: secretId, userId } });
    if (!current) {
      throw new HttpError(404, "Secret not found");
    }
    if (current.revision !== revision) {
      throw new HttpError(409, CHANGED_ELSEWHERE);
    }
    const data = await plan(tx, current);
    // Checked again while writing, because another save may have landed since the read.
    const { count } = await tx.secret.updateMany({
      where: { id: secretId, userId, revision },
      data: { ...data, revision: { increment: 1 } },
    });
    if (count === 0) {
      throw new HttpError(409, CHANGED_ELSEWHERE);
    }
    if (data.encryptedPayload !== undefined) {
      await keepVersion(tx, current);
    }
    return mapSecret(await tx.secret.findUniqueOrThrow({ where: { id: secretId } }));
  });
}

async function keepVersion(tx: Prisma.TransactionClient, old: Secret): Promise<void> {
  await tx.secretVersion.create({
    data: { secretId: old.id, revision: old.revision, encryptedPayload: old.encryptedPayload as object, rotatedAt: old.rotatedAt },
  });
  const extra = await tx.secretVersion.findMany({
    where: { secretId: old.id },
    orderBy: { revision: "desc" },
    skip: KEPT_VERSIONS,
    select: { id: true },
  });
  await tx.secretVersion.deleteMany({ where: { id: { in: extra.map((version) => version.id) } } });
}

export async function updateSecret(
  db: PrismaClient,
  target: SecretTarget,
  change: {
    title: string;
    tags?: string[];
    collectionId: string | null;
    encryptedPayload?: EncryptedPayload;
    rotated?: boolean;
    finishRotation?: boolean;
  },
): Promise<SecretDetail> {
  return changeSecret(db, target, async (_tx, current) => {
    if (change.finishRotation && current.pendingPayload === null) {
      throw new HttpError(409, "There is no rotation to finish.");
    }
    return {
      title: change.title,
      tags: change.tags,
      collectionId: change.collectionId,
      ...(change.encryptedPayload ? { encryptedPayload: change.encryptedPayload as object } : {}),
      ...(change.rotated || change.finishRotation ? { rotatedAt: new Date() } : {}),
      ...(change.finishRotation ? { pendingPayload: Prisma.DbNull } : {}),
    };
  });
}

/** Saves the new values beside the current ones, so locking the vault halfway through can't lose them. */
export async function startRotation(db: PrismaClient, target: SecretTarget, pending: EncryptedPayload): Promise<SecretDetail> {
  return changeSecret(db, target, async () => ({ pendingPayload: pending as object }));
}

export async function cancelRotation(db: PrismaClient, target: SecretTarget): Promise<SecretDetail> {
  return changeSecret(db, target, async () => ({ pendingPayload: Prisma.DbNull }));
}

export async function listVersions(db: PrismaClient, secretId: string, userId: string): Promise<SecretVersion[]> {
  const rows = await db.secretVersion.findMany({
    where: { secretId, secret: { userId } },
    orderBy: { revision: "desc" },
    select: { id: true, replacedAt: true },
  });
  return rows.map((row) => ({ id: row.id, replacedAt: row.replacedAt.toISOString() }));
}

export async function findVersion(
  db: PrismaClient,
  secretId: string,
  versionId: string,
  userId: string,
): Promise<SecretVersionDetail | null> {
  const row = await db.secretVersion.findFirst({ where: { id: versionId, secretId, secret: { userId } } });
  return row
    ? { id: row.id, replacedAt: row.replacedAt.toISOString(), encryptedPayload: row.encryptedPayload as unknown as EncryptedPayload }
    : null;
}

export async function deleteVersion(db: PrismaClient, secretId: string, versionId: string, userId: string): Promise<boolean> {
  const { count } = await db.secretVersion.deleteMany({ where: { id: versionId, secretId, secret: { userId } } });
  return count > 0;
}

/** Swaps an old version with the current contents. It keeps its own date, so an old password still counts as old. */
export async function restoreVersion(db: PrismaClient, target: SecretTarget, versionId: string): Promise<SecretDetail> {
  return changeSecret(db, target, async (tx) => {
    const version = await tx.secretVersion.findFirst({ where: { id: versionId, secretId: target.secretId } });
    if (!version) {
      throw new HttpError(404, "Version not found");
    }
    await tx.secretVersion.delete({ where: { id: version.id } });
    return { encryptedPayload: version.encryptedPayload as object, rotatedAt: version.rotatedAt };
  });
}

export async function deleteSecretForUser(
  db: PrismaClient,
  secretId: string,
  userId: string,
): Promise<boolean> {
  const result = await db.secret.deleteMany({
    where: { id: secretId, userId },
  });
  return result.count > 0;
}

export async function listSecretsInWorkspace(
  db: PrismaClient,
  workspaceId: string,
  userId: string,
): Promise<SecretSummary[]> {
  const rows = await db.secret.findMany({
    where: { workspaceId, userId },
    orderBy: [{ title: "asc" }, { createdAt: "desc" }],
  });
  return rows.map((row) => toSummary(mapSecret(row)));
}

export async function searchSecretsInWorkspace(
  db: PrismaClient,
  workspaceId: string,
  userId: string,
  query: { q?: string; type?: SecretType; tag?: string },
): Promise<SecretSummary[]> {
  const where: Prisma.SecretWhereInput = {
    workspaceId,
    userId,
  };

  if (query.type) {
    where.secretType = query.type;
  }
  if (query.tag) {
    where.tags = { has: query.tag };
  }
  if (query.q) {
    where.OR = [
      { title: { contains: query.q, mode: "insensitive" } },
      { tags: { has: query.q.toLowerCase() } },
    ];
  }

  const rows = await db.secret.findMany({
    where,
    orderBy: [{ title: "asc" }, { createdAt: "desc" }],
    take: 100,
  });
  return rows.map((row) => toSummary(mapSecret(row)));
}
