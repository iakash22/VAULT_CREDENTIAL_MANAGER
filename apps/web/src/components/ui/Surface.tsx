import type { PointerEvent, ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

/** Glass panel whose highlight follows the pointer. */
export function Surface({ children, className = "", label }: { children: ReactNode; className?: string; label?: string }) {
  return (
    <section aria-label={label} onPointerMove={trackPointer} className={`glass spotlight rounded-panel ${className}`}>
      {children}
    </section>
  );
}

function trackPointer(event: PointerEvent<HTMLElement>) {
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty("--mx", `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty("--my", `${event.clientY - rect.top}px`);
}

export function PageTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1">
      <div className="min-w-0">
        <h1 className="text-3xl font-semibold tracking-[-0.03em] md:text-[2.5rem] md:leading-[1.1]">{title}</h1>
        {children ? <p className="mt-2 max-w-xl text-[15px] leading-6 text-mute">{children}</p> : null}
      </div>
      {action}
    </header>
  );
}

export function EmptyState({ icon, title, children, action }: { icon: IconName; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-12 text-center">
      <span className="rim grid h-14 w-14 place-items-center rounded-[1.15rem] bg-white/[0.07] text-accent-300">
        <Icon name={icon} className="h-6 w-6" />
      </span>
      <p className="mt-4 text-base font-semibold">{title}</p>
      {children ? <p className="mt-1 max-w-xs text-sm leading-6 text-mute">{children}</p> : null}
      {action ? <div className="mt-5">{action}</div> : null}
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-coral-400/15 px-4 py-3 text-sm text-coral-200">
      <span>{message}</span>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="btn btn-glass btn-sm">Try again</button>
      ) : null}
    </div>
  );
}
