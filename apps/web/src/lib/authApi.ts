import {
  API_PATHS,
  type AuthSessionResponse,
  type AuthUser,
  type ChangePasswordRequest,
  type KdfParamsResponse,
  type RegisterRequest,
} from "@vault/types";
import { request } from "./api";

export function fetchKdfParams(username: string): Promise<KdfParamsResponse> {
  const query = new URLSearchParams({ username });
  return request<KdfParamsResponse>(`${API_PATHS.authKdfParams}?${query.toString()}`);
}

export function registerAccount(body: RegisterRequest): Promise<AuthSessionResponse> {
  return request<AuthSessionResponse>(API_PATHS.authRegister, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function loginAccount(username: string, authVerifier: string): Promise<AuthSessionResponse> {
  return request<AuthSessionResponse>(API_PATHS.authLogin, {
    method: "POST",
    body: JSON.stringify({ username, authVerifier }),
  });
}

export function changePassword(token: string, body: ChangePasswordRequest): Promise<AuthSessionResponse> {
  return request<AuthSessionResponse>(API_PATHS.authPassword, { method: "POST", token, body: JSON.stringify(body) });
}

export function fetchMe(token: string): Promise<AuthUser> {
  return request<AuthUser>(API_PATHS.authMe, { token });
}

export function refreshSession(token: string): Promise<AuthSessionResponse> {
  return request<AuthSessionResponse>(API_PATHS.authRefresh, {
    method: "POST",
    token,
  });
}

/** Cancels this session on the server. keepalive lets it finish if the tab is closing. */
export function endSession(token: string): Promise<void> {
  return request<void>(API_PATHS.authLogout, { method: "POST", token, keepalive: true });
}

/** Cancels every session of this account, on every device. */
export function endAllSessions(token: string): Promise<void> {
  return request<void>(API_PATHS.authLogoutAll, { method: "POST", token });
}
