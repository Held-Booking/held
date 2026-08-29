export const THEME_COOKIE = "held_theme";
export const THEMES = ["dark", "light"] as const;
export const DASH_THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];
export type DashTheme = (typeof DASH_THEMES)[number];

export const THEME_COLORS = {
  dark: "#11141a",
  light: "#f6f7f9",
} as const;

export function isTheme(value: string | undefined | null): value is Theme {
  return value === "dark" || value === "light";
}

export function isDashTheme(value: string | undefined | null): value is DashTheme {
  return value === "light" || value === "dark" || value === "system";
}

export type ResolvedDashTheme = "light" | "dark";

export function resolvedDashTheme(
  pref: DashTheme,
  systemDark?: boolean,
): ResolvedDashTheme {
  if (pref === "light" || pref === "dark") return pref;
  if (typeof systemDark === "boolean") return systemDark ? "dark" : "light";
  if (typeof window === "undefined") return "light";
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function paintDashTheme(pref: DashTheme) {
  if (typeof document === "undefined") return;
  const root = document.getElementById("dash-app");
  if (!root) return;
  const resolved = resolvedDashTheme(pref);
  root.setAttribute("data-theme", resolved);
  root.setAttribute("data-theme-pref", pref);
  root.style.colorScheme = resolved;
}

export function nextTheme(theme: Theme): Theme {
  return theme === "light" ? "dark" : "light";
}
