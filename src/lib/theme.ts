// Theme choice helpers. The account stores the choice (users.theme); localStorage keeps a copy for the pre-paint script.
// layout.tsx carries a copy of this logic as an inline script so the theme applies before first paint.
export type ThemeChoice = "light" | "dark" | "system";
export type EffectiveTheme = "light" | "dark";

export const THEME_KEY = "mma_theme";

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

export function parseTheme(value: unknown): ThemeChoice {
  return isThemeChoice(value) ? value : "system";
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): EffectiveTheme {
  return choice === "system" ? (prefersDark ? "dark" : "light") : choice;
}

// Browser-only helpers; they guard against a missing window or blocked storage.
export function readStoredTheme(): ThemeChoice {
  try {
    return parseTheme(window.localStorage.getItem(THEME_KEY));
  } catch {
    return "system";
  }
}

export function prefersDark(): boolean {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export function saveTheme(choice: ThemeChoice): void {
  try {
    window.localStorage.setItem(THEME_KEY, choice);
  } catch {
    // Storage blocked: the choice still applies for this page view.
  }
  document.documentElement.dataset.theme = resolveTheme(choice, prefersDark());
}
