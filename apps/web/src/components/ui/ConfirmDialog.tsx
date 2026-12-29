import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { Dialog } from "./Dialog";

export interface ConfirmRequest {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
}

type ConfirmFn = (request: ConfirmRequest) => Promise<boolean>;

const ConfirmContext = createContext<ConfirmFn | null>(null);

export function useConfirm(): ConfirmFn {
  const confirm = useContext(ConfirmContext);
  if (!confirm) {
    throw new Error("useConfirm must be used within ConfirmProvider");
  }
  return confirm;
}

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmRequest & { resolve: (value: boolean) => void }) | null>(null);

  const confirm = useCallback<ConfirmFn>((request) => new Promise((resolve) => setPending({ ...request, resolve })), []);

  function settle(value: boolean) {
    pending?.resolve(value);
    setPending(null);
  }

  return (
    <ConfirmContext.Provider value={confirm}>
      {children}
      {pending ? (
        <Dialog role="alertdialog" labelledBy="confirm-title" describedBy="confirm-message" onClose={() => settle(false)} className="p-6 sm:max-w-md">
          <h2 id="confirm-title" className="text-xl font-semibold tracking-tight">{pending.title}</h2>
          <p id="confirm-message" className="mt-2 text-[15px] leading-6 text-mute">{pending.message}</p>
          <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" data-autofocus onClick={() => settle(false)} className="btn btn-glass">
              {pending.cancelLabel ?? "Cancel"}
            </button>
            <button type="button" onClick={() => settle(true)} className={`btn ${pending.tone === "danger" ? "btn-danger" : "btn-primary"}`}>
              {pending.confirmLabel ?? "Confirm"}
            </button>
          </div>
        </Dialog>
      ) : null}
    </ConfirmContext.Provider>
  );
}
