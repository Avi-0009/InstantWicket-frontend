import { onlineManager } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight, Plus, RefreshCw } from "lucide-react";
import { useState, useSyncExternalStore } from "react";
import { Link } from "react-router-dom";
import { FeaturedMatch, FeedNotice, MatchFeedRow, StandbyFeature, type FeedState } from "@/components/home/MatchdayContent";
import { useMatches, useMatchLive } from "@/hooks/useMatchQueries";
import { usePageVisible } from "@/hooks/usePageVisible";
import { usePlayerStats } from "@/hooks/usePlayerQueries";
import { canScore, isUnderway } from "@/lib/matchday";
import { useAuthStore } from "@/store/useAuthStore";

const observeOnline = (callback: () => void) => onlineManager.subscribe(callback);
const readOnline = () => onlineManager.isOnline();
const clock = new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" });
const integer = new Intl.NumberFormat();

const filters = [
  { id: "all", label: "All" },
  { id: "ongoing", label: "Live" },
  { id: "completed", label: "Completed" },
  { id: "abandoned", label: "Abandoned" },
] as const;

type Filter = (typeof filters)[number]["id"];

function YourNumbers({ userId }: { userId?: string }) {
  const stats = usePlayerStats(userId);
  const metrics = [
    ["Career runs", stats.data?.career_runs],
    ["Wickets", stats.data?.career_wickets],
    ["Matches", stats.data?.career_matches],
  ] as const;
  const hasStats = metrics.some(([, value]) => typeof value === "number");

  return (
    <section className="mm-personal" aria-labelledby="mm-numbers">
      <div className="mm-section-head">
        <h2 id="mm-numbers">Your numbers</h2>
        <Link className="mm-text-action" to={userId ? `/player_stats/${userId}` : "/auth"}>
          {userId ? "View profile" : "Sign in"}<ArrowUpRight size={14} aria-hidden="true" />
        </Link>
      </div>
      {userId && hasStats ? (
        <dl className="mm-metrics">
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{typeof value === "number" ? integer.format(value) : "—"}</dd>
            </div>
          ))}
        </dl>
      ) : <p className="mm-profile-copy" role={stats.isFetching ? "status" : undefined}>
        {!userId ? "Sign in to see your career statistics." :
          stats.isFetching ? "Loading career statistics…" :
            stats.isError ? "Career statistics are unavailable." : "Career figures will appear after recorded matches."}
      </p>}
    </section>
  );
}

export default function Dashboard() {
  const user = useAuthStore((state) => state.isAuthenticated ? state.user : null);
  const visible = usePageVisible();
  const online = useSyncExternalStore(observeOnline, readOnline, () => true);
  const reducedMotion = useReducedMotion();
  const [filter, setFilter] = useState<Filter>("all");

  const options = { refetchInterval: visible && online ? 12000 : false as const, keepPrevious: false };
  const ongoing = useMatches(1, 8, "ongoing", options);
  const completed = useMatches(1, 8, "completed", { ...options, refetchInterval: visible && online ? 30000 : false });
  const combined = useMatches(1, 8, filter, { ...options, enabled: filter === "all" || filter === "abandoned" });
  const feed = filter === "ongoing" ? ongoing : filter === "completed" ? completed : combined;

  const active = ongoing.data?.matches ?? [];
  const latest = completed.data?.matches ?? [];
  const featured = active.find((match) => canScore(match, user?.id) && isUnderway(match)) ??
    active.find(isUnderway) ?? active.find((match) => canScore(match, user?.id)) ?? active[0] ?? latest[0];
  const board = useMatchLive(
    featured?.status === "ongoing" ? featured.id : undefined,
    visible && online ? 10000 : false,
  );
  const matches = feed.data?.matches ?? [];

  const feedState: FeedState = !online ? "offline" : feed.isError ? "error" : feed.isPending ? "loading" : "empty";
  const heroState: FeedState = !online ? "offline" : ongoing.isPending || completed.isPending ? "loading" :
    ongoing.isError || completed.isError ? "error" : "empty";
  const lastUpdate = board.dataUpdatedAt || ongoing.dataUpdatedAt;
  const unavailable = !online || ongoing.isError || (featured?.status === "ongoing" && board.isError);
  const freshness = !online ? "Offline" : unavailable ? "Update unavailable" :
    lastUpdate ? `Updated ${clock.format(lastUpdate)}` : "Checking scores…";
  const refreshing = ongoing.isFetching || completed.isFetching || feed.isFetching || board.isFetching;

  function refresh() {
    if (refreshing || !online) return;
    void ongoing.refetch();
    void completed.refetch();
    if (filter === "all" || filter === "abandoned") void combined.refetch();
    if (featured?.status === "ongoing") void board.refetch();
  }

  return (
    <main className="mm-home">
      <div className="mm-heading">
        <div className="mm-heading-copy">
          <p>{user ? `Hello, ${user.name}` : "Welcome to InstantWicket"}</p>
          <h1>Matchday</h1>
        </div>
        {user && <Link to="/new-match" className="mm-yellow-action mm-new-match"><Plus size={16} aria-hidden="true" />New match</Link>}
      </div>

      <div className="mm-home-grid">
        <div className="mm-lead">
          {featured ? (
            <FeaturedMatch match={featured} board={board.data} userId={user?.id} />
          ) : <StandbyFeature kind={heroState} userId={user?.id} onRetry={refresh} />}
          <div className="mm-freshness" data-unavailable={unavailable}>
            <span>{freshness}</span>
            <button type="button" aria-label="Refresh scores" disabled={!online || refreshing} onClick={refresh}>
              <RefreshCw size={13} aria-hidden="true" />
            </button>
          </div>
        </div>

        <section className="mm-feed" aria-labelledby="mm-around">
          <div className="mm-section-head">
            <h2 id="mm-around">Around the ground</h2>
            <Link to="/matches" className="mm-text-action">All matches <ArrowUpRight size={14} aria-hidden="true" /></Link>
          </div>
          <div className="mm-filters" role="group" aria-label="Filter matches">
            {filters.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={filter === id} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>
          {matches.length ? (
            <>
              {feed.isError && <p className="mm-feed-stale">Could not refresh. Showing the last available scores.</p>}
              <motion.ul
                key={filter}
                className="mm-feed-list"
                initial={reducedMotion ? false : { opacity: 0.7 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.16 }}
              >
                {matches.map((match) => <MatchFeedRow key={match.id} match={match} />)}
              </motion.ul>
            </>
          ) : <FeedNotice kind={feedState} onRetry={() => { void feed.refetch(); }} />}
        </section>
        <YourNumbers userId={user?.id} />
      </div>
    </main>
  );
}
