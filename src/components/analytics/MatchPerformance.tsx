import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/Api/Auth";
import { ProductState } from "@/components/common/ProductUI";
import { getOvers } from "@/utils/helpers";
import type { DeliveryPage, InningsAnalytics, RecordedDelivery } from "@/types/analytics";
import { CricketBreakdown, CricketChart } from "./CricketChart";
import type { ChartSeries } from "./CricketChart";

const extraLabels: Record<string, string> = {
  boundary: "Batting boundaries", other_bat: "Other bat runs", wide: "Wides", no_ball: "No-balls",
  bye: "Byes", leg_bye: "Leg byes", other_extras: "Other extras", unclassified_bat: "Unclassified bat runs",
  unclassified_runs: "Unclassified runs",
};
const formats: Record<string, string> = { ...extraLabels, wide: "Wide", no_ball: "No-ball", bye: "Bye", leg_bye: "Leg bye" };
const dismissalName = (value: string | null) => value ? value.replaceAll("_", " ") : "dismissal type unavailable";
const ballPosition = (position: number) => position ? Math.floor((position - 1) / 6) + "." + ((position - 1) % 6 + 1) : "0.0";
const endNames: Record<string, string> = { wicket: "Wicket", batters_changed: "Batters changed", innings_ended: "Innings ended", record_gap: "Record gap", last_recorded_delivery: "Last recorded delivery" };

function coverage(innings: InningsAnalytics) {
  switch (innings.coverage) {
    case "complete": return innings.points.length ? "Complete recorded delivery history" : "Delivery tracking active · no balls recorded";
    case "partial": return innings.capped ? "Partial delivery history · charts show the first 1,500 records" : "Partial delivery history · charts show available records only";
    case "scorecard_only": return "Scorecard only · no recorded deliveries available";
    default: return "No delivery history available";
  }
}

function MatchGraphs({ innings, picked }: { innings: InningsAnalytics[]; picked: InningsAnalytics }) {
  const maxPartnership = Math.max(0,...picked.partnerships.map((pair)=>pair.runs));
  const suffix = picked.coverage === "partial" ? " · recorded sample" : "";
  const worm: ChartSeries[] = innings.filter((entry) => entry.points.length > 0).map((entry, i) => ({
    name: entry.team + (entry.coverage === "partial" ? " (partial)" : ""),
    tone: i ? "ink" : "yellow",
    dashed: entry.coverage === "partial",
    points: entry.points.map((point) => ({
      x: point.position, y: point.runs, wicket: point.wicket,
      label: entry.team + " · " + ballPosition(point.position),
      detail: point.runs + "/" + point.wickets + (entry.coverage === "partial" ? " within recorded sample" : " · " + getOvers(point.legal_balls) + " legal overs"),
    })),
  }));
  const rates: ChartSeries[] = [
    { name: "Current run rate", tone: "yellow", points: picked.points.flatMap((p) => p.current_rate === null ? [] : [{
      x: p.position, y: p.current_rate, label: picked.team + " · " + ballPosition(p.position), detail: p.runs + " runs · " + p.legal_balls + " legal balls",
    }]) },
    { name: "Required run rate", tone: "ink", dashed: true, points: picked.points.flatMap((p) => p.required_rate === null ? [] : [{
      x: p.position, y: p.required_rate, label: "Chasing " + picked.target + " · " + ballPosition(p.position), detail: p.runs + " scored",
    }]) },
  ].filter((series) => series.points.length > 0) as ChartSeries[];
  const breakdown = Object.entries(extraLabels).flatMap(([key, label]) =>
    Object.hasOwn(picked.breakdown, key) ? [{ label, value: picked.breakdown[key] }] : []);
  const grouped = picked.overs.map((over, index) => ({
    x: over.number, y: over.runs, label: "Over " + over.number, wicket: over.wickets > 0,
    highlight: picked.status === "ongoing" && index === picked.overs.length - 1 && over.legal_balls < 6,
    detail: over.legal_balls + " legal balls · " + over.wickets + (over.wickets === 1 ? " wicket" : " wickets") + (over.legal_balls < 6 ? " · fewer than six recorded legal balls" : ""),
  }));
  return <div className="cricket-analytics-grid">
    <section className="product-section cricket-analytics-wide"><h2>Worm chart</h2>
      <p>Cumulative runs by delivery position. Wides and no-balls share the next legal delivery’s position.</p>
      <CricketChart title="Worm chart" yLabel="Cumulative runs" xLabel="Overs" series={worm} formatX={getOvers}/>
    </section>
    <section className="product-section"><h2>Over by over</h2><p>{picked.team}{suffix}. An active incomplete over is highlighted.</p>
      <CricketChart title="Over by over" yLabel="Runs" xLabel="Over" kind="bar" series={[{name: picked.team, points: grouped}]}/>
    </section>
    <section className="product-section"><h2>Run-rate comparison</h2>
      <p>{picked.coverage === "complete" ? "Runs per six legal deliveries. Required rate appears only during a recorded chase." : "Reliable absolute run rates need a complete delivery record."}</p>
      <CricketChart title="Run-rate comparison" yLabel="Runs per over" xLabel="Overs" series={rates} formatX={getOvers} integerY={false}/>
    </section>
    <section className="product-section"><h2>Scoring breakdown</h2><p>{picked.team}{suffix}. Batting runs and extras are counted separately.</p>
      <CricketBreakdown segments={breakdown}/>
    </section>
    <section className="product-section"><h2>Batting partnerships</h2><p>Recorded pairs and solo batting periods{suffix}.</p>
      {picked.partnerships.length ? <ol className="cricket-partners">{picked.partnerships.map((pair, i) => <li key={i}>
        <header><strong>{pair.a || "Unrecorded batter"}{pair.b ? " & " + pair.b : " · Solo batting"}</strong><br/><small>{pair.runs} runs · {pair.legal_balls} legal balls · {endNames[pair.end] ?? "End unavailable"}</small></header>
        <CricketBreakdown maxValue={maxPartnership} segments={[{label: pair.a || "Batter", value: pair.a_runs}, ...(pair.b ? [{label: pair.b, value: pair.b_runs}] : []), {label: "Partnership extras", value: pair.extras}]}/>
      </li>)}</ol> : <ProductState title="No partnerships recorded"/>}
    </section>
    <section className="product-section cricket-analytics-wide"><h2>Fall of wickets</h2><p>Dismissals in recorded delivery order{suffix}.</p>
      {picked.falls.length ? <ol className="cricket-falls">{picked.falls.map((fall) => <li key={fall.id}>
        <span className="cricket-chip" data-wicket>{fall.score !== null && fall.number !== null ? fall.score + "/" + fall.number : "W"}</span>
        <div><strong>{fall.player || "Unrecorded batter"}</strong><small>{fall.over}.{fall.ball} · {dismissalName(fall.dismissal)}{fall.score === null ? " · score at wicket unavailable" : ""}</small></div>
      </li>)}</ol> : <ProductState title="No wickets in the available records"/>}
    </section>
  </div>;
}

