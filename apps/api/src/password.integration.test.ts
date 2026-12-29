import { decryptJson, deriveMasterKeySet, encodeAuthVerifier, encryptJson, generateVaultKey, unwrapKey, wrapKey, type MasterKeySet } from "@vault/crypto";
import type { AuthSessionResponse, EncryptedPayload, KeyChangeCopy, KeyChangePage, SecretDetail, SecretPayload, SecretVersion } from "@vault/types";
import type { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";
import { changePassword, startSession } from "./auth/sessions.js";
import { findUserByUsername } from "./auth/users.js";
import { createSecret, startRotation, updateSecret } from "./secrets/secrets.js";

const KDF = { memoryKiB: 16, iterations: 1, parallelism: 1, hashLength: 32 } as const;
const databaseUrl = process.env.DATABASE_URL;
const prefix = `vitest-pw-${Date.now()}`;

(databaseUrl ? describe : describe.skip)("changing the master password", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let old: MasterKeySet;
  let next: MasterKeySet;
  let username: string;
  let token: string;
  let count = 0;
  let vaultKey: Uint8Array;

  // Each test has its own address, because sign-in attempts are limited per address.
  const call = (method: "GET" | "POST" | "PUT" | "DELETE", path: string, auth?: string, payload?: object) =>
    app.inject({ method, url: `/api/v1${path}`, payload, remoteAddress: `10.0.0.${count}`, headers: auth ? { authorization: `Bearer ${auth}` } : {} });
  const verifier = (keys: MasterKeySet) => encodeAuthVerifier(keys.authVerifier);
  const signIn = (keys: MasterKeySet) => call("POST", "/auth/login", undefined, { username, authVerifier: verifier(keys) });
  const change = async (extra: object = {}, auth = token) =>
    call("POST", "/auth/password", auth, {
      currentVerifier: verifier(old),
      authVerifier: verifier(next),
      kdf: next.kdf,
      wrappedKey: await wrapKey(vaultKey, next.encryptionKey),
      ...extra,
    });

  beforeAll(async () => {
    app = await buildApp({ NODE_ENV: "test", DATABASE_URL: databaseUrl, JWT_SECRET: "test-jwt-secret-do-not-use-in-prod-32", SINGLE_USER_MODE: false });
    old = await deriveMasterKeySet("correct horse battery", KDF);
    next = await deriveMasterKeySet("staple battery horse", KDF);
  });

  afterAll(async () => {
    await app.db?.user.deleteMany({ where: { username: { startsWith: prefix } } });
    await app.close();
  });

  beforeEach(async () => {
    username = `${prefix}-${++count}`.slice(0, 32);
    vaultKey = generateVaultKey();
    const wrappedKey = await wrapKey(vaultKey, old.encryptionKey);
    token = (await call("POST", "/auth/register", undefined, { username, authVerifier: verifier(old), kdf: old.kdf, wrappedKey })).json().token;
  });

  it("opens the same vault with the new password only", async () => {
    const other = (await signIn(old)).json().token as string;
    const changed = await change();
    expect(changed.statusCode).toBe(200);
    const session = changed.json() as AuthSessionResponse;

    // Every earlier session ends, and the one returned works.
    expect((await call("GET", "/auth/me", token)).statusCode).toBe(401);
    expect((await call("GET", "/auth/me", other)).statusCode).toBe(401);
    expect((await call("GET", "/auth/me", session.token)).statusCode).toBe(200);

    expect((await signIn(old)).statusCode).toBe(401);
    expect((await signIn(next)).statusCode).toBe(200);
    expect((await call("GET", `/auth/kdf-params?username=${username}`)).json().kdf.salt).toBe(next.kdf.salt);
    const { wrappedKey } = (await call("GET", "/vault/key", session.token)).json();
    expect(await unwrapKey(wrappedKey, next.encryptionKey)).toEqual(vaultKey);
    await expect(unwrapKey(wrappedKey, old.encryptionKey)).rejects.toThrow();
  });

  it("refuses a wrong current password without ending the session", async () => {
    expect((await change({ currentVerifier: verifier(next) })).statusCode).toBe(403);
    expect((await call("GET", "/auth/me", token)).statusCode).toBe(200);
    expect((await signIn(old)).statusCode).toBe(200);
  });

  it("locks the account after too many wrong guesses", async () => {
    for (let attempt = 0; attempt < app.config.AUTH_LOCKOUT_THRESHOLD; attempt += 1) {
      expect((await change({ currentVerifier: verifier(next) })).statusCode).toBe(403);
    }
    expect((await change()).statusCode).toBe(423);
    expect((await signIn(old)).statusCode).toBe(423);
  });

  it("refuses incomplete requests, weak settings and plain passwords", async () => {
    expect((await change({ wrappedKey: undefined })).statusCode).toBe(400);
    expect((await change({ currentVerifier: undefined })).statusCode).toBe(400);
    expect((await change({ kdf: { ...next.kdf, memoryKiB: 4 } })).statusCode).toBe(400);
    expect((await change({ password: "staple battery horse" })).statusCode).toBe(400);
    expect((await call("POST", "/auth/password", undefined, {})).statusCode).toBe(401);
    expect((await signIn(old)).statusCode).toBe(200);
  });

  it("lets only one of two changes through", async () => {
    const other = (await signIn(old)).json().token as string;
    const third = await deriveMasterKeySet("a third password here", KDF);
    const thirdChange = { authVerifier: verifier(third), kdf: third.kdf, wrappedKey: await wrapKey(vaultKey, third.encryptionKey) };
    const replies = await Promise.all([change(), change(thirdChange, other)]);
    expect(replies.filter((reply) => reply.statusCode === 200)).toHaveLength(1);
    const winner = replies[0]?.statusCode === 200 ? next : third;
    const session = (await signIn(winner)).json() as AuthSessionResponse;
    const { wrappedKey } = (await call("GET", "/vault/key", session.token)).json();
    expect(await unwrapKey(wrappedKey, winner.encryptionKey)).toEqual(vaultKey);
  });

  it("stops a sign-in that checked the old password just before the change", async () => {
    const before = await findUserByUsername(app.db as PrismaClient, username);
    await change();
    await expect(startSession(app.db as PrismaClient, before!, app.config)).rejects.toMatchObject({ statusCode: 401 });
  });

  it("changes nothing when one of the steps fails", async () => {
    const db = app.db as PrismaClient;
    const user = (await findUserByUsername(db, username))!;
    const failing = db.$extends({
      query: {
        session: {
          create: async () => {
            throw new Error("connection lost");
          },
        },
      },
    }) as unknown as PrismaClient;
    const record = { authHash: "x", authSalt: "x", kdf: { ...next.kdf }, wrappedKey: await wrapKey(vaultKey, next.encryptionKey) };
    await expect(changePassword(failing, user, record, app.config)).rejects.toThrow("connection lost");
    expect((await call("GET", "/auth/me", token)).statusCode).toBe(200);
    expect((await signIn(old)).statusCode).toBe(200);
    const { wrappedKey } = (await call("GET", "/vault/key", token)).json();
    expect(await unwrapKey(wrappedKey, old.encryptionKey)).toEqual(vaultKey);
  });

  describe("with a new vault key", () => {
    let newKey: Uint8Array;
    let workspace: string;

    const seal = (password: string, key = vaultKey) => encryptJson({ type: "password", password }, key, "secret-password-v1");
    const read = async (payload: EncryptedPayload, key: Uint8Array) => (await decryptJson<{ password: string }>(payload, key)).password;
    const add = async (title: string, auth = token) =>
      call("POST", `/workspaces/${workspace}/secrets`, auth, { title, secretType: "password", encryptedPayload: await seal(title) });
    const open = async (id: string, auth = token) => (await call("GET", `/secrets/${id}`, auth)).json() as SecretDetail;
    const save = async (secret: SecretDetail, password: string, auth = token) =>
      call("PUT", `/secrets/${secret.id}`, auth, { revision: secret.revision, title: secret.title, tags: [], collectionId: null, encryptedPayload: await seal(password) });
    const start = async (auth = token, keys = old) => call("POST", "/vault/key-change", auth, { currentVerifier: verifier(keys) });
    const send = (id: string, copies: KeyChangeCopy[], auth = token) => call("PUT", `/vault/key-change/${id}`, auth, { copies });
    const finish = async (keyChangeId: string, extra: object = {}, auth = token) =>
      change({ keyChangeId, wrappedKey: await wrapKey(newKey, next.encryptionKey), ...extra }, auth);
    const copy = async ({ kind, id, revision, encryptedPayload }: KeyChangePage["items"][number]): Promise<KeyChangeCopy> => ({
      kind,
      id,
      revision,
      encryptedPayload: await encryptJson(await decryptJson<SecretPayload>(encryptedPayload, vaultKey), newKey, "secret-password-v1"),
    });
    const copyAll = async (page: KeyChangePage) => {
      while (page.items.length > 0) {
        page = (await send(page.id, await Promise.all(page.items.map(copy)))).json();
      }
      return page;
    };

    beforeEach(async () => {
      newKey = generateVaultKey();
      workspace = (await call("POST", "/workspaces", token, { name: "Main" })).json().id;
    });

    it("replaces secrets, unfinished rotations and history together", async () => {
      const ids: string[] = [];
      for (const title of ["a", "b"]) {
        ids.push((await add(title)).json().id);
      }
      const id = ids[0]!;
      await save(await open(id), "a2");
      await save(await open(id), "a3");
      await call("PUT", `/secrets/${id}/rotation`, token, { revision: 3, encryptedPayload: await seal("a4") });

      const first = (await start()).json() as KeyChangePage;
      expect(first).toMatchObject({ total: 5, remaining: 5 });
      const done = await copyAll(first);
      expect(done).toMatchObject({ total: 5, remaining: 0 });
      // Until the switch, everything still opens with the old key.
      expect(await read((await open(id)).encryptedPayload, vaultKey)).toBe("a3");

      const changed = await finish(done.id);
      expect(changed.statusCode).toBe(200);
      const session = changed.json().token as string;
      const secret = await open(id, session);
      expect([await read(secret.encryptedPayload, newKey), await read(secret.pending!, newKey)]).toEqual(["a3", "a4"]);
      expect(await read((await open(ids[1]!, session)).encryptedPayload, newKey)).toBe("b");
      const { versions } = (await call("GET", `/secrets/${id}/versions`, session)).json() as { versions: SecretVersion[] };
      const contents = await Promise.all(
        versions.map(async (version) => read((await call("GET", `/secrets/${id}/versions/${version.id}`, session)).json().encryptedPayload, newKey)),
      );
      expect(contents).toEqual(["a2", "a"]);
      await expect(read(secret.encryptedPayload, vaultKey)).rejects.toThrow();
      expect(await unwrapKey((await call("GET", "/vault/key", session)).json().wrappedKey, next.encryptionKey)).toEqual(newKey);
      expect(await app.db?.keyChangeItem.count({ where: { changeId: done.id } })).toBe(0);
    });

    it("copes with more items than fit in one batch", async () => {
      const { id: userId } = (await call("GET", "/auth/me", token)).json();
      const encryptedPayload = (await seal("many")) as object;
      await app.db?.secret.createMany({
        data: Array.from({ length: 130 }, (_, index) => ({ workspaceId: workspace, userId, title: `s${index}`, secretType: "password" as const, encryptedPayload })),
      });
      const page = (await start()).json() as KeyChangePage;
      expect(page).toMatchObject({ total: 130, remaining: 130 });
      expect(page.items).toHaveLength(50);
      const more = await call("PUT", `/vault/key-change/${page.id}`, token, { copies: await Promise.all(page.items.slice(0, 20).map(copy)), more: true });
      expect(more.json()).toEqual({ id: page.id, total: 130, remaining: 110, items: [] });
      expect((await finish((await copyAll(page)).id)).statusCode).toBe(200);
    });

    it("refuses the switch until something saved meanwhile has a copy", async () => {
      const { id } = (await add("a")).json();
      const other = (await signIn(old)).json().token as string;
      const page = await copyAll((await start()).json());
      await save(await open(id), "changed on the phone", other);
      await add("added on the phone", other);
      expect((await finish(page.id)).statusCode).toBe(409);
      expect((await signIn(old)).statusCode).toBe(200);
      expect(await read((await open(id)).encryptedPayload, vaultKey)).toBe("changed on the phone");

      const left = (await send(page.id, [])).json() as KeyChangePage;
      // The changed secret, its new version, and the added one.
      expect(left).toMatchObject({ total: 3, remaining: 3 });
      const changed = await finish((await copyAll(left)).id);
      expect(changed.statusCode).toBe(200);
      expect(await read((await open(id, changed.json().token)).encryptedPayload, newKey)).toBe("changed on the phone");
    });

    it("ignores the copy of something deleted meanwhile", async () => {
      const { id } = (await add("a")).json();
      await add("b");
      const page = await copyAll((await start()).json());
      await call("DELETE", `/secrets/${id}`, token);
      expect((await finish(page.id)).statusCode).toBe(200);
    });

    it("refuses a save that was still on its way with the old key", async () => {
      const db = app.db as PrismaClient;
      const { id } = (await add("a")).json();
      const { id: userId } = (await call("GET", "/auth/me", token)).json();
      const session = await db.session.findFirstOrThrow({ where: { userId } });
      expect((await finish((await copyAll((await start()).json())).id)).statusCode).toBe(200);
      // These passed the sign-in check before the switch and reach the database after it.
      const target = { secretId: id as string, userId: userId as string, sessionId: session.id, revision: 1 };
      const late = await seal("late");
      await expect(updateSecret(db, target, { title: "a", collectionId: null, encryptedPayload: late })).rejects.toMatchObject({ statusCode: 401 });
      await expect(startRotation(db, target, late)).rejects.toMatchObject({ statusCode: 401 });
      await expect(
        createSecret(db, session.id, { workspaceId: workspace, userId, secretType: "password", title: "late", tags: [], encryptedPayload: late }),
      ).rejects.toMatchObject({ statusCode: 401 });
      expect(await db.secret.count({ where: { userId } })).toBe(1);
    });

    it("changes nothing when the switch fails halfway", async () => {
      const db = app.db as PrismaClient;
      const { id } = (await add("a")).json();
      const page = await copyAll((await start()).json());
      const user = (await findUserByUsername(db, username))!;
      const { sessionId } = await db.keyChange.findUniqueOrThrow({ where: { id: page.id } });
      const failing = db.$extends({
        query: {
          userVaultKey: {
            updateMany: async () => {
              throw new Error("connection lost");
            },
          },
        },
      }) as unknown as PrismaClient;
      const record = { authHash: "x", authSalt: "x", kdf: { ...next.kdf }, wrappedKey: await wrapKey(newKey, next.encryptionKey) };
      await expect(changePassword(failing, user, record, app.config, { id: page.id, sessionId })).rejects.toThrow("connection lost");
      expect(await read((await open(id)).encryptedPayload, vaultKey)).toBe("a");
      expect((await signIn(old)).statusCode).toBe(200);
      // The copies are still there, so the browser can simply try again.
      expect((await finish(page.id)).statusCode).toBe(200);
    });

    it("needs the current password to start and to finish", async () => {
      expect((await start(token, next)).statusCode).toBe(403);
      const page = await copyAll((await start()).json());
      expect((await finish(page.id, { currentVerifier: verifier(next) })).statusCode).toBe(403);
      expect((await signIn(old)).statusCode).toBe(200);
    });

    it("drops the copies when it is cancelled, started again or signed out", async () => {
      await add("a");
      const first = await copyAll((await start()).json());
      expect((await call("DELETE", `/vault/key-change/${first.id}`, token)).statusCode).toBe(204);
      expect((await send(first.id, [])).statusCode).toBe(404);
      expect((await finish(first.id)).statusCode).toBe(404);

      const second = await copyAll((await start()).json());
      const other = (await signIn(old)).json().token as string;
      const third = (await start(other)).json() as KeyChangePage;
      expect((await finish(second.id)).statusCode).toBe(404);
      await call("POST", "/auth/logout", other);
      expect(await app.db?.keyChange.count({ where: { id: { in: [second.id, third.id] } } })).toBe(0);
      expect((await signIn(old)).statusCode).toBe(200);
    });

    it("keeps a change to its own user and session", async () => {
      const victim = (await add("victim")).json().id as string;
      const page = (await start()).json() as KeyChangePage;
      const other = (await signIn(old)).json().token as string;
      expect((await send(page.id, [], other)).statusCode).toBe(404);
      expect((await finish(page.id, {}, other)).statusCode).toBe(404);
      await call("DELETE", `/vault/key-change/${page.id}`, other);
      expect((await send(page.id, [])).statusCode).toBe(200);

      // A copy naming someone else's secret has no effect on it.
      const account = { username: `${prefix}-thief`.slice(-32), authVerifier: verifier(old), kdf: old.kdf, wrappedKey: await wrapKey(vaultKey, old.encryptionKey) };
      const thief = (await call("POST", "/auth/register", undefined, account)).json().token as string;
      const attack = (await start(thief)).json() as KeyChangePage;
      expect(attack.total).toBe(0);
      await send(attack.id, [{ kind: "secret", id: victim, revision: 1, encryptedPayload: await seal("stolen", newKey) }], thief);
      expect((await finish(attack.id, {}, thief)).statusCode).toBe(200);
      expect(await read((await open(victim)).encryptedPayload, vaultKey)).toBe("victim");
      await app.db?.user.deleteMany({ where: { username: account.username } });
    });

    it("refuses copies that aren't encrypted", async () => {
      const page = (await start()).json() as KeyChangePage;
      const bad = { kind: "secret", id: crypto.randomUUID(), revision: 1, encryptedPayload: { password: "plain" } };
      expect((await call("PUT", `/vault/key-change/${page.id}`, token, { copies: [bad] })).statusCode).toBe(400);
    });
  });
});
