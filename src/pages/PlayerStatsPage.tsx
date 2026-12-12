import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Trophy,
  Target,
  Activity,
  Shield,
  Award,
  ChevronLeft,
  ChevronRight,
  Swords,
  Loader2,
} from "lucide-react";
import PageHeader from "../components/common/PageHeader";
import { usePlayerMatches, usePlayerStats } from "../hooks/usePlayerQueries";
import PlayerAnalytics from "../components/scoring/PlayerAnalytics";
import type { PlayerMatchSummary } from "../types/api";

/** Win/loss badge from the player's own team's point of view. */
const describeResult = (
  match: PlayerMatchSummary,
): { label: string; className: string } => {
  if (match.status !== "completed") {
    return { label: "Live", className: "bg-warning/20 text-warning" };
  }
  if (!match.winner_team_id) {
    return {
      label: "Draw",
      className: "bg-muted-foreground/20 text-muted-foreground",
    };
  }
  const didWin = match.winner_team_id === match.team_id;
  return {
    label: didWin ? "Won" : "Lost",
    className: didWin
      ? "bg-primary/20 text-primary"
      : "bg-destructive/20 text-destructive",
  };
};

/** Runs cell: DNB for a finished match they never batted in, * for not out. */
const describeRuns = (match: PlayerMatchSummary): string => {
  if (!match.has_batted) {
    return match.status === "completed" ? "DNB" : "-";
  }
  return match.is_out ? `${match.runs_scored}` : `${match.runs_scored}*`;
};

interface StatCardProps {
  title: string;
  value: React.ReactNode;
  icon: React.ComponentType<{ className?: string }>;
  subtitle?: string;
  highlight?: boolean;
}

const StatCard = ({
  title,
  value,
  icon: Icon,
  subtitle,
  highlight = false,
}: StatCardProps) => (
  <motion.div
    whileHover={{ y: -2 }}
    className={`p-5 rounded-xl border ${highlight ? "bg-primary/10 border-primary/30" : "bg-card border-border"} shadow-lg flex flex-col justify-between`}
  >
    <div className="flex items-start justify-between mb-4">
      <span className="text-muted-foreground text-xs font-bold uppercase tracking-wider">
        {title}
      </span>
      <Icon
        className={`w-5 h-5 ${highlight ? "text-primary" : "text-muted-foreground"}`}
      />
    </div>
    <div>
      <h3
        className={`text-3xl font-black ${highlight ? "text-primary" : "text-foreground"}`}
      >
        {value}
      </h3>
      {subtitle && (
        <p className="text-xs text-muted-foreground mt-1">{subtitle}</p>
      )}
    </div>
  </motion.div>
);

