export interface DeliveryReceipt {
  delivery_id: string;
  delivery_seq: number;
  replayed: boolean;
  undone: boolean;
}

export interface CricketPoint {
  id: string;
  position: number;
  legal_balls: number;
  runs: number;
  wickets: number;
  wicket: boolean;
  current_rate: number | null;
  required_rate: number | null;
}

export interface RecordedOver {
  outcomes?: { dot:number; wicket:number; boundary:number; in_play:number; illegal:number; unclassified:number; legal_dots:number; bat_boundaries:number };
  number: number;
  runs: number;
  wickets: number;
  legal_balls: number;
}

export interface Partnership {
  a: string;
  b: string;
  a_runs: number;
  b_runs: number;
  extras: number;
  runs: number;
  legal_balls: number;
  end: string;
}

export interface FallOfWicket {
  id: string;
  player: string;
  dismissal: string | null;
  over: number;
  ball: number;
  score: number | null;
  number: number | null;
}

export interface InningsAnalytics {
  id: string;
  team_id: string;
  team: string;
  number: number;
  status: string;
  completion_reason: string | null;
  score: number | null;
  wickets: number | null;
  legal_balls: number | null;
  target: number | null;
  coverage: "complete" | "partial" | "scorecard_only" | "none";
  capped: boolean;
  points: CricketPoint[];
  overs: RecordedOver[];
  breakdown: Record<string, number>;
  partnerships: Partnership[];
  falls: FallOfWicket[];
}

export interface RecordedDelivery {
  score_after?: number | null;
  wickets_after?: number | null;
  legal_balls_after?: number | null;
  id: string;
  sequence: number;
  over: number;
  ball: number;
  legal: boolean | null;
  batter: string;
  partner: string;
  bowler: string;
  bat_runs: number | null;
  extras: number | null;
  extra_type: string | null;
  runs: number | null;
  boundary: number | null;
  wicket: boolean | null;
  dismissal: string | null;
  out_player: string;
  fielder: string;
  free_hit: boolean | null;
  recorded_at: string | null;
}

export interface DeliveryPage {
  deliveries: RecordedDelivery[];
  next_before: number | null;
}
