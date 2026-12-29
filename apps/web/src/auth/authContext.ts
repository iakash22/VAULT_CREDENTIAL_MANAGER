import { createContext } from "react";
import type { AuthUser } from "@vault/types";
import type { TokenTimes } from "./tokenTimes";

export interface Session extends TokenTimes {
  user: AuthUser;
  /** Master-derived key used only to wrap/unwrap the vault key. RAM only. */
  encryptionKey: Uint8Array;
  /** Random vault key used to encrypt secrets. RAM only. */
  vaultKey: Uint8Array;
}

export interface AuthContextValue {
  session: Session | null;
  setSession: (session: Session) => void;
  lock: () => void;
  /** Holds off the idle lock while something long is running. Call the result when it is done. */
  keepOpen: () => () => void;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
