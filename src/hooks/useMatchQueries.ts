import { useQuery } from "@tanstack/react-query";
import { api } from "../Api/Auth";
import type { Match, MatchesResponse, MatchStatus } from "../types/api";

export const fetchMatchesApi = async (
  page = 1,
  limit = 10,
  status?: MatchStatus | "all",
): Promise<MatchesResponse> => {
  const response = await api.get("/matches", {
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
) =>
  useQuery({
    queryKey: ["matches", page, limit, status],
    queryFn: () => fetchMatchesApi(page, limit, status),
    placeholderData: (previousData) => previousData, // Prevents flickering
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
  });
