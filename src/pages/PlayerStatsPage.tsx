import "@/styles/analytics.css";
import { lazy, Suspense, useState } from "react";
import { hasBowled } from "@/lib/cricketFigures";
import { ArrowUpRight, Share2 } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { ProductLink, ProductState } from "@/components/common/ProductUI";
import { usePlayerHistory, usePlayerStats } from "@/hooks/usePlayerQueries";
import { shareSportsPage } from "@/lib/shareSportsPage";
import type { PlayerStats } from "@/hooks/usePlayerQueries";
import { useAuthStore } from "@/store/useAuthStore";
import type { PlayerMatchSummary } from "@/types/api";
import { getInitials, getOvers } from "@/utils/helpers";
import { ratio, recorded, uniqueMatchHistory } from "@/lib/playerRecords";

const PlayerPerformance = lazy(() => import("@/components/analytics/PlayerPerformance"));

const sections = ["Overview", "Batting", "Bowling", "Fielding", "History"] as const;
type Section = (typeof sections)[number];
type Figure = [string, string];
const date = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" });

function matchDate(value: string | null) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? date.format(time) : "Date unavailable";
}

function Figures({ values }: { values: Figure[] }) {
  return <dl className="career-figures">{values.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>;
}

function HistoryRows({ rows }: { rows: PlayerMatchSummary[] }) {
  if (!rows.length) return <ProductState title="No matches recorded" detail="Appearances and figures will show here when available." />;
  return <ul className="career-history">{rows.map((m) => {
    const result = m.status === "completed" ? m.winner_team_id === m.team_a_id ? m.team_a_name + " won" : m.winner_team_id === m.team_b_id ? m.team_b_name + " won" : "Completed" : m.status === "ongoing" ? "Live" : m.status === "abandoned" ? "Abandoned" : "Status unavailable";
    return <li key={m.match_id}><Link to={"/match/" + m.match_id}>
      <span><strong>{m.team_a_name} <small>vs</small> {m.team_b_name}</strong><small>{matchDate(m.created_at)} · {result}{m.is_mvp && m.status === "completed" ? " · Match MVP" : ""}</small>{[m.catches,m.runouts,m.stumpings].every(Number.isFinite) && m.catches + m.runouts + m.stumpings > 0 && <small>{m.catches} catches · {m.runouts} run outs · {m.stumpings} stumpings</small>}</span>
      <span className="career-history-figures"><strong>{m.has_batted ? recorded(m.runs_scored) + " (" + recorded(m.balls_played) + ")" : "—"}</strong><small>{m.balls_bowled > 0 || m.wickets_taken > 0 || m.runs_conceded > 0 ? recorded(m.wickets_taken) + "/" + recorded(m.runs_conceded) : "—"}</small></span>
      <ArrowUpRight size={16} aria-hidden="true"/>
    </Link></li>;
  })}</ul>;
}

function careerFigures(p: PlayerStats) {
  const dismissals = typeof p.career_innings_batted === "number" && typeof p.career_not_outs === "number" ? p.career_innings_batted - p.career_not_outs : undefined;
  const best = typeof p.career_best_bowling_wickets === "number" && typeof p.career_best_bowling_runs === "number" &&
    ((p.career_balls_bowled ?? 0) > 0 || p.career_best_bowling_wickets > 0) ? recorded(p.career_best_bowling_wickets) + "/" + recorded(p.career_best_bowling_runs) : "—";
  const average = ratio(p.career_runs, dismissals);
  const strike = ratio(p.career_runs, p.career_balls_faced, 100);
  return {
    Overview: [["Batting average", average], ["Strike rate", strike], ["Highest score", recorded(p.career_highest_score)], ["Best bowling", best], ["Economy", ratio(p.career_runs_conceded, p.career_balls_bowled, 6)], ["Match MVPs", recorded(p.career_mvps)]] as Figure[],
    Batting: [["Runs", recorded(p.career_runs)], ["Innings", recorded(p.career_innings_batted)], ["Dismissals", recorded(dismissals)], ["Average", average], ["Strike rate", strike], ["Highest score", recorded(p.career_highest_score)], ["Balls faced", recorded(p.career_balls_faced)], ["Fifties", recorded(p.career_fifties)], ["Hundreds", recorded(p.career_hundreds)], ["Fours", recorded(p.career_fours)], ["Sixes", recorded(p.career_sixes)], ["Not outs", recorded(p.career_not_outs)], ["Ducks", recorded(p.career_ducks)]] as Figure[],
    Bowling: [["Wickets", recorded(p.career_wickets)], ["Economy", ratio(p.career_runs_conceded, p.career_balls_bowled, 6)], ["Average", ratio(p.career_runs_conceded, p.career_wickets)], ["Strike rate", ratio(p.career_balls_bowled, p.career_wickets)], ["Best figures", best], ["Maidens", recorded(p.career_maiden_overs)], ["Legal balls", recorded(p.career_balls_bowled)], ["Overs", typeof p.career_balls_bowled === "number" ? getOvers(p.career_balls_bowled) : "—"], ["Runs conceded", recorded(p.career_runs_conceded)]] as Figure[],
    Fielding: [["Catches", recorded(p.career_catches)], ["Run outs", recorded(p.career_runouts)], ["Stumpings", recorded(p.career_stumpings)], ["Recorded contributions", [p.career_catches,p.career_runouts,p.career_stumpings].every(Number.isFinite) ? recorded(p.career_catches + p.career_runouts + p.career_stumpings) : "—"]] as Figure[],
  };
}

export default function PlayerStatsPage({ personal = false }: { personal?: boolean }) {
  const { id } = useParams();
  const user = useAuthStore((s) => s.isAuthenticated ? s.user : null);
  const player = usePlayerStats(personal ? user?.id : id);
  const ownPlayer = usePlayerStats(user?.id);
  const [selection, setSelection] = useState<{ id?: string; tab: Section }>({ tab: "Overview" });
  const stats = player.data;
  const tab = selection.id === stats?.id ? selection.tab : "Overview";
  const owner = !!stats && stats.id === ownPlayer.data?.id;
  const history = usePlayerHistory(stats?.id, 24);
  const [historyFilter, setHistoryFilter] = useState("All");
  const [range, setRange] = useState<number|"all">(10);
  const [completedOnly, setCompletedOnly] = useState(true);
  const rows = uniqueMatchHistory(history.data?.pages ?? []);
  const available = completedOnly ? rows.filter(row=>row.status==="completed") : rows;
  const sample = range === "all" ? available : available.slice(0,range);
  const moreForSample = history.hasNextPage && (range === "all" || available.length < range);
  const displayed = historyFilter === "Batting" ? sample.filter((row) => row.has_batted) : historyFilter === "Bowling" ? sample.filter(hasBowled) : sample;

  if (!stats) return <main className="product-page">
    <ProductState title={player.isPending ? "Loading cricket profile" : "Cricket profile unavailable"}
      detail={player.isPending ? undefined : "The player may not have a profile yet, or the connection may be unavailable."}
      busy={player.isPending} retry={player.isError ? () => void player.refetch() : undefined} />
    <ProductLink to="/players">Browse players</ProductLink>
  </main>;

  const figures = careerFigures(stats);
  return <main className="product-page career-page premium-career">
    <div className="product-breadcrumb"><span>{owner ? "My cricket profile" : "Player profile"}</span>{!owner && <ProductLink to="/players">Players</ProductLink>}</div>
    <header className="career-hero analytics-hero">
      <div className="analytics-hero-label"><i aria-hidden="true"/> {owner ? "MY CRICKET PROFILE" : "PLAYER INTELLIGENCE"}</div>
      <div className="career-identity"><span className="career-avatar" aria-hidden="true">{getInitials(stats.name)}</span><div><h1>{stats.name}</h1>
        <p>{[stats.batting_style, stats.bowling_style].filter(Boolean).join(" · ") || "Playing styles unavailable"}</p></div></div>
      <div className="career-hero-footer">
        <dl><div><dt>Career points</dt><dd>{recorded(stats.career_total_points)}</dd></div><div><dt>Match MVPs</dt><dd>{recorded(stats.career_mvps)}</dd></div></dl>
        <div className="product-actions">{owner && <Link className="product-button product-button--primary" to="/settings?edit=1">Edit profile</Link>}<button type="button" className="product-button product-button--inverse" onClick={() => void shareSportsPage(stats.name, "/player_stats/" + stats.id)}><Share2 size={16}/> Share</button></div>
      </div>
      <div className="analytics-scoreline">{[["Matches", stats.career_matches], ["Runs", stats.career_runs], ["Wickets", stats.career_wickets]].map(([label,value])=><div key={label}><span>{label}</span><strong>{recorded(typeof value==="number"?value:undefined)}</strong></div>)}</div>
    </header>
    <nav className="product-segments" aria-label="Career sections">{sections.map((section) => <button key={section} type="button" aria-pressed={tab === section} onClick={() => setSelection({ id: stats.id, tab: section })}>{section}</button>)}</nav>
    <div className="analytics-filter" role="group" aria-label="Match performance range">
      {([5,10,20,"all"] as const).map(value=><button type="button" key={value} aria-pressed={range===value} onClick={()=>setRange(value)}>{value==="all"?"All career":"Last "+value}</button>)}
      <button type="button" aria-pressed={completedOnly} onClick={()=>setCompletedOnly(!completedOnly)}>Completed only</button>
    </div>
    <div className="cricket-coverage" role="status">{history.isPending?"Loading appearance records":sample.length+(sample.length===1?" appearance":" appearances")+" in view"}{moreForSample && " · Earlier records available"}
      {moreForSample&&tab!=="History"&&<button type="button" className="product-button" disabled={history.isFetchingNextPage} onClick={()=>void history.fetchNextPage()}>{history.isFetchingNextPage?"Loading…":"Load earlier matches"}</button>}
    </div>
    {tab !== "History" && tab !== "Overview" && <section className="product-section"><h2>{tab} record</h2><Figures values={figures[tab]}/>{tab === "Batting" && <p>Batting average is runs per dismissal. Strike rate is runs per 100 balls faced.</p>}{tab === "Bowling" && <p>Economy is runs conceded per six legal balls. Average is runs per wicket and strike rate is balls per wicket.</p>}</section>}
    {tab !== "History" && <Suspense fallback={<ProductState title="Loading cricket graphs" busy/>}>
      {history.isPending ? <ProductState title="Loading performance records" busy/> : history.isError && !rows.length ?
        <ProductState title="Performance records unavailable" retry={() => void history.refetch()}/> :
        <PlayerPerformance key={stats.id} stats={stats} tab={tab} rows={sample} hasMore={!!moreForSample} loadingMore={history.isFetchingNextPage} loadMore={() => void history.fetchNextPage()}/>}
    </Suspense>}
    {tab === "Overview" && <section className="product-section"><h2>Career marks</h2><Figures values={figures.Overview}/></section>}
    {(tab === "Overview" || tab === "History") && <section className="product-section">
      <div className="product-section-head"><h2>{tab === "Overview" ? "Recent matches" : "Match history"}</h2>{tab === "Overview" && rows.length > 0 && <button className="product-link" onClick={() => setSelection({ id: stats.id, tab: "History" })}>All history <ArrowUpRight size={15}/></button>}</div>
      {tab === "History" && rows.length > 0 && <div className="product-segments cricket-history-filter" role="group" aria-label="Filter loaded match history">{["All", "Batting", "Bowling"].map((filter) => <button key={filter} type="button" aria-pressed={historyFilter === filter} onClick={() => setHistoryFilter(filter)}>{filter}</button>)}</div>}
      {tab === "History" && historyFilter !== "All" && <p>Filtered within the selected sample.</p>}
      {history.isPending ? <ProductState title="Loading match history" busy/> : history.isError && !rows.length ? <ProductState title="History unavailable" retry={() => void history.refetch()}/> : <HistoryRows rows={tab === "Overview" ? sample.slice(0, 4) : displayed}/>}
      {tab === "History" && moreForSample && <button className="product-button product-more" onClick={() => void history.fetchNextPage()} disabled={history.isFetchingNextPage}>{history.isFetchingNextPage ? "Loading matches…" : history.isFetchNextPageError ? "Retry loading matches" : "Load more matches"}</button>}
    </section>}
  </main>;
}
