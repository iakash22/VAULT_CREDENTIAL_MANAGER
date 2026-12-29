import { useCallback, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { AppearanceContext } from "./appearanceContext";
import { cssVariables, liquidColors, loadAppearance, saveAppearance, type Appearance } from "./themes";

const systemLight = window.matchMedia("(prefers-color-scheme: light)");

function watchSystem(onChange: () => void) {
  systemLight.addEventListener("change", onChange);
  return () => systemLight.removeEventListener("change", onChange);
}

/** Keeps the chosen look on this device and paints it onto the page. */
export function AppearanceProvider({ children }: { children: ReactNode }) {
  const [appearance, setAppearance] = useState<Appearance>(loadAppearance);
  const prefersLight = useSyncExternalStore(watchSystem, () => systemLight.matches);
  const mode = appearance.mode === "system" ? (prefersLight ? "light" : "dark") : appearance.mode;

  const update = useCallback((change: Partial<Appearance>) => setAppearance((current) => ({ ...current, ...change })), []);

  useLayoutEffect(() => {
    saveAppearance(appearance);
    const root = document.documentElement;
    root.dataset.mode = mode;
    root.dataset.icons = appearance.iconStyle;
    root.dataset.iconColor = appearance.iconColor;
    for (const [name, value] of Object.entries(cssVariables(appearance, mode))) {
      root.style.setProperty(name, value);
    }
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", mode === "dark" ? "#090b0c" : "#e9eeec");
  }, [appearance, mode]);

  const value = useMemo(() => ({ appearance, mode, liquid: liquidColors(appearance, mode), update }), [appearance, mode, update]);

  return <AppearanceContext.Provider value={value}>{children}</AppearanceContext.Provider>;
}
