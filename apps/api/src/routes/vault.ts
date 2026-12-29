import type { FastifyInstance } from "fastify";
import { HttpError, requireDb } from "../httpError.js";
import { findVaultKeyByUserId, insertVaultKey } from "../vault/keys.js";
import { parseOrThrow, startKeyChangeBodySchema } from "../auth/schemas.js";
import { findUserByUsername } from "../auth/users.js";
import { checkPassword } from "../auth/verifier.js";
import { addCopies, cancelKeyChange, startKeyChange } from "../vault/keyChange.js";
import { keyChangeCopiesBodySchema, keyChangeParamsSchema, putVaultKeyBodySchema } from "../vault/schemas.js";
import { AUTH_RATE_LIMIT, WRONG_CURRENT_PASSWORD } from "./auth.js";

/** A full history can take hundreds of batches, all from one signed-in browser. */
const COPIES_RATE_LIMIT = { max: 600, timeWindow: "1 minute" } as const;

/** Just under the web server's 1 MB limit. */
const COPIES_BODY_LIMIT = 1_000_000;

export async function vaultRoutes(app: FastifyInstance): Promise<void> {
  app.get("/key", { preHandler: app.authenticate }, async (request) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    const db = requireDb(app.db);
    const wrappedKey = await findVaultKeyByUserId(db, request.user.id);
    if (!wrappedKey) {
      throw new HttpError(404, "Vault key not found");
    }
    return { wrappedKey };
  });

  app.put("/key", { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    const db = requireDb(app.db);
    const body = parseOrThrow(putVaultKeyBodySchema, request.body);

    const existing = await findVaultKeyByUserId(db, request.user.id);
    if (existing) {
      throw new HttpError(409, "Vault key already exists");
    }

    // This route now only repairs accounts left without a key by an interrupted sign-up.
    // If secrets exist, their key was lost, and a new one would hide that.
    if ((await db.secret.count({ where: { userId: request.user.id } })) > 0) {
      throw new HttpError(409, "This vault has secrets but no key. Restore the database from a backup.");
    }

    await insertVaultKey(db, request.user.id, body.wrappedKey);
    reply.status(201);
    return { wrappedKey: body.wrappedKey };
  });

  app.post("/key-change", { preHandler: app.authenticate, config: { rateLimit: AUTH_RATE_LIMIT } }, async (request, reply) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    const db = requireDb(app.db);
    const { currentVerifier } = parseOrThrow(startKeyChangeBodySchema, request.body);
    if (!(await checkPassword(db, await findUserByUsername(db, request.user.username), currentVerifier, app.config))) {
      throw new HttpError(403, WRONG_CURRENT_PASSWORD);
    }
    reply.status(201);
    return startKeyChange(db, request.user.id, request.user.sessionId);
  });

  app.put(
    "/key-change/:changeId",
    { preHandler: app.authenticate, bodyLimit: COPIES_BODY_LIMIT, config: { rateLimit: COPIES_RATE_LIMIT } },
    async (request) => {
      if (!request.user) {
        throw new HttpError(401, "Unauthorized");
      }
      const { changeId } = parseOrThrow(keyChangeParamsSchema, request.params);
      const body = parseOrThrow(keyChangeCopiesBodySchema, request.body);
      return addCopies(requireDb(app.db), changeId, request.user.id, request.user.sessionId, body);
    },
  );

  app.delete("/key-change/:changeId", { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    const { changeId } = parseOrThrow(keyChangeParamsSchema, request.params);
    await cancelKeyChange(requireDb(app.db), changeId, request.user.sessionId);
    reply.status(204);
    return null;
  });
}
