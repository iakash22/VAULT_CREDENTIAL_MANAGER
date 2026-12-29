import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "./Icon";

export type ToastVariant = "error" | "success" | "info";

interface ToastOptions {
  /** A toast with the same key replaces the earlier one. */
  key?: string;
  durationMs?: number;
  countdown?: boolean;
  action?: { label: string; run: () => void };
}

interface ToastItem extends ToastOptions {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (message: string, variant?: ToastVariant, options?: ToastOptions) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);
let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const pushToast = useCallback((message: string, variant: ToastVariant = "error", options: ToastOptions = {}) => {
    const item = { ...options, id: nextId++, message, variant };
    setToasts((current) => [...current.filter((toast) => !options.key || toast.key !== options.key).slice(-2), item]);
  }, []);

  const value = useMemo(() => ({ pushToast }), [pushToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-28 z-40 flex flex-col items-center gap-2 md:bottom-6">
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={() => setToasts((current) => current.filter((item) => item.id !== toast.id))} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({ toast, onDismiss }: { toast: ToastItem; onDismiss: () => void }) {
  const duration = toast.durationMs ?? 5000;
  const dismissRef = useRef(onDismiss);
  dismissRef.current = onDismiss;

  useEffect(() => {
    const timer = window.setTimeout(() => dismissRef.current(), duration);
    return () => window.clearTimeout(timer);
  }, [duration]);

  return (
    <div
      role={toast.variant === "error" ? "alert" : "status"}
      className="glass glass-float pop pointer-events-auto flex min-h-12 max-w-md items-center gap-3 overflow-hidden rounded-3xl py-1.5 pl-4 pr-1.5 text-sm"
    >
      <Icon
        name={toast.variant === "success" ? "check" : toast.variant === "error" ? "close" : "clock"}
        className={`h-4 w-4 ${toast.variant === "error" ? "text-coral-300" : "text-accent-300"}`}
      />
      <span className="py-1.5 leading-5">{toast.message}</span>
      {toast.action ? (
        <button
          type="button"
          onClick={() => {
            toast.action?.run();
            onDismiss();
          }}
          className="btn btn-glass btn-sm"
        >
          {toast.action.label}
        </button>
      ) : null}
      <button type="button" aria-label="Dismiss" onClick={onDismiss} className="icon-btn !h-9 !w-9">
        <Icon name="close" className="h-4 w-4" />
      </button>
      {toast.countdown ? (
        <span
          aria-hidden="true"
          className="countdown absolute inset-x-0 bottom-0 h-0.5 origin-left bg-accent-400"
          style={{ animation: `drain ${duration}ms linear both` }}
        />
      ) : null}
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
