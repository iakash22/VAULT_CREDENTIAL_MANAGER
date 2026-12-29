import {
  API_PATHS,
  type CreateSecretRequest,
  type SearchSecretsQuery,
  type SearchSecretsResponse,
  type SecretDetail,
  type SecretSummary,
  type SecretsListResponse,
  type SecretVersionDetail,
  type StartRotationRequest,
  type SecretVersionsResponse,
  type UpdateSecretRequest,
} from "@vault/types";
import { request } from "./api";

export function listSecrets(token: string, workspaceId: string): Promise<SecretsListResponse> {
  return request<SecretsListResponse>(API_PATHS.workspaceSecrets(workspaceId), { token });
}

export function searchSecrets(
  token: string,
  workspaceId: string,
  query: SearchSecretsQuery,
): Promise<SearchSecretsResponse> {
  const params = new URLSearchParams();
  if (query.q) {
    params.set("q", query.q);
  }
  if (query.type) {
    params.set("type", query.type);
  }
  if (query.tag) {
    params.set("tag", query.tag);
  }
  const qs = params.toString();
  const path = qs
    ? `${API_PATHS.workspaceSecretSearch(workspaceId)}?${qs}`
    : API_PATHS.workspaceSecretSearch(workspaceId);
  return request<SearchSecretsResponse>(path, { token });
}

export function createSecret(
  token: string,
  workspaceId: string,
  body: CreateSecretRequest,
): Promise<SecretSummary> {
  return request<SecretSummary>(API_PATHS.workspaceSecrets(workspaceId), {
    method: "POST",
    token,
    body: JSON.stringify(body),
  });
}

export function getSecret(token: string, secretId: string): Promise<SecretDetail> {
  return request<SecretDetail>(API_PATHS.secret(secretId), { token });
}

export function updateSecret(token: string, secretId: string, body: UpdateSecretRequest): Promise<SecretDetail> {
  return request<SecretDetail>(API_PATHS.secret(secretId), { method: "PUT", token, body: JSON.stringify(body) });
}

export function startRotation(token: string, secretId: string, body: StartRotationRequest): Promise<SecretDetail> {
  return request<SecretDetail>(API_PATHS.secretRotation(secretId), { method: "PUT", token, body: JSON.stringify(body) });
}

export function cancelRotation(token: string, secretId: string, revision: number): Promise<SecretDetail> {
  return request<SecretDetail>(`${API_PATHS.secretRotation(secretId)}?revision=${revision}`, { method: "DELETE", token });
}

export function listVersions(token: string, secretId: string): Promise<SecretVersionsResponse> {
  return request<SecretVersionsResponse>(API_PATHS.secretVersions(secretId), { token });
}

export function getVersion(token: string, secretId: string, versionId: string): Promise<SecretVersionDetail> {
  return request<SecretVersionDetail>(API_PATHS.secretVersion(secretId, versionId), { token });
}

export function restoreVersion(token: string, secretId: string, versionId: string, revision: number): Promise<SecretDetail> {
  return request<SecretDetail>(API_PATHS.secretVersion(secretId, versionId), { method: "POST", token, body: JSON.stringify({ revision }) });
}

export function deleteVersion(token: string, secretId: string, versionId: string): Promise<void> {
  return request<void>(API_PATHS.secretVersion(secretId, versionId), { method: "DELETE", token });
}

export function deleteSecret(token: string, secretId: string): Promise<void> {
  return request<void>(API_PATHS.secret(secretId), { method: "DELETE", token });
}
