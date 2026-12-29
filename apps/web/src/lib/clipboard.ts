/** Someone back within this time is probably still pasting the secret. Later, they may have copied something else. */
export const RETURN_GRACE_MS = 60_000;

let timer: number | null = null;
let onLateReturn: () => void = () => undefined;
let stopWaiting: () => void = () => undefined;

/**
 * Copy text and wipe the clipboard after `clearMs`. A newer copy restarts the clock.
 * `lateReturn` runs instead of the wipe when the person comes back to this tab much later.
 */
export async function copyWithAutoClear(text: string, clearMs: number, lateReturn: () => void): Promise<void> {
  await navigator.clipboard.writeText(text);
  if (timer !== null) {
    window.clearTimeout(timer);
  }
  stopWaiting();
  onLateReturn = lateReturn;
  timer = window.setTimeout(clearCopiedSecret, clearMs);
}

/** Wipe the clipboard now, if a copied secret is still waiting to be cleared. */
export function clearCopiedSecret(): void {
  if (timer === null) {
    return;
  }
  window.clearTimeout(timer);
  timer = null;
  const due = Date.now();
  navigator.clipboard.writeText("").catch(() => {
    if (timer === null) {
      finishOnReturn(due);
    }
  });
}

export function wipeClipboard(): void {
  navigator.clipboard.writeText("").catch(() => undefined);
}

/** Browsers refuse clipboard writes from an unfocused page, so finish when the person comes back. */
function finishOnReturn(due: number): void {
  stopWaiting();
  const onFocus = () => {
    stopWaiting();
    if (Date.now() - due <= RETURN_GRACE_MS) {
      wipeClipboard();
    } else {
      onLateReturn();
    }
  };
  window.addEventListener("focus", onFocus);
  stopWaiting = () => window.removeEventListener("focus", onFocus);
}
