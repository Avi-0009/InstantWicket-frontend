import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, Inbox, ChevronDown } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import PageHeader from "../components/common/PageHeader";
import { fetchMatchesApi } from "../hooks/useMatchQueries";
import { getOvers } from "../utils/helpers";
import type { Match, MatchStatus } from "../types/api";

const PAGE_SIZE = 10;

/**
 * Tabs map onto the statuses the API actually stores. An "upcoming" tab used
 * to be offered here, but no match is ever written with that status, so it
 * was permanently empty.
 */
const TABS: { id: MatchStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  { id: "ongoing", label: "Live" },
  { id: "completed", label: "Completed" },
  { id: "abandoned", label: "Abandoned" },
];

const describeMatch = (match: Match): string => {
  if (match.status === "completed") {
    if (!match.winner_team_id) return "Match Tied / Drawn";
    const winnerName =
      match.winner_team_id === match.team_a_id
        ? match.team_a_name
        : match.team_b_name;
    return "\u{1F3C6} " + winnerName + " won the match";
  }

  if (!match.toss_winner_team_id) return "Toss not decided";
  const tossWinnerName =
    match.toss_winner_team_id === match.team_a_id
      ? match.team_a_name
      : match.team_b_name;
  return "Toss won by " + tossWinnerName;
};

