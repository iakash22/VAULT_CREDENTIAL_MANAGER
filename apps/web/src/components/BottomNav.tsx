import { useState } from "react";
import { useApp } from "../navigation/appContext";
import { NAV, type Page } from "../navigation/types";
import { Dialog } from "./ui/Dialog";
import { Icon, type IconName } from "./ui/Icon";
import { LiquidGlass } from "./ui/LiquidGlass";

const PRIMARY: Page[] = ["home", "secrets", "folders"];

/** Phone navigation: a floating lens with Add in the middle, where the thumb is. */
export function BottomNav() {
  const { route, navigate, openAddSecret } = useApp();
  const [moreOpen, setMoreOpen] = useState(false);
  const rest = NAV.filter((item) => !PRIMARY.includes(item.page));
  const slot = route.page === "home" ? 0 : route.page === "secrets" ? 1 : route.page === "folders" ? 3 : 4;

  const tab = (item: { page: Page; label: string; icon: IconName }) => (
    <TabButton key={item.page} label={item.label} icon={item.icon} active={route.page === item.page} onClick={() => navigate({ page: item.page })} />
  );

  return (
    <nav aria-label="Main" className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 md:hidden">
      <div className="isolate relative mx-auto grid h-[4.5rem] max-w-md grid-cols-5 items-center rounded-full px-2">
        <LiquidGlass radius={36} blur={9} bend={60} tint="color-mix(in srgb, rgb(var(--accent-glow) / 0.72) 16%, rgb(var(--glass) / 0.72))" />
        <span
          aria-hidden="true"
          className="row-active rim absolute left-2 h-[3.6rem] w-[calc((100%-1rem)/5)] rounded-full transition-transform duration-500 [transition-timing-function:cubic-bezier(0.22,1.25,0.36,1)]"
          style={{ transform: `translateX(${slot * 100}%)` }}
        />
        {NAV.slice(0, 2).map(tab)}
        <button type="button" aria-label="Add secret" onClick={() => openAddSecret(route.folderId)} className="btn btn-primary mx-auto !h-12 !w-12 !px-0">
          <Icon name="plus" className="h-5 w-5" />
        </button>
        {NAV.slice(2, 3).map(tab)}
        <TabButton label="More" icon="more" active={slot === 4} onClick={() => setMoreOpen(true)} />
      </div>
      {moreOpen ? (
        <Dialog label="More pages" onClose={() => setMoreOpen(false)} className="p-3 pb-8">
          {rest.map((item) => (
            <button
              key={item.page}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                navigate({ page: item.page });
              }}
              className="row !px-4 !py-3.5 text-base font-medium"
            >
              <Icon name={item.icon} className="theme-icon h-5 w-5" />
              {item.label}
            </button>
          ))}
        </Dialog>
      ) : null}
    </nav>
  );
}

function TabButton({ label, icon, active, onClick }: { label: string; icon: IconName; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`relative flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${active ? "text-fg" : "text-mute"}`}
    >
      <Icon name={icon} className={"theme-icon h-[22px] w-[22px]"} />
      {label}
    </button>
  );
}
