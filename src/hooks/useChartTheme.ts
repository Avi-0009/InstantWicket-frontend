import { useReducedMotion } from "framer-motion";
import { useThemeStore } from "@/store/useThemeStore";

export function useChartTheme() {
  // The subscription redraws canvas charts when CSS tokens change.
  const theme = useThemeStore((state) => state.theme);
  const reducedMotion = useReducedMotion();
  const styles = getComputedStyle(document.documentElement);
  const token = (name: string) => styles.getPropertyValue(name).trim();
  return {
    theme,
    text: token("--muted-foreground"),
    grid: token("--chart-grid"),
    surface: token("--surface"),
    series: ["one", "two", "three", "four", "five"].map((series) => token(`--chart-${series}`)),
    animation: reducedMotion ? false as const : { duration: 220 },
  };
}
