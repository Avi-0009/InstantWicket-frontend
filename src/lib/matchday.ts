import type { LiveScoreboard, Match } from "@/types/api";

export interface MatchTeam {
  id: string;
  name: string;
  runs: number | null;
  wickets: number | null;
  balls: number | null;
  hasInnings: boolean;
}

export function canScore(match: Match, userId: string | undefined) {
  return match.status === "ongoing" && !!userId &&
    (match.created_by === userId || match.umpire_id === userId);
}

export function isUnderway(match: Match) {
  return typeof match.score === "number" ||
    [match.team_a_balls, match.team_b_balls, match.team_a_score, match.team_b_score,
      match.team_a_wickets, match.team_b_wickets].some((value) => value !== null && value > 0);
}

export function statusLabel(match: Match) {
  if (match.status === "completed") return "Final";
  if (match.status === "abandoned") return "Abandoned";
  if (match.status === null) return "Status unavailable";
  return isUnderway(match) ? "Live" : "Not started";
}

export function matchTeams(match: Match, live?: LiveScoreboard | null): MatchTeam[] {
  // The list query returns zero totals for a side without an innings.
  // Use the toss and stored chase target to identify a genuine zero at the crease.
  const playingTeams = [match.team_a_id, match.team_b_id];
  const tossWinner = match.toss_winner_team_id;
  const knowBattingOrder = !!tossWinner && playingTeams.includes(tossWinner) && !!match.toss_decision;
  const firstBatting = !knowBattingOrder ? null : match.toss_decision === "bat"
    ? tossWinner : playingTeams.find((id) => id !== tossWinner);
  const target = live ? live.target_runs : match.target;
  const bothStarted = typeof target === "number" && target > 0 && (isUnderway(match) || !!live);

  return [
    { id: match.team_a_id, name: match.team_a_name, runs: match.team_a_score, wickets: match.team_a_wickets, balls: match.team_a_balls },
    { id: match.team_b_id, name: match.team_b_name, runs: match.team_b_score, wickets: match.team_b_wickets, balls: match.team_b_balls },
  ].map((team) => {
    if (live?.batting_team_id === team.id) {
      return { ...team, runs: live.current_score, wickets: live.wickets, balls: live.legal_balls, hasInnings: true };
    }
    return {
      ...team,
      hasInnings: (team.runs !== null && (team.id === match.team_a_id ? match.team_b_score : match.team_a_score) === null) || bothStarted || [team.runs, team.wickets, team.balls].some((value) => value !== null && value > 0) ||
        (!live && isUnderway(match) && team.id === firstBatting),
    };
  });
}

export function getChase(match: Match, live?: LiveScoreboard | null) {
  if (match.status !== "ongoing") return null;
  const target = live ? live.target_runs : match.target;
  const score = live ? live.current_score : match.score;
  const balls = live ? live.legal_balls : match.legal_balls;
  if (typeof target !== "number" || target <= 0 || typeof score !== "number" || score < 0 ||
      typeof balls !== "number" || balls < 0 || match.overs_limit <= 0) return null;
  return {
    target,
    needed: Math.max(0, target - score),
    remaining: Math.max(0, match.overs_limit * 6 - balls),
    progress: Math.min(1, score / target),
  };
}

export function matchResult(match: Match) {
  if (match.result_type === "no_result") return "No result";
  if (match.result_type === "tie") return "Match tied";
  const winner = matchTeams(match).find(({ id }) => id === match.winner_team_id);
  if (winner && match.result_margin && (match.result_type === "runs" || match.result_type === "wickets")) {
    const unit = match.result_type === "runs" ? "run" : "wicket";
    return winner.name + " won by " + match.result_margin + " " + unit + (match.result_margin === 1 ? "" : "s");
  }
  if (winner) return winner.name + " won";
  // Completed matches with no innings evidence can be closed manually.
  const [first, second] = matchTeams(match);
  if (first.hasInnings && second.hasInnings && first.runs !== null && first.runs === second.runs) return "Match tied";
  return "Match complete";
}
