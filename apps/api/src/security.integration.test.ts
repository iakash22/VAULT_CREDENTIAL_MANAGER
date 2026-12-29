import { deriveMasterKeySet, encodeAuthVerifier, encryptJson, generateVaultKey, wrapKey } from "@vault/crypto";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { signAccessToken } from "./auth/jwt.js";
import { deleteUserByUsername } from "./auth/users.js";
import { deleteCollectionForUser } from "./hierarchy/collections.js";

const SECRET = "test-jwt-secret-do-not-use-in-prod-32";
const KDF = { memoryKiB: 16, iterations: 1, parallelism: 1, hashLength: 32 } as const;
const username = `vitest-sec-${Date.now()}`;
const databaseUrl = process.env.DATABASE_URL;

(databaseUrl ? describe : describe.skip)("sessions and sign-up", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let signUp: { username: string; authVerifier: string; kdf: unknown; wrappedKey: Awaited<ReturnType<typeof wrapKey>> };

  const call = (method: "GET" | "POST" | "PUT" | "DELETE", path: string, token?: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, payload, headers: token ? { authorization: `Bearer ${token}` } : {} });
  const signIn = async () => {
    const response = await call("POST", "/auth/login", undefined, { username, authVerifier: signUp.authVerifier });
    expect(response.statusCode).toBe(200);
    return response.json() as { token: string; expiresIn: number; user: { id: string } };
  };

  beforeAll(async () => {
    app = await buildApp({ NODE_ENV: "test", DATABASE_URL: databaseUrl, JWT_SECRET: SECRET, SINGLE_USER_MODE: false });
    const keys = await deriveMasterKeySet("correct horse battery", KDF);
    signUp = {
      username,
      authVerifier: encodeAuthVerifier(keys.authVerifier),
      kdf: keys.kdf,
      wrappedKey: await wrapKey(generateVaultKey(), keys.encryptionKey),
    };
  });

  afterAll(async () => {
    if (app.db) {
      await deleteUserByUsername(app.db, username);
    }
    await app.close();
  });

  it("refuses a sign-up without a vault key and saves nothing", async () => {
    const { wrappedKey: _omitted, ...incomplete } = signUp;
    expect((await call("POST", "/auth/register", undefined, incomplete)).statusCode).toBe(400);
    expect(await app.db?.user.count({ where: { username } })).toBe(0);
  });

  it("saves the account and its vault key together", async () => {
    const registered = await call("POST", "/auth/register", undefined, signUp);
    expect(registered.statusCode).toBe(201);
    const key = await call("GET", "/vault/key", registered.json().token);
    expect(key.json().wrappedKey.ct).toBe(signUp.wrappedKey.ct);
  });

  it("answers a racing duplicate sign-up with 409", async () => {
    const other = { ...signUp, username: `${username}-r` };
    const codes = (await Promise.all([1, 2, 3].map(() => call("POST", "/auth/register", undefined, other)))).map((r) => r.statusCode);
    if (app.db) {
      await deleteUserByUsername(app.db, other.username);
    }
    expect(codes.sort()).toEqual([201, 409, 409]);
  });

  it("lets only one of several sign-ups own a single-user vault", async () => {
    const single = await buildApp({ NODE_ENV: "test", DATABASE_URL: databaseUrl, JWT_SECRET: SECRET, SINGLE_USER_MODE: true });
    const names = ["x", "y", "z"].map((suffix) => `${username}-${suffix}`);
    try {
      await app.db?.user.deleteMany({ where: { username } });
      const hadOwner = ((await app.db?.user.count()) ?? 0) > 0;
      const replies = await Promise.all(
        names.map((name) => single.inject({ method: "POST", url: "/api/v1/auth/register", payload: { ...signUp, username: name } })),
      );
      expect(replies.map((reply) => reply.statusCode).sort()).toEqual([hadOwner ? 409 : 201, 409, 409]);
      expect(replies.find((reply) => reply.statusCode === 409)?.json().error).toMatch(/already has an owner/);
    } finally {
      await app.db?.user.deleteMany({ where: { username: { in: names } } });
      await single.close();
      await call("POST", "/auth/register", undefined, signUp);
    }
  });

  it("keeps the secrets when a folder can't be deleted", async () => {
    const { token, user } = await signIn();
    const workspace = (await call("POST", "/workspaces", token, { name: "Atomic" })).json().id as string;
    const folder = (await call("POST", `/workspaces/${workspace}/collections`, token, { name: "Folder" })).json().id as string;
    const secret = await call("POST", `/workspaces/${workspace}/secrets`, token, {
      title: "Inside",
      secretType: "document",
      collectionId: folder,
      encryptedPayload: await encryptJson({ type: "document" }, generateVaultKey(), "secret-password-v1"),
    });
    expect(secret.statusCode).toBe(201);
    const failing = app.db?.$extends({
      query: {
        collection: {
          deleteMany: async () => {
            throw new Error("connection lost");
          },
        },
      },
    });
    await expect(deleteCollectionForUser(failing as unknown as PrismaClient, folder, user.id, workspace)).rejects.toThrow("connection lost");
    expect((await call("GET", `/secrets/${secret.json().id}`, token)).statusCode).toBe(200);

    expect((await call("DELETE", `/workspaces/${workspace}/collections/${folder}`, token)).statusCode).toBe(204);
    expect((await call("GET", `/secrets/${secret.json().id}`, token)).statusCode).toBe(404);
    await app.db?.workspace.delete({ where: { id: workspace } });
  });

  it("cancels only the session that logs out", async () => {
    const [phone, laptop] = [await signIn(), await signIn()];
    expect((await call("POST", "/auth/logout", phone.token)).statusCode).toBe(204);
    expect((await call("GET", "/auth/me", phone.token)).statusCode).toBe(401);
    expect((await call("POST", "/auth/refresh", phone.token)).statusCode).toBe(401);
    expect((await call("GET", "/auth/me", laptop.token)).statusCode).toBe(200);
  });

  it("cancels a refreshed copy of the token too", async () => {
    const { token } = await signIn();
    const copy = (await call("POST", "/auth/refresh", token)).json().token as string;
    await call("POST", "/auth/logout", token);
    expect((await call("GET", "/auth/me", copy)).statusCode).toBe(401);
  });

  it("cancels every session at once", async () => {
    const [a, b] = [await signIn(), await signIn()];
    expect((await call("POST", "/auth/logout-all", a.token)).statusCode).toBe(204);
    expect((await call("GET", "/auth/me", a.token)).statusCode).toBe(401);
    expect((await call("GET", "/auth/me", b.token)).statusCode).toBe(401);
  });

  it("rejects signed tokens for a user or session that doesn't exist", async () => {
    const { user } = await signIn();
    for (const id of [crypto.randomUUID(), user.id]) {
      const forged = await signAccessToken({ id, username, sessionId: crypto.randomUUID() }, SECRET, 900);
      expect((await call("POST", "/auth/refresh", forged)).statusCode).toBe(401);
      expect((await call("GET", "/workspaces", forged)).statusCode).toBe(401);
    }
  });

  it("never renews a session past its time limit", async () => {
    const { token, user } = await signIn();
    await app.db?.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() + 60_000) } });
    const last = (await call("POST", "/auth/refresh", token)).json();
    expect(last.expiresIn).toBeLessThanOrEqual(60);
    // Equal means "this token is the last one", which tells the browser to stop refreshing.
    expect(last.sessionExpiresIn).toBe(last.expiresIn);
    await app.db?.session.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect((await call("POST", "/auth/refresh", token)).statusCode).toBe(401);
  });

  it("won't replace a lost key while secrets exist", async () => {
    const { token, user } = await signIn();
    const workspace = await call("POST", "/workspaces", token, { name: "Keys" });
    await call("POST", `/workspaces/${workspace.json().id}/secrets`, token, {
      title: "Kept",
      secretType: "password",
      encryptedPayload: await encryptJson({ type: "password" }, generateVaultKey(), "secret-password-v1"),
    });
    await app.db?.userVaultKey.deleteMany({ where: { userId: user.id } });
    expect((await call("PUT", "/vault/key", token, { wrappedKey: signUp.wrappedKey })).statusCode).toBe(409);
  });
});
