import type { SecretPayload } from "@vault/types";
import { documentFile } from "./documentFile";
import { finishPrivateKey } from "./sshKeyMaterial";

export interface SecretField {
  label: string;
  value: string;
  sensitive: boolean;
}

/** Everything worth showing for a decrypted secret, most useful first. Empty fields are dropped. */
export function fieldsFor(payload: SecretPayload): SecretField[] {
  const fields: SecretField[] = [];
  const open = (label: string, value?: string) => value && fields.push({ label, value, sensitive: false });
  const hidden = (label: string, value?: string) => value && fields.push({ label, value, sensitive: true });

  switch (payload.type) {
    case "password":
      open("Username", payload.username);
      hidden("Password", payload.password);
      open("Website", payload.uri);
      hidden("Recovery codes", payload.recoveryCodes);
      hidden("Authenticator secret", payload.totp);
      break;
    case "ssh":
      open("Host", payload.host);
      open("Port", payload.port);
      open("Username", payload.username);
      // Keys saved by earlier versions are missing their final newline.
      hidden("Private key", finishPrivateKey(payload.privateKey ?? ""));
      hidden("Key passphrase", payload.passphrase);
      open("Public key", payload.publicKey);
      open("Other servers", payload.servers);
      open("Expires", payload.expiresOn);
      break;
    case "database":
      open("Engine", payload.engine);
      open("Environment", payload.environment);
      open("Host", payload.host);
      open("Port", payload.port);
      open("Database", payload.database);
      open("Username", payload.username);
      hidden("Password", payload.password);
      hidden("Connection string", payload.connectionString);
      hidden("CA certificate", payload.caCertificate);
      break;
    case "token":
      hidden("Token", payload.token);
      open("Kind", payload.purpose);
      open("Issuer", payload.issuer);
      break;
    case "env":
      for (const entry of payload.entries ?? []) {
        hidden(entry.key, entry.value);
      }
      break;
    case "cloud":
      open("Provider", payload.provider);
      open("Account", payload.account);
      hidden("Secret", payload.secret);
      open("Region", payload.region);
      break;
    case "document": {
      const file = documentFile(payload);
      open("Kind", payload.kind);
      open("File", payload.filename);
      // A binary file has no readable contents, so it can only be downloaded.
      hidden("Contents", file ? (file.text ?? "") : payload.body);
      break;
    }
  }
  hidden("Notes", payload.notes);
  return fields;
}

/** The one value people open a secret for, used by the quick copy button. */
export function primaryField(payload: SecretPayload): { label: string; value: string } | null {
  if (payload.type === "env") {
    const value = envFile(payload.entries ?? []);
    return value ? { label: ".env file", value } : null;
  }
  return fieldsFor(payload).find((field) => field.sensitive && field.label !== "Notes") ?? null;
}

export function envFile(entries: Array<{ key: string; value: string }>): string {
  return entries.map((entry) => `${entry.key}=${entry.value}`).join("\n");
}

export function sshCommand(payload: Extract<SecretPayload, { type: "ssh" }>): string | null {
  if (!payload.host) {
    return null;
  }
  const port = payload.port && payload.port !== "22" ? ` -p ${payload.port}` : "";
  return `ssh${port} ${payload.username ? `${payload.username}@` : ""}${payload.host}`;
}

/** Only http(s) addresses become links, so a stored "javascript:" value can never run. */
export function websiteUrl(value: string): string | null {
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}
