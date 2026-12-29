import type { KeyChangeItem, KeyChangePage, SendCopiesRequest } from "@vault/types";
import { Prisma, type PrismaClient } from "@prisma/client";
import { HttpError } from "../httpError.js";

/**
 * A new vault key means encrypting everything again, and only the browser can do that.
 * It sends the new copies here in batches. They sit beside the vault, unused, until the
 * password change swaps all of them in at once. The copies belong to the browser's session,
 * so they are removed with it.
 */
const PAGE_SIZE = 50;

/** Everything encrypted with the vault key. A copy is only good for the revision it was made from. */
const contents = (userId: string) => Prisma.sql`
  SELECT 'secret' AS kind, id, revision, title, encrypted_payload AS payload FROM secrets WHERE user_id = ${userId}::uuid
  UNION ALL
  SELECT 'pending', id, revision, title, pending_payload FROM secrets WHERE user_id = ${userId}::uuid AND pending_payload IS NOT NULL
  UNION ALL
  SELECT 'version', v.id, v.revision, s.title, v.encrypted_payload FROM secret_versions v JOIN secrets s ON s.id = v.secret_id WHERE s.user_id = ${userId}::uuid`;

const hasCopy = (changeId: string) => Prisma.sql`
  EXISTS (SELECT 1 FROM key_change_items i WHERE i.change_id = ${changeId}::uuid AND i.kind = c.kind AND i.item_id = c.id AND i.revision = c.revision)`;

async function assertCurrent(db: Prisma.TransactionClient, changeId: string, sessionId: string): Promise<void> {
  if (!(await db.keyChange.findFirst({ where: { id: changeId, sessionId }, select: { id: true } }))) {
    throw new HttpError(404, "This change was cancelled, so nothing was changed. Start again.");
  }
}

/** Starting again, here or on another device, drops any earlier attempt. */
export async function startKeyChange(db: PrismaClient, userId: string, sessionId: string): Promise<KeyChangePage> {
  const [, change] = await db.$transaction([
    db.keyChange.deleteMany({ where: { userId } }),
    db.keyChange.create({ data: { userId, sessionId } }),
  ]);
  return nextPage(db, change.id, userId);
}

/** Stores new copies and answers with what still needs one, including anything saved since. */
export async function addCopies(db: PrismaClient, changeId: string, userId: string, sessionId: string, { copies, more }: SendCopiesRequest): Promise<KeyChangePage> {
  await assertCurrent(db, changeId, sessionId);
  if (copies.length > 0) {
    await db.$executeRaw`
      INSERT INTO key_change_items (change_id, kind, item_id, revision, encrypted_payload)
      SELECT ${changeId}::uuid, x.kind, x.id, x.revision, x."encryptedPayload"
      FROM jsonb_to_recordset(${JSON.stringify(copies)}::jsonb) AS x(kind text, id uuid, revision int, "encryptedPayload" jsonb)
      ON CONFLICT (change_id, kind, item_id) DO UPDATE SET revision = excluded.revision, encrypted_payload = excluded.encrypted_payload`;
  }
  return nextPage(db, changeId, userId, more ? 0 : PAGE_SIZE);
}

async function nextPage(db: PrismaClient, changeId: string, userId: string, size = PAGE_SIZE): Promise<KeyChangePage> {
  const [counts] = await db.$queryRaw<Array<{ total: number; remaining: number }>>`
    SELECT count(*)::int AS total, (count(*) FILTER (WHERE NOT ${hasCopy(changeId)}))::int AS remaining FROM (${contents(userId)}) c`;
  const items = size === 0 ? [] : await db.$queryRaw<KeyChangeItem[]>`
    SELECT c.kind, c.id, c.revision, c.title, c.payload AS "encryptedPayload" FROM (${contents(userId)}) c
    WHERE NOT ${hasCopy(changeId)} LIMIT ${size}`;
  return { id: changeId, total: counts?.total ?? 0, remaining: counts?.remaining ?? 0, items };
}

export async function cancelKeyChange(db: PrismaClient, changeId: string, sessionId: string): Promise<void> {
  await db.keyChange.deleteMany({ where: { id: changeId, sessionId } });
}

/**
 * Puts every copy in place. Call it inside the password change, after its sessions are locked:
 * no save can land between the check and the swap, so nothing keeps the old key.
 */
export async function swapInCopies(tx: Prisma.TransactionClient, changeId: string, userId: string, sessionId: string): Promise<void> {
  await assertCurrent(tx, changeId, sessionId);
  const [row] = await tx.$queryRaw<Array<{ missing: boolean }>>`
    SELECT EXISTS (SELECT 1 FROM (${contents(userId)}) c WHERE NOT ${hasCopy(changeId)}) AS missing`;
  if (row?.missing !== false) {
    throw new HttpError(409, "Something in the vault changed meanwhile, so nothing was replaced.");
  }
  await tx.$executeRaw`
    UPDATE secrets s SET encrypted_payload = i.encrypted_payload FROM key_change_items i
    WHERE i.change_id = ${changeId}::uuid AND i.kind = 'secret' AND i.item_id = s.id AND s.user_id = ${userId}::uuid`;
  await tx.$executeRaw`
    UPDATE secrets s SET pending_payload = i.encrypted_payload FROM key_change_items i
    WHERE i.change_id = ${changeId}::uuid AND i.kind = 'pending' AND i.item_id = s.id AND s.user_id = ${userId}::uuid AND s.pending_payload IS NOT NULL`;
  await tx.$executeRaw`
    UPDATE secret_versions v SET encrypted_payload = i.encrypted_payload FROM key_change_items i, secrets s
    WHERE i.change_id = ${changeId}::uuid AND i.kind = 'version' AND i.item_id = v.id AND s.id = v.secret_id AND s.user_id = ${userId}::uuid`;
}
