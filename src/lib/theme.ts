// Theme choice helpers. The account stores the choice (users.theme); localStorage keeps a copy for the pre-paint script.
// layout.tsx carries a copy of this logic as an inline script so the theme applies before first paint.
export type ThemeChoice = "light" | "dark" | "system";
export type EffectiveTheme = "light" | "dark";

export const THEME_KEY = "mma_theme";
// Light is the default for every page. A learner can still pick Dark or System in Settings.
export const DEFAULT_THEME: ThemeChoice = "light";

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

export function parseTheme(value: unknown): ThemeChoice {
  return isThemeChoice(value) ? value : DEFAULT_THEME;
}

export function resolveTheme(choice: ThemeChoice, prefersDark: boolean): EffectiveTheme {
  return choice === "system" ? (prefersDark ? "dark" : "light") : choice;
}

// Browser-only helpers; they guard against a missing window or blocked storage.
export function readStoredTheme(): ThemeChoice {
  try {
    return parseTheme(window.localStorage.getItem(THEME_KEY));
  } catch {
    return DEFAULT_THEME;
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

// The theme a page should show. Demo accounts are always light, whatever is stored. A signed-in learner's account
// choice wins over the browser copy; the browser copy is used only when nobody is signed in.
export function effectiveTheme(user: { isDemo?: boolean; theme?: ThemeChoice } | null, stored: ThemeChoice, prefersDarkNow = false): EffectiveTheme {
  if (user?.isDemo) return "light";
  return resolveTheme(user ? (user.theme ?? DEFAULT_THEME) : stored, prefersDarkNow);
}

// Applies the theme for the signed-in user, keeps the pre-paint copy in localStorage in step, and follows the OS
// while the choice is system. Returns a cleanup function. Demo accounts write "light" to the copy, so the next
// load paints light before the account arrives.
export function applyUserTheme(user: { isDemo?: boolean; theme?: ThemeChoice } | null): () => void {
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  const apply = () => {
    document.documentElement.dataset.theme = effectiveTheme(user, readStoredTheme(), mq.matches);
  };
  if (user) {
    try {
      window.localStorage.setItem(THEME_KEY, user.isDemo ? "light" : (user.theme ?? DEFAULT_THEME));
    } catch {
      // Storage blocked: the theme still applies for this page view.
    }
  }
  apply();
  mq.addEventListener("change", apply);
  return () => mq.removeEventListener("change", apply);
}
