import { createContext, useContext } from "react";
import type { Appearance, LiquidColors, Mode } from "./themes";

export interface AppearanceContextValue {
  appearance: Appearance;
  /** The mode in use, once "system" is worked out. */
  mode: Mode;
  liquid: LiquidColors;
  update: (change: Partial<Appearance>) => void;
}

export const AppearanceContext = createContext<AppearanceContextValue | null>(null);

export function useAppearance(): AppearanceContextValue {
  const value = useContext(AppearanceContext);
  if (!value) {
    throw new Error("useAppearance must be used within AppearanceProvider");
  }
  return value;
}
