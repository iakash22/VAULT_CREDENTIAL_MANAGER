import type { EntityId } from "./domain.js";
import type { EncryptedPayload } from "./crypto.js";

export const SECRET_TYPES = ["password", "ssh", "database", "token", "env", "cloud", "document"] as const;
export type SecretType = (typeof SECRET_TYPES)[number];

/** Plaintext fields encrypted inside the blob — never sent unencrypted. */
export interface PasswordSecretData {
  username?: string;
  password?: string;
  uri?: string;
  recoveryCodes?: string;
  totp?: string;
  notes?: string;
}

export interface SshSecretData {
  privateKey?: string;
  publicKey?: string;
  host?: string;
  port?: string;
  username?: string;
  servers?: string;
  expiresOn?: string;
  passphrase?: string;
  notes?: string;
}

export interface TokenSecretData {
  token?: string;
  issuer?: string;
  purpose?: string;
  notes?: string;
}

export interface EnvSecretData {
  entries?: Array<{ key: string; value: string }>;
  notes?: string;
}

export interface DatabaseSecretData {
  engine?: string;
  host?: string;
  port?: string;
  database?: string;
  username?: string;
  password?: string;
  connectionString?: string;
  environment?: string;
  caCertificate?: string;
  notes?: string;
}

export interface CloudSecretData {
  provider?: string;
  account?: string;
  secret?: string;
  region?: string;
  notes?: string;
}

export interface DocumentSecretData {
  kind?: string;
  filename?: string;
  body?: string;
  notes?: string;
}

export type SecretPayload =
  | ({ type: "password" } & PasswordSecretData)
  | ({ type: "ssh" } & SshSecretData)
  | ({ type: "token" } & TokenSecretData)
  | ({ type: "env" } & EnvSecretData)
  | ({ type: "database" } & DatabaseSecretData)
  | ({ type: "cloud" } & CloudSecretData)
  | ({ type: "document" } & DocumentSecretData);

export interface CreateSecretRequest {
  title: string;
  tags?: string[];
  secretType: SecretType;
  collectionId?: string | null;
  encryptedPayload: EncryptedPayload;
}

export interface SecretSummary {
  id: EntityId;
  workspaceId: EntityId;
  collectionId: EntityId | null;
  title: string;
  secretType: SecretType;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  /** When the password, key or token itself last changed. Editing a note leaves it alone. */
  rotatedAt: string;
  /** True while a new value is saved but not in use yet. */
  rotating: boolean;
}

export interface SecretDetail extends SecretSummary {
  encryptedPayload: EncryptedPayload;
  /** Goes up with every change. Sent back when saving, so two devices can't overwrite each other. */
  revision: number;
  /** The new values of an unfinished rotation. */
  pending: EncryptedPayload | null;
}

/** Older contents kept for each secret. Saving another removes the oldest. */
export const KEPT_VERSIONS = 25;

export interface UpdateSecretRequest {
  revision: number;
  title: string;
  tags: string[];
  collectionId: string | null;
  /** Left out when the contents didn't change, so no version is kept. */
  encryptedPayload?: EncryptedPayload;
  /** The password, key or token itself changed. Only the browser can tell. */
  rotated?: boolean;
  /** Also drops the pending values, because they are now the current ones. */
  finishRotation?: boolean;
}

export interface StartRotationRequest {
  revision: number;
  encryptedPayload: EncryptedPayload;
}

export interface SecretVersion {
  id: EntityId;
  replacedAt: string;
}

export interface SecretVersionsResponse {
  versions: SecretVersion[];
}

export interface SecretVersionDetail extends SecretVersion {
  encryptedPayload: EncryptedPayload;
}

export interface SecretsListResponse {
  secrets: SecretSummary[];
}

export interface SearchSecretsQuery {
  q?: string;
  type?: SecretType;
  tag?: string;
}

export interface SearchSecretsResponse {
  secrets: SecretSummary[];
  query: SearchSecretsQuery;
}

export const SECRET_TYPE_LABELS: Record<SecretType, string> = {
  password: "Login",
  ssh: "SSH key",
  database: "Database",
  token: "Token",
  env: "Environment",
  cloud: "Cloud",
  document: "Document",
};
