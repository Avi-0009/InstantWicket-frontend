import type { PlayerMatchSummary } from "../types/api";

export const rate = (runs: number, balls: number, factor = 1) =>
  Number.isFinite(runs) && Number.isFinite(balls) && balls > 0 ? runs * factor / balls : null;
export const hasBowled = (match: PlayerMatchSummary) => match.balls_bowled > 0 || match.runs_conceded > 0 || match.wickets_taken > 0;
export const boundarySplit = (runs: number, fours: number, sixes: number) => {
  if (![runs, fours, sixes].every((value) => Number.isFinite(value) && value >= 0)) return null;
  const fourRuns = fours * 4, sixRuns = sixes * 6;
  return fourRuns + sixRuns <= runs ? [fourRuns, sixRuns, runs - fourRuns - sixRuns] : null;
};
export const hasFielded = (match: PlayerMatchSummary) => [match.catches, match.runouts, match.stumpings].every(Number.isFinite);
