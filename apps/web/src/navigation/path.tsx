import { useSyncExternalStore, type AnchorHTMLAttributes, type MouseEvent } from "react";

const MOVED = "vault:path";

/** Public pages have real addresses. Inside the vault the address never changes, so it can't leak names. */
export const UNLOCK = "/unlock";
export const CREATE = "/create";

function currentPath(): string {
  return window.location.pathname.replace(/\/+$/, "") || "/";
}

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener);
  window.addEventListener(MOVED, listener);
  return () => {
    window.removeEventListener("popstate", listener);
    window.removeEventListener(MOVED, listener);
  };
}

export function usePath(): string {
  return useSyncExternalStore(subscribe, currentPath);
}

export function goTo(path: string, options: { replace?: boolean } = {}) {
  if (options.replace) {
    // Same entry, new address, so keep what it remembers.
    window.history.replaceState(window.history.state, "", path);
  } else {
    // Remember how far down this page was, so Back returns to the same spot.
    const scroll = document.getElementById("public-scroll")?.scrollTop ?? 0;
    window.history.replaceState({ ...(window.history.state as object | null), scroll }, "");
    window.history.pushState(null, "", path);
  }
  window.dispatchEvent(new Event(MOVED));
}

/** A normal link that stays inside the app, so an open vault is not locked by a page load. */
export function Link({ href, onClick, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }
    event.preventDefault();
    goTo(href);
  }
  return <a href={href} onClick={follow} {...rest} />;
}
