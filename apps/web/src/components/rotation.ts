import type { SecretPayload, SecretType } from "@vault/types";
import { buildPayload, draftFrom, FORMS, type Draft, type FormField } from "./secretForm";

/** What a rotation replaces. An .env file or a document has no single value to swap, so those are edited instead. */
const ROTATED: Partial<Record<SecretType, string[]>> = {
  password: ["password"],
  database: ["password", "connectionString"],
  token: ["token"],
  cloud: ["secret"],
  ssh: ["privateKey", "passphrase", "publicKey"],
};

export function canRotate(type: SecretType): boolean {
  return ROTATED[type] !== undefined;
}

/** A database asks only for what it has saved: the password, the connection string, or both. */
export function rotationFields(payload: SecretPayload): FormField[] {
  const keys = ROTATED[payload.type] ?? [];
  const saved = draftFrom(payload);
  const wanted = payload.type === "database" ? keys.filter((key) => saved[key]) : keys;
  return FORMS[payload.type].filter((field) => (wanted.length > 0 ? wanted : keys.slice(0, 1)).includes(field.key));
}

/** Only the new values, so an edit made while the rotation is under way isn't undone by finishing it. */
export function pendingPayload(payload: SecretPayload, draft: Draft): SecretPayload {
  const built = buildPayload(payload.type, draft) as unknown as Record<string, string>;
  return { type: payload.type, ...Object.fromEntries(rotationFields(payload).map(({ key }) => [key, built[key]])) } as SecretPayload;
}

export function mergePending(payload: SecretPayload, pending: SecretPayload): SecretPayload {
  return { ...payload, ...pending } as SecretPayload;
}

/** Why these new values can't be used yet, or null when they can. */
export function rotationProblem(payload: SecretPayload, draft: Draft): string | null {
  const before = buildPayload(payload.type, draftFrom(payload)) as unknown as Record<string, string>;
  const after = pendingPayload(payload, draft) as unknown as Record<string, string>;
  // An SSH key may have no passphrase, and its public key is optional.
  const required = rotationFields(payload).filter(({ key }) => payload.type !== "ssh" || key === "privateKey");
  const empty = required.find(({ key }) => !after[key]?.trim());
  if (empty) {
    return `Enter the new ${empty.label.toLowerCase()}.`;
  }
  const main = required[0];
  return main && after[main.key] === before[main.key] ? `This is the ${main.label.toLowerCase()} you already use. Enter a new one.` : null;
}

const PASSWORD_KEYS = "[Pp]assword|PASSWORD|[Pp]wd|PWD";

/** Puts a new password into a connection string. Returns null when the old one isn't in it. */
export function swapPassword(connection: string, before: string, after: string): string | null {
  if (!before) {
    return null;
  }
  const isUrl = /^[a-z][a-z0-9+.-]*:\/\//i.test(connection);
  const next = isUrl ? encodeURIComponent(after) : after;
  for (const old of new Set([encodeURIComponent(before), before])) {
    const text = old.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Either "user:password@host" or "password=…". A bare match could hit a user or host with the same text.
    const pattern = new RegExp(
      isUrl
        ? `(?<=://[^/?#]*?:)${text}(?=@)|(?<=[?&](?:${PASSWORD_KEYS})=)${text}(?=&|#|$)`
        : `(?<=(?:^|[;\\s])(?:${PASSWORD_KEYS})\\s*=\\s*["']?)${text}(?=["';\\s]|$)`,
    );
    if (pattern.test(connection)) {
      return connection.replace(pattern, () => next);
    }
  }
  return null;
}

/** Tokens you make up yourself. The others are issued by a service, so there is nothing to generate. */
export function canGenerate(payload: SecretPayload, field: FormField): boolean {
  return field.key === "password" || (payload.type === "token" && field.key === "token" && ["JWT signing secret", "Webhook secret"].includes(payload.purpose ?? ""));
}
