import { createContext, useContext } from "react";
import type { Route } from "./types";

export interface AppActions {
  route: Route;
  /** Opens a route. With `replace`, Back skips over the current one. */
  navigate: (route: Route, options?: { replace?: boolean }) => void;
  openSearch: () => void;
  openAddSecret: (folderId?: string) => void;
  openEditSecret: (secretId: string) => void;
  openRotateSecret: (secretId: string) => void;
  openNewWorkspace: () => void;
  openChangePassword: () => void;
  lock: () => void;
}

export const AppContext = createContext<AppActions | null>(null);

export function useApp(): AppActions {
  const app = useContext(AppContext);
  if (!app) {
    throw new Error("useApp must be used within AppContext");
  }
  return app;
}
