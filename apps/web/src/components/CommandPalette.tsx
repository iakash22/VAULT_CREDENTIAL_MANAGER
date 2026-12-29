import { SECRET_TYPE_LABELS, type SecretSummary } from "@vault/types";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useLibrary } from "../lib/libraryContext";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";
import { goTo } from "../navigation/path";
import { NAV } from "../navigation/types";
import { Dialog } from "./ui/Dialog";
import { Icon, TypeMark, type IconName } from "./ui/Icon";

interface Entry {
  id: string;
  group: "Secrets" | "Folders" | "Go to" | "Actions";
  label: string;
  hint?: string;
  words: string;
  mark: ReactNode;
  run: () => void;
  copyId?: string;
}

const MAX_PER_GROUP = 7;

export function CommandPalette({ onClose }: { onClose: () => void }) {
  const { workspaces, workspace, secrets, folders, selectWorkspace, listEverywhere } = useLibrary();
  const { navigate, openAddSecret, openNewWorkspace, lock } = useApp();
  const { copyPrimary } = useSecretCopy();
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const [everywhere, setEverywhere] = useState<SecretSummary[]>(secrets);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    listEverywhere()
      .then((all) => !cancelled && setEverywhere(all))
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // Load once each time the palette opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entries = useMemo<Entry[]>(() => {
    const bead = (name: IconName) => (
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[0.65rem] bg-white/[0.08] text-mute">
        <Icon name={name} className="h-4 w-4" />
      </span>
    );
    return [
      ...everywhere.map((secret): Entry => {
        const home = workspaces.find((item) => item.id === secret.workspaceId)?.name;
        return {
          id: secret.id,
          group: "Secrets",
          label: secret.title,
          hint: workspaces.length > 1 ? home : SECRET_TYPE_LABELS[secret.secretType],
          words: `${secret.tags.join(" ")} ${SECRET_TYPE_LABELS[secret.secretType]}`,
          mark: <TypeMark type={secret.secretType} size="sm" />,
          copyId: secret.id,
          run: () => {
            if (secret.workspaceId !== workspace?.id) {
              void selectWorkspace(secret.workspaceId);
            }
            navigate({ page: "secrets", secretId: secret.id });
          },
        };
      }),
      ...folders.map((folder): Entry => ({
        id: folder.id,
        group: "Folders",
        label: folder.name,
        hint: folder.path.slice(0, -1).join(" / "),
        words: folder.path.join(" "),
        mark: bead("folder"),
        run: () => navigate({ page: "folders", folderId: folder.id }),
      })),
      { id: "add", group: "Actions", label: "Add a secret", words: "new create", mark: bead("plus"), run: () => openAddSecret() },
      { id: "workspace", group: "Actions", label: "New workspace", words: "create add", mark: bead("layers"), run: openNewWorkspace },
      { id: "look", group: "Actions", label: "Change theme and colours", words: "appearance dark light mode icons profile", mark: bead("palette"), run: () => navigate({ page: "settings" }) },
      { id: "help", group: "Actions", label: "Open the documentation", words: "help docs support guide how", mark: bead("document"), run: () => goTo("/docs") },
      { id: "lock", group: "Actions", label: "Lock the vault", words: "sign out log out exit", mark: bead("lock"), run: lock },
      ...NAV.map((item): Entry => ({ id: item.page, group: "Go to", label: item.label, words: "page open", mark: bead(item.icon), run: () => navigate({ page: item.page }) })),
    ];
  }, [everywhere, folders, lock, navigate, openAddSecret, openNewWorkspace, selectWorkspace, workspace?.id, workspaces]);

  const results = useMemo(() => {
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const matched = entries
      .filter((entry) => terms.every((term) => `${entry.label} ${entry.words}`.toLowerCase().includes(term)))
      .sort((left, right) => rank(left, terms[0]) - rank(right, terms[0]));
    return (["Secrets", "Folders", "Actions", "Go to"] as const).flatMap((group) =>
      matched.filter((entry) => entry.group === group).slice(0, terms.length > 0 ? MAX_PER_GROUP : 5),
    );
  }, [entries, query]);

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${cursor}"]`)?.scrollIntoView({ block: "nearest" });
  }, [cursor]);

  function run(entry: Entry) {
    onClose();
    entry.run();
  }

  function onKeyDown(event: KeyboardEvent) {
    const entry = results[cursor];
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setCursor((current) => Math.min(results.length - 1, current + 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setCursor((current) => Math.max(0, current - 1));
    } else if (event.key === "Enter" && entry) {
      event.preventDefault();
      if ((event.ctrlKey || event.metaKey) && entry.copyId) {
        void copyPrimary(entry.copyId);
        onClose();
      } else {
        run(entry);
      }
    }
  }

  return (
    <Dialog label="Search" align="top" onClose={onClose} className="sm:max-w-2xl">
      <div className="flex shrink-0 items-center gap-3 border-b border-white/10 px-5">
        <Icon name="search" className="h-5 w-5 text-accent-300" />
        <input
          value={query}
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={results[cursor] ? `palette-${cursor}` : undefined}
          aria-label="Search secrets, folders and pages"
          autoComplete="off"
          spellCheck={false}
          placeholder="What do you need?"
          onKeyDown={onKeyDown}
          onChange={(event) => {
            setQuery(event.target.value);
            setCursor(0);
          }}
          className="h-16 min-w-0 flex-1 bg-transparent text-lg outline-none placeholder:text-faint"
        />
        <button type="button" onClick={onClose} className="kbd hover:text-fg">Esc</button>
      </div>
      <div ref={listRef} id="palette-list" role="listbox" aria-label="Results" className="scroll flex-1 p-2">
        {results.map((entry, index) => (
          <div key={`${entry.group}-${entry.id}`} role="presentation">
            {results[index - 1]?.group !== entry.group ? <p role="presentation" className="px-3 pb-1 pt-3 text-xs font-medium text-faint">{entry.group}</p> : null}
            <div
              id={`palette-${index}`}
              data-index={index}
              role="option"
              aria-selected={index === cursor}
              onMouseMove={() => setCursor(index)}
              onClick={() => run(entry)}
              className={`flex cursor-pointer items-center gap-3 rounded-2xl px-3 py-2 ${index === cursor ? "row-active" : ""}`}
            >
              {entry.mark}
              <span className="min-w-0 flex-1 truncate text-[15px]">{entry.label}</span>
              {entry.hint ? <span className="max-w-[40%] truncate text-sm text-faint">{entry.hint}</span> : null}
            </div>
          </div>
        ))}
        {results.length === 0 ? <p className="px-3 py-10 text-center text-sm text-mute">Nothing matches “{query}”. Titles and tags are searchable; secret values are not.</p> : null}
      </div>
      <div className="hidden shrink-0 gap-5 border-t border-white/10 px-5 py-3 text-xs text-faint sm:flex">
        <span><kbd className="kbd mr-1.5">Enter</kbd>Open</span>
        <span><kbd className="kbd mr-1.5">Ctrl Enter</kbd>Copy the password or token</span>
      </div>
    </Dialog>
  );
}

function rank(entry: Entry, term: string | undefined): number {
  const label = entry.label.toLowerCase();
  return !term || label.startsWith(term) ? 0 : label.includes(term) ? 1 : 2;
}
