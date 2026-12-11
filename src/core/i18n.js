import ku from "../locales/ku.js";
import en from "../locales/en.js";
import ar from "../locales/ar.js";
export const locales = { ku, en, ar };
export const normalizeLocale = (value) => value === "ckb" ? "ku" : ["ku", "en", "ar"].includes(value) ? value : "ku";
export function setLocale(value) { const locale = normalizeLocale(value); if (typeof document !== "undefined") { document.documentElement.lang = locale; document.documentElement.dir = locale === "en" ? "ltr" : "rtl"; } return locale; }
export const translate = (key, locale = "ku") => locales[normalizeLocale(locale)]?.[key] ?? locales.ku[key] ?? key;
