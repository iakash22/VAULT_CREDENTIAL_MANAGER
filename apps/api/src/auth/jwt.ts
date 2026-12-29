import { randomUUID } from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export interface AccessTokenClaims {
  id: string;
  username: string;
  sessionId: string;
}

export async function signAccessToken(
  user: AccessTokenClaims,
  secret: string,
  expiresInSec: number,
): Promise<string> {
  return new SignJWT({ username: user.username, sid: user.sessionId, jti: randomUUID() })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setIssuedAt()
    .setExpirationTime(`${expiresInSec}s`)
    .sign(new TextEncoder().encode(secret));
}

export async function verifyAccessToken(token: string, secret: string): Promise<AccessTokenClaims> {
  const { payload } = await jwtVerify(token, new TextEncoder().encode(secret), {
    algorithms: ["HS256"],
  });

  if (typeof payload.sub !== "string" || typeof payload.username !== "string" || typeof payload.sid !== "string") {
    throw new Error("Invalid token");
  }

  return { id: payload.sub, username: payload.username, sessionId: payload.sid };
}
