/** Neutral placeholder. Never stands in for a real secret value. */
export function Skeleton({ className = "" }: { className?: string }) {
  return <span className={`skeleton rounded-lg ${className}`} />;
}

export function RowsSkeleton({ count = 6 }: { count?: number }) {
  return (
    <ul aria-hidden="true">
      {Array.from({ length: count }, (_, index) => (
        <li key={index} className="flex items-center gap-3 px-2.5 py-2.5">
          <Skeleton className="h-10 w-10 shrink-0 !rounded-[0.85rem]" />
          <span className="flex-1">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="mt-2 h-3 w-1/4" />
          </span>
        </li>
      ))}
    </ul>
  );
}
