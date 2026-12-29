import type { AuthSessionResponse } from "@vault/types";
import { JWT_REFRESH_BEFORE_SEC } from "../lib/securityConfig";

export interface TokenTimes {
  token: string;
  expiresAt: number;
  /** When to ask for the next token. Null once this one lasts until the session ends. */
  refreshAt: number | null;
}

export function tokenTimes({ token, expiresIn, sessionExpiresIn }: AuthSessionResponse, now = Date.now()): TokenTimes {
  // Tokens shorter than the usual lead time are refreshed halfway through instead.
  const lead = Math.min(JWT_REFRESH_BEFORE_SEC, expiresIn / 2);
  return {
    token,
    expiresAt: now + expiresIn * 1000,
    refreshAt: expiresIn < sessionExpiresIn ? now + (expiresIn - lead) * 1000 : null,
  };
}
