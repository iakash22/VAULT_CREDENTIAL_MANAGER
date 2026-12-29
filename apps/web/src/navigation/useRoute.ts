import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "./types";

const START: Route = { page: "home" };

/**
 * In-memory routes wired to the browser's Back and Forward buttons.
 * Browser history only holds a position, never a secret's name or id.
 */
export function useRoute() {
  const [route, setRoute] = useState<Route>(START);
  const stack = useRef<Route[]>([START]);
  const position = useRef(0);

  useEffect(() => {
    window.history.replaceState({ position: 0 }, "");
    const onPopState = (event: PopStateEvent) => {
      const next = (event.state as { position?: number } | null)?.position;
      const target = next === undefined ? undefined : stack.current[next];
      if (next !== undefined && target) {
        position.current = next;
        setRoute(target);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const navigate = useCallback((next: Route, options: { replace?: boolean } = {}) => {
    if (options.replace) {
      stack.current[position.current] = next;
    } else {
      position.current += 1;
      stack.current = [...stack.current.slice(0, position.current), next];
      window.history.pushState({ position: position.current }, "");
    }
    setRoute(next);
  }, []);

  return { route, navigate };
}
