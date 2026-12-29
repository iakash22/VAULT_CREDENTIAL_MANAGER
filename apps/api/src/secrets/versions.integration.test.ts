import { deriveMasterKeySet, encodeAuthVerifier, encryptJson, generateVaultKey, wrapKey } from "@vault/crypto";
import { KEPT_VERSIONS, type EncryptedPayload, type SecretDetail, type SecretVersion } from "@vault/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { buildApp } from "../app.js";

const KDF = { memoryKiB: 16, iterations: 1, parallelism: 1, hashLength: 32 } as const;
const databaseUrl = process.env.DATABASE_URL;
const names = ["a", "b"].map((suffix) => `vitest-ver-${Date.now()}-${suffix}`);

(databaseUrl ? describe : describe.skip)("editing, history and rotation", () => {
  let app: Awaited<ReturnType<typeof buildApp>>;
  let tokens: string[];
  let workspace: string;
  let secret: SecretDetail;
  const vaultKey = generateVaultKey();

  const seal = (password: string) => encryptJson({ type: "password", password }, vaultKey, "secret-password-v1");
  const call = (method: "GET" | "POST" | "PUT" | "DELETE", path: string, payload?: object, user = 0) =>
    app.inject({ method, url: `/api/v1${path}`, payload, headers: { authorization: `Bearer ${tokens[user]}` } });
  const open = async () => (await call("GET", `/secrets/${secret.id}`)).json() as SecretDetail;
  const history = async () => (await call("GET", `/secrets/${secret.id}/versions`)).json().versions as SecretVersion[];
  const save = (change: object) => call("PUT", `/secrets/${secret.id}`, { title: "Mail", tags: [], collectionId: null, ...change });

  beforeAll(async () => {
    app = await buildApp({ NODE_ENV: "test", DATABASE_URL: databaseUrl, JWT_SECRET: "test-jwt-secret-do-not-use-in-prod-32", SINGLE_USER_MODE: false });
    const keys = await deriveMasterKeySet("correct horse battery", KDF);
    const wrappedKey = await wrapKey(vaultKey, keys.encryptionKey);
    tokens = [];
    for (const username of names) {
      const payload = { username, authVerifier: encodeAuthVerifier(keys.authVerifier), kdf: keys.kdf, wrappedKey };
      tokens.push((await app.inject({ method: "POST", url: "/api/v1/auth/register", payload })).json().token);
    }
    workspace = (await call("POST", "/workspaces", { name: "Main" })).json().id;
  });

  afterAll(async () => {
    await app.db?.user.deleteMany({ where: { username: { in: names } } });
    await app.close();
  });

  beforeEach(async () => {
    const created = await call("POST", `/workspaces/${workspace}/secrets`, { title: "Mail", secretType: "password", encryptedPayload: await seal("one") });
    secret = { id: created.json().id } as SecretDetail;
    secret = await open();
  });

  it("changes the name without keeping a version or making the password look new", async () => {
    const old = new Date("2025-01-01T00:00:00Z");
    await app.db?.secret.update({ where: { id: secret.id }, data: { rotatedAt: old } });
    const saved = await save({ revision: 1, title: "Work mail", tags: ["Office"] });
    expect(saved.statusCode).toBe(200);
    expect(saved.json()).toMatchObject({ title: "Work mail", tags: ["office"], revision: 2, rotatedAt: old.toISOString(), encryptedPayload: secret.encryptedPayload });
    expect(await history()).toEqual([]);
  });

  it("moves replaced contents into the history", async () => {
    const next = await seal("two");
    expect((await save({ revision: 1, encryptedPayload: next, rotated: true })).statusCode).toBe(200);
    expect((await open()).encryptedPayload).toEqual(next);
    const [version] = await history();
    const kept = await call("GET", `/secrets/${secret.id}/versions/${version?.id}`);
    expect(kept.json().encryptedPayload).toEqual(secret.encryptedPayload);
  });

  it("refuses a save based on an older copy and keeps what is there", async () => {
    const first = await seal("from the phone");
    await save({ revision: 1, encryptedPayload: first });
    const late = await save({ revision: 1, encryptedPayload: await seal("from the laptop") });
    expect(late.statusCode).toBe(409);
    expect((await open()).encryptedPayload).toEqual(first);
    expect(await history()).toHaveLength(1);
  });

  it("lets only one of several simultaneous saves through", async () => {
    const payload = await seal("race");
    const codes = (await Promise.all([1, 2, 3].map(() => save({ revision: 1, encryptedPayload: payload })))).map((reply) => reply.statusCode);
    expect(codes.sort()).toEqual([200, 409, 409]);
    expect(await history()).toHaveLength(1);
  });

  it(`keeps the last ${KEPT_VERSIONS} versions`, async () => {
    const payloads: EncryptedPayload[] = [secret.encryptedPayload];
    for (let revision = 1; revision <= KEPT_VERSIONS + 2; revision += 1) {
      const payload = await seal(`value ${revision}`);
      payloads.push(payload);
      expect((await save({ revision, encryptedPayload: payload })).statusCode).toBe(200);
    }
    const versions = await history();
    expect(versions).toHaveLength(KEPT_VERSIONS);
    const oldest = await call("GET", `/secrets/${secret.id}/versions/${versions.at(-1)?.id}`);
    expect(oldest.json().encryptedPayload).toEqual(payloads[2]);
  });

  it("restores a version by swapping it with the current contents", async () => {
    const next = await seal("two");
    await save({ revision: 1, encryptedPayload: next, rotated: true });
    const [version] = await history();
    const restored = await call("POST", `/secrets/${secret.id}/versions/${version?.id}`, { revision: 2 });
    expect(restored.json()).toMatchObject({ encryptedPayload: secret.encryptedPayload, rotatedAt: secret.rotatedAt, revision: 3 });
    const after = await history();
    expect(after).toHaveLength(1);
    expect((await call("GET", `/secrets/${secret.id}/versions/${after[0]?.id}`)).json().encryptedPayload).toEqual(next);
  });

  it("keeps the version when a restore is refused", async () => {
    await save({ revision: 1, encryptedPayload: await seal("two") });
    const [version] = await history();
    expect((await call("POST", `/secrets/${secret.id}/versions/${version?.id}`, { revision: 1 })).statusCode).toBe(409);
    expect(await history()).toHaveLength(1);
  });

  it("deletes one version, and all of them with the secret", async () => {
    await save({ revision: 1, encryptedPayload: await seal("two") });
    await save({ revision: 2, encryptedPayload: await seal("three") });
    const [version] = await history();
    expect((await call("DELETE", `/secrets/${secret.id}/versions/${version?.id}`)).statusCode).toBe(204);
    expect(await history()).toHaveLength(1);
    await call("DELETE", `/secrets/${secret.id}`);
    expect(await app.db?.secretVersion.count({ where: { secretId: secret.id } })).toBe(0);
  });

  it("holds the new value beside the current one until the rotation is finished", async () => {
    const pending = await seal("next");
    const started = (await call("PUT", `/secrets/${secret.id}/rotation`, { revision: 1, encryptedPayload: pending })).json() as SecretDetail;
    expect(started).toMatchObject({ rotating: true, pending, encryptedPayload: secret.encryptedPayload, rotatedAt: secret.rotatedAt });

    // An edit in between leaves the new value waiting.
    const edited = (await save({ revision: 2, title: "Renamed" })).json() as SecretDetail;
    expect(edited.pending).toEqual(pending);

    const merged = await seal("next, merged");
    const finished = (await save({ revision: 3, encryptedPayload: merged, finishRotation: true })).json() as SecretDetail;
    expect(finished).toMatchObject({ rotating: false, pending: null, encryptedPayload: merged });
    expect(finished.rotatedAt > secret.rotatedAt).toBe(true);
    expect(await history()).toHaveLength(1);
    expect((await save({ revision: 4, encryptedPayload: merged, finishRotation: true })).statusCode).toBe(409);
  });

  it("cancels a rotation without touching the current value", async () => {
    await call("PUT", `/secrets/${secret.id}/rotation`, { revision: 1, encryptedPayload: await seal("next") });
    expect((await call("DELETE", `/secrets/${secret.id}/rotation?revision=1`)).statusCode).toBe(409);
    const cancelled = (await call("DELETE", `/secrets/${secret.id}/rotation?revision=2`)).json();
    expect(cancelled).toMatchObject({ rotating: false, pending: null, encryptedPayload: secret.encryptedPayload });
    expect(await history()).toEqual([]);
  });

  it("hides everything from another user", async () => {
    const payload = await seal("stolen");
    await save({ revision: 1, encryptedPayload: await seal("two") });
    const [version] = await history();
    const path = `/secrets/${secret.id}`;
    const replies = await Promise.all([
      call("PUT", path, { revision: 2, title: "x", tags: [], collectionId: null, encryptedPayload: payload }, 1),
      call("PUT", `${path}/rotation`, { revision: 2, encryptedPayload: payload }, 1),
      call("DELETE", `${path}/rotation?revision=2`, undefined, 1),
      call("GET", `${path}/versions/${version?.id}`, undefined, 1),
      call("POST", `${path}/versions/${version?.id}`, { revision: 2 }, 1),
      call("DELETE", `${path}/versions/${version?.id}`, undefined, 1),
    ]);
    expect(replies.map((reply) => reply.statusCode)).toEqual([404, 404, 404, 404, 404, 404]);
    expect((await call("GET", `${path}/versions`, undefined, 1)).json().versions).toEqual([]);
    expect(await open()).toMatchObject({ revision: 2, title: "Mail" });
  });

  it("refuses another user's folder, plain contents and a rotation without contents", async () => {
    const other = (await call("POST", "/workspaces", { name: "Theirs" }, 1)).json().id as string;
    const folder = (await call("POST", `/workspaces/${other}/collections`, { name: "F" }, 1)).json().id as string;
    expect((await save({ revision: 1, collectionId: folder })).statusCode).toBe(404);
    expect((await save({ revision: 1, encryptedPayload: { password: "plain" } })).statusCode).toBe(400);
    expect((await save({ revision: 1, rotated: true })).statusCode).toBe(400);
    expect((await save({})).statusCode).toBe(400);
    expect((await open()).revision).toBe(1);
  });
});
