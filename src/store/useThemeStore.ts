import { create } from "zustand";
import { persist } from "zustand/middleware";

export const themes = [
  { id: "sport-editorial", label: "Sport Editorial", description: "Clean white and electric yellow" },
  { id: "midnight-stadium", label: "Midnight Stadium", description: "Neutral graphite and crisp type" },
  { id: "volt-arena", label: "Volt Arena", description: "Warm glass and dark controls" },
] as const;

export type Theme = (typeof themes)[number]["id"];

const defaultTheme: Theme = "sport-editorial";

const normalizeTheme = (value: unknown): Theme => {
  if (value === "dark") return "midnight-stadium";
  return themes.find(({ id }) => value === id)?.id ?? defaultTheme;
};

const applyTheme = (theme: Theme) => {
  document.documentElement.dataset.theme = theme;
};

interface ThemeState {
  theme: Theme;
  setTheme: (theme: Theme) => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set) => ({
      theme: normalizeTheme(document.documentElement.dataset.theme),
      setTheme: (theme) => {
        applyTheme(theme);
        set({ theme });
      },
    }),
    {
      name: "instantwicket-theme-storage",
      partialize: ({ theme }) => ({ theme }),
      merge: (persisted, current) => {
        if (typeof persisted !== "object" || persisted === null || !("theme" in persisted)) {
          return current;
        }
        const theme = normalizeTheme(persisted.theme);
        applyTheme(theme);
        return { ...current, theme };
      },
    },
  ),
);
