import type { SecretPayload, SecretType } from "@vault/types";
import { finishPrivateKey } from "../lib/sshKeyMaterial";

export type Draft = Record<string, string>;

export interface FormField {
  key: string;
  label: string;
  kind?: "text" | "password" | "area" | "select" | "date" | "privateKey" | "publicKey" | "file";
  placeholder?: string;
  options?: string[];
  mono?: boolean;
  half?: boolean;
  /** Tucked under "More details", so the common case stays short. */
  extra?: boolean;
}

export const TYPE_HINTS: Record<SecretType, string> = {
  password: "GitHub",
  ssh: "Production server",
  database: "Orders database",
  token: "Stripe live key",
  env: "Storefront .env",
  cloud: "AWS deploy user",
  document: "Software licence",
};

export const FORMS: Record<SecretType, FormField[]> = {
  password: [
    { key: "username", label: "Username or email" },
    { key: "password", label: "Password", kind: "password" },
    { key: "uri", label: "Website", placeholder: "https://github.com" },
    { key: "recoveryCodes", label: "Recovery codes", kind: "area", mono: true, extra: true },
    { key: "totp", label: "Authenticator secret", mono: true, extra: true },
  ],
  ssh: [
    { key: "host", label: "Host", placeholder: "203.0.113.10", half: true },
    { key: "username", label: "Username", placeholder: "deploy", half: true },
    { key: "privateKey", label: "Private key", kind: "privateKey" },
    { key: "passphrase", label: "Key passphrase", kind: "password" },
    { key: "publicKey", label: "Public key", kind: "publicKey", extra: true },
    { key: "port", label: "Port", placeholder: "22", half: true, extra: true },
    { key: "expiresOn", label: "Expires", kind: "date", half: true, extra: true },
    { key: "servers", label: "Other servers, one per line", kind: "area", extra: true },
  ],
  database: [
    { key: "engine", label: "Engine", kind: "select", options: ["PostgreSQL", "MySQL", "MongoDB", "Redis"], half: true },
    { key: "environment", label: "Environment", placeholder: "production", half: true },
    { key: "host", label: "Host", half: true },
    { key: "port", label: "Port", half: true },
    { key: "database", label: "Database name" },
    { key: "username", label: "Username" },
    { key: "password", label: "Password", kind: "password" },
    { key: "connectionString", label: "Connection string", kind: "password", extra: true },
    { key: "caCertificate", label: "CA certificate", kind: "area", mono: true, extra: true },
  ],
  token: [
    { key: "token", label: "Token", kind: "password" },
    { key: "purpose", label: "Kind", kind: "select", options: ["API key", "JWT signing secret", "OAuth client secret", "GitHub token", "Webhook secret", "CI/CD token"], half: true },
    { key: "issuer", label: "Issued by", placeholder: "Stripe", half: true },
  ],
  env: [{ key: "entries", label: "Variables, one KEY=value per line", kind: "area", mono: true, placeholder: "API_KEY=…\nDATABASE_URL=…" }],
  cloud: [
    { key: "provider", label: "Provider", kind: "select", options: ["AWS", "GCP", "Azure", "Cloudflare", "S3", "Docker registry", "Kubernetes"], half: true },
    { key: "region", label: "Region", half: true },
    { key: "account", label: "Account or access key ID" },
    { key: "secret", label: "Secret key", kind: "password" },
  ],
  document: [
    { key: "kind", label: "Kind", kind: "select", options: ["License key", "Certificate", "Recovery kit", "Identity record", "Custom"] },
    { key: "body", label: "Contents", kind: "file" },
  ],
};

/** Fills the form from a saved secret. The reverse of buildPayload. */
export function draftFrom(payload: SecretPayload): Draft {
  if (payload.type === "env") {
    return { entries: (payload.entries ?? []).map(({ key, value }) => `${key}=${value}`).join("\n"), notes: payload.notes ?? "" };
  }
  const { type: _type, ...values } = payload;
  return Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => typeof entry[1] === "string"));
}

/** The value each type exists to protect. Changing one of these counts as a new password, key or token. */
const MAIN_VALUES: Record<SecretType, string[]> = {
  password: ["password"],
  ssh: ["privateKey"],
  database: ["password", "connectionString"],
  token: ["token"],
  env: ["entries"],
  cloud: ["secret"],
  document: ["body"],
};

export function mainValueChanged(before: SecretPayload, after: SecretPayload): boolean {
  const read = (payload: SecretPayload, key: string) => JSON.stringify((payload as unknown as Record<string, unknown>)[key] ?? "");
  return MAIN_VALUES[after.type].some((key) => read(before, key) !== read(after, key));
}

/** Selects start on their first option, everything else starts empty. */
export function draftValue(field: FormField, draft: Draft): string {
  return draft[field.key] ?? (field.kind === "select" ? (field.options?.[0] ?? "") : "");
}

export function buildPayload(type: SecretType, draft: Draft): SecretPayload {
  const notes = draft.notes ?? "";
  if (type === "env") {
    const entries = (draft.entries ?? "")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"))
      .map((line) => {
        const split = line.indexOf("=");
        return split === -1 ? { key: line, value: "" } : { key: line.slice(0, split).trim(), value: line.slice(split + 1).trim() };
      });
    return { type, entries, notes };
  }
  const values = Object.fromEntries(FORMS[type].map((field) => [field.key, draftValue(field, draft)]));
  if (type === "ssh") {
    values.privateKey = finishPrivateKey(values.privateKey ?? "");
  }
  if (type === "document") {
    values.filename = draft.filename ?? "";
  }
  return { type, ...values, notes } as SecretPayload;
}

/** The server accepts 64 KB requests; encryption and base64 add about a third to the size. */
export const MAX_SECRET_BYTES = 46_000;

export function payloadBytes(payload: SecretPayload): number {
  return new TextEncoder().encode(JSON.stringify(payload)).byteLength;
}
