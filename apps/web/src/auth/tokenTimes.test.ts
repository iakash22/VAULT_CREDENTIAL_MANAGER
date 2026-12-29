import { describe, expect, it } from "vitest";
import { tokenTimes } from "./tokenTimes";

const response = (expiresIn: number, sessionExpiresIn: number) => ({ token: "t", expiresIn, sessionExpiresIn, user: { id: "1", username: "ada" } });

describe("tokenTimes", () => {
  it("refreshes a normal token two minutes early", () => {
    expect(tokenTimes(response(900, 43_200), 0)).toEqual({ token: "t", expiresAt: 900_000, refreshAt: 780_000 });
  });

  it("keeps refreshing short tokens, halfway through", () => {
    expect(tokenTimes(response(60, 43_200), 0).refreshAt).toBe(30_000);
  });

  it("stops once the token lasts until the session ends", () => {
    expect(tokenTimes(response(45, 45), 0).refreshAt).toBeNull();
  });
});
