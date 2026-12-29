import { API_PATHS, type KeyChangePage, type PutVaultKeyRequest, type SendCopiesRequest, type VaultKeyResponse } from "@vault/types";
import { request } from "./api";

export function fetchVaultKey(token: string): Promise<VaultKeyResponse> {
  return request<VaultKeyResponse>(API_PATHS.vaultKey, { token });
}

export function startKeyChange(token: string, currentVerifier: string): Promise<KeyChangePage> {
  return request<KeyChangePage>(API_PATHS.vaultKeyChange, { method: "POST", token, body: JSON.stringify({ currentVerifier }) });
}

/** Answers with what still needs a copy. Send none to just ask. */
export function sendCopies(token: string, changeId: string, body: SendCopiesRequest): Promise<KeyChangePage> {
  return request<KeyChangePage>(API_PATHS.vaultKeyChangeItems(changeId), { method: "PUT", token, body: JSON.stringify(body) });
}

export function cancelKeyChange(token: string, changeId: string): Promise<void> {
  // keepalive, so that it still goes out while the tab is closing.
  return request<void>(API_PATHS.vaultKeyChangeItems(changeId), { method: "DELETE", token, keepalive: true });
}

export function storeVaultKey(token: string, wrappedKey: PutVaultKeyRequest["wrappedKey"]): Promise<VaultKeyResponse> {
  return request<VaultKeyResponse>(API_PATHS.vaultKey, {
    method: "PUT",
    token,
    body: JSON.stringify({ wrappedKey } satisfies PutVaultKeyRequest),
  });
}
