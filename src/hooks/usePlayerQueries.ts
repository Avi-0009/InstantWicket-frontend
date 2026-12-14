import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../Api/Auth";
import type {
  PlayerMatchSummary,
  PlayerSearchResult,
} from "../types/api";

export interface PlayerStats {
  id: string;
  user_id?: string;
  name: string;
  phone_no?: string;
  batting_style?: string;
  bowling_style?: string;
  career_matches?: number;
  career_runs?: number;
  strike_rate?: number;
  career_wickets?: number;
  career_catches: number;
  career_runouts: number;
  career_stumpings: number;
  career_fours: number;
  career_sixes: number;
  economy: number;
  career_highest_score: number;
  career_thirties: number;
  career_fifties: number;
  career_hundreds: number;
  career_best_bowling_wickets: number;
  career_best_bowling_runs: number;
  career_mvps: number;
  career_total_points: number;
  career_maiden_overs?: number;
  career_balls_faced?: number;
  career_balls_bowled?: number;
  career_runs_conceded?: number;
  career_innings_batted?: number;
  career_innings_bowled?: number;
  career_not_outs?: number;
  career_ducks?: number;
  career_golden_ducks?: number;
  career_wides?: number;
  career_no_balls?: number;
}

export const fetchAllPlayerStatsApi = async (): Promise<PlayerStats[]> => {
  const response = await api.get("/player_stats");
  return response.data.player_stats || [];
};

export const searchPlayerStatsApi = async (
  query: string,
  publicOnly = false,
): Promise<PlayerSearchResult[]> => {
  // Encode, or a name containing & or # truncates the query server-side.
  const response = await api.get("/player_stats/search", {
    params: { q: query },
    ...(publicOnly ? { headers: { Authorization: false } } : {}),
  });
  return response.data.players || [];
};

export const fetchPlayerStatsByIdApi = async (
  playerId: string,
): Promise<PlayerStats> => {
  const response = await api.get(`/player_stats/${playerId}`);
  return response.data.player_stats;
};

/**
 * One request for a player's whole match history.
 *
 * This used to be done client-side: fetch 50 matches, then fire a scorecard
 * request per match to find out which ones the player appeared in.
 */
export const fetchPlayerMatchesApi = async (
  playerId: string,
  limit = 20,
  page = 1,
): Promise<PlayerMatchSummary[]> => {
  const response = await api.get(`/player_stats/${playerId}/matches`, {
    params: { limit, page },
  });
  return response.data.matches || [];
};

export const addGuestApi = async (payload: {
  name: string;
  phone_no: string;
}) => {
  const response = await api.post("/player_stats/guest", payload);
  return response.data;
};

// --- TANSTACK HOOKS ---

export const useAllPlayerStats = (enabled = true) =>
  useQuery({
    queryKey: ["allPlayerStats"],
    enabled,
    queryFn: fetchAllPlayerStatsApi,
    staleTime: 60_000,
  });

export const useSearchPlayerStats = (searchQuery: string, publicOnly = false) =>
  useQuery({
    queryKey: ["searchPlayerStats", searchQuery, publicOnly],
    queryFn: () => searchPlayerStatsApi(searchQuery, publicOnly),
    enabled: searchQuery.length > 0,
    staleTime: 30_000,
  });

export const usePlayerStats = (playerId: string | undefined) =>
  useQuery({
    queryKey: ["playerStats", playerId],
    queryFn: () => fetchPlayerStatsByIdApi(playerId as string),
    enabled: !!playerId,
    retry: false,
  });

export const usePlayerMatches = (playerId: string | undefined, limit = 20) =>
  useQuery({
    queryKey: ["playerMatches", playerId, limit],
    queryFn: () => fetchPlayerMatchesApi(playerId as string, limit),
    enabled: !!playerId,
    staleTime: 30_000,
  });

export const usePlayerHistory = (playerId: string | undefined, limit = 12) =>
  useInfiniteQuery({
    queryKey: ["playerHistory", playerId, limit],
    initialPageParam: 1,
    queryFn: ({ pageParam }) => fetchPlayerMatchesApi(playerId!, limit, pageParam),
    getNextPageParam: (rows, pages) => rows.length === limit ? pages.length + 1 : undefined,
    enabled: !!playerId,
    staleTime: 30_000,
  });

export function useAddGuest() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: addGuestApi,
    networkMode: "always",
    retry: false,
    onSuccess: () => {
      for (const key of ["setup-player-search", "searchPlayerStats", "allPlayerStats"]) {
        void client.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
