/** Versioned ciphertext envelope — opaque to the server. Defined in @vault/crypto. */
export interface EncryptedPayload {
  v: 1;
  alg: "AES-256-GCM";
  iv: string;
  ct: string;
  aad?: string;
}

export interface VaultKeyResponse {
  wrappedKey: EncryptedPayload;
}

export interface PutVaultKeyRequest {
  wrappedKey: EncryptedPayload;
}

/** One thing encrypted with the vault key: a secret, its unfinished rotation, or an older version. */
export interface KeyChangeCopy {
  kind: "secret" | "pending" | "version";
  id: string;
  revision: number;
  encryptedPayload: EncryptedPayload;
}

export interface KeyChangeItem extends KeyChangeCopy {
  /** Which secret it belongs to, so a damaged one can be named. */
  title: string;
}

export interface SendCopiesRequest {
  copies: KeyChangeCopy[];
  /** More copies from the same page are coming, so the next page isn't needed yet. */
  more?: boolean;
}

/** What still has to be encrypted with the new key. */
export interface KeyChangePage {
  id: string;
  total: number;
  remaining: number;
  items: KeyChangeItem[];
}
