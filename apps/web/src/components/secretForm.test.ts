import type { SecretPayload } from "@vault/types";
import { describe, expect, it } from "vitest";
import { canGenerate, canRotate, mergePending, pendingPayload, rotationFields, rotationProblem, swapPassword } from "./rotation";
import { buildPayload, draftFrom, mainValueChanged } from "./secretForm";

const KEY = "-----BEGIN OPENSSH PRIVATE KEY-----\nabc\n-----END OPENSSH PRIVATE KEY-----\n";

const SAVED: SecretPayload[] = [
  { type: "password", username: "me", password: " spaced ", uri: "", recoveryCodes: "1\n2", totp: "", notes: "n" },
  { type: "ssh", host: "h", username: "u", privateKey: KEY, passphrase: "p", publicKey: "ssh-ed25519 AAA", port: "2222", expiresOn: "2027-01-01", servers: "a\nb", notes: "" },
  { type: "database", engine: "Oracle", environment: "prod", host: "h", port: "1", database: "d", username: "u", password: "p", connectionString: "", caCertificate: "", notes: "" },
  { type: "token", token: "t", purpose: "API key", issuer: "x", notes: "" },
  { type: "env", entries: [{ key: "A", value: "1=2" }, { key: "B", value: "" }], notes: "" },
  { type: "cloud", provider: "AWS", region: "", account: "a", secret: "s", notes: "" },
  { type: "document", kind: "Custom", body: "aGk=", filename: "a.txt", notes: "" },
] as SecretPayload[];

describe("editing", () => {
  it.each(SAVED.map((payload) => [payload.type, payload] as const))("opens and saves a %s secret without changing it", (type, payload) => {
    expect(buildPayload(type, draftFrom(payload))).toEqual(payload);
  });

  it("knows a new password from an edited note", () => {
    const saved = SAVED[0]!;
    expect(mainValueChanged(saved, { ...saved, notes: "new" } as SecretPayload)).toBe(false);
    expect(mainValueChanged(saved, { ...saved, password: "new" } as SecretPayload)).toBe(true);
    expect(mainValueChanged({ type: "password" } as SecretPayload, { type: "password", password: "" } as SecretPayload)).toBe(false);
  });
});

describe("rotation", () => {
  const database = { type: "database", host: "db", password: "p@ss", connectionString: "postgresql://u:p%40ss@db/x", notes: "keep" } as SecretPayload;

  it("asks only for what is saved", () => {
    const keys = (payload: object) => rotationFields(payload as SecretPayload).map((field) => field.key);
    expect(keys(database)).toEqual(["password", "connectionString"]);
    expect(keys({ type: "database", password: "x", connectionString: "" })).toEqual(["password"]);
    expect(keys({ type: "database", connectionString: "x" })).toEqual(["connectionString"]);
    expect(keys({ type: "database" })).toEqual(["password"]);
    expect(keys({ type: "ssh" })).toEqual(["privateKey", "passphrase", "publicKey"]);
    expect([canRotate("env"), canRotate("document")]).toEqual([false, false]);
  });

  it("keeps edits made while it was under way", () => {
    const pending = pendingPayload(database, { password: "new", connectionString: "c" });
    expect(pending).toEqual({ type: "database", password: "new", connectionString: "c" });
    expect(mergePending({ ...database, notes: "edited" } as SecretPayload, pending)).toMatchObject({ host: "db", notes: "edited", password: "new", connectionString: "c" });
  });

  it("clears an old passphrase that wasn't given again", () => {
    const merged = mergePending(SAVED[1]!, pendingPayload(SAVED[1]!, { privateKey: KEY.replace("abc", "def") }));
    expect(merged).toMatchObject({ passphrase: "", publicKey: "", host: "h" });
  });

  it("refuses an empty value or the same one again", () => {
    const token = { type: "token", token: "t" } as SecretPayload;
    expect(rotationProblem(token, { token: " " })).toMatch(/Enter the new token/);
    expect(rotationProblem(token, { token: "t" })).toMatch(/already use/);
    expect(rotationProblem(token, { token: "u" })).toBeNull();
    expect(rotationProblem(SAVED[1]!, { privateKey: KEY.trim() })).toMatch(/already use/);
    expect(rotationProblem(SAVED[1]!, { privateKey: "other" })).toBeNull();
    expect(rotationProblem(database, { password: "new" })).toMatch(/connection string/);
  });

  it("puts the new password into a connection string", () => {
    expect(swapPassword("postgresql://u:p%40ss@db/x", "p@ss", "a/b$&")).toBe("postgresql://u:a%2Fb%24%26@db/x");
    expect(swapPassword("mysql://root:root@root/root", "root", "n")).toBe("mysql://root:n@root/root");
    expect(swapPassword("redis://:pw@h:6379", "pw", "n")).toBe("redis://:n@h:6379");
    expect(swapPassword("postgresql://db/x?user=u&password=pw", "pw", "n")).toBe("postgresql://db/x?user=u&password=n");
    expect(swapPassword("Server=h;Password=pw;User=pw", "pw", "n$1")).toBe("Server=h;Password=n$1;User=pw");
    expect(swapPassword("postgresql://u@db/x", "pw", "n")).toBeNull();
    expect(swapPassword("postgresql://u:@db/x", "", "n")).toBeNull();
  });

  it("offers a generator only for values people make up themselves", () => {
    const can = (payload: object) => canGenerate(payload as SecretPayload, rotationFields(payload as SecretPayload)[0]!);
    expect([can({ type: "password" }), can({ type: "token", purpose: "Webhook secret" }), can({ type: "token", purpose: "API key" }), can({ type: "cloud" })]).toEqual([true, true, false, false]);
  });
});