const PlayerStatsPage = () => {
  const { id } = useParams<{ id: string }>();
  const [activeTab, setActiveTab] = useState("overview");

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 5;

  // Fetch Player Profile Stats
  const { data: stats, isLoading, isError, error } = usePlayerStats(id);

  // The URL id may be a user id while scorecards key off player_id; the
  // profile response resolves the true one.
  const resolvedPlayerId = stats?.id || id;

  // One request for the whole match history. This previously fetched 50
  // matches and then fired a scorecard request per match in parallel, just to
  // discover which ones this player appeared in.
  const { data: recentMatches = [], isLoading: isFetchingMatches } =
    usePlayerMatches(resolvedPlayerId);

  // MVPs are awarded per completed match by the API's points calculation.
  const calculatedMvps = useMemo(
    () =>
      recentMatches.filter((m) => m.is_mvp && m.status === "completed").length,
    [recentMatches],
  );

  // Pagination Logic calculated from actual matches
  const totalPages = Math.ceil(recentMatches.length / itemsPerPage);
  const currentMatches = recentMatches.slice(
    (currentPage - 1) * itemsPerPage,
    currentPage * itemsPerPage,
  );

  const handlePageChange = (newPage: number) => {
    if (newPage >= 1 && newPage <= totalPages) setCurrentPage(newPage);
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-background flex flex-col items-center justify-center">
        <Loader2 className="w-8 h-8 text-primary animate-spin mb-4" />
        <p className="text-foreground font-semibold animate-pulse">
          Loading Player Stats...
        </p>
      </div>
    );
  }

  if (isError || !stats) {
    return (
      <div className="min-h-screen bg-background p-4">
        <PageHeader title="Player Profile" backUrl="/players" />
        <div className="mt-20 text-center text-destructive font-bold">
          Failed to load player stats.{" "}
          {error instanceof Error ? error.message : ""}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background font-sans pb-24">
      <div className="max-w-5xl mx-auto p-4 md:p-6">
        <PageHeader title="Player Profile" backUrl="/players" />

        {/* PROFILE HEADER HERO */}
        <div className="bg-linear-to-br from-card to-background border border-border rounded-2xl p-6 md:p-8 mb-8 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-64 h-64 bg-primary/5 rounded-full blur-3xl -translate-y-1/2 translate-x-1/2" />

          <div className="relative z-10 flex flex-col md:flex-row items-center md:items-start gap-6">
            <div className="w-24 h-24 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center text-4xl font-bold text-primary shadow-[0_0_20px_var(--color-primary)] shrink-0 uppercase">
              {stats.name
                ? stats.name
                    .trim()
                    .split(/\s+/)
                    .filter((_, i, arr) => i === 0 || i === arr.length - 1)
                    .map((word) => word.charAt(0))
                    .join("")
                : "P"}
            </div>

            <div className="text-center md:text-left flex-1">
              <h1 className="text-3xl md:text-4xl font-black text-foreground mb-2 capitalize">
                {stats.name || "Unknown Player"}
              </h1>
              <div className="flex flex-wrap justify-center md:justify-start gap-3">
                <span className="px-3 py-1 bg-border text-muted-foreground rounded-full text-xs font-bold flex items-center gap-1.5 capitalize">
                  <Swords className="w-3.5 h-3.5 text-primary" />{" "}
                  {stats.batting_style || "N/A"}
                </span>
                <span className="px-3 py-1 bg-border text-muted-foreground rounded-full text-xs font-bold flex items-center gap-1.5 capitalize">
                  <Target className="w-3.5 h-3.5 text-destructive" />{" "}
                  {stats.bowling_style || "N/A"}
                </span>
              </div>
            </div>

            <div className="flex gap-6 md:flex-col justify-center items-center md:items-end">
              <div className="text-center md:text-right">
                <p className="text-muted-foreground text-xs font-bold uppercase">
                  Total Points
                </p>
                <p className="text-2xl font-black text-primary">
                  {stats.career_total_points || 0}
                </p>
              </div>
              <div className="text-center md:text-right">
                <p className="text-muted-foreground text-xs font-bold uppercase">
                  MVP Awards
                </p>
                <p className="text-2xl font-black text-warning flex items-center justify-center md:justify-end gap-1.5">
                  {isFetchingMatches ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : (
                    calculatedMvps
                  )}{" "}
                  <Award className="w-5 h-5" />
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* SHADCN-STYLE TABS */}
        <div className="bg-card border border-border p-1 rounded-xl flex gap-1 mb-6 overflow-x-auto no-scrollbar shadow-lg">
          {["overview", "batting", "bowling", "fielding"].map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={`flex-1 py-2.5 px-4 rounded-lg text-sm font-bold capitalize transition-all whitespace-nowrap ${
                activeTab === tab
                  ? "bg-border text-primary shadow-md"
                  : "text-muted-foreground hover:bg-card-hover hover:text-foreground"
              }`}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* TAB CONTENT WITH SMOOTH ANIMATION */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "overview" && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <StatCard
                  title="Matches"
                  value={stats.career_matches || 0}
                  icon={Trophy}
                  highlight
                />
                <StatCard
                  title="Total Runs"
                  value={stats.career_runs || 0}
                  icon={Swords}
                />
                <StatCard
                  title="Total Wickets"
                  value={stats.career_wickets || 0}
                  icon={Target}
                />
                <StatCard
                  title="Highest Score"
                  value={`${stats.career_highest_score || 0}*`}
                  icon={Activity}
                />
              </div>
            )}

            {activeTab === "batting" && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <StatCard
                  title="Total Runs"
                  value={stats.career_runs || 0}
                  icon={Swords}
                  highlight
                />
                <StatCard
                  title="Strike Rate"
                  value={stats.strike_rate || "0.0"}
                  icon={Activity}
                />
                <StatCard
                  title="100s / 50s"
                  value={`${stats.career_hundreds || 0} / ${stats.career_fifties || 0}`}
                  icon={Award}
                />
                <StatCard
                  title="Boundaries (4s/6s)"
                  value={`${stats.career_fours || 0} / ${stats.career_sixes || 0}`}
                  icon={Target}
                />
              </div>
            )}

            {activeTab === "bowling" && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                <StatCard
                  title="Wickets"
                  value={stats.career_wickets || 0}
                  icon={Target}
                  highlight
                />
                <StatCard
                  title="Economy"
                  value={stats.economy || "0.0"}
                  icon={Activity}
                />
                <StatCard
                  title="Best Bowling"
                  value={`${stats.career_best_bowling_wickets || 0}/${stats.career_best_bowling_runs || 0}`}
                  icon={Trophy}
                />
                <StatCard
                  title="Maidens"
                  value={stats.career_maiden_overs ?? 0}
                  icon={Shield}
                />
              </div>
            )}

            {activeTab === "fielding" && (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mb-8">
                <StatCard
                  title="Catches"
                  value={stats.career_catches || 0}
                  icon={Shield}
                  highlight
                />
                <StatCard
                  title="Run Outs"
                  value={stats.career_runouts || 0}
                  icon={Target}
                />
                <StatCard
                  title="Stumpings"
                  value={stats.career_stumpings || 0}
                  icon={Activity}
                />
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* 🔥 NEW: PLAYER VISUAL ANALYTICS (Auto-refreshes via TanStack) */}
        {stats && (
          <div className="mb-8">
            <PlayerAnalytics stats={stats} />
          </div>
        )}

        {/* REAL MATCHES TABLE */}
        <div className="bg-card border border-border rounded-xl shadow-lg overflow-hidden flex flex-col">
          <div className="p-5 border-b border-border flex justify-between items-center">
            <h3 className="text-lg font-bold text-foreground">
              Recent Matches (Last 20)
            </h3>
            {isFetchingMatches  && (
              <Loader2 className="w-4 h-4 text-primary animate-spin" />
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-background/50 border-b border-border text-muted-foreground text-xs uppercase tracking-wider">
                  <th className="p-4 font-semibold">Date</th>
                  <th className="p-4 font-semibold">Match</th>
                  <th className="p-4 font-semibold text-center">Format</th>
                  <th className="p-4 font-semibold text-center">Runs</th>
                  <th className="p-4 font-semibold text-center">Wickets</th>
                  <th className="p-4 font-semibold text-center">Result</th>
                </tr>
              </thead>
              <tbody className="text-sm">
                {isFetchingMatches ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-8 text-center text-muted-foreground"
                    >
                      Loading recent matches...
                    </td>
                  </tr>
                ) : currentMatches.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="p-8 text-center text-muted-foreground"
                    >
                      No matches found for this player yet.
                    </td>
                  </tr>
                ) : (
                  currentMatches.map((match) => {
                    const matchDate = match.created_at
                      ? new Date(match.created_at).toLocaleDateString("en-GB", {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })
                      : "-";

                    // The API tells us which side the player turned out for,
                    // so no more inferring it from the squad lists.
                    const playedForTeamA = match.team_id === match.team_a_id;
                    const myTeam = playedForTeamA
                      ? match.team_a_name
                      : match.team_b_name;
                    const oppTeam = playedForTeamA
                      ? match.team_b_name
                      : match.team_a_name;

                    const { label: resultBadge, className: badgeClass } =
                      describeResult(match);
                    const runsScored = describeRuns(match);
                    const wicketsTaken = match.balls_bowled
                      ? match.wickets_taken
                      : "-";

                    return (
                      <tr
                        key={match.match_id}
                        className="border-b border-border/50 hover:bg-card-hover transition-colors relative"
                      >
                        <td className="p-4 text-foreground whitespace-nowrap text-xs">
                          {matchDate}
                        </td>
                        <td className="p-4 font-medium text-sm">
                          <span className="text-foreground font-bold">
                            {myTeam}
                          </span>
                          <span className="text-muted-foreground text-xs px-1.5 italic">
                            vs
                          </span>
                          <span className="text-muted-foreground">
                            {oppTeam}
                          </span>
                        </td>
                        <td className="p-4 text-primary font-bold text-center text-xs">
                          {match.overs_limit} Ov
                        </td>
                        <td className="p-4 text-foreground font-bold text-center align-middle">
                          {runsScored}
                        </td>
                        <td className="p-4 text-foreground font-bold text-center align-middle">
                          {wicketsTaken}
                        </td>
                        <td className="p-4 text-center align-middle">
                          <span
                            className={`px-2.5 py-1 text-[10px] font-bold rounded-md uppercase tracking-wider ${badgeClass}`}
                          >
                            {resultBadge}
                          </span>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* PAGINATION FOOTER */}
          {!isFetchingMatches && recentMatches.length > 0 && (
            <div className="p-4 border-t border-border flex items-center justify-between bg-background/30">
              <p className="text-xs text-muted-foreground">
                Showing{" "}
                <span className="font-bold text-foreground">
                  {(currentPage - 1) * itemsPerPage + 1}
                </span>{" "}
                to{" "}
                <span className="font-bold text-foreground">
                  {Math.min(currentPage * itemsPerPage, recentMatches.length)}
                </span>{" "}
                of{" "}
                <span className="font-bold text-foreground">
                  {recentMatches.length}
                </span>{" "}
                results
              </p>

              <div className="flex items-center gap-1">
                <button
                  onClick={() => handlePageChange(currentPage - 1)}
                  disabled={currentPage === 1}
                  className="w-8 h-8 flex items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-border hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>

                {[...Array(totalPages)].map((_, idx) => {
                  const pageNum = idx + 1;
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`w-8 h-8 flex items-center justify-center rounded-md text-sm font-semibold transition-colors ${
                        currentPage === pageNum
                          ? "bg-primary text-background border border-primary"
                          : "border border-transparent text-muted-foreground hover:border-border hover:bg-border"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}

                <button
                  onClick={() => handlePageChange(currentPage + 1)}
                  disabled={currentPage === totalPages}
                  className="w-8 h-8 flex items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-border hover:text-foreground disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default PlayerStatsPage;
