import { useState, type ReactNode } from "react";
import { Icon } from "../../components/ui/Icon";
import { Link } from "../../navigation/path";

export function PublicTitle({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className="rise max-w-3xl pb-10 pt-10 md:pb-14 md:pt-20">
      <h1 className="text-[2.6rem] font-semibold leading-[1.02] tracking-[-0.04em] md:text-6xl">{title}</h1>
      <p className="mt-5 max-w-[58ch] text-lg leading-8 text-fg/85">{children}</p>
    </header>
  );
}

export function H2({ id, children }: { id?: string; children: ReactNode }) {
  return <h2 id={id} className="mt-12 scroll-mt-8 text-2xl font-semibold tracking-[-0.025em] first:mt-0">{children}</h2>;
}

export function P({ children }: { children: ReactNode }) {
  return <p className="mt-4 max-w-[68ch] leading-7 text-mute">{children}</p>;
}

export function B({ children }: { children: ReactNode }) {
  return <strong className="font-semibold text-fg">{children}</strong>;
}

export function A({ href, children }: { href: string; children: ReactNode }) {
  return <Link href={href} className="font-semibold text-fg underline decoration-white/30 underline-offset-4 hover:decoration-accent-300">{children}</Link>;
}

export function Key({ children }: { children: ReactNode }) {
  return <kbd className="kbd mx-0.5 align-[0.1em]">{children}</kbd>;
}

export function Mono({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-white/10 px-1.5 py-0.5 font-mono text-[0.86em] text-fg [overflow-wrap:anywhere]">{children}</code>;
}

export function Bullets({ items }: { items: ReactNode[] }) {
  return (
    <ul className="mt-4 grid max-w-[68ch] gap-2.5 leading-7 text-mute">
      {items.map((item, index) => (
        <li key={index} className="relative pl-5 before:absolute before:left-0 before:top-[0.7em] before:h-1.5 before:w-1.5 before:rounded-full before:bg-accent-400">{item}</li>
      ))}
    </ul>
  );
}

/** For instructions that must be done in order. */
export function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="mt-5 grid max-w-[68ch] gap-4 leading-7 text-mute">
      {items.map((item, index) => (
        <li key={index} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
          <span aria-hidden="true" className="grid h-8 w-8 place-items-center rounded-full bg-accent-400/20 text-sm font-semibold text-accent-200">{index + 1}</span>
          <div className="pt-0.5">{item}</div>
        </li>
      ))}
    </ol>
  );
}

export function Note({ tone = "info", children }: { tone?: "info" | "warn"; children: ReactNode }) {
  return (
    <div className={`mt-6 max-w-[68ch] rounded-2xl px-4 py-3.5 text-[15px] leading-7 ${tone === "warn" ? "bg-amber-300/10 text-amber-300" : "bg-accent-400/10 text-fg/90"}`}>{children}</div>
  );
}

export function Code({ children, label = "command" }: { children: string; label?: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");

  function copy() {
    navigator.clipboard
      .writeText(children)
      .then(() => setState("copied"))
      .catch(() => setState("failed"));
    window.setTimeout(() => setState("idle"), 2000);
  }

  return (
    <div className="mt-4 flex items-start gap-1 rounded-2xl bg-black/40 py-2 pl-4 pr-2">
      <pre tabIndex={0} aria-label={label} className="min-w-0 flex-1 overflow-x-auto py-2 font-mono text-[13px] leading-6 text-fg">{children}</pre>
      <button type="button" onClick={copy} aria-label={`Copy ${label}`} title="Copy" className="icon-btn">
        <Icon name={state === "copied" ? "check" : state === "failed" ? "close" : "copy"} />
      </button>
      <span role="status" className="sr-only">{state === "copied" ? "Copied" : state === "failed" ? "Could not copy" : ""}</span>
    </div>
  );
}

export function Table({ head, rows, caption }: { head: string[]; rows: ReactNode[][]; caption: string }) {
  return (
    <div tabIndex={0} role="region" aria-label={caption} className="mt-5 overflow-x-auto rounded-2xl shadow-[inset_0_0_0_1px_rgb(var(--line)/0.1)]">
      <table className="w-full min-w-[32rem] text-left text-[15px] leading-6">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr className="bg-white/[0.06] text-sm">
            {head.map((cell) => <th key={cell} scope="col" className="px-4 py-3 font-semibold">{cell}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-white/10">
          {rows.map((row, index) => (
            <tr key={index} className="align-top">
              {row.map((cell, column) =>
                column === 0 ? <th key={column} scope="row" className="px-4 py-3 font-medium text-fg">{cell}</th> : <td key={column} className="px-4 py-3 text-mute">{cell}</td>,
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
