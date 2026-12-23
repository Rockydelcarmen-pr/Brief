// Light / dark mode. The choice is a preference for this computer, like the recent-folders list,
// so it lives in localStorage and never in a brief file (briefs are shared through the site repos).
// The CSS has one dark block, keyed on <html data-theme="dark">; "system" is resolved here.
import { useEffect, useState } from "react";

export const THEMES = ["light", "dark", "system"] as const;
export type Theme = (typeof THEMES)[number];

const KEY = "brief-theme";
const darkQuery = () => window.matchMedia("(prefers-color-scheme: dark)");

export function parseTheme(raw: string | null): Theme {
  return THEMES.includes(raw as Theme) ? (raw as Theme) : "system";
}

export function resolveTheme(theme: Theme, systemDark: boolean): "light" | "dark" {
  return theme === "system" ? (systemDark ? "dark" : "light") : theme;
}

function paint(theme: Theme) {
  document.documentElement.dataset.theme = resolveTheme(theme, darkQuery().matches);
}

/** Called once before React renders, so the first frame already has the right colors. */
export function applySavedTheme() {
  paint(parseTheme(localStorage.getItem(KEY)));
}

export function useTheme(): [Theme, (t: Theme) => void] {
  const [theme, setTheme] = useState<Theme>(() => parseTheme(localStorage.getItem(KEY)));

  useEffect(() => {
    localStorage.setItem(KEY, theme);
    paint(theme);
    if (theme !== "system") return;
    // Follow Windows when it switches between light and dark while the app is open.
    const q = darkQuery();
    const follow = () => paint(theme);
    q.addEventListener("change", follow);
    return () => q.removeEventListener("change", follow);
  }, [theme]);

  return [theme, setTheme];
}
