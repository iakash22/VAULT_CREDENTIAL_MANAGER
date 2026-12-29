import type { ReactNode } from "react";
import { useApp } from "../navigation/appContext";
import { NAV } from "../navigation/types";
import { BottomNav } from "./BottomNav";
import { Brand } from "./Brand";
import { Icon } from "./ui/Icon";
import { LiquidGlass } from "./ui/LiquidGlass";
import { WorkspaceSwitcher } from "./WorkspaceSwitcher";

const NAV_ROW = 48;
const SEARCH_KEYS = typeof navigator !== "undefined" && /mac|iphone|ipad/i.test(navigator.userAgent) ? "⌘ K" : "Ctrl K";

export function AppShell({ username, children }: { username: string; children: ReactNode }) {
  const { route, navigate, openSearch, openAddSecret, lock } = useApp();
  const activeIndex = NAV.findIndex((item) => item.page === route.page);

  return (
    <div className="relative flex h-dvh gap-4 p-3 md:p-4">
      <aside className="isolate relative hidden w-60 shrink-0 flex-col rounded-panel p-3 md:flex">
        <LiquidGlass radius={28} />
        <div className="px-2 pb-4 pt-2">
          <Brand />
        </div>
        <WorkspaceSwitcher />
        <nav aria-label="Main" className="relative mt-4 flex flex-col">
          <span
            aria-hidden="true"
            className="row-active rim absolute inset-x-0 top-0 rounded-2xl transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1.25,0.36,1)]"
            style={{ height: NAV_ROW - 4, transform: `translateY(${activeIndex * NAV_ROW}px)` }}
          />
          {NAV.map((item) => {
            const active = item.page === route.page;
            return (
              <button
                key={item.page}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => navigate({ page: item.page })}
                style={{ height: NAV_ROW - 4, marginBottom: 4 }}
                className={`relative flex items-center gap-3 rounded-2xl px-3.5 text-[15px] font-medium transition-colors ${active ? "text-fg" : "text-mute hover:text-fg"}`}
              >
                <Icon name={item.icon} className="theme-icon h-5 w-5" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto flex items-center gap-3 rounded-2xl bg-black/25 p-2 pl-2.5">
          <button type="button" title="Profile and appearance" onClick={() => navigate({ page: "settings" })} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left">
            <span aria-hidden="true" className="rim grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-400/20 text-sm font-semibold text-accent-200">
              {username.slice(0, 1).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{username}</span>
          </button>
          <button type="button" onClick={lock} className="btn btn-glass btn-sm" title="Lock the vault">
            <Icon name="lock" className="h-4 w-4" />
            Lock
          </button>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <div className="flex shrink-0 items-center gap-2 md:gap-3">
          <div className="min-w-0 flex-1 md:hidden">
            <WorkspaceSwitcher />
          </div>
          <button
            type="button"
            onClick={openSearch}
            aria-label="Search everything"
            className="glass flex h-12 w-12 items-center justify-center gap-3 rounded-full text-[15px] text-mute transition-colors hover:text-fg md:w-auto md:flex-1 md:justify-start md:px-5"
          >
            <Icon name="search" />
            <span className="hidden min-w-0 truncate md:block">Search secrets, folders and pages</span>
            <kbd className="kbd ml-auto hidden md:inline-flex">{SEARCH_KEYS}</kbd>
          </button>
          <button type="button" onClick={lock} aria-label="Lock the vault" className="glass grid h-12 w-12 place-items-center rounded-full text-mute md:hidden">
            <Icon name="lock" />
          </button>
          <button type="button" onClick={() => openAddSecret(route.folderId)} className="btn btn-primary !hidden !h-12 md:!inline-flex">
            <Icon name="plus" />
            Add secret
          </button>
        </div>
        <main key={route.page} className="glide no-bar scroll flex min-h-0 flex-1 flex-col gap-5 rounded-panel pb-28 pt-2 md:pb-0">
          {children}
        </main>
      </div>
      <BottomNav />
    </div>
  );
}
