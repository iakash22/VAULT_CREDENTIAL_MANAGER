/** Set when the web app is built. Both are public, so only use an address meant to be seen. */
const email = import.meta.env.VITE_SUPPORT_EMAIL?.trim() ?? "";
const url = import.meta.env.VITE_SUPPORT_URL?.trim() ?? "";

export const SUPPORT_EMAIL = /^[^\s@]+@[^\s@]+$/.test(email) ? email : null;
export const SUPPORT_URL = /^https?:\/\//.test(url) ? url : null;
