import { SECRET_TYPES, SECRET_TYPE_LABELS } from "@vault/types";
import { useMemo, useState } from "react";
import { SecretDetail } from "../components/SecretDetail";
import { SecretRow } from "../components/SecretRow";
import { Icon, TYPE_LOOK } from "../components/ui/Icon";
import { RowsSkeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorNote, PageTitle, Surface } from "../components/ui/Surface";
import { plural } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";
import type { Route } from "../navigation/types";

export function SecretsPage() {
  const { secrets, folders, workspace, loading, error, reload } = useLibrary();
  const { route, navigate, openAddSecret } = useApp();
  const { copyPrimary, copyingId } = useSecretCopy();
  const [text, setText] = useState("");
  const { type, folderId, secretId } = route;
  const folder = folders.find((item) => item.id === folderId);

  const inFolder = useMemo(
    () => (folder ? secrets.filter((secret) => secret.collectionId && folder.ids.includes(secret.collectionId)) : secrets),
    [folder, secrets],
  );
  const shown = useMemo(() => {
    const term = text.trim().toLowerCase();
    return inFolder
      .filter((secret) => (!type || secret.secretType === type) && (!term || `${secret.title} ${secret.tags.join(" ")}`.toLowerCase().includes(term)))
      .sort((left, right) => left.title.localeCompare(right.title));
  }, [inFolder, text, type]);
  const types = SECRET_TYPES.filter((item) => item === type || inFolder.some((secret) => secret.secretType === item));

  // Moving around the list swaps the current entry, so Back leaves the page instead of replaying every click.
  const update = (next: Partial<Route>) => navigate({ ...route, ...next }, { replace: Boolean(route.secretId) || !("secretId" in next) });
  const closeDetail = () => navigate({ page: "secrets", type, folderId }, { replace: true });

  return (
    <>
      <div className={secretId ? "hidden lg:block" : ""}>
        <PageTitle title="Secrets">{loading ? "Opening your vault…" : `${plural(secrets.length, "secret")} in ${workspace?.name ?? "this workspace"}.`}</PageTitle>
      </div>
      {error ? <ErrorNote message={error} onRetry={() => void reload()} /> : null}
      <div className="grid min-h-0 flex-1 gap-4 lg:grid-cols-[minmax(20rem,25rem)_minmax(0,1fr)]">
        <Surface label="Secret list" className={`flex-col lg:min-h-0 ${secretId ? "hidden lg:flex" : "flex"}`}>
          <div className="grid shrink-0 gap-3 p-4 pb-2">
            <label className="field flex items-center gap-2.5 !rounded-full !py-0">
              <Icon name="search" className="h-4 w-4 text-faint" />
              <span className="sr-only">Filter this list</span>
              <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Filter by name or tag" autoComplete="off" className="h-11 min-w-0 flex-1 bg-transparent outline-none placeholder:text-faint" />
              {text ? (
                <button type="button" aria-label="Clear filter" onClick={() => setText("")} className="icon-btn -mr-2 !h-8 !w-8">
                  <Icon name="close" className="h-4 w-4" />
                </button>
              ) : null}
            </label>
            <div className="no-bar -mx-4 flex gap-1.5 overflow-x-auto px-4 py-0.5">
              {folder ? (
                <button type="button" aria-label={`Stop filtering by ${folder.name}`} onClick={() => update({ folderId: undefined })} className="chip !bg-accent-400/15 !text-accent-200">
                  <Icon name="folder" className="h-4 w-4" />
                  {folder.name}
                  <Icon name="close" className="h-3.5 w-3.5" />
                </button>
              ) : null}
              <button type="button" aria-pressed={!type} onClick={() => update({ type: undefined })} className="chip">All</button>
              {types.map((item) => (
                <button key={item} type="button" aria-pressed={type === item} onClick={() => update({ type: type === item ? undefined : item })} className="chip">
                  <Icon name={TYPE_LOOK[item].icon} className="h-4 w-4" />
                  {SECRET_TYPE_LABELS[item]}
                </button>
              ))}
            </div>
          </div>
          <div className="scroll flex-1 px-2 pb-2">
            {loading ? (
              <RowsSkeleton />
            ) : shown.length > 0 ? (
              <ul>
                {shown.map((secret) => (
                  <SecretRow
                    key={secret.id}
                    secret={secret}
                    active={secret.id === secretId}
                    copying={copyingId === secret.id}
                    onOpen={() => update({ secretId: secret.id })}
                    onCopy={() => void copyPrimary(secret.id)}
                  />
                ))}
              </ul>
            ) : secrets.length === 0 && !error ? (
              <EmptyState icon="lock" title="Nothing sealed yet" action={<button type="button" onClick={() => openAddSecret()} className="btn btn-primary">Add your first secret</button>}>
                Passwords, SSH keys, tokens and .env files all live here.
              </EmptyState>
            ) : !error ? (
              <EmptyState
                icon="search"
                title="No matches"
                action={
                  <button type="button" onClick={() => { setText(""); update({ type: undefined, folderId: undefined }); }} className="btn btn-glass btn-sm">Clear filters</button>
                }
              />
            ) : null}
          </div>
        </Surface>
        <Surface label="Secret details" className={`lg:block lg:min-h-0 ${secretId ? "block" : "hidden"}`}>
          <div className="scroll lg:h-full">
            {secretId ? (
              <SecretDetail key={secretId} secretId={secretId} onClose={closeDetail} />
            ) : (
              <div className="grid h-full place-items-center">
                <EmptyState icon="eye" title="Pick a secret to open it">Or use the copy button on a row to grab its value without opening it.</EmptyState>
              </div>
            )}
          </div>
        </Surface>
      </div>
    </>
  );
}
