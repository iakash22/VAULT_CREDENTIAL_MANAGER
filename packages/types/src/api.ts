export const API_VERSION = "v1" as const;

export const API_PATHS = {
  health: `/api/${API_VERSION}/health`,
  ready: `/api/${API_VERSION}/ready`,
  authRegister: `/api/${API_VERSION}/auth/register`,
  authLogin: `/api/${API_VERSION}/auth/login`,
  authKdfParams: `/api/${API_VERSION}/auth/kdf-params`,
  authMe: `/api/${API_VERSION}/auth/me`,
  authRefresh: `/api/${API_VERSION}/auth/refresh`,
  authLogout: `/api/${API_VERSION}/auth/logout`,
  authPassword: `/api/${API_VERSION}/auth/password`,
  authLogoutAll: `/api/${API_VERSION}/auth/logout-all`,
  vaultKey: `/api/${API_VERSION}/vault/key`,
  vaultKeyChange: `/api/${API_VERSION}/vault/key-change`,
  vaultKeyChangeItems: (changeId: string) => `/api/${API_VERSION}/vault/key-change/${changeId}`,
  workspaces: `/api/${API_VERSION}/workspaces`,
  workspaceTree: (workspaceId: string) => `/api/${API_VERSION}/workspaces/${workspaceId}/tree`,
  workspaceCollections: (workspaceId: string) =>
    `/api/${API_VERSION}/workspaces/${workspaceId}/collections`,
  workspaceCollection: (workspaceId: string, collectionId: string) =>
    `/api/${API_VERSION}/workspaces/${workspaceId}/collections/${collectionId}`,
  workspaceSecrets: (workspaceId: string) => `/api/${API_VERSION}/workspaces/${workspaceId}/secrets`,
  workspaceSecretSearch: (workspaceId: string) =>
    `/api/${API_VERSION}/workspaces/${workspaceId}/secrets/search`,
  secret: (secretId: string) => `/api/${API_VERSION}/secrets/${secretId}`,
  secretRotation: (secretId: string) => `/api/${API_VERSION}/secrets/${secretId}/rotation`,
  secretVersions: (secretId: string) => `/api/${API_VERSION}/secrets/${secretId}/versions`,
  secretVersion: (secretId: string, versionId: string) => `/api/${API_VERSION}/secrets/${secretId}/versions/${versionId}`,
} as const;

export interface HealthResponse {
  status: "ok";
  service: "vault-api";
  version: string;
  phase: number;
  timestamp: string;
}

export interface ReadyResponse {
  status: "ready" | "not_ready";
  checks: {
    database: "ok" | "skipped" | "error";
  };
  timestamp: string;
}

export interface ApiErrorResponse {
  error: string;
}
