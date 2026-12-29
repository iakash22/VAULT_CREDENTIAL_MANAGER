import type { SecretSummary } from "@vault/types";
import { SecretRow } from "../components/SecretRow";
import { RowsSkeleton } from "../components/ui/Skeleton";
import { EmptyState, ErrorNote, PageTitle, Surface } from "../components/ui/Surface";
import { ageInDays, timeAgo } from "../lib/format";
import { useLibrary } from "../lib/libraryContext";
import { STALE_DAYS } from "../lib/securityConfig";
import { useSecretCopy } from "../lib/useSecretCopy";
import { useApp } from "../navigation/appContext";

export function SecurityPage() {
  const { secrets, loading, error, reload } = useLibrary();
  const { navigate } = useApp();
  const { copyPrimary, copyingId } = useSecretCopy();
  const newest = [...secrets].sort((left, right) => right.updatedAt.localeCompare(left.updatedAt));
  const stale = newest.filter((secret) => ageInDays(secret.updatedAt) >= STALE_DAYS).reverse();
  const share = secrets.length > 0 ? (secrets.length - stale.length) / secrets.length : 1;

  const rows = (list: SecretSummary[], note: (secret: SecretSummary) => string) => (
    <ul>
      {list.map((secret) => (
        <SecretRow
          key={secret.id}
          secret={secret}
          note={note(secret)}
          copying={copyingId === secret.id}
          onOpen={() => navigate({ page: "secrets", secretId: secret.id })}
          onCopy={() => void copyPrimary(secret.id)}
        />
      ))}
    </ul>
  );

  return (
    <>
      <PageTitle title="Security">Old credentials are the ones most likely to have leaked. Change these first.</PageTitle>
      {error ? <ErrorNote message={error} onRetry={() => void reload()} /> : null}
      <Surface label="Freshness" className="shrink-0 p-5 md:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <p className="text-xl font-semibold tracking-tight">
            {loading ? "Checking dates…" : `${secrets.length - stale.length} of ${secrets.length} changed in the last ${STALE_DAYS} days`}
          </p>
          <p className="text-sm text-mute">Based on save dates. Leaked or reused passwords are not checked.</p>
        </div>
        <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/15" aria-hidden="true">
          <div className="h-full rounded-full bg-gradient-to-r from-accent-500 to-accent-200 transition-[width] duration-700" style={{ width: `${loading ? 0 : share * 100}%` }} />
        </div>
      </Surface>
      <div className="grid gap-4 lg:grid-cols-2">
        <Surface label="Due for a change" className="p-3">
          <h2 className="px-2.5 pb-1 pt-2 text-lg font-semibold tracking-tight">Due for a change</h2>
          {loading ? (
            <RowsSkeleton count={4} />
          ) : stale.length > 0 ? (
            rows(stale, (secret) => `Last changed ${timeAgo(secret.updatedAt)}`)
          ) : (
            <EmptyState icon="shield" title="Nothing is overdue">{`Secrets show up here ${STALE_DAYS} days after their last save.`}</EmptyState>
          )}
        </Surface>
        <Surface label="Recent changes" className="p-3">
          <h2 className="px-2.5 pb-1 pt-2 text-lg font-semibold tracking-tight">Recent changes</h2>
          {loading ? (
            <RowsSkeleton count={4} />
          ) : newest.length > 0 ? (
            rows(newest.slice(0, 8), (secret) => new Date(secret.updatedAt).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" }))
          ) : (
            <EmptyState icon="clock" title="No changes yet" />
          )}
          <p className="px-2.5 pb-2 pt-3 text-[13px] text-faint">Sign-ins and reveals are not recorded.</p>
        </Surface>
      </div>
    </>
  );
}
