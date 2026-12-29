import { useCallback, useEffect, useState } from "react";
import type { RouteTrail } from "./routeTrail";
import type { Route } from "./types";

/** In-memory routes wired to the browser's Back and Forward buttons. */
export function useRoute(trail: RouteTrail) {
  const [route, setRoute] = useState<Route>(() => trail.enter(window.history));

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      const target = trail.follow(event.state);
      if (target) {
        setRoute(target);
      }
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, [trail]);

  const navigate = useCallback(
    (next: Route, options: { replace?: boolean } = {}) => {
      if (options.replace) {
        trail.replace(next);
      } else {
        trail.push(next, window.history);
      }
      setRoute(next);
    },
    [trail],
  );

  return { route, navigate };
}
