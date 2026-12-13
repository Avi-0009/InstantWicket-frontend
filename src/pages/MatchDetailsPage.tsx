import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowUpRight, Share2, Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/Api/Auth";
import { ProductHeading, ProductLink, ProductState } from "@/components/common/ProductUI";
import { shareSportsPage } from "@/lib/shareSportsPage";
import { useMatchLive, useSingleMatch } from "@/hooks/useMatchQueries";
import { usePageVisible } from "@/hooks/usePageVisible";
import { useSportQueue } from "@/hooks/useSportQueue";
import { FullScreenEvent } from "@/components/scoring/FullScreenEvent";
import OverTimeline from "@/components/scoring/OverTimeline";
import { canScore, getChase, matchResult, matchTeams, statusLabel } from "@/lib/matchday";
import { currentOverDeliveries, spectatorDeliveryEvents } from "@/lib/sportEvents";
import { useAuthStore } from "@/store/useAuthStore";
import { getOvers, getInitials } from "@/utils/helpers";
import { recorded } from "@/lib/playerRecords";
import type { LiveScoreboard, ScorecardEntry } from "@/types/api";

const MatchPerformance = lazy(() => import("@/components/analytics/MatchPerformance"));

const tabs = ["Overview", "Scorecard", "Analytics", "Commentary", "Squads"] as const;
type Tab = typeof tabs[number];

function Scorecard({ entries, opponents, total, wickets, balls }: { entries: ScorecardEntry[]; opponents: ScorecardEntry[]; total: number | null; wickets: number | null; balls: number | null }) {
  const batters = entries.filter((entry) => entry.balls_played > 0 || entry.runs_scored > 0 || entry.is_out || ["Batting", "Not out", "Retired hurt"].includes(entry.batting_status ?? ""));
  const bowlers = opponents.filter((entry) => entry.balls_bowled > 0 || entry.wickets_taken > 0 || entry.runs_conceded > 0 || entry.wides > 0 || entry.no_balls > 0);
  const knownBatRuns = batters.every((entry) => typeof entry.runs_scored === "number");
  const batRuns = batters.reduce((sum, entry) => sum + entry.runs_scored, 0);
  const extras = total !== null && knownBatRuns && batters.length > 0 && total >= batRuns ? total - batRuns : null;
  return <div className="broadcast-scorecard">
    <section className="product-section"><h2>Batting</h2>
      {batters.length ? <div className="sports-table-wrap"><table className="sports-table"><thead><tr><th scope="col">Batter</th><th scope="col">R</th><th scope="col">B</th><th scope="col">4s</th><th scope="col">6s</th></tr></thead><tbody>
        {batters.map((b) => <tr key={b.player_id}><th scope="row">{b.player_name}<small>{b.batting_status || "Dismissal detail unavailable"}</small></th><td>{recorded(b.runs_scored)}</td><td>{recorded(b.balls_played)}</td><td>{recorded(b.fours)}</td><td>{recorded(b.sixes)}</td></tr>)}
        <tr><th scope="row">Extras</th><td>{recorded(extras)}</td><td colSpan={3}/></tr>
        <tr><th scope="row">Total <small>{balls === null ? "Overs unavailable" : getOvers(balls) + " overs"}</small></th><td colSpan={4}>{total === null ? "—" : recorded(total) + (wickets === null ? "" : "/" + wickets)}</td></tr>
      </tbody></table></div> : <ProductState title="No batting figures recorded"/>}
    </section>
    <section className="product-section"><h2>Bowling</h2>
      {bowlers.length ? <div className="sports-table-wrap"><table className="sports-table"><thead><tr><th scope="col">Bowler</th><th scope="col">O</th><th scope="col">M</th><th scope="col">R</th><th scope="col">W</th><th scope="col">Wd</th><th scope="col">Nb</th></tr></thead><tbody>
        {bowlers.map((b) => <tr key={b.player_id}><th scope="row">{b.player_name}</th><td>{getOvers(b.balls_bowled)}</td><td>{recorded(b.maidens)}</td><td>{recorded(b.runs_conceded)}</td><td>{recorded(b.wickets_taken)}</td><td>{recorded(b.wides)}</td><td>{recorded(b.no_balls)}</td></tr>)}
      </tbody></table></div> : <ProductState title="No bowling figures recorded"/>}
    </section>
  </div>;
}

