import { afterAll, describe, expect, it } from "vitest";
import { buildApp } from "./app.js";

const app = await buildApp({ NODE_ENV: "test", DATABASE_URL: undefined });

afterAll(async () => {
  await app.close();
});

describe("API v1 health", () => {
  it("returns liveness", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/health" });
    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body.status).toBe("ok");
    expect(body.phase).toBe(10);
    expect(body.service).toBe("vault-api");
  });

  it("skips the database check when DATABASE_URL is unset", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/ready" });
    expect(response.statusCode).toBe(200);
    expect(response.json().checks.database).toBe("skipped");
  });

  it("returns a generic 404 payload", async () => {
    const response = await app.inject({ method: "GET", url: "/api/v1/missing" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Not found" });
  });

  it("keeps internal error details out of the reply", async () => {
    const broken = await buildApp({ NODE_ENV: "test", DATABASE_URL: undefined });
    const fail = () => Promise.reject(new Error("connect failed for db.internal:5432"));
    Object.assign(broken, { db: { user: { findUnique: fail, findFirst: fail } } });
    const response = await broken.inject({ method: "GET", url: "/api/v1/auth/kdf-params?username=someone" });
    await broken.close();
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: "Internal server error" });
  });
});
