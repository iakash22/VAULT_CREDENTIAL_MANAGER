/* global document, localStorage, matchMedia */
// Runs before the first paint, so the splash screen already has the saved colours.
// AppearanceProvider writes "vault.splash" and sets everything again once the app starts.
try {
  const { mode, dark, light } = JSON.parse(localStorage.getItem("vault.splash"));
  const isLight = mode === "system" ? matchMedia("(prefers-color-scheme: light)").matches : mode === "light";
  document.documentElement.dataset.mode = isLight ? "light" : "dark";
  for (const [name, value] of Object.entries(isLight ? light : dark)) {
    document.documentElement.style.setProperty(name, value);
  }
  document.querySelector('meta[name="theme-color"]').content = isLight ? "#e9eeec" : "#090b0c";
  document.querySelector('meta[name="color-scheme"]').content = isLight ? "light" : "dark";
} catch {
  // First visit, or storage is blocked: the default colours in index.html apply.
}
