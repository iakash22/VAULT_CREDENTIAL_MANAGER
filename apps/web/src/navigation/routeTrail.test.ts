import { beforeEach, describe, expect, it } from "vitest";
import { createRouteTrail, type RouteTrail } from "./routeTrail";

/** Enough of the browser's history to press Back and open other pages. */
class FakeHistory {
  entries: unknown[] = [null];
  index = 0;
  get state() {
    return this.entries[this.index];
  }
  pushState(state: unknown) {
    this.entries = [...this.entries.slice(0, this.index + 1), state];
    this.index += 1;
  }
  replaceState(state: unknown) {
    this.entries[this.index] = state;
  }
  back() {
    this.index -= 1;
    return this.state;
  }
}

describe("the Back button", () => {
  let history: FakeHistory;
  let trail: RouteTrail;

  beforeEach(() => {
    history = new FakeHistory();
    trail = createRouteTrail();
    trail.enter(history);
    trail.push({ page: "secrets" }, history);
    trail.push({ page: "folders" }, history);
  });

  it("goes through the vault's pages", () => {
    expect(trail.follow(history.back())).toEqual({ page: "secrets" });
    expect(trail.follow(history.back())).toEqual({ page: "home" });
  });

  it("still works after reading a public page", () => {
    history.pushState(null);
    expect(trail.follow(history.state)).toBeNull();
    history.back();
    expect(trail.enter(history)).toEqual({ page: "folders" });
    expect(trail.follow(history.back())).toEqual({ page: "secrets" });
  });

  it("still works after following a link back into the vault", () => {
    history.pushState(null);
    history.pushState(null);
    expect(trail.enter(history)).toEqual({ page: "home" });
    expect(trail.enter(history)).toEqual({ page: "home" });
    history.back();
    history.back();
    expect(trail.enter(history)).toEqual({ page: "folders" });
  });

  it("opens Overview for pages from before a lock", () => {
    trail.clear();
    expect(trail.enter(history)).toEqual({ page: "home" });
    expect(trail.follow(history.back())).toEqual({ page: "home" });
  });

  it("puts no page details in the browser's history", () => {
    trail.push({ page: "secrets", secretId: "secret-id" }, history);
    expect(JSON.stringify(history.entries)).not.toMatch(/secret/);
  });
});
