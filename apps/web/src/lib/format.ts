const RELATIVE = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });

export function ageInDays(iso: string): number {
  return Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
}

/** "2 hours ago", "yesterday", "3 months ago". */
export function timeAgo(iso: string): string {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) {
    return "just now";
  }
  if (minutes < 60) {
    return RELATIVE.format(-minutes, "minute");
  }
  if (minutes < 1440) {
    return RELATIVE.format(-Math.round(minutes / 60), "hour");
  }
  const days = Math.round(minutes / 1440);
  if (days < 31) {
    return RELATIVE.format(-days, "day");
  }
  return days < 365 ? RELATIVE.format(-Math.round(days / 30), "month") : RELATIVE.format(-Math.round(days / 365), "year");
}

/** Reads "2026-12-31" as that day here. It counts as expired once the day is over. */
export function expiryStatus(day: string, now = new Date()): { expired: boolean; label: string } | null {
  const [, year, month, date] = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day) ?? [];
  if (!year || !month || !date) {
    return null;
  }
  const start = new Date(Number(year), Number(month) - 1, Number(date));
  const end = new Date(Number(year), Number(month) - 1, Number(date) + 1);
  const expired = now >= end;
  return { expired, label: `${expired ? "Expired" : "Expires"} ${start.toLocaleDateString(undefined, { dateStyle: "medium" })}` };
}

export function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}
