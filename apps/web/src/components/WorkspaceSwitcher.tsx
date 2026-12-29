import { useEffect, useRef, useState } from "react";
import { useLibrary } from "../lib/libraryContext";
import { useApp } from "../navigation/appContext";
import { Icon } from "./ui/Icon";

export function WorkspaceSwitcher() {
  const { workspaces, workspace, selectWorkspace } = useLibrary();
  const { route, navigate, openNewWorkspace } = useApp();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    const onPointerDown = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        rootRef.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function choose(id: string) {
    setOpen(false);
    // Folder and secret ids belong to the old workspace.
    navigate({ page: route.page }, { replace: true });
    void selectWorkspace(id);
  }

  return (
    <div ref={rootRef} className="relative z-20">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
        className="rim flex h-12 w-full items-center gap-3 rounded-2xl bg-black/30 px-3.5 text-left transition-colors hover:bg-black/40"
      >
        <Icon name="layers" className="h-5 w-5 theme-icon" />
        <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
          <span className="sr-only">Workspace: </span>
          {workspace?.name ?? "No workspace"}
        </span>
        <Icon name="updown" className="h-4 w-4 text-faint" />
      </button>
      {open ? (
        <div className="glass glass-float pop !absolute inset-x-0 top-14 min-w-56 rounded-2xl p-1.5">
          <ul className="scroll max-h-64">
            {workspaces.map((item) => (
              <li key={item.id}>
                <button type="button" aria-pressed={item.id === workspace?.id} onClick={() => choose(item.id)} className="row !rounded-xl text-sm">
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.id === workspace?.id ? <Icon name="check" className="h-4 w-4 text-accent-300" /> : null}
                </button>
              </li>
            ))}
          </ul>
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              openNewWorkspace();
            }}
            className="row !rounded-xl text-sm text-accent-300"
          >
            <Icon name="plus" className="h-4 w-4" />
            New workspace
          </button>
        </div>
      ) : null}
    </div>
  );
}
