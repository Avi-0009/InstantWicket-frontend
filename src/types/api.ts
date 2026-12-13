/**
 * Shapes returned by the Go API.
 *
 * These exist so components stop typing props as `any`. Field names match the
 * JSON tags in the backend's models package; optional markers reflect columns
 * that are genuinely nullable there.
 */

export type MatchStatus = "ongoing" | "completed" | "abandoned";

export interface MatchPlayer {
  id: string;
  team_id: string;
  name: string;
  is_common_player: boolean | null;
  is_captain: boolean | null;
  is_wicket_keeper: boolean | null;
  is_retired: boolean | null;
  returned_to_play: boolean | null;
}

export interface Match {
  id: string;
  team_a_id: string;
  team_a_name: string;
  team_a_players: MatchPlayer[] | null;
  team_b_id: string;
  team_b_name: string;
  team_b_players: MatchPlayer[] | null;
  toss_winner_team_id: string | null;
  toss_decision: "bat" | "bowl" | "" | null;
  allow_common_player: boolean | null;
  allow_solo_batting: boolean | null;
  overs_limit: number;
  status: MatchStatus | null;
  winner_team_id: string | null;
  result_type?: "runs" | "wickets" | "tie" | "no_result" | null;
  result_margin?: number | null;
  man_of_match: string | null;
  worst_player: string | null;
  umpire_id: string | null;
  created_by: string;
  umpire_name: string | null;
  creator_name: string | null;
  created_at: string | null;
  updated_at: string | null;
  /** Live figures for the innings in progress, null before the first ball. */
  score: number | null;
  wickets: number | null;
  legal_balls: number | null;
  target: number | null;
  striker_name: string | null;
  non_striker_name: string | null;
  bowler_name: string | null;
  team_a_score: number | null;
  team_a_wickets: number | null;
  team_a_balls: number | null;
  team_b_score: number | null;
  team_b_wickets: number | null;
  team_b_balls: number | null;
}

export interface MatchesResponse {
  matches: Match[];
  page: number;
  limit: number;
  total: number;
  has_more: boolean;
}

export interface ScorecardEntry {
  team_id: string;
  player_id: string;
  player_name: string;
  runs_scored: number;
  balls_played: number;
  fours: number;
  sixes: number;
  is_out: boolean;
  batting_status: string;
  runs_conceded: number;
  wickets_taken: number;
  balls_bowled: number;
  maidens: number;
  wides: number;
  no_balls: number;
  catches: number;
  runouts: number;
  stumpings: number;
}

/** One row of a player's match history, from /player_stats/:id/matches. */
export interface PlayerMatchSummary {
  recorded_bowling_dismissals?: Record<string, number>;
  dismissals?: number;
  fours?: number | null;
  sixes?: number | null;
  match_id: string;
  status: MatchStatus;
  created_at: string | null;
  overs_limit: number;
  team_a_name: string;
  team_b_name: string;
  team_a_id: string;
  team_b_id: string;
  winner_team_id: string | null;
  team_id: string;
  runs_scored: number;
  balls_played: number;
  is_out: boolean;
  wickets_taken: number;
  balls_bowled: number;
  runs_conceded: number;
  catches: number;
  runouts: number;
  stumpings: number;
  has_batted: boolean;
  is_mvp: boolean;
}

export interface PlayerSearchResult {
  player_id: string;
  user_id?: string;
  name: string;
  /** Masked by the API to the last four digits. */
  phone_no?: string;
  career_runs: number;
  career_wickets: number;
}

export interface LiveScoreboard {
  innings_status?: string;
  completion_reason?: string | null;
  innings_no?: number;
  latest_delivery_id?: string | null;
  latest_delivery_seq?: number | null;
  previous_delivery_id?: string | null;
  latest_boundary?: number | null;
  latest_wicket?: boolean | null;
  latest_extra_type?: string | null;
  next_free_hit?: boolean | null;

  match_id: string;
  innings_id: string;
  batting_team_id: string;
  bowling_team_id: string;
  current_score: number;
  wickets: number;
  legal_balls: number;
  target_runs: number | null;
  striker_id: string | null;
  striker_name: string;
  striker_runs: number;
  striker_balls: number;
  non_striker_id: string | null;
  non_striker_name: string;
  non_striker_runs: number;
  non_striker_balls: number;
  bowler_id: string | null;
  bowler_name: string;
  bowler_runs: number;
  bowler_wickets: number;
  partnership_runs: number;
  partnership_balls: number;
  recent_balls: string[] | null;
}
