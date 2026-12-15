/*
 * Purpose: Theme metadata, template labels, date formatting, byte formatting, and relative timestamp helpers.
 * Current Status: Complete and verified with Vitest & Vite build.
 * Updated: 2026-12-11
 */

export const TEMPLATE_META = {
  "theme:cream": {
    label: "Cream leaves",
    icon: "eco",
    cardBg: "bg-light-surface-container-low",
    cardBorder: "border-light-outline-variant",
    titleText: "text-light-primary",
    subText: "text-light-on-surface-variant",
    iconColor: "text-sage",
  },
  "theme:handmade": {
    label: "Hand-made photo",
    icon: "auto_stories",
    cardBg: "bg-light-surface-container-low",
    cardBorder: "border-light-outline-variant",
    titleText: "text-light-primary",
    subText: "text-light-on-surface-variant",
    iconColor: "text-leather",
  },
  "theme:classic": {
    label: "Classic parchment",
    icon: "menu_book",
    cardBg: "bg-[#fbf5e6]",
    cardBorder: "border-light-outline-variant",
    titleText: "text-light-primary",
    subText: "text-light-on-surface-variant",
    iconColor: "text-leather",
  },
  "theme:night": {
    label: "Night sky",
    icon: "dark_mode",
    cardBg: "bg-candlelight",
    cardBorder: "border-dark-outline-variant",
    titleText: "text-dark-on-surface",
    subText: "text-dark-on-surface-variant",
    iconColor: "text-dark-tertiary",
  },
  "theme:pastel": {
    label: "Blush bloom",
    icon: "local_florist",
    cardBg: "bg-light-primary-container",
    cardBorder: "border-light-outline-variant",
    titleText: "text-light-primary",
    subText: "text-light-on-surface-variant",
    iconColor: "text-light-primary",
  },
  "theme:grid": {
    label: "Bullet grid",
    icon: "grid_on",
    cardBg: "bg-light-surface-container-lowest",
    cardBorder: "border-light-outline-variant",
    titleText: "text-light-on-surface",
    subText: "text-light-on-surface-variant",
    iconColor: "text-light-on-surface-variant",
  },
};

export function getTemplateLabel(tpl, catalog = []) {
  if (!tpl) return "Cream leaves";
  if (TEMPLATE_META[tpl]) return TEMPLATE_META[tpl].label;
  const found = catalog.find((item) => item.id === tpl);
  if (found?.name) return found.name;
  if (tpl.startsWith("custom:")) {
    return tpl.slice(7).replace(/-[a-f0-9]{6}$/i, "").replace(/-/g, " ");
  }
  if (tpl.startsWith("img:")) return tpl.slice(4);
  return tpl;
}

export function findTemplateDef(tpl, catalog = []) {
  if (!tpl) return null;
  return catalog.find((item) => item.id === tpl) || null;
}

export function getTemplateMeta(tpl) {
  return TEMPLATE_META[tpl] || TEMPLATE_META["theme:cream"];
}

export const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

export const SHORT_DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export const FONT_SIZE_OPTIONS = [
  { key: "small", label: "Small" },
  { key: "normal", label: "Normal" },
  { key: "large", label: "Large" },
  { key: "xl", label: "XL" },
];

export const BODY_SCALE_MAP = {
  small: 0.82,
  normal: 1,
  large: 1.24,
  xl: 1.52,
};

export const COVER_SCALE_MAP = {
  small: 0.78,
  normal: 0.92,
  large: 1.08,
  xl: 1.24,
};

export function formatBalancedCoverTitle(title) {
  const clean = (title || "").trim();
  if (!clean) return "";
  if (clean.includes("\n")) return clean;
  const words = clean.split(/\s+/);
  if (words.length <= 1) return clean;
  if (words.length === 2) return `${words[0]}\n${words[1]}`;
  let bestSplit = 1;
  let bestDiff = Infinity;
  for (let k = 1; k < words.length; k += 1) {
    const l1 = words.slice(0, k).join(" ");
    const l2 = words.slice(k).join(" ");
    const diff = Math.abs(l1.length - l2.length);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestSplit = k;
    }
  }
  return `${words.slice(0, bestSplit).join(" ")}\n${words.slice(bestSplit).join(" ")}`;
}

export function getPagePhotos(page) {
  if (!page) return [];
  const list = Array.isArray(page.photo_urls)
    ? page.photo_urls.filter((u) => typeof u === "string" && u)
    : [];
  if (page.photo_url && !list.includes(page.photo_url)) {
    return [page.photo_url, ...list].slice(0, 3);
  }
  return list.slice(0, 3);
}

export const BACK_PHRASE_PRESETS = [
  "The End",
  "To be continued...",
  "Forever in my heart",
  "Moments to remember",
];

export function computeBackPhraseSize(text, sizeKey = "large") {
  const baseMap = { small: 6.4, normal: 8.4, large: 10.6, xl: 12.8 };
  const base = baseMap[sizeKey] || baseMap.large;
  const len = (text || "The End").trim().length;
  if (len <= 10) return `${base}cqh`;
  if (len <= 20) return `${(base * 0.82).toFixed(2)}cqh`;
  if (len <= 38) return `${(base * 0.65).toFixed(2)}cqh`;
  return `${(base * 0.52).toFixed(2)}cqh`;
}
export const DAY_LETTERS = ["M", "T", "W", "T", "F", "S", "S"];

export function formatSidebarDate(dateStr, dayIdx) {
  if (!dateStr) return "Entry";
  const parts = dateStr.split("/");
  if (parts.length === 3) {
    const dayNum = Number.parseInt(parts[0], 10);
    const monthNum = Number.parseInt(parts[1], 10);
    const mon = SHORT_MONTHS[monthNum - 1] || parts[1];
    const wd = dayIdx !== null && dayIdx !== undefined ? SHORT_DAYS[dayIdx] || "" : "";
    return `${dayNum} ${mon}${wd ? ` ${wd}` : ""}`;
  }
  return dateStr;
}

export function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatRelativeDate(isoStr) {
  if (!isoStr) return "just now";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return "recently";
  const diffDays = Math.floor((Date.now() - d.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "edited today";
  if (diffDays === 1) return "yesterday";
  if (diffDays < 7) return `${diffDays} days ago`;
  return d.toLocaleDateString();
}

const RAW_API_BASE =
  (typeof import.meta !== "undefined" && import.meta.env && import.meta.env.VITE_API_URL) || "";

export const API_BASE_URL = String(RAW_API_BASE).trim().replace(/\/+$/, "");

/**
 * Resolve backend-hosted /api, /uploads, and /templates paths against VITE_API_URL
 * when deployed across split origins (e.g. Cloudflare Pages + Render), while leaving
 * relative paths unchanged locally (Vite proxy) or in single-container Docker builds.
 */
export function resolveBackendUrl(url, baseOverride = API_BASE_URL) {
  if (!url || typeof url !== "string") return url;
  const base = String(baseOverride || "").trim().replace(/\/+$/, "");
  if (!base) return url;
  if (
    url.startsWith("http://") ||
    url.startsWith("https://") ||
    url.startsWith("blob:") ||
    url.startsWith("data:")
  ) {
    return url;
  }
  if (
    url.startsWith("/api/") ||
    url.startsWith("/uploads/") ||
    url.startsWith("/templates/")
  ) {
    return `${base}${url}`;
  }
  return url;
}
