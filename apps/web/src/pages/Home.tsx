import { SECRET_TYPES, SECRET_TYPE_LABELS } from "@vault/types";
import { SecretRow } from "../components/SecretRow";
import { Icon, TypeMark } from "../components/ui/Icon";
import { RowsSkeleton, Skeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorNote, PageTitle, Surface } from "../components/ui/Surface";
import { ageInDays, plural } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { STALE_DAYS } from "../lib/securityConfig";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";

function greeting(): string {
  const hour = new Date().getHours();
  return hour < 5 ? "Good evening" : hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function HomePage({ username }: { username: string }) {
  const { secrets, folders, workspace, loading, error, reload } = useLibrary();
  const { navigate, openAddSecret } = useApp();
  const { copyPrimary, copyingId } = useSecretCopy();
  const types = SECRET_TYPES.map((type) => ({ type, count: secrets.filter((secret) => secret.secretType === type).length })).filter((item) => item.count > 0);
  const recent = [...secrets].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt)).slice(0, 6);
  const stale = secrets.filter((secret) => ageInDays(secret.rotatedAt) >= STALE_DAYS).length;
  const topFolders = folders.filter((folder) => folder.depth === 0).slice(0, 5);

  if (!loading && !error && secrets.length === 0) {
    return (
      <>
        <PageTitle title={`${greeting()}, ${username}`} />
        <Surface className="grid flex-1 place-items-center">
          <EmptyState
            icon="lock"
            title={`${workspace?.name ?? "This workspace"} is empty`}
            action={
              <button type="button" onClick={() => openAddSecret()} className="btn btn-primary">
                <Icon name="plus" />
                Add your first secret
              </button>
            }
          >
            Start with something you look up often, like a server password or an API token.
          </EmptyState>
        </Surface>
      </>
    );
  }

  return (
    <>
      <PageTitle title={`${greeting()}, ${username}`}>
        {loading ? "Opening your vault…" : `${plural(secrets.length, "secret")} sealed in ${workspace?.name ?? "this workspace"}.`}
      </PageTitle>
      {error ? <ErrorNote message={error} onRetry={() => void reload()} /> : null}

      <ul aria-label="Browse by type" className="no-bar -mx-3 -my-1.5 grid shrink-0 grid-flow-col auto-cols-[minmax(8.25rem,1fr)] gap-2.5 overflow-x-auto px-3 py-1.5 md:-mx-1 md:px-1">
        {loading
          ? Array.from({ length: 5 }, (_, index) => <Skeleton key={index} className="h-[7.25rem] !rounded-3xl" />)
          : types.map(({ type, count }) => (
              <li key={type}>
                <button
                  type="button"
                  onClick={() => navigate({ page: "secrets", type })}
                  className="glass flex h-[7.25rem] w-full flex-col justify-between rounded-3xl p-3.5 text-left transition-transform duration-300 hover:-translate-y-1"
                >
                  <span className="flex items-start justify-between">
                    <TypeMark type={type} />
                    <span className="pr-1 text-2xl font-semibold tracking-tight">{count}</span>
                  </span>
                  <span className="truncate text-sm font-medium text-mute">{SECRET_TYPE_LABELS[type]}</span>
                </button>
              </li>
            ))}
      </ul>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.7fr)_minmax(17rem,1fr)]">
        <Surface label="Recently saved" className="p-3">
          <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
            <h2 className="text-lg font-semibold tracking-tight">Recently saved</h2>
            <button type="button" onClick={() => navigate({ page: "secrets" })} className="btn btn-sm text-mute hover:text-fg">See all</button>
          </div>
          {loading ? (
            <RowsSkeleton />
          ) : (
            <ul>
              {recent.map((secret) => (
                <SecretRow
                  key={secret.id}
                  secret={secret}
                  copying={copyingId === secret.id}
                  onOpen={() => navigate({ page: "secrets", secretId: secret.id })}
                  onCopy={() => void copyPrimary(secret.id)}
                />
              ))}
            </ul>
          )}
        </Surface>
        <div className="grid content-start gap-4">
          <Surface label="Needs a look" className="p-5">
            <div className="flex items-start gap-4">
              <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${stale > 0 ? "bg-amber-300/15 text-amber-300" : "bg-accent-400/15 text-accent-300"}`}>
                <Icon name={stale > 0 ? "clock" : "shield"} className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-semibold">{loading ? "Checking dates…" : stale > 0 ? `${plural(stale, "secret")} to refresh` : "Everything is recent"}</h2>
                <p className="mt-1 text-sm leading-6 text-mute">
                  {stale > 0 ? `Not changed in ${STALE_DAYS} days or more.` : `Every secret was changed in the last ${STALE_DAYS} days.`}
                </p>
                {stale > 0 ? (
                  <button type="button" onClick={() => navigate({ page: "security" })} className="btn btn-glass btn-sm mt-3">Review them</button>
                ) : null}
              </div>
            </div>
          </Surface>
          <Surface label="Folders" className="p-3">
            <h2 className="px-2.5 pb-1 pt-2 text-lg font-semibold tracking-tight">Folders</h2>
            {loading ? (
              <RowsSkeleton count={3} />
            ) : topFolders.length > 0 ? (
              <ul>
                {topFolders.map((folder) => (
                  <li key={folder.id}>
                    <button type="button" onClick={() => navigate({ page: "folders", folderId: folder.id })} className="row text-[15px]">
                      <Icon name="folder" className="h-5 w-5 theme-icon" />
                      <span className="min-w-0 flex-1 truncate">{folder.name}</span>
                      <span className="text-sm tabular-nums text-faint">{folder.total}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="px-2.5 pb-2 text-sm text-mute">
                No folders yet.{" "}
                <button type="button" onClick={() => navigate({ page: "folders" })} className="rounded font-semibold text-accent-300">Create one</button>
              </div>
            )}
          </Surface>
        </div>
      </div>
    </>
  );
}
