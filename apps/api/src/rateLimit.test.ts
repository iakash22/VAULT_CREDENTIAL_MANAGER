import { describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

const payload = { username: "someone", authVerifier: Buffer.alloc(32).toString("base64") };

async function statuses(hops: number, forwardedFor: (attempt: number) => string): Promise<number[]> {
  const app = await buildApp({ NODE_ENV: "test", DATABASE_URL: undefined, TRUST_PROXY_HOPS: hops });
  const codes: number[] = [];
  for (let attempt = 0; attempt < 12; attempt++) {
    const response = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload, headers: { "x-forwarded-for": forwardedFor(attempt) } });
    codes.push(response.statusCode);
  }
  await app.close();
  return codes;
}

// 503 means the attempt got through to the handler, which has no database here.
describe("sign-in limit", () => {
  it("ignores a faked address when there is no proxy", async () => {
    expect((await statuses(0, (n) => `10.0.0.${n}`)).slice(10)).toEqual([429, 429]);
  });

  it("ignores faked addresses in front of the one our proxy saw", async () => {
    expect((await statuses(1, (n) => `10.0.0.${n}, 203.0.113.9`)).slice(10)).toEqual([429, 429]);
  });

  it("still counts real visitors separately behind the proxy", async () => {
    expect((await statuses(1, (n) => `203.0.113.${n}`)).includes(429)).toBe(false);
  });
});
