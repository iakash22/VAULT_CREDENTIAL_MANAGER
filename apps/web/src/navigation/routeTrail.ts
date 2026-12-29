import type { Route } from "./types";

const START: Route = { page: "home" };

/**
 * The pages visited since unlocking. Browser history only holds a position in this list,
 * never a secret's name or id. It is kept outside the vault's own components, so reading
 * the public pages and coming back doesn't lose it.
 */
export function createRouteTrail() {
  let stack: Array<Route | undefined> = [];
  let position = 0;

  function visit(next: number): Route {
    position = next;
    // Unknown after a reload or a lock, so start again from Overview.
    const route = stack[next] ?? START;
    stack[next] = route;
    return route;
  }

  return {
    /** Opens the vault on the current history entry. Safe to call twice. */
    enter(history: Pick<History, "state" | "replaceState">): Route {
      const saved = savedPosition(history.state);
      if (saved !== undefined) {
        return visit(saved);
      }
      const next = stack.length > 0 ? position + 1 : 0;
      stack = stack.slice(0, next);
      history.replaceState({ ...(history.state as object | null), position: next }, "");
      return visit(next);
    },
    push(route: Route, history: Pick<History, "pushState">) {
      position += 1;
      stack = [...stack.slice(0, position), route];
      history.pushState({ position }, "");
    },
    replace(route: Route) {
      stack[position] = route;
    },
    /** Follows Back or Forward. Null when the entry isn't a page in the vault. */
    follow(state: unknown): Route | null {
      const saved = savedPosition(state);
      return saved === undefined ? null : visit(saved);
    },
    clear() {
      stack = [];
      position = 0;
    },
  };
}

export type RouteTrail = ReturnType<typeof createRouteTrail>;

function savedPosition(state: unknown): number | undefined {
  const position = (state as { position?: unknown } | null)?.position;
  return typeof position === "number" ? position : undefined;
}
