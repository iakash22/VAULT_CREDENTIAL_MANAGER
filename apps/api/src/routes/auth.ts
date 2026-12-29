import { Prisma } from "@prisma/client";
import { KDF_DEFAULTS } from "@vault/crypto";
import type { FastifyInstance } from "fastify";
import { dummyKdfParams } from "../auth/dummyKdf.js";
import { changePasswordBodySchema, kdfQuerySchema, loginBodySchema, parseOrThrow, registerBodySchema } from "../auth/schemas.js";
import { changePassword, endAllSessions, endSession, renewSession, startSession } from "../auth/sessions.js";
import {
  countUsers,
  findUserByUsername,
  insertUser,
} from "../auth/users.js";
import { checkPassword, hashAuthVerifier } from "../auth/verifier.js";
import { HttpError, requireDb } from "../httpError.js";

function hasPasswordField(body: unknown): boolean {
  return Boolean(body && typeof body === "object" && ("password" in body || "masterPassword" in body));
}

export const AUTH_RATE_LIMIT = {
  max: 10,
  timeWindow: "15 minutes",
} as const;

// Only signed-in browsers get this far, and a 60-second token needs a new one every 30 seconds.
const REFRESH_RATE_LIMIT = {
  max: 120,
  timeWindow: "15 minutes",
} as const;

/** Sent with 403, because a 401 would tell the browser that its session has ended. */
export const WRONG_CURRENT_PASSWORD = "That isn't your current master password.";

const OWNER_EXISTS = "This vault already has an owner. Unlock it instead.";

function assertClientKdfStrength(memoryKiB: number, iterations: number, env: string): void {
  const minMemory = env === "test" ? 8 : 8_192;
  const minIterations = env === "test" ? 1 : 2;
  if (memoryKiB < minMemory || iterations < minIterations) {
    throw new HttpError(400, "KDF parameters are too weak");
  }
}

export async function authRoutes(app: FastifyInstance): Promise<void> {
  app.post(
    "/register",
    { config: { rateLimit: AUTH_RATE_LIMIT } },
    async (request, reply) => {
      if (hasPasswordField(request.body)) {
        return reply.status(400).send({ error: "Master password must not be sent to the server" });
      }
      const db = requireDb(app.db);
      const body = parseOrThrow(registerBodySchema, request.body);
      assertClientKdfStrength(body.kdf.memoryKiB, body.kdf.iterations, app.config.NODE_ENV);

      if (app.config.SINGLE_USER_MODE && (await countUsers(db)) >= 1) {
        throw new HttpError(409, OWNER_EXISTS);
      }

      if (await findUserByUsername(db, body.username)) {
        throw new HttpError(409, "Username is already taken");
      }

      const hashed = await hashAuthVerifier(body.authVerifier);
      const user = await db.$transaction(async (tx) => {
        if (app.config.SINGLE_USER_MODE) {
          // Sign-ups queue here, so two at once can't both become the owner.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(7236001)`;
          if ((await tx.user.count()) >= 1) {
            throw new HttpError(409, OWNER_EXISTS);
          }
        }
        return insertUser(tx, {
          username: body.username,
          authHash: hashed.hash,
          authSalt: hashed.salt,
          kdf: body.kdf,
          wrappedKey: body.wrappedKey,
        });
      }).catch((error: unknown) => {
        // Two sign-ups at once can both pass the check above.
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          throw new HttpError(409, "Username is already taken");
        }
        throw error;
      });

      const session = await startSession(db, user, app.config);
      reply.status(201);
      return session;
    },
  );

  app.post("/login", { config: { rateLimit: AUTH_RATE_LIMIT } }, async (request, reply) => {
    if (hasPasswordField(request.body)) {
      return reply.status(400).send({ error: "Master password must not be sent to the server" });
    }
    const db = requireDb(app.db);
    const body = parseOrThrow(loginBodySchema, request.body);
    const user = await findUserByUsername(db, body.username);
    if (!(await checkPassword(db, user, body.authVerifier, app.config)) || !user) {
      throw new HttpError(401, "Invalid username or password");
    }
    return startSession(db, user, app.config);
  });

  app.post("/password", { preHandler: app.authenticate, config: { rateLimit: AUTH_RATE_LIMIT } }, async (request) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    const db = requireDb(app.db);
    const body = parseOrThrow(changePasswordBodySchema, request.body);
    assertClientKdfStrength(body.kdf.memoryKiB, body.kdf.iterations, app.config.NODE_ENV);
    const user = await findUserByUsername(db, request.user.username);
    if (!(await checkPassword(db, user, body.currentVerifier, app.config)) || !user) {
      throw new HttpError(403, WRONG_CURRENT_PASSWORD);
    }
    const hashed = await hashAuthVerifier(body.authVerifier);
    const next = { authHash: hashed.hash, authSalt: hashed.salt, kdf: body.kdf, wrappedKey: body.wrappedKey };
    const keyChange = body.keyChangeId ? { id: body.keyChangeId, sessionId: request.user.sessionId } : undefined;
    return changePassword(db, user, next, app.config, keyChange);
  });

  app.get("/kdf-params", { config: { rateLimit: AUTH_RATE_LIMIT } }, async (request) => {
    const db = requireDb(app.db);
    const query = parseOrThrow(kdfQuerySchema, request.query);
    const user = await findUserByUsername(db, query.username);
    return {
      kdf: user?.kdf ?? dummyKdfParams(query.username, app.config.JWT_SECRET),
    };
  });

  app.post("/refresh", { preHandler: app.authenticate, config: { rateLimit: REFRESH_RATE_LIMIT } }, async (request) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    return renewSession(requireDb(app.db), request.user.sessionId, request.user.id, app.config);
  });

  app.post("/logout", { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    await endSession(requireDb(app.db), request.user.sessionId, request.user.id);
    reply.status(204);
    return null;
  });

  app.post("/logout-all", { preHandler: app.authenticate }, async (request, reply) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    await endAllSessions(requireDb(app.db), request.user.id);
    reply.status(204);
    return null;
  });

  app.get("/me", { preHandler: app.authenticate }, async (request) => {
    if (!request.user) {
      throw new HttpError(401, "Unauthorized");
    }
    return { id: request.user.id, username: request.user.username };
  });

  app.get("/defaults", async () => ({
    kdf: {
      algorithm: KDF_DEFAULTS.algorithm,
      memoryKiB: KDF_DEFAULTS.memoryKiB,
      iterations: KDF_DEFAULTS.iterations,
      parallelism: KDF_DEFAULTS.parallelism,
      hashLength: KDF_DEFAULTS.hashLength,
    },
  }));
}
