let timer: number | null = null;

/** Copy text and wipe the clipboard after `clearMs`. A newer copy restarts the clock. */
export async function copyWithAutoClear(text: string, clearMs: number): Promise<void> {
  await navigator.clipboard.writeText(text);
  if (timer !== null) {
    window.clearTimeout(timer);
  }
  timer = window.setTimeout(clearCopiedSecret, clearMs);
}

/** Wipe the clipboard now, if a copied secret is still waiting to be cleared. */
export function clearCopiedSecret(): void {
  if (timer === null) {
    return;
  }
  window.clearTimeout(timer);
  timer = null;
  navigator.clipboard.writeText("").catch(() => {
    // Browsers refuse clipboard writes from an unfocused page, so finish on return.
    window.addEventListener("focus", () => void navigator.clipboard.writeText("").catch(() => undefined), { once: true });
  });
}
