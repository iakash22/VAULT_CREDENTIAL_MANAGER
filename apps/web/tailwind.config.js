const themed = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Figtree Variable", "system-ui", "sans-serif"],
        mono: ["Geist Mono Variable", "ui-monospace", "monospace"],
      },
      colors: {
        // Values live in index.css (light and dark) and theme/themes.ts (accent).
        // "white" tints and "black" wells flip with the mode, so bg-white/10 works in both.
        white: themed("line"),
        black: themed("well"),
        void: themed("void"),
        pane: themed("pane"),
        fg: themed("fg"),
        mute: themed("mute"),
        faint: themed("faint"),
        accent: { 200: themed("accent-200"), 300: themed("accent-300"), 400: themed("accent-400"), 500: themed("accent-500") },
        coral: { 200: themed("coral-200"), 300: themed("coral-300"), 400: themed("coral-400") },
        amber: { 300: themed("amber-300") },
      },
      borderRadius: { panel: "1.75rem" },
    },
  },
  plugins: [],
};
