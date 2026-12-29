import { useState } from "react";
import { NameDialog } from "../components/NameDialog";
import { SecretRow } from "../components/SecretRow";
import { ActionButton } from "../components/ui/ActionButton";
import { useConfirm } from "../components/ui/ConfirmDialog";
import { Icon } from "../components/ui/Icon";
import { RowsSkeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorNote, PageTitle, Surface } from "../components/ui/Surface";
import { useToast } from "../components/ui/Toast";
import { plural } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";
import { deleteFolderConfirm } from "../navigation/sensitiveActions";

export function FoldersPage() {
  const { folders, secrets, loading, error, reload, addFolder, removeFolder } = useLibrary();
  const { route, navigate, openAddSecret } = useApp();
  const { copyPrimary, copyingId } = useSecretCopy();
  const { pushToast } = useToast();
  const confirm = useConfirm();
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const folder = folders.find((item) => item.id === route.folderId);
  const children = folders.filter((item) => item.node.parentId === (folder?.id ?? null));
  const contents = secrets.filter((secret) => secret.collectionId === (folder?.id ?? null));
  const unfiled = secrets.filter((secret) => !secret.collectionId).length;
  const open = (folderId?: string) => navigate({ page: "folders", folderId });

  async function onDelete() {
    if (!folder || !(await confirm(deleteFolderConfirm(folder.name, folder.ids.length, folder.total)))) {
      return;
    }
    setDeleting(true);
    try {
      await removeFolder(folder.id);
      navigate({ page: "folders", folderId: folder.node.parentId ?? undefined }, { replace: true });
      pushToast(`${folder.name} was deleted.`, "success");
    } catch (cause) {
      pushToast(cause instanceof Error ? cause.message : "Could not delete this folder.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <>
      <PageTitle
        title="Folders"
        action={
          <button type="button" onClick={() => setCreating(true)} className="btn btn-glass">
            <Icon name="plus" />
            New folder
          </button>
        }
      />
      {error ? <ErrorNote message={error} onRetry={() => void reload()} /> : null}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(17rem,20rem)_minmax(0,1fr)]">
        <Surface label="Folder tree" className="hidden min-h-0 lg:block">
          <div className="scroll h-full p-3">
            {loading ? (
              <RowsSkeleton count={4} />
            ) : (
              <ul>
                <TreeRow name="Top level" root depth={0} count={unfiled} active={!folder} onClick={() => open()} />
                {folders.map((item) => (
                  <TreeRow key={item.id} name={item.name} depth={item.depth} count={item.total} active={item.id === folder?.id} onClick={() => open(item.id)} />
                ))}
              </ul>
            )}
          </div>
        </Surface>
        <Surface label="Folder contents" className="lg:min-h-0">
          <div className="scroll p-4 md:p-6 lg:h-full">
            <div className="flex flex-wrap items-center gap-3 px-1">
              <div className="min-w-0 flex-1">
                <nav aria-label="Folder path" className="flex flex-wrap items-center gap-1 text-sm text-mute">
                  {folder ? (
                    <>
                      <button type="button" onClick={() => open()} className="rounded px-1 hover:text-fg">All folders</button>
                      {folders
                        .filter((item) => item.id !== folder.id && item.ids.includes(folder.id))
                        .map((item) => (
                          <span key={item.id} className="flex items-center gap-1">
                            <Icon name="chevron" className="h-3 w-3 text-faint" />
                            <button type="button" onClick={() => open(item.id)} className="rounded px-1 hover:text-fg">{item.name}</button>
                          </span>
                        ))}
                    </>
                  ) : null}
                </nav>
                <h2 className="truncate px-1 text-2xl font-semibold tracking-[-0.02em]">{folder?.name ?? "Top level"}</h2>
              </div>
              {folder ? (
                <>
                  <button type="button" onClick={() => openAddSecret(folder.id)} className="btn btn-glass btn-sm">
                    <Icon name="plus" className="h-4 w-4" />
                    Add here
                  </button>
                  <ActionButton pending={deleting} pendingLabel="Deleting…" onClick={() => void onDelete()} className="btn btn-sm text-coral-300 hover:bg-coral-400/15">
                    <Icon name="trash" className="h-4 w-4" />
                    Delete
                  </ActionButton>
                </>
              ) : null}
            </div>
            {children.length > 0 ? (
              <ul className="mt-5 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                {children.map((item) => (
                  <li key={item.id}>
                    <button type="button" onClick={() => open(item.id)} className="rim flex w-full items-center gap-3 rounded-2xl bg-white/[0.06] p-3.5 text-left transition-colors hover:bg-white/[0.12]">
                      <Icon name="folder" className="h-6 w-6 theme-icon" />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-medium">{item.name}</span>
                        <span className="block text-[13px] text-faint">{plural(item.total, "secret")}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : null}
            {contents.length > 0 ? (
              <ul className="mt-4">
                {contents.map((secret) => (
                  <SecretRow
                    key={secret.id}
                    secret={secret}
                    copying={copyingId === secret.id}
                    onOpen={() => navigate({ page: "secrets", folderId: folder?.id, secretId: secret.id })}
                    onCopy={() => void copyPrimary(secret.id)}
                  />
                ))}
              </ul>
            ) : loading ? (
              <RowsSkeleton />
            ) : children.length === 0 ? (
              <EmptyState
                icon="folder"
                title={folder ? "This folder is empty" : "No folders yet"}
                action={
                  <button type="button" onClick={() => (folder ? openAddSecret(folder.id) : setCreating(true))} className="btn btn-primary">
                    {folder ? "Add a secret here" : "Create a folder"}
                  </button>
                }
              >
                {folder ? undefined : "Group secrets by project, client or environment."}
              </EmptyState>
            ) : null}
          </div>
        </Surface>
      </div>
      {creating ? (
        <NameDialog
          title="New folder"
          label="Folder name"
          placeholder="Production"
          submitLabel="Create folder"
          parents={{ initial: folder?.id ?? "", options: [{ value: "", label: "Top level" }, ...folders.map((item) => ({ value: item.id, label: item.path.join(" / ") }))] }}
          onSubmit={async (name, parentId) => open(await addFolder(name, parentId || null))}
          onClose={() => setCreating(false)}
        />
      ) : null}
    </>
  );
}

function TreeRow({ name, root = false, depth, count, active, onClick }: { name: string; root?: boolean; depth: number; count: number; active: boolean; onClick: () => void }) {
  return (
    <li>
      <button type="button" aria-current={active || undefined} onClick={onClick} className={`row text-[15px] ${active ? "row-active" : "text-mute hover:text-fg"}`} style={{ paddingLeft: 12 + depth * 20 }}>
        <Icon name={root ? "layers" : "folder"} className={active ? "h-[18px] w-[18px] theme-icon" : "theme-icon"} />
        <span className="min-w-0 flex-1 truncate">{name}</span>
        <span className="text-[13px] tabular-nums text-faint">{count}</span>
      </button>
    </li>
  );
}
