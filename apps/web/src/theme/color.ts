export type Rgb = [number, number, number];

export const WHITE: Rgb = [255, 255, 255];
export const BLACK: Rgb = [0, 0, 0];

export function isHex(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function parseHex(hex: string): Rgb {
  const value = parseInt(hex.slice(1), 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

export function toHex(color: Rgb): string {
  return `#${color.map((part) => Math.round(part).toString(16).padStart(2, "0")).join("")}`;
}

/** Space-separated channels, so CSS can add its own opacity. */
export function channels(color: Rgb): string {
  return color.map(Math.round).join(" ");
}

export function mix(from: Rgb, to: Rgb, amount: number): Rgb {
  return from.map((part, index) => part + (to[index]! - part) * amount) as Rgb;
}

function luminance(color: Rgb): number {
  const [r, g, b] = color.map((part) => {
    const value = part / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, from 1 to 21. */
export function contrast(first: Rgb, second: Rgb): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((a, b) => b - a) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

/** Nudges a colour away from its background until it reaches the contrast ratio. */
export function readable(color: Rgb, background: Rgb, ratio: number): Rgb {
  const target = luminance(background) > 0.35 ? BLACK : WHITE;
  let result = color;
  for (let amount = 0.04; contrast(result, background) < ratio && amount <= 1; amount += 0.04) {
    result = mix(color, target, amount);
  }
  return result;
}

/** Turns the hue by some degrees, optionally setting a new lightness (0 to 1). */
export function shift(color: Rgb, degrees: number, lightness?: number): Rgb {
  const [r, g, b] = color.map((part) => part / 255) as Rgb;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;
  const s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (delta > 0) {
    h = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  }
  const hue = (((h * 60 + degrees) % 360) + 360) % 360;
  const level = lightness ?? l;
  const reach = s * Math.min(level, 1 - level);
  const channel = (offset: number) => {
    const k = (offset + hue / 30) % 12;
    return 255 * (level - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
  };
  return [channel(0), channel(8), channel(4)];
}
