import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { SESSION_ENDED } from "../lib/api";
import { endSession, refreshSession } from "../lib/authApi";
import { clearCopiedSecret } from "../lib/clipboard";
import { IDLE_LOCK_MINUTES } from "../lib/securityConfig";
import { AuthContext, type Session } from "./authContext";
import { tokenTimes } from "./tokenTimes";

const IDLE_LOCK_MS = IDLE_LOCK_MINUTES * 60_000;
const REFRESH_RETRY_MS = 10_000;
const ACTIVITY_EVENTS = ["mousemove", "mousedown", "keydown", "touchstart", "scroll"] as const;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSessionState] = useState<Session | null>(null);
  const lastActivityRef = useRef(Date.now());
  const tokenRef = useRef<string | null>(null);
  const keepOpenRef = useRef(0);

  const lock = useCallback(() => {
    if (tokenRef.current) {
      // Best effort: if the server can't be reached, the token still runs out by itself.
      endSession(tokenRef.current).catch(() => undefined);
      tokenRef.current = null;
    }
    clearCopiedSecret();
    setSessionState(null);
  }, []);

  const keepOpen = useCallback(() => {
    keepOpenRef.current += 1;
    return () => {
      keepOpenRef.current -= 1;
      // The idle time counts from here.
      lastActivityRef.current = Date.now();
    };
  }, []);

  const setSession = useCallback((next: Session) => {
    lastActivityRef.current = Date.now();
    tokenRef.current = next.token;
    setSessionState(next);
  }, []);

  // The session was cancelled, here or from another device
  useEffect(() => {
    const onEnded = (event: Event) => {
      if (tokenRef.current && (event as CustomEvent<string>).detail === tokenRef.current) {
        tokenRef.current = null;
        lock();
      }
    };
    window.addEventListener(SESSION_ENDED, onEnded);
    return () => window.removeEventListener(SESSION_ENDED, onEnded);
  }, [lock]);

  // JWT expiry lock
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    const waitMs = Math.max(session.expiresAt - Date.now(), 0);
    const timer = window.setTimeout(lock, waitMs);
    return () => window.clearTimeout(timer);
  }, [lock, session]);

  // Silent JWT refresh before expiry
  useEffect(() => {
    if (!session || session.refreshAt === null) {
      return undefined;
    }

    let timer = 0;
    let stopped = false;
    const refresh = async () => {
      try {
        const next = tokenTimes(await refreshSession(session.token));
        // Skipped if the vault was locked while the refresh was on its way.
        if (tokenRef.current === session.token) {
          tokenRef.current = next.token;
          setSessionState((current) => (current ? { ...current, ...next } : null));
        }
      } catch {
        // A rejected session locks through SESSION_ENDED. For anything else, such as a dropped
        // connection, keep trying until the token runs out.
        if (!stopped) {
          timer = window.setTimeout(() => void refresh(), REFRESH_RETRY_MS);
        }
      }
    };

    timer = window.setTimeout(() => void refresh(), Math.max(session.refreshAt - Date.now(), 0));
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [session]);

  // Idle auto-lock
  useEffect(() => {
    if (!session) {
      return undefined;
    }

    const bump = () => {
      lastActivityRef.current = Date.now();
    };

    for (const event of ACTIVITY_EVENTS) {
      window.addEventListener(event, bump, { passive: true });
    }

    const interval = window.setInterval(() => {
      if (keepOpenRef.current === 0 && Date.now() - lastActivityRef.current >= IDLE_LOCK_MS) {
        lock();
      }
    }, 10_000);

    return () => {
      for (const event of ACTIVITY_EVENTS) {
        window.removeEventListener(event, bump);
      }
      window.clearInterval(interval);
    };
  }, [lock, session]);

  // Lock when tab stays hidden too long (same idle threshold)
  useEffect(() => {
    if (!session) {
      return undefined;
    }
    const onVisibility = () => {
      if (document.hidden && keepOpenRef.current === 0 && Date.now() - lastActivityRef.current >= IDLE_LOCK_MS) {
        lock();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [lock, session]);

  const value = useMemo(
    () => ({ session, setSession, lock, keepOpen }),
    [keepOpen, lock, session, setSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
