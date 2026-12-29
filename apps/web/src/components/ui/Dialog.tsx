import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]):not([tabindex="-1"]),textarea:not([disabled]),[tabindex="0"]';

/** Open dialogs, newest last. Only the top one reacts to Escape. */
const openDialogs: symbol[] = [];

interface DialogProps {
  labelledBy?: string;
  label?: string;
  describedBy?: string;
  role?: "dialog" | "alertdialog";
  onClose: () => void;
  /** "top" keeps a growing list anchored, as in the command palette. */
  align?: "center" | "top";
  className?: string;
  children: ReactNode;
}

export function Dialog({ labelledBy, label, describedBy, role = "dialog", onClose, align = "center", className = "sm:max-w-lg", children }: DialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const key = Symbol("dialog");
    openDialogs.push(key);
    const previous = document.activeElement as HTMLElement | null;
    const panel = panelRef.current;
    (panel?.querySelector<HTMLElement>("[data-autofocus]") ?? panel?.querySelector<HTMLElement>(FOCUSABLE))?.focus();
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented && openDialogs[openDialogs.length - 1] === key) {
        event.preventDefault();
        closeRef.current();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      openDialogs.splice(openDialogs.indexOf(key), 1);
      document.removeEventListener("keydown", onKeyDown);
      previous?.focus?.();
    };
  }, []);

  function trapTab(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Tab" || !panelRef.current) {
      return;
    }
    const items = Array.from(panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) => item.offsetParent !== null);
    const first = items[0];
    const last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === panelRef.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return createPortal(
    <div
      className={`fade fixed inset-0 z-50 flex justify-center scrim backdrop-blur-[3px] ${
        align === "top" ? "items-start px-3 pt-[10dvh]" : "items-end sm:items-center sm:p-6"
      }`}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={panelRef}
        // Clicking an empty part of the dialog keeps the keyboard inside it.
        tabIndex={-1}
        role={role}
        aria-modal="true"
        aria-label={label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onKeyDown={trapTab}
        className={`glass glass-float flex w-full flex-col overflow-hidden outline-none ${
          align === "top" ? "pop max-h-[70dvh] rounded-panel" : "sheet max-h-[92dvh] rounded-t-panel sm:rounded-panel"
        } ${className}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
