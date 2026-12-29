import { channels, contrast, isHex, mix, parseHex, readable, shift, toHex, WHITE, BLACK, type Rgb } from "./color";

export interface Palette {
  /** Links, highlights and selected items. */
  accent: string;
  /** The main body of the liquid, when it differs from the accent. */
  body?: string;
  /** The cooler, shaded side of the liquid. */
  shade: string;
  /** The bright ridges that catch the light. */
  glow: string;
}

export const THEMES = [
  { id: "mint", name: "Mint", accent: "#55e0ad", shade: "#5ca8d1", glow: "#f29469" },
  { id: "violet", name: "Violet", accent: "#a78bfa", shade: "#4f74f0", glow: "#ff8ac6" },
  { id: "prism", name: "Prism", accent: "#ffab85", body: "#7d6bf2", shade: "#35b8a2", glow: "#ffb48f" },
  { id: "ocean", name: "Ocean", accent: "#4fb8ff", shade: "#3d5fd0", glow: "#9ff5e6" },
  { id: "ember", name: "Ember", accent: "#ff7d54", shade: "#a8325e", glow: "#ffcb70" },
  { id: "rose", name: "Rose", accent: "#ff86b0", shade: "#7d58cf", glow: "#ffd0a8" },
  { id: "gold", name: "Gold", accent: "#eec15f", shade: "#3f7a69", glow: "#fff0c8" },
  { id: "graphite", name: "Graphite", accent: "#c3cfcb", shade: "#6b7f8c", glow: "#ffffff" },
] as const satisfies ReadonlyArray<Palette & { id: string; name: string }>;

export type ThemeId = (typeof THEMES)[number]["id"] | "custom";
export type Mode = "dark" | "light";
export type IconStyle = "line" | "fine" | "bold" | "duotone";
export type IconColor = "type" | "theme" | "plain" | "custom";

export interface Appearance {
  theme: ThemeId;
  customColor: string;
  mode: Mode | "system";
  iconStyle: IconStyle;
  iconColor: IconColor;
  customIconColor: string;
}

export const DEFAULT_APPEARANCE: Appearance = {
  theme: "mint",
  customColor: "#8ad14f",
  mode: "dark",
  iconStyle: "line",
  iconColor: "type",
  customIconColor: "#ffcf7d",
};

export function paletteFor({ theme, customColor }: Pick<Appearance, "theme" | "customColor">): Palette {
  const preset = THEMES.find((item) => item.id === theme);
  return preset ?? customPalette(customColor);
}

/** One picked colour is enough: its neighbours on the colour wheel fill in the liquid. */
export function customPalette(accent: string): Palette {
  const base = parseHex(accent);
  return { accent, shade: toHex(shift(base, 48, 0.55)), glow: toHex(shift(base, -70, 0.74)) };
}

/** Typical colour behind text in each mode, used to keep every palette readable. */
const SURFACE: Record<Mode, Rgb> = { dark: [34, 44, 42], light: [222, 230, 228] };

const INK: Rgb = [5, 10, 8];

export function cssVariables(appearance: Appearance, mode: Mode): Record<string, string> {
  const palette = paletteFor(appearance);
  const accent = parseHex(palette.accent);
  const glow = parseHex(palette.glow);
  const shade = parseHex(palette.shade);
  const surface = SURFACE[mode];
  const dark = mode === "dark";
  const lift = (color: Rgb, amount: number) => (dark ? mix(color, WHITE, amount) : color);
  // Main buttons are filled with the colour itself, so the label picks dark or white ink.
  const fill = readable(accent, surface, dark ? 3 : 1.5);
  const darkInk = contrast(INK, fill) >= contrast(WHITE, fill);

  return {
    "--accent-200": channels(readable(lift(accent, 0.65), surface, 6)),
    "--accent-300": channels(readable(lift(accent, 0.3), surface, 4.7)),
    "--accent-400": channels(readable(accent, surface, 3)),
    "--accent-500": channels(mix(accent, BLACK, 0.22)),
    "--accent-glow": channels(accent),
    "--button-top": channels(darkInk ? mix(fill, WHITE, 0.28) : fill),
    "--button-base": channels(darkInk ? fill : mix(fill, BLACK, 0.16)),
    "--button-ink": channels(darkInk ? INK : WHITE),
    "--iri-1": channels(readable(lift(glow, 0.5), surface, 4.5)),
    "--iri-2": dark ? "246 243 234" : "32 44 41",
    "--iri-3": channels(readable(lift(shade, 0.5), surface, 4.5)),
    "--icon-theme": channels(readable(accent, surface, 4.5)),
    "--icon-custom": channels(readable(parseHex(appearance.customIconColor), surface, 4.5)),
  };
}

export interface LiquidColors {
  main: Rgb;
  shade: Rgb;
  glow: Rgb;
  light: boolean;
}

export function liquidColors(appearance: Appearance, mode: Mode): LiquidColors {
  const palette = paletteFor(appearance);
  const body = parseHex(palette.body ?? palette.accent);
  return {
    main: mode === "dark" ? shift(body, 0, 0.33) : body,
    shade: parseHex(palette.shade),
    glow: parseHex(palette.glow),
    light: mode === "light",
  };
}

const STORAGE_KEY = "vault.appearance";

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T => (allowed.includes(value as T) ? (value as T) : fallback);

/** Reads the saved look. Anything missing or damaged falls back to the default. */
export function loadAppearance(): Appearance {
  let saved: Partial<Record<keyof Appearance, unknown>> = {};
  try {
    saved = (JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "{}") as typeof saved | null) ?? {};
  } catch {
    // Storage is blocked or holds something unreadable.
  }
  const base = DEFAULT_APPEARANCE;
  return {
    theme: pick<ThemeId>(saved.theme, [...THEMES.map((item) => item.id), "custom"], base.theme),
    customColor: isHex(saved.customColor) ? saved.customColor : base.customColor,
    mode: pick(saved.mode, ["dark", "light", "system"], base.mode),
    iconStyle: pick(saved.iconStyle, ["line", "fine", "bold", "duotone"], base.iconStyle),
    iconColor: pick(saved.iconColor, ["type", "theme", "plain", "custom"], base.iconColor),
    customIconColor: isHex(saved.customIconColor) ? saved.customIconColor : base.customIconColor,
  };
}

/** What public/boot.js needs to colour the splash screen before the app has loaded. */
const SPLASH_KEY = "vault.splash";
const SPLASH_VARIABLES = ["--iri-1", "--accent-200", "--accent-500", "--accent-glow"];

function splashColors(appearance: Appearance, mode: Mode): Record<string, string> {
  return Object.fromEntries(Object.entries(cssVariables(appearance, mode)).filter(([name]) => SPLASH_VARIABLES.includes(name)));
}

export function saveAppearance(appearance: Appearance): void {
  const splash = { mode: appearance.mode, dark: splashColors(appearance, "dark"), light: splashColors(appearance, "light") };
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(appearance));
    localStorage.setItem(SPLASH_KEY, JSON.stringify(splash));
  } catch {
    // Private windows can refuse storage. The look still applies until the page closes.
  }
}
