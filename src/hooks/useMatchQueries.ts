import { useQuery } from "@tanstack/react-query";
import { api } from "../Api/Auth";
import { useAuthStore } from "@/store/useAuthStore";
import type { LiveScoreboard, Match, MatchesResponse, MatchStatus } from "../types/api";

export const fetchMatchesApi = async (
  page = 1,
  limit = 10,
  status?: MatchStatus | "all",
  signal?: AbortSignal,
): Promise<MatchesResponse> => {
  const response = await api.get<MatchesResponse>("/matches", {
    signal,
    // "all" is the absence of a filter, not a status the API knows about.
    params: {
      page,
      limit,
      ...(status && status !== "all" ? { status } : {}),
    },
  });
  return response.data;
};

export const useMatches = (
  page = 1,
  limit = 10,
  status: MatchStatus | "all" = "all",
  options: { refetchInterval?: number | false; keepPrevious?: boolean; enabled?: boolean } = {},
) =>
  useQuery({
    queryKey: ["matches", page, limit, status],
    queryFn: ({ signal }) => fetchMatchesApi(page, limit, status, signal),
    enabled: options.enabled,
    refetchInterval: options.refetchInterval,
    placeholderData: options.keepPrevious === false ? undefined : (previousData) => previousData,
  });

export const homepageMatchesKey = ["homepageMatches"] as const;

export function useHomepageMatches(userId: string | undefined, page: number, limit: number, status: MatchStatus | "all",
  options: { refetchInterval?: number | false; enabled?: boolean } = {}) {
  return useQuery({
    queryKey: [...homepageMatchesKey, userId, page, limit, status],
    enabled: !!userId && options.enabled !== false,
    refetchInterval: options.refetchInterval,
    queryFn: async ({ signal }) => {
      const before = useAuthStore.getState();
      if (!before.isAuthenticated || !before.token || before.user?.id !== userId) throw new Error("Sign in to load your matches.");
      const { data } = await api.get<MatchesResponse>("/matches/mine", {
        signal, params: { page, limit, ...(status !== "all" ? { status } : {}) },
      });
      const after = useAuthStore.getState();
      if (after.token !== before.token || after.user?.id !== userId) throw new Error("The active session changed.");
      return data;
    },
  });
}

export const useMatchLive = (matchId: string | undefined, refetchInterval: number | false) =>
  useQuery({
    queryKey: ["liveScoreboard", matchId],
    enabled: !!matchId,
    refetchInterval,
    queryFn: async ({ signal }) => {
      const { data } = await api.get<Partial<LiveScoreboard>>(`/scoring/live/${matchId}`, { signal });
      // The endpoint returns an empty object for a fixture with no innings.
      return data?.innings_id ? data as LiveScoreboard : null;
    },
  });

export const fetchSingleMatchApi = async (matchId: string): Promise<Match> => {
  const response = await api.get(`/matches/${matchId}`);
  return response.data.match;
};

export const useSingleMatch = (matchId: string) =>
  useQuery({
    queryKey: ["match", matchId],
    queryFn: () => fetchSingleMatchApi(matchId),
    enabled: !!matchId,
    refetchInterval: (query) => query.state.data?.status === "ongoing" && document.visibilityState === "visible" ? 10000 : false,
  });