async function fetchPage(matchId: string, inningsId: string, signal: AbortSignal, before?: number) {
  return (await api.get<DeliveryPage>("/scoring/deliveries/" + matchId, {
    signal, params: { innings_id: inningsId, limit: 36, before },
  })).data;
}

function DeliveryDescription({ delivery, score }: { delivery: RecordedDelivery; score?: string }) {
  const extra = delivery.extra_type ? formats[delivery.extra_type] ?? "Extra" : null;
  const result = delivery.wicket ? "W" : delivery.boundary ? String(delivery.boundary) :
    extra ? ({Wide:"Wd", "No-ball":"Nb", Bye:"B", "Leg bye":"Lb"}[extra] ?? "Ex") :
    delivery.runs === 0 ? "•" : delivery.runs ?? "—";
  const runs = delivery.runs === 0 ? "Dot ball" : delivery.runs === null ? "Runs unrecorded" :
    delivery.boundary ? delivery.boundary === 4 ? "Four" : "Six" : delivery.runs + (delivery.runs === 1 ? " run" : " runs");
  return <li>
    <span className="cricket-chip" data-wicket={delivery.wicket || undefined} data-boundary={!!delivery.boundary && !delivery.wicket}>{result}</span>
    <div><strong>{delivery.over}.{delivery.ball} · {delivery.bowler || "Unrecorded bowler"} to {delivery.batter || "unrecorded batter"}</strong>
    <small>{[runs, extra && extra + (delivery.extras === null ? "" : " (" + delivery.extras + ")"),
      delivery.wicket && ((delivery.out_player || "Batter") + " dismissed · " + dismissalName(delivery.dismissal)),
      delivery.fielder && "Fielder: " + delivery.fielder, delivery.free_hit && "Free hit", score && "Score " + score].filter(Boolean).join(" · ")}</small></div>
  </li>;
}