export default function MatchDetailsPage() {
  const { id = "" } = useParams();
  const [view, setView] = useState<Tab>("Overview");
  const [innings, setInnings] = useState<string>();
  const user = useAuthStore((s) => s.isAuthenticated ? s.user : null);
  const matchQuery = useSingleMatch(id);
  const match = matchQuery.data;
  const visible = usePageVisible();
  const live = visible && match?.status === "ongoing";
  const boardQuery = useMatchLive(match ? id : undefined, live ? 5000 : false);
  const board = boardQuery.data;
  const scorecard = useQuery({
    queryKey: ["scorecard", id],
    queryFn: async ({ signal }) => (await api.get<{ scorecard: ScorecardEntry[] | null }>("/scoring/scorecard/" + id, { signal })).data.scorecard ?? [],
    enabled: (view === "Scorecard" || view === "Analytics") && !!match,
    refetchInterval: live && view === "Scorecard" ? 8000 : false,
    staleTime:8000,
  });
  const refreshScorecard = scorecard.refetch;
  const lastBall = board?.latest_delivery_id;
  const scorecardRevision = useRef(lastBall);
  useEffect(() => {
    if (scorecardRevision.current === lastBall) return;
    scorecardRevision.current = lastBall;
    if (view === "Analytics") void refreshScorecard();
  }, [lastBall, view, refreshScorecard]);
  const { event, enqueue, advance } = useSportQueue();
  const previous = useRef<LiveScoreboard | null>(null);
  useEffect(() => {
    if (!board || !live) { previous.current = null; return; }
    const events = spectatorDeliveryEvents(previous.current, board);
    previous.current = board;
    if (!events.length) return;
    const timer = window.setTimeout(() => enqueue(events), 0);
    return () => window.clearTimeout(timer);
  }, [board, live, enqueue]);

  if (!match) return <main className="product-page"><ProductState title={matchQuery.isPending ? "Opening match centre" : "Match unavailable"} busy={matchQuery.isPending} retry={matchQuery.isError ? () => void matchQuery.refetch() : undefined}/><ProductLink to="/matches">Back to matches</ProductLink></main>;
  const teams = matchTeams(match, board);
  const chase = getChase(match, board);
  const battingTeam = teams.find((t) => t.id === board?.batting_team_id);
  const picked = teams.find((t) => t.id === innings) ?? battingTeam ?? teams[0];
  const figures = scorecard.data ?? [];
  const state = match.status === "completed" || match.result_type === "no_result" ? matchResult(match) : statusLabel(match);
  const final = match.status === "completed" || match.status === "abandoned";
  const award = match.man_of_match && [...(match.team_a_players ?? []), ...(match.team_b_players ?? [])].find(player => player.id === match.man_of_match);
  return <main className="product-page broadcast-page">
    <FullScreenEvent event={event} onComplete={advance}/>
    <ProductHeading section="Watching" title="Match centre" action={<button className="product-button" onClick={() => void shareSportsPage(final ? state : match.team_a_name + " vs " + match.team_b_name, "/match/" + id)}><Share2 size={16}/> Share</button>}/>
    <header className={view === "Analytics" ? "product-board broadcast-board analytics-hero" : "product-board broadcast-board"}>
      <div className="broadcast-board-head"><span className="product-kicker">{state}</span><span>{match.overs_limit}-over match</span></div>
      <div className="broadcast-teams">{teams.map((team) => <div key={team.id} className="broadcast-team"><span className="broadcast-mark" aria-hidden="true">{getInitials(team.name)}</span><strong>{team.name}</strong><strong key={team.runs} className="broadcast-total">{team.hasInnings && team.runs !== null ? recorded(team.runs) + (team.wickets !== null ? "/" + team.wickets : "") : "—"}</strong><small>{team.hasInnings && team.balls !== null ? getOvers(team.balls) + " ov" : "Yet to bat"}</small></div>)}</div>
      {chase && <div className="broadcast-chase"><strong>{chase.needed} needed from {chase.remaining} balls</strong><span>Target {chase.target}</span><progress value={chase.progress} aria-label="Chase progress"/></div>}
      {canScore(match, user?.id) && <Link className="product-button product-button--primary" to={"/matches/" + id + "/score"}>Resume scoring <ArrowUpRight size={16}/></Link>}
    </header>
    <nav aria-label="Match centre sections" className="product-segments">{tabs.map((tab) => <button key={tab} type="button" aria-pressed={view === tab} onClick={() => setView(tab)}>{tab}</button>)}</nav>
    {view === "Overview" && final && <div className="broadcast-overview">
      <section className="product-section fixture-final">
        <div className="product-section-head"><h2>Innings summary</h2><button type="button" className="product-link" onClick={() => setView("Scorecard")}>Scorecard <ArrowUpRight size={14}/></button></div>
        <dl>{teams.map(team => <div key={team.id}><dt>{team.name}</dt><dd>{team.hasInnings && team.runs !== null ? team.runs + "/" + (team.wickets ?? "—") : "No innings recorded"}<small>{team.hasInnings && team.balls !== null ? getOvers(team.balls) + " overs" : ""}</small></dd></div>)}</dl>
      </section>
      <section className="product-section fixture-final">
        <div className="product-section-head"><h2>{award ? "Player of the match" : "Result"}</h2>{award && <Trophy size={20} aria-hidden="true"/>}</div>
        {award ? <ProductLink to={"/player_stats/" + award.id}>{award.name}</ProductLink> : <p>{state}</p>}
        <button type="button" className="product-link" onClick={() => setView("Analytics")}>Match analytics <ArrowUpRight size={14}/></button>
      </section>
    </div>}
    {view === "Overview" && !final && <div className="broadcast-overview">
      <section className="product-section"><h2>On the field</h2>
        {boardQuery.isError ? <ProductState title="Live score unavailable" retry={() => void boardQuery.refetch()}/> : boardQuery.isPending ? <ProductState title="Checking live score" busy/> : board && match.status === "ongoing" ?
          <div className="broadcast-crease"><div><small>Striker</small><strong>{board.striker_name || "Unassigned"}</strong><span>{board.striker_id ? board.striker_runs + " (" + board.striker_balls + ")" : "—"}</span></div>
          <div><small>Non-striker</small><strong>{board.non_striker_name || "Unassigned"}</strong><span>{board.non_striker_id ? board.non_striker_runs + " (" + board.non_striker_balls + ")" : "—"}</span></div>
          <div><small>Bowler</small><strong>{board.bowler_name || "Unassigned"}</strong><span>{board.bowler_id ? board.bowler_wickets + "/" + board.bowler_runs : "—"}</span></div>
          {board.striker_id && board.non_striker_id && <div><small>Current partnership</small><strong>{board.partnership_runs} runs · {board.partnership_balls} balls</strong></div>}</div> : <ProductState title={match.status === "ongoing" ? "Waiting for play" : state}/>}
      </section>
      <section className="product-section"><h2>{match.status === "ongoing" ? "Current over" : "Recent deliveries"}</h2><OverTimeline recentBalls={board ? match.status === "ongoing" ? currentOverDeliveries(board.recent_balls ?? [], board.legal_balls) : board.recent_balls ?? [] : []}/></section>
    </div>}
    {view === "Scorecard" && <><div className="product-segments broadcast-innings" aria-label="Select batting innings">{teams.map((team) => <button key={team.id} type="button" aria-pressed={picked.id === team.id} onClick={() => setInnings(team.id)}>{team.name}</button>)}</div>
      {scorecard.isPending ? <ProductState title="Loading scorecard" busy/> : scorecard.isError ? <ProductState title="Scorecard unavailable" retry={() => void scorecard.refetch()}/> :
        <Scorecard entries={figures.filter((r) => r.team_id === picked.id)} opponents={figures.filter((r) => r.team_id === teams.find((t) => t.id !== picked.id)?.id)} total={picked.runs} wickets={picked.wickets} balls={picked.balls}/>}
    </>}
    {(view === "Analytics" || view === "Commentary") && <Suspense fallback={<ProductState title="Loading match analysis" busy/>}>
      <MatchPerformance key={id} matchId={id} mode={view} teams={teams} figures={figures} revision={board ? [board.innings_id, board.innings_status, board.latest_delivery_seq, match.status].join(":") : null}/>
    </Suspense>}
    {view === "Squads" && <div className="broadcast-overview">{[[match.team_a_name, match.team_a_players], [match.team_b_name, match.team_b_players]].map(([name, players], index) => <section className="product-section" key={index}><h2>{String(name)}</h2>{Array.isArray(players) && players.length ? <ul className="broadcast-squad">{players.map((p) => <li key={p.id}><Link to={"/player_stats/" + p.id}>{p.name}</Link>{p.is_captain && <small>Captain</small>}</li>)}</ul> : <ProductState title="No squad recorded"/>}</section>)}</div>}
  </main>;
}
