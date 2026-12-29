import { describe, expect, it } from "vitest";
import { buildPayload } from "../components/secretForm";
import { fieldsFor } from "./secretFields";
import { fingerprintPublicKey, publicKeyAlgorithm } from "./sshFingerprint";
import { repeatsKeyKind } from "./sshKeyMaterial";

// A throwaway key made for this test. The fingerprint is what ssh-keygen -l prints for it.
const LINE = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIFoKdCrGDwYX2DW2JtrItoP41GWFYYGouhB7T+CnUGtq test";
const FINGERPRINT = "SHA256:vPm639Px7RxVZmDYrr4j+Auxjzi2Mnwk4M3frBQ5ErM";
const PEM = `-----BEGIN PUBLIC KEY-----
MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA4fm0UJ4scOHhaJqM5h5U
2X7ptCVTaaRmaHSB3xscZFTlKd0RLYYlO5lhk+aWNKYnWjk9OYGgeVSxZH5Nxawt
cFSIxO//BZQWYoqwbnvJcKkrhdE1l2VjmuX2IElWTDhKvlj3uIe1kdJBiaCiMEsa
wT81B4FVu4Au2TqLNkUdUOyX6QtMvIWLFwED5X8xG7Ipfsvmd1L+BtTRf9BQDS3L
rU9vZDN5chxvtk0Im4xHn9x1R5oNnlE9dSetD5akl/HYTaZEev5a+pjy8jjeTDJY
L420uQbaLdEH6hBGgpyB7C73iCX2cQ8rj6Syd8MPpsxY4uwMY+sZFPvKmWnkvYjx
CQIDAQAB
-----END PUBLIC KEY-----`;
const RFC4716 = `---- BEGIN SSH2 PUBLIC KEY ----
Comment: "2048-bit RSA, converted by Akash@Akash from OpenSSH"
AAAAB3NzaC1yc2EAAAADAQABAAABAQDh+bRQnixw4eFomozmHlTZfum0JVNppGZodIHfGx
xkVOUp3REthiU7mWGT5pY0pidaOT05gaB5VLFkfk3FrC1wVIjE7/8FlBZiirBue8lwqSuF
0TWXZWOa5fYgSVZMOEq+WPe4h7WR0kGJoKIwSxrBPzUHgVW7gC7ZOos2RR1Q7JfpC0y8hY
sXAQPlfzEbsil+y+Z3Uv4G1NF/0FANLcutT29kM3lyHG+2TQibjEef3HVHmg2eUT11J60P
lqSX8dhNpkR6/lr6mPLyON5MMlgvjbS5Btot0QfqEEaCnIHsLveIJfZxDyuPpLJ3ww+mzF
ji7Axj6xkU+8qZaeS9iPEJ
---- END SSH2 PUBLIC KEY ----`;

describe("fingerprints", () => {
  it("matches ssh-keygen", async () => {
    expect(await fingerprintPublicKey(LINE)).toBe(FINGERPRINT);
    expect(publicKeyAlgorithm(LINE)).toBe("ssh-ed25519");
  });

  it("reads an authorized_keys line with options in front", async () => {
    expect(await fingerprintPublicKey(`no-pty,from="10.0.0.1" ${LINE}`)).toBe(FINGERPRINT);
  });

  it.each([["PEM", PEM], ["RFC 4716", RFC4716], ["a damaged line", LINE.slice(0, 30)], ["nothing", ""]])(
    "shows none for %s, rather than a wrong one",
    async (_name, text) => {
      expect(await fingerprintPublicKey(text)).toBeNull();
      expect(publicKeyAlgorithm(text)).toBeNull();
    },
  );
});

describe("private keys", () => {
  const shown = (privateKey: string) =>
    fieldsFor({ type: "ssh", privateKey } as Parameters<typeof fieldsFor>[0]).find((field) => field.label === "Private key")?.value;

  it("end with exactly one newline when saved and when shown", () => {
    expect(buildPayload("ssh", { privateKey: "KEY" })).toMatchObject({ privateKey: "KEY\n" });
    expect(buildPayload("ssh", { privateKey: "KEY\n\n" })).toMatchObject({ privateKey: "KEY\n" });
    expect(shown("KEY")).toBe("KEY\n");
  });
});

describe("dropping two key files", () => {
  it("spots two that would land in the same field", () => {
    expect(repeatsKeyKind(["private", "private"], "private")).toBe(true);
    expect(repeatsKeyKind(["public", "unknown"], "public")).toBe(true);
    expect(repeatsKeyKind(["private", "public"], "private")).toBe(false);
    expect(repeatsKeyKind(["public", "unknown"], "private")).toBe(false);
  });
});
