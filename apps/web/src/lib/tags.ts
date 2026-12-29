export const MAX_TAGS = 20;

/** Adds typed text to the tags. Commas separate several. */
export function mergeTags(tags: string[], typed: string): string[] {
  const next = typed.split(",").map((tag) => tag.trim().toLowerCase()).filter(Boolean);
  return Array.from(new Set([...tags, ...next])).slice(0, MAX_TAGS);
}
