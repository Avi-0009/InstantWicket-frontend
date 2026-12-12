import { create } from "zustand";
import { persist } from "zustand/middleware";

export const navigationStyles = [
  { id: "classic", name: "Classic Dock", description: "Labeled tabs and a raised Create button." },
  { id: "capsule", name: "Floating Capsule", description: "A floating, icon-only bar." },
] as const;

export type NavigationStyle = (typeof navigationStyles)[number]["id"];

interface NavigationPreference {
  style: NavigationStyle;
  setStyle: (style: NavigationStyle) => void;
}

export const useNavigationPreference = create<NavigationPreference>()(
  persist(
    (set) => ({
      style: "classic",
      setStyle: (style) => set({ style }),
    }),
    {
      name: "instantwicket-navigation-style",
      partialize: ({ style }) => ({ style }),
      merge: (saved, current) => ({
        ...current,
        style: typeof saved === "object" && saved !== null && "style" in saved &&
          saved.style === "capsule" ? "capsule" : "classic",
      }),
    },
  ),
);
