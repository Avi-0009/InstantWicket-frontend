import { MatchAnalyticsSummary, MatchGraphs, ScorecardComparisons } from "./MatchAnalyticsPanel";
import type { TeamSummary } from "./MatchAnalyticsPanel";
import type { ScorecardEntry } from "@/types/api";
import { useEffect, useState } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { api } from "@/Api/Auth";
import { ProductState } from "@/components/common/ProductUI";
import type { DeliveryPage, InningsAnalytics, RecordedDelivery } from "@/types/analytics";

const extraLabels: Record<string, string> = {
  boundary: "Batting boundaries", other_bat: "Other bat runs", wide: "Wides", no_ball: "No-balls",
  bye: "Byes", leg_bye: "Leg byes", other_extras: "Other extras", unclassified_bat: "Unclassified bat runs",
  unclassified_runs: "Unclassified runs",
};
const formats: Record<string, string> = { ...extraLabels, wide: "Wide", no_ball: "No-ball", bye: "Bye", leg_bye: "Leg bye" };
const dismissalName = (value: string | null) => value ? value.replaceAll("_", " ") : "dismissal type unavailable";

function coverage(innings: InningsAnalytics) {
  switch (innings.coverage) {
    case "complete": return innings.points.length ? "Complete recorded delivery history" : "Delivery tracking active · no balls recorded";
    case "partial": return innings.capped ? "Partial delivery history · charts show the first 1,500 records" : "Partial delivery history · charts show available records only";
    case "scorecard_only": return "Scorecard only · no recorded deliveries available";
    default: return "No delivery history available";
  }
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
  const [filter, setFilter] = useState("All");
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
    if ((filter === "Wickets" && !entry.wicket) || (filter === "Extras" && !entry.extras) || (filter === "Boundaries" && !entry.boundary)) continue;
    const group = overs.get(entry.over) ?? [];
    group.push(entry);
    overs.set(entry.over, group);
  }
  const canLoad = firstCursor === undefined ? latest.data?.next_before != null : prior.hasNextPage;
  return <section className="analytics-card"><h3>Ball-by-ball commentary</h3><p>Recorded deliveries, newest first. Filters apply to loaded deliveries.</p>
    <div className="analytics-filter" role="group" aria-label="Delivery filter">{["All","Wickets","Extras","Boundaries"].map(value=><button type="button" key={value} aria-pressed={filter===value} onClick={()=>setFilter(value)}>{value}</button>)}</div>
    {latest.isPending ? <ProductState title="Loading deliveries" busy/> : latest.isError && !entries.size ? <ProductState title="Delivery history unavailable" retry={() => void latest.refetch()}/> : !entries.size ? <ProductState title="No deliveries recorded"/> : !overs.size ? <div className="cricket-chart-empty">No matching deliveries in the loaded records.</div> : [...overs].map(([over, group]) => <div key={over}>
      <h3 className="cricket-commentary-over">Over {over + 1}</h3><ol className="cricket-commentary">{group.map((delivery) => <DeliveryDescription key={delivery.id} delivery={delivery} score={delivery.score_after != null && delivery.wickets_after != null ? delivery.score_after + "/" + delivery.wickets_after : scores.get(delivery.id)}/>)}</ol>
    </div>)}
    {(canLoad || prior.isError) && <button type="button" className="product-button" disabled={prior.isFetching} onClick={() => {
      if (firstCursor === undefined) setFirstCursor(latest.data?.next_before ?? undefined);
      else if (prior.isError && !prior.data) void prior.refetch();
      else void prior.fetchNextPage();
    }}>{prior.isFetching ? "Loading deliveries…" : prior.isError ? "Retry older deliveries" : "Load older deliveries"}</button>}
  </section>;
}

export default function MatchPerformance({ matchId, mode, revision, teams, figures }: { matchId:string; mode:"Analytics"|"Commentary"; revision:string|null; teams:TeamSummary[]; figures:ScorecardEntry[] }) {
  const [inning, setInning] = useState<string>();
  const [compare, setCompare] = useState(true);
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
    {mode === "Analytics" && <MatchAnalyticsSummary teams={teams} innings={innings}/>}
    {historic.isPending ? <div className="analytics-card analytics-busy" role="status" aria-busy="true">Loading recorded figures<span/><span/><span/></div> : <>
      {!picked ? <div className="analytics-card"><ProductState title={historic.isError ? "Delivery archive unavailable" : "No innings recorded"} detail={historic.isError ? "Delivery charts need a recorded archive. Available scorecard figures appear below." : "Charts appear once play has been recorded."} retry={historic.isError ? () => void historic.refetch() : undefined}/></div> : <>
      <div className="analytics-filter" role="group" aria-label="Select recorded innings">
        {innings.map((entry) => <button key={entry.id} type="button" aria-pressed={entry.id === picked.id} onClick={() => setInning(entry.id)}>{entry.team} · Innings {entry.number}</button>)}
        {mode==="Analytics" && innings.length>1 && <button type="button" aria-pressed={compare} onClick={()=>setCompare(!compare)}>Compare innings</button>}
      </div>
      <div className="cricket-coverage" role="status"><strong>{picked.team}</strong> · {coverage(picked)}{historic.isError ? " · Last available snapshot" : ""}</div>
      {mode === "Analytics" ? (picked.points.length || (compare && innings.some(i=>i.points.length))) ? <MatchGraphs key={picked.id} innings={innings} picked={picked} compare={compare}/> : null :
        <Commentary key={picked.id} matchId={matchId} picked={picked} revision={revision}/>}
      </>}
      {mode === "Analytics" && <div className="cricket-analytics-grid"><ScorecardComparisons teams={teams} figures={figures} teamId={compare ? undefined : picked?.team_id}/></div>}
    </>}
  </div>;
}
