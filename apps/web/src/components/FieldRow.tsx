import { useEffect, useState } from "react";
import { websiteUrl, type SecretField } from "../lib/secretFields";
import { Icon } from "./ui/Icon";

const REVEAL_MS = 30_000;

export function FieldRow({ field, onCopy }: { field: SecretField; onCopy: () => void }) {
  const [revealed, setRevealed] = useState(false);
  const hidden = field.sensitive && !revealed;
  const url = field.label === "Website" ? websiteUrl(field.value) : null;

  useEffect(() => {
    if (!revealed) {
      return undefined;
    }
    const timer = window.setTimeout(() => setRevealed(false), REVEAL_MS);
    return () => window.clearTimeout(timer);
  }, [revealed]);

  return (
    <div className="flex items-start gap-1 rounded-2xl bg-white/[0.05] py-2.5 pl-4 pr-2 transition-colors hover:bg-white/[0.08]">
      <div className="min-w-0 flex-1 py-0.5">
        <dt className="text-[13px] text-faint">{field.label}</dt>
        <dd className={`mt-0.5 whitespace-pre-wrap break-words ${field.sensitive ? "max-h-56 overflow-y-auto font-mono text-sm leading-6 [overflow-wrap:anywhere]" : "text-[15px]"}`}>
          {hidden ? (
            <>
              <span aria-hidden="true" className="tracking-[0.2em] text-mute">••••••••••••</span>
              <span className="sr-only">Hidden</span>
            </>
          ) : (
            field.value
          )}
        </dd>
      </div>
      {url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Open website" title="Open website" className="icon-btn">
          <Icon name="external" />
        </a>
      ) : null}
      {field.sensitive ? (
        <button type="button" aria-pressed={revealed} aria-label={`${hidden ? "Show" : "Hide"} ${field.label}`} title={hidden ? "Show for 30 seconds" : "Hide"} onClick={() => setRevealed(hidden)} className="icon-btn">
          <Icon name={hidden ? "eye" : "eyeOff"} />
        </button>
      ) : null}
      <button type="button" aria-label={`Copy ${field.label}`} title="Copy" onClick={onCopy} className="icon-btn">
        <Icon name="copy" />
      </button>
    </div>
  );
}
