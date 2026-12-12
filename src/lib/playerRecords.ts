import type { PlayerMatchSummary } from "../types/api";

const integer = new Intl.NumberFormat();
export function recorded(value: number | null | undefined) {
  return typeof value === "number" && Number.isFinite(value) ? integer.format(value) : "—";
}
export function ratio(value: number | null | undefined, denominator: number | null | undefined, factor = 1) {
  return typeof value === "number" && Number.isFinite(value) && typeof denominator === "number" && Number.isFinite(denominator) && denominator > 0
    ? (value * factor / denominator).toFixed(2) : "—";
}
export function uniqueMatchHistory(pages: PlayerMatchSummary[][]) {
  const rows = new Map<string, PlayerMatchSummary>();
  for (const row of pages.flat()) if (!rows.has(row.match_id)) rows.set(row.match_id, row);
  return [...rows.values()];
}
