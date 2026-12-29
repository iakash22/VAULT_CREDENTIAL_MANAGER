import { API_PATHS, type ApiErrorResponse, type HealthResponse, type ReadyResponse } from "@vault/types";
import { env } from "./env";

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function readErrorMessage(payload: unknown, status: number): string {
  if (typeof payload !== "object" || payload === null) {
    return `Request failed (${status})`;
  }

  const record = payload as Record<string, unknown>;
  if (typeof record.message === "string" && record.message.trim().length > 0) {
    return record.message;
  }
  if (typeof record.error === "string" && record.error.trim().length > 0) {
    return record.error;
  }

  return `Request failed (${status})`;
}

/** Fired with the rejected token when the server no longer accepts a session. */
export const SESSION_ENDED = "vault:session-ended";

export async function request<T>(
  path: string,
  init: RequestInit & { token?: string } = {},
): Promise<T> {
  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) {
    headers.set("Content-Type", "application/json");
  }
  if (init.token) {
    headers.set("Authorization", `Bearer ${init.token}`);
  }

  const response = await fetch(`${env.VITE_API_BASE_URL}${path}`, { ...init, headers });

  if (response.status === 204) {
    return undefined as T;
  }

  const payload = (await response.json().catch(() => ({ error: "Request failed" }))) as
    | T
    | ApiErrorResponse;

  if (!response.ok) {
    if (response.status === 401 && init.token) {
      window.dispatchEvent(new CustomEvent(SESSION_ENDED, { detail: init.token }));
    }
    throw new ApiError(response.status, readErrorMessage(payload, response.status));
  }

  return payload as T;
}

export function fetchHealth(): Promise<HealthResponse> {
  return request<HealthResponse>(API_PATHS.health);
}

export function fetchReady(): Promise<ReadyResponse> {
  return request<ReadyResponse>(API_PATHS.ready);
}