function Commentary({ matchId, picked, revision }: { matchId:string; picked:InningsAnalytics; revision:string | null }) {
  const latest = useQuery({
    queryKey:["match-delivery-head", matchId, picked.id], staleTime:Infinity,
    queryFn:async ({signal}) => ({...(await fetchPage(matchId, picked.id, signal)),revision}), retry:false,
  });
  const refetchHead = latest.refetch;
  const cachedHeadRevision = latest.data?.revision;
  useEffect(() => {
    if (cachedHeadRevision !== undefined && cachedHeadRevision !== revision) void refetchHead();
  }, [revision, cachedHeadRevision, refetchHead]);
  const [firstCursor, setFirstCursor] = useState<number>();
  const [head, setHead] = useState<{page?: DeliveryPage; entries: RecordedDelivery[]}>({entries:[]});
  if (latest.data && latest.data !== head.page) {
    const current = latest.data.deliveries;
    const oldest = current.at(-1)?.sequence;
    const disconnected = oldest !== undefined && head.entries.length > 0 && oldest > head.entries[0].sequence;
    const keep = disconnected || oldest === undefined ? [] : head.entries.filter((entry) => entry.sequence < oldest);
    setHead({page:latest.data, entries:[...current,...keep]});
    if (disconnected || oldest === undefined) setFirstCursor(undefined);
  }
  const prior = useInfiniteQuery({
    queryKey:["match-delivery-older", matchId, picked.id, firstCursor], enabled: firstCursor !== undefined,
    initialPageParam:firstCursor, staleTime:Infinity, retry:false,
    queryFn:({signal,pageParam}) => fetchPage(matchId,picked.id,signal,pageParam),
    getNextPageParam:(page) => page.next_before ?? undefined,
  });
  const entries = new Map<string, RecordedDelivery>();
  for (const entry of [...head.entries, ...(prior.data?.pages.flatMap((page) => page.deliveries) ?? [])]) entries.set(entry.id,entry);
  const scores = new Map(picked.coverage === "complete" ? picked.points.map((point) => [point.id, point.runs + "/" + point.wickets]) : []);
  const overs = new Map<number, RecordedDelivery[]>();
  for (const entry of entries.values()) {
    const group = overs.get(entry.over) ?? [];
    group.push(entry);
    overs.set(entry.over, group);
  }
  const canLoad = firstCursor === undefined ? latest.data?.next_before != null : prior.hasNextPage;
  return <section className="product-section"><h2>Ball-by-ball commentary</h2><p>Recorded deliveries, newest first.</p>
    {latest.isPending ? <ProductState title="Loading deliveries" busy/> : latest.isError && !entries.size ? <ProductState title="Delivery history unavailable" retry={() => void latest.refetch()}/> : !entries.size ? <ProductState title="No deliveries recorded"/> : [...overs].map(([over, group]) => <div key={over}>
      <h3 className="cricket-commentary-over">Over {over + 1}</h3><ol className="cricket-commentary">{group.map((delivery) => <DeliveryDescription key={delivery.id} delivery={delivery} score={delivery.score_after != null && delivery.wickets_after != null ? delivery.score_after + "/" + delivery.wickets_after : scores.get(delivery.id)}/>)}</ol>
    </div>)}
    {(canLoad || prior.isError) && <button type="button" className="product-button" disabled={prior.isFetching} onClick={() => {
      if (firstCursor === undefined) setFirstCursor(latest.data?.next_before ?? undefined);
      else if (prior.isError && !prior.data) void prior.refetch();
      else void prior.fetchNextPage();
    }}>{prior.isFetching ? "Loading deliveries…" : prior.isError ? "Retry older deliveries" : "Load older deliveries"}</button>}
  </section>;
}

export default function MatchPerformance({ matchId, mode, revision }: { matchId:string; mode:"Analytics"|"Commentary"; revision:string|null }) {
  const [inning, setInning] = useState<string>();
  const historic = useQuery({
    queryKey:["match-analytics",matchId], staleTime:120000, retry:false,
    queryFn:async ({signal}) => ({ rows:(await api.get<{innings:InningsAnalytics[]}>("/scoring/analytics/" + matchId,{signal})).data.innings, revision }),
  });
  const refetchAnalytics = historic.refetch;
  const cachedRevision = historic.data?.revision;
  useEffect(() => {
    if (cachedRevision !== undefined && cachedRevision !== revision) void refetchAnalytics();
  }, [revision, cachedRevision, refetchAnalytics]);
  const innings = historic.data?.rows ?? [];
  const picked = innings.find((entry) => entry.id === inning) ?? innings.at(-1);
  return <div className="cricket-analytics">
    {historic.isPending ? <ProductState title="Loading recorded innings" busy/> : historic.isError && !picked ? <ProductState title="Match analytics unavailable" detail="The recorded history could not be retrieved from this API." retry={() => void historic.refetch()}/> :
      !picked ? <ProductState title="No innings recorded" detail="Charts and ball-by-ball records appear once play begins."/> : <>
      <div className="product-segments" role="group" aria-label="Select recorded innings">{innings.map((entry) => <button key={entry.id} type="button" aria-pressed={entry.id === picked.id} onClick={() => setInning(entry.id)}>{entry.team} · {entry.number}</button>)}</div>
      <div className="cricket-coverage" role="status"><strong>{picked.team}</strong> · {coverage(picked)}{picked.completion_reason === "manual" ? " · Manually ended" : ""}{historic.isError ? " · Last available snapshot" : ""}</div>
      {mode === "Analytics" ? <MatchGraphs key={picked.id} innings={innings} picked={picked}/> : <Commentary key={picked.id} matchId={matchId} picked={picked} revision={revision}/>}
    </>}
  </div>;
}
