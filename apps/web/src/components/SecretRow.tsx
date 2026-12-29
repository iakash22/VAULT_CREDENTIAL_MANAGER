import { SECRET_TYPE_LABELS, type SecretSummary } from "@vault/types";
import { useEffect, useRef, type ReactNode } from "react";
import { timeAgo } from "../lib/format";
import { Spinner } from "./ui/ActionButton";
import { Icon, TypeMark } from "./ui/Icon";

interface SecretRowProps {
  secret: SecretSummary;
  active?: boolean;
  copying: boolean;
  note?: string;
  /** An extra button before the copy button. */
  action?: ReactNode;
  onOpen: () => void;
  onCopy: () => void;
}

export function SecretRow({ secret, active = false, copying, note, action, onOpen, onCopy }: SecretRowProps) {
  const rowRef = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (active) {
      rowRef.current?.scrollIntoView({ block: "nearest" });
    }
  }, [active]);

  return (
    <li ref={rowRef} className={`row !gap-1 !p-0 !pr-1.5 ${active ? "row-active" : ""}`}>
      <button type="button" aria-current={active || undefined} onClick={onOpen} className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-2.5 pl-2.5 text-left">
        <TypeMark type={secret.secretType} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-medium">{secret.title}</span>
          <span className="block truncate text-[13px] text-faint">{note ?? `${SECRET_TYPE_LABELS[secret.secretType]}, ${timeAgo(secret.updatedAt)}`}</span>
        </span>
      </button>
      {action}
      <button type="button" aria-label={`Copy ${secret.title}`} title="Copy without opening" disabled={copying} onClick={onCopy} className="icon-btn">
        {copying ? <Spinner /> : <Icon name="copy" />}
      </button>
    </li>
  );
}