const MatchesListPage = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<MatchStatus | "all">("all");

  // Filtering happens server-side now. The old version filtered whichever
  // pages had already been loaded, so "Completed" only ever showed completed
  // matches that happened to fall in the first page or two.
  const {
    data,
    isLoading: isLoadingInitial,
    isError,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey: ["matchesList", activeTab],
    queryFn: ({ pageParam }) =>
      fetchMatchesApi(pageParam, PAGE_SIZE, activeTab),
    initialPageParam: 1,
    getNextPageParam: (lastPage, allPages) =>
      lastPage.has_more ? allPages.length + 1 : undefined,
  });

  const filteredMatches: Match[] =
    data?.pages.flatMap((page) => page.matches) ?? [];

  return (
    <main className="p-4 md:p-6 max-w-4xl mx-auto w-full pb-24 bg-background min-h-screen transition-colors duration-200">
      <PageHeader title="Matches" backUrl="/" />

      {/* Filter Tabs */}
      <div className="bg-card border border-border p-1 rounded-xl flex gap-1 mb-6 overflow-x-auto no-scrollbar shadow-sm transition-colors">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold capitalize transition-all whitespace-nowrap ${
              activeTab === tab.id
                ? "bg-border text-primary shadow-sm border border-border"
                : "text-muted-foreground hover:bg-card-hover hover:text-foreground"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Loading State */}
      {isLoadingInitial ? (
        <div className="flex flex-col items-center justify-center py-20 text-primary">
          <Activity className="animate-spin w-8 h-8 mb-4" />
          <p className="text-sm font-bold animate-pulse">Loading Matches...</p>
        </div>
      ) : isError ? (
        /* Error State */
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div className="bg-destructive/15 text-destructive p-4 rounded-full mb-4">
            <Activity className="w-8 h-8" />
          </div>
          <h3 className="text-foreground font-bold text-lg mb-2">
            Oops! Something went wrong.
          </h3>
          <p className="text-muted-foreground text-sm">
            Failed to load matches from the server.
          </p>
        </div>
      ) : filteredMatches.length === 0 ? (
        /* Beautiful Empty State */
        <div className="flex flex-col items-center justify-center py-20 text-center bg-card border border-border rounded-xl border-dashed transition-colors">
          <div className="bg-border/50 p-4 rounded-full mb-4">
            <Inbox className="w-10 h-10 text-primary" />
          </div>
          <h3 className="text-foreground font-bold text-lg mb-2">
            No Matches Found
          </h3>
          <p className="text-muted-foreground text-sm mb-6 max-w-sm px-4">
            {activeTab === "all"
              ? "You haven't created or participated in any matches yet. Start a new game to see it here!"
              : `There are no ${activeTab === "ongoing" ? "live" : activeTab} matches at the moment.`}
          </p>
          {activeTab === "all" && (
            <button
              onClick={() => navigate("/new-match")}
              className="bg-primary text-white px-6 py-2.5 rounded-lg font-bold hover:bg-primary-hover transition-all shadow-[0_0_15px_rgba(15,175,154,0.3)]"
            >
              Start a New Match
            </button>
          )}
        </div>
      ) : (
        /* Real Matches List */
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-8">
            {filteredMatches.map((match) => {
              const isCompleted = match.status === "completed";
              const isOngoing = match.status === "ongoing";
              const resultText = describeMatch(match);

              return (
                <div
                  key={match.id}
                  onClick={() => navigate(`/match/${match.id}`)}
                  className="bg-card border border-border rounded-xl p-5 hover:border-primary/50 hover:bg-card-hover transition-all cursor-pointer shadow-sm relative overflow-hidden group flex flex-col h-full"
                >
                  {/* Status Badge */}
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-xs font-bold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                      {match.overs_limit} OVERS
                    </span>

                    {isOngoing && (
                      <div className="bg-destructive/15 text-destructive px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1 border border-destructive/20">
                        <span className="w-1.5 h-1.5 rounded-full bg-destructive animate-pulse"></span>{" "}
                        LIVE
                      </div>
                    )}
                    {isCompleted && (
                      <div className="bg-border text-muted-foreground px-2 py-0.5 rounded text-[10px] font-bold flex items-center gap-1">
                        COMPLETED
                      </div>
                    )}
                  </div>

                  {/* Teams and Real Scores (Replacing the '-') */}
                  <div className="space-y-4 mb-4">
                    {/* Team A */}
                    <div className="flex justify-between items-center">
                      <span
                        className="font-bold text-foreground text-lg group-hover:text-primary transition-colors truncate max-w-[60%]"
                        title={match.team_a_name}
                      >
                        {match.team_a_name}
                      </span>
                      <div className="text-right flex items-baseline gap-1.5">
                        <span className="text-lg font-bold text-foreground">
                          {match.team_a_score ?? 0}
                          <span className="text-sm text-muted-foreground font-medium">
                            /{match.team_a_wickets ?? 0}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground font-medium">
                          ({getOvers(match.team_a_balls ?? 0)} ov)
                        </span>
                      </div>
                    </div>

                    {/* Team B */}
                    <div className="flex justify-between items-center">
                      <span
                        className="font-bold text-foreground text-lg group-hover:text-primary transition-colors truncate max-w-[60%]"
                        title={match.team_b_name}
                      >
                        {match.team_b_name}
                      </span>
                      <div className="text-right flex items-baseline gap-1.5">
                        <span className="text-lg font-bold text-foreground">
                          {match.team_b_score ?? 0}
                          <span className="text-sm text-muted-foreground font-medium">
                            /{match.team_b_wickets ?? 0}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground font-medium">
                          ({getOvers(match.team_b_balls ?? 0)} ov)
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Footer Result / Toss */}
                  <div className="mt-auto pt-3 border-t border-border/50 text-xs text-muted-foreground">
                    {isCompleted ? (
                      <span className="text-primary font-bold uppercase tracking-wide">
                        {resultText}
                      </span>
                    ) : isOngoing ? (
                      <div className="flex flex-col gap-1.5">
                        <span className="flex items-center gap-1.5 text-destructive font-medium">
                          <Activity className="w-3.5 h-3.5" /> Match in progress
                        </span>
                        <span>{resultText}</span>
                      </div>
                    ) : (
                      <span>{resultText}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* PAGINATION: MANUAL LOAD MORE BUTTON */}
          {hasNextPage && (
            <div className="flex justify-center mt-4 mb-12">
              <button
                onClick={() => fetchNextPage()}
                disabled={isFetchingNextPage}
                className="flex items-center gap-2 px-6 py-3 bg-card border border-border rounded-full text-foreground hover:bg-card-hover hover:border-primary/50 transition-all font-semibold text-sm shadow-sm disabled:opacity-50"
              >
                {isFetchingNextPage ? "Loading..." : "Load More Matches"}
                {!isFetchingNextPage && <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
};

export default MatchesListPage;
