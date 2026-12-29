const SEEN_KEY = "vault.splash-seen";

/** How long the drop takes to fill, counted from when the page began to load. */
const INTRO_MS = 1_300;

/** Fades the splash screen out. The whole intro plays once per tab; after that it never holds the page up. */
export function finishSplash(): void {
  const splash = document.getElementById("splash");
  if (!splash) {
    return;
  }
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(
    () => {
      splash.classList.add("done");
      window.setTimeout(() => splash.remove(), 500);
    },
    calm || seenBefore() ? 0 : Math.max(INTRO_MS - performance.now(), 0),
  );
}

function seenBefore(): boolean {
  try {
    const seen = sessionStorage.getItem(SEEN_KEY) !== null;
    sessionStorage.setItem(SEEN_KEY, "1");
    return seen;
  } catch {
    // Storage is blocked, so don't make anyone wait on every load.
    return true;
  }
}
