import type { SecretType } from "@vault/types";
import type { CSSProperties } from "react";

const SHAPES = {
  home: "M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5.5h-5V20H5a1 1 0 0 1-1-1z",
  lock: "M6.5 10.5h11A1.5 1.5 0 0 1 19 12v6.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 18.5V12a1.5 1.5 0 0 1 1.5-1.5zM8 10.5V8a4 4 0 0 1 8 0v2.5M12 14.2v2",
  folder: "M4 7.5A1.5 1.5 0 0 1 5.5 6H10l2 2h6.5A1.5 1.5 0 0 1 20 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5z",
  terminal: "M6 5h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM8 10l2.4 2L8 14M12.8 14H16",
  shield: "M12 3.5 19 6.5v5.3c0 3.9-2.9 7-7 8.7-4.1-1.7-7-4.8-7-8.7V6.5zM9 12l2.2 2.2L15.2 10",
  settings: "M4 8h7.8M16.2 8H20M4 16h3.8M12.2 16H20M14 5.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4zM10 13.8a2.2 2.2 0 1 1 0 4.4 2.2 2.2 0 0 1 0-4.4z",
  search: "M11 4.5a6.5 6.5 0 1 1 0 13 6.5 6.5 0 0 1 0-13zM16 16l4 4",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6 6 18",
  check: "M5 12.5 10 17l9-10",
  chevron: "m9 5.5 6.5 6.5L9 18.5",
  updown: "m8 9.5 4-4 4 4M8 14.5l4 4 4-4",
  back: "M19 12H5M11 6l-6 6 6 6",
  copy: "M10 8.5h8a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 8.5 18v-8A1.5 1.5 0 0 1 10 8.5zM15.5 8.5V6A1.5 1.5 0 0 0 14 4.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5",
  eye: "M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6zM12 9.5a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z",
  eyeOff: "M4 4l16 16M9.5 6.4A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a17 17 0 0 1-3 3.6M6.3 7.7A16 16 0 0 0 2.5 12S6 18 12 18a9.3 9.3 0 0 0 4.2-1",
  edit: "M4.5 19.5l1-4L16 5l3 3L8.5 18.5zM13.5 7.5l3 3",
  rotate: "M5 12a7 7 0 0 1 12-4.9L19 9M19 4.5V9h-4.5M19 12a7 7 0 0 1-12 4.9L5 15M5 19.5V15h4.5",
  trash: "M5 7h14M10 7V4.5h4V7M6.5 7l.8 11.6A1.5 1.5 0 0 0 8.8 20h6.4a1.5 1.5 0 0 0 1.5-1.4L17.5 7M10 11v5M14 11v5",
  external: "M13 5h6v6M19 5l-8.5 8.5M16.5 14v4a1.5 1.5 0 0 1-1.5 1.5H6A1.5 1.5 0 0 1 4.5 18V9A1.5 1.5 0 0 1 6 7.5h4",
  dice: "M7 4.5h10A2.5 2.5 0 0 1 19.5 7v10a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 17V7A2.5 2.5 0 0 1 7 4.5zM9 9h.01M15 9h.01M12 12h.01M9 15h.01M15 15h.01",
  palette: "M12 4a8 8 0 1 0 0 16c1.4 0 2-.9 2-1.9 0-1.5-1-1.7-1-2.8 0-.9.7-1.5 1.7-1.5H16a4 4 0 0 0 4-4C20 6.5 16.4 4 12 4zM8 11.5h.01M11 8h.01M15 8.5h.01",
  menu: "M4 7.5h16M4 12h16M4 16.5h16",
  sun: "M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 3v1.5M12 19.5V21M3 12h1.5M19.5 12H21M5.6 5.6l1.1 1.1M17.3 17.3l1.1 1.1M5.6 18.4l1.1-1.1M17.3 6.7l1.1-1.1",
  moon: "M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  layers: "m12 4 8 4-8 4-8-4zM4 12l8 4 8-4M4 16l8 4 8-4",
  clock: "M12 4.5a7.5 7.5 0 1 1 0 15 7.5 7.5 0 0 1 0-15zM12 8v4l2.8 2",
  upload: "M12 16V5M7.5 9.5 12 5l4.5 4.5M5 19.5h14",
  key: "M8 10.5a3.5 3.5 0 1 1 0 7 3.5 3.5 0 0 1 0-7zM10.6 11.6 19 3.5M15.5 7l3 3",
  database: "M5 6.5C5 5 8 4 12 4s7 1 7 2.5S16 9 12 9 5 8 5 6.5zM5 6.5v11C5 19 8 20 12 20s7-1 7-2.5v-11M5 12c0 1.5 3 2.5 7 2.5s7-1 7-2.5",
  token: "M12 3.5 19.5 8v8L12 20.5 4.5 16V8zM12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6z",
  braces: "M9 5C7 5 6.5 6 6.5 7.5v2c0 1.5-.5 2.5-2 2.5 1.5 0 2 1 2 2.5v2C6.5 18 7 19 9 19M15 5c2 0 2.5 1 2.5 2.5v2c0 1.5.5 2.5 2 2.5-1.5 0-2 1-2 2.5v2c0 1.5-.5 2.5-2.5 2.5",
  cloud: "M7 18.5h10a4 4 0 0 0 .6-7.95A5.5 5.5 0 0 0 7 9.8a4.4 4.4 0 0 0 0 8.7z",
  document: "M7 4h7l4.5 4.5v10A1.5 1.5 0 0 1 17 20H7a1.5 1.5 0 0 1-1.5-1.5v-13A1.5 1.5 0 0 1 7 4zM14 4v4.5h4.5M9 13h6M9 16h4",
} as const;

export type IconName = keyof typeof SHAPES;

/** Closed outlines that can carry the soft fill of the duotone style. */
const SOLID: ReadonlySet<IconName> = new Set<IconName>(["home", "lock", "folder", "terminal", "shield", "layers", "copy", "eye", "dice", "clock", "key", "database", "token", "cloud", "document"]);

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      className={`icon shrink-0 ${SOLID.has(name) ? "icon-solid" : name === "more" ? "icon-dots" : ""} ${className}`}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={SHAPES[name]} />
    </svg>
  );
}

/** Colour and shape that identify each secret type everywhere in the app. */
export const TYPE_LOOK: Record<SecretType, { icon: IconName; hue: string }> = {
  password: { icon: "key", hue: "#9fd0ff" },
  ssh: { icon: "terminal", hue: "#7ef0c1" },
  database: { icon: "database", hue: "#7fdde8" },
  token: { icon: "token", hue: "#ffcf7d" },
  env: { icon: "braces", hue: "#ffb08e" },
  cloud: { icon: "cloud", hue: "#bccaff" },
  document: { icon: "document", hue: "#f5adc9" },
};

const MARK_SIZE = {
  sm: { box: "h-8 w-8 rounded-[0.65rem]", icon: "h-4 w-4" },
  md: { box: "h-10 w-10 rounded-[0.85rem]", icon: "h-[18px] w-[18px]" },
  lg: { box: "h-14 w-14 rounded-[1.15rem]", icon: "h-6 w-6" },
};

export function TypeMark({ type, size = "md" }: { type: SecretType; size?: keyof typeof MARK_SIZE }) {
  const { icon, hue } = TYPE_LOOK[type];
  return (
    <span
      className={`type-mark grid shrink-0 place-items-center ${MARK_SIZE[size].box}`}
      style={{ "--hue": hue } as CSSProperties}
    >
      <Icon name={icon} className={MARK_SIZE[size].icon} />
    </span>
  );
}
