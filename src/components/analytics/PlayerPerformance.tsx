import { AnalyticsDonut, AnalyticsRadar } from "./AnalyticsShapes";
import { useState } from "react";
import { ProductState } from "@/components/common/ProductUI";
import type { PlayerStats } from "@/hooks/usePlayerQueries";
import { boundarySplit, hasBowled, hasFielded, rate } from "@/lib/cricketFigures";
import type { PlayerMatchSummary } from "@/types/api";
import { CricketBreakdown, CricketChart } from "./CricketChart";
import type { ChartPoint } from "./CricketChart";

const shortDate = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const fullDate = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });
const labelDate = (row: PlayerMatchSummary, short = false) => row.created_at && Number.isFinite(Date.parse(row.created_at)) ?
  (short ? shortDate : fullDate).format(new Date(row.created_at)) : "Date unavailable";
const labelMatch = (row: PlayerMatchSummary) => row.team_a_name + " vs " + row.team_b_name;

function progression(rows: PlayerMatchSummary[], metric: "runs" | "wickets"): ChartPoint[] {
  let total = 0;
  return rows.map((row, i) => {
    const value = metric === "runs" ? row.runs_scored : row.wickets_taken;
    total += value;
    return { x: i + 1, y: total, label: labelMatch(row), detail: labelDate(row) + " · " + value + " " + metric + " in this match" };
  });
}

function battingSeries(batting: PlayerMatchSummary[], metric: string): ChartPoint[] {
  let batRuns = 0, dismissals = 0, knownDismissals = true;
  return batting.flatMap((row, i) => {
    batRuns += row.runs_scored;
    if (typeof row.dismissals !== "number") knownDismissals = false;
    dismissals += row.dismissals ?? 0;
    const y = metric === "Strike rate" ? rate(row.runs_scored, row.balls_played, 100) :
      metric === "Average" ? (knownDismissals ? rate(batRuns, dismissals) : null) :
      metric === "Cumulative runs" ? batRuns : row.runs_scored;
    return y === null ? [] : [{ x: i + 1, y, label: labelMatch(row), detail: labelDate(row) + " · " + row.runs_scored + " runs from " + row.balls_played + " balls" }];
  });
}

function bowlingSeries(bowling: PlayerMatchSummary[], metric: string): ChartPoint[] {
  let wickets = 0;
  return bowling.flatMap((row, i) => {
    wickets += row.wickets_taken;
    const y = metric === "Economy" ? rate(row.runs_conceded, row.balls_bowled, 6) :
      metric === "Runs conceded" ? row.runs_conceded : metric === "Cumulative wickets" ? wickets : row.wickets_taken;
    return y === null ? [] : [{ x: i + 1, y, label: labelMatch(row), detail: labelDate(row) + " · " + row.wickets_taken + "/" + row.runs_conceded + " from " + row.balls_bowled + " legal balls" }];
  });
}

function MetricSelector({ items, active, onPick, label }: { items: string[]; active: string; onPick: (item: string) => void; label: string }) {
  return <div className="analytics-filter" role="group" aria-label={label}>{items.map((item) =>
    <button key={item} type="button" aria-pressed={item === active} onClick={() => onPick(item)}>{item}</button>)}</div>;
}

function BattingScatter({ batting }: { batting: PlayerMatchSummary[] }) {
  const points = batting.flatMap((row) => {
    const strike = rate(row.runs_scored,row.balls_played,100);
    return strike===null ? [] : [{x:row.runs_scored,y:strike,label:labelMatch(row),detail:row.runs_scored+" runs from "+row.balls_played+" balls"}];
  });
  return <section className="analytics-card"><h2>Strike rate vs runs</h2><p>One mark per recorded batting appearance with balls faced.</p>
    <CricketChart title="Strike rate vs runs" xLabel="Runs" yLabel="Strike rate" kind="scatter" integerY={false} series={[{name:"Batting appearances",tone:"yellow",points}]}/>
  </section>;
}

function Evidence({ rows }: { rows:PlayerMatchSummary[] }) {
  const batting=rows.filter(row=>row.has_batted);
  const bowling=rows.filter(hasBowled);
  const fielding=rows.filter(row=>hasFielded(row)&&row.catches+row.runouts+row.stumpings>0);
  const ballsKnown=rows.every(row=>Number.isFinite(row.balls_bowled)&&Number.isFinite(row.runs_conceded)&&Number.isFinite(row.wickets_taken));
  const battingKnown=rows.every(row=>typeof row.has_batted==="boolean");
  const fieldingKnown=rows.every(hasFielded);
  const attr = [
    {label:"Batted",n:batting.length,base:rows.length,known:battingKnown},
    {label:"Bowled",n:bowling.length,base:rows.length,known:ballsKnown},
    {label:"Fielding returns",n:fielding.length,base:rows.length,known:fieldingKnown},
    {label:"Batted without dismissal",n:batting.filter(row=>row.is_out===false).length,base:batting.length,known:batting.every(row=>typeof row.is_out==="boolean")},
  ];
  const available=attr.filter(a=>a.known && a.base>0);
  const enough=rows.length>=3 && available.length===4;
  return <section className="analytics-card"><h2>Performance footprint</h2>
    <p>{enough ? "Observed participation shares in the selected sample. Each axis runs from 0 to 100%." : "Recorded appearance counts. A percentage profile needs at least three matches and all four attributes."}</p>
    {enough ? <AnalyticsRadar items={available.map(a=>({label:a.label,value:a.n/a.base*100,detail:a.n+" of "+a.base+" appearances"}))}/> :
      <ul className="analytics-counts">{available.map(a=><li key={a.label}><span>{a.label}</span><strong>{a.n}<small> / {a.base}</small></strong></li>)}</ul>}
  </section>;
}

function Participation({ rows }: { rows:PlayerMatchSummary[] }) {
  let matches=0, thirties=0, fifties=0;
  const timeline = rows.slice().reverse().filter(row=>row.created_at && Number.isFinite(Date.parse(row.created_at)));
  const points=timeline.map(row=>({x:++matches,y:matches,label:labelMatch(row),detail:labelDate(row)}));
  const marks=timeline.filter(row=>row.has_batted).map((row,i)=>{
    if(row.runs_scored>=30 && row.runs_scored<50)thirties++;
    if(row.runs_scored>=50)fifties++;
    return {x:i+1,y:thirties+fifties,label:labelMatch(row),detail:thirties+" scores from 30–49 · "+fifties+" scores of 50+"};
  });
  return <>
    <section className="analytics-card"><h2>Participation timeline</h2><p>Dated match appearances in the sample, oldest first.</p>
      <CricketChart title="Participation timeline" xLabel="Match date" yLabel="Appearances" formatX={n=>timeline[n-1]?labelDate(timeline[n-1],true):""}
        series={[{name:"Recorded appearances",tone:"ink",points}]} />
    </section>
    <section className="analytics-card"><h2>Batting milestones</h2><p>Match totals of 30 or more runs, counted once per match.</p>
      <CricketChart title="Batting milestones" xLabel="Batting appearance" yLabel="30+ scores" series={[{name:"Cumulative milestones",tone:"yellow",points:marks}]}/>
    </section>
  </>;
}

function FormChart({ newest, hasMore, loading, loadMore }: { newest: PlayerMatchSummary[]; hasMore: boolean; loading: boolean; loadMore: () => void }) {
  const sample = newest.filter((row) => row.has_batted).slice(0, 5).reverse();
  const best = Math.max(0, ...sample.map((row) => row.runs_scored));
  const points = sample.map((row, i) => ({
    x: i + 1, y: row.runs_scored, label: labelMatch(row), highlight: row.runs_scored === best,
    detail: row.balls_played + " balls · " + labelDate(row),
  }));
  return <section className="analytics-card">
    <h2>Recent batting form</h2>
    <p>Five recent batting appearances within the selected sample.</p>
    <CricketChart key={sample.map((row) => row.match_id).join(",")} title="Recent batting form" kind="area" yLabel="Runs" xLabel="Match date"
      formatX={(n) => sample[n - 1] ? labelDate(sample[n - 1], true) : ""} series={[{ name: "Batting runs", points }]}/>
    {hasMore && sample.length < 5 && <button type="button" className="product-button" onClick={loadMore} disabled={loading}>{loading ? "Loading matches…" : "Look for older batting figures"}</button>}
  </section>;
}

export default function PlayerPerformance({ stats, tab, rows, hasMore, loadingMore, loadMore }: {
  stats: PlayerStats;
  tab: "Overview" | "Batting" | "Bowling" | "Fielding";
  rows: PlayerMatchSummary[];
  hasMore: boolean;
  loadingMore: boolean;
  loadMore: () => void;
}) {
  const [career, setCareer] = useState<"runs" | "wickets">("runs");
  const [batMetric, setBatMetric] = useState("Runs");
  const [bowlMetric, setBowlMetric] = useState("Wickets");
  const completed = rows;
  const batting = completed.filter((row) => row.has_batted).slice().reverse();
  const bowling = completed.filter(hasBowled).slice().reverse();
  const careerSample = completed.slice().reverse();
  const boundary = boundarySplit(stats.career_runs ?? NaN, stats.career_fours, stats.career_sixes);
  const battingPoints = battingSeries(batting, batMetric);
  const bowlingPoints = bowlingSeries(bowling, bowlMetric);
  const dismissalTypes = new Map<string,number>();
  for (const row of completed) for (const [dismissal,count] of Object.entries(row.recorded_bowling_dismissals ?? {})) {
    if (count>0) dismissalTypes.set(dismissal,(dismissalTypes.get(dismissal)??0)+count);
  }
  const fieldBreakdown = [
    { label: "Catches", value: stats.career_catches },
    { label: "Run outs", value: stats.career_runouts },
    { label: "Stumpings", value: stats.career_stumpings },
  ].filter(({value}) => Number.isFinite(value));
  if (tab === "Overview") return <div className="cricket-analytics cricket-analytics-grid">
    <FormChart newest={completed} hasMore={hasMore} loading={loadingMore} loadMore={loadMore}/>
    <section className="analytics-card">
      <h2>Career progression</h2>
      <p>Cumulative figures within the selected match sample.</p>
      <MetricSelector items={["Runs", "Wickets"]} label="Career progression metric" active={career === "runs" ? "Runs" : "Wickets"} onPick={(item) => setCareer(item === "Runs" ? "runs" : "wickets")}/>
      <CricketChart key={career} title={"Career " + career + " progression"} xLabel="Match in sample" yLabel={career === "runs" ? "Runs" : "Wickets"}
        series={[{ name: career === "runs" ? "Cumulative runs" : "Cumulative wickets", points: progression(careerSample, career), tone: "yellow" }]}/>
    </section>
    <Evidence rows={rows}/><Participation rows={rows}/>
  </div>;
  if (tab === "Batting") return <div className="cricket-analytics cricket-analytics-grid">
    <section className="analytics-card">
      <h2>Batting performances</h2><p>Recorded match figures. Sample average is cumulative runs per recorded dismissal.</p>
      <MetricSelector items={["Runs", "Strike rate", "Average", "Cumulative runs"]} label="Batting performance metric" active={batMetric} onPick={setBatMetric}/>
      <CricketChart key={batMetric} title={batMetric + " by match"} xLabel="Batting appearance in sample" yLabel={batMetric} integerY={batMetric !== "Strike rate" && batMetric !== "Average"} kind={batMetric === "Runs" ? "bar" : "line"} series={[{ name: batMetric, points: battingPoints, tone: "yellow" }]}/>
    </section>
    <section className="analytics-card"><h2>Boundary distribution</h2>
      <p>Career runs off the bat. Counts use the scorecard classification available at the time of recording.</p>
      {boundary ? <AnalyticsDonut items={[{label: "Runs from fours", value: boundary[0]}, {label: "Runs from sixes", value: boundary[1]}, {label: "Other recorded batting runs", value: boundary[2]}]}/> : <ProductState title="Boundary breakdown unavailable" detail="Recorded boundary counts and career runs cannot be reconciled."/>}
    </section>
    <BattingScatter batting={batting}/>
  </div>;
  if (tab === "Bowling") return <div className="cricket-analytics cricket-analytics-grid">
    <section className="analytics-card"><h2>Bowling performances</h2><p>Recorded bowling figures from the selected sample. Economy uses legal deliveries.</p>
      <MetricSelector items={["Wickets", "Economy", "Runs conceded", "Cumulative wickets"]} label="Bowling performance metric" active={bowlMetric} onPick={setBowlMetric}/>
      <CricketChart key={bowlMetric} title={bowlMetric + " by match"} xLabel="Bowling appearance in sample" yLabel={bowlMetric} integerY={bowlMetric !== "Economy"} kind={bowlMetric === "Wickets" || bowlMetric === "Runs conceded" ? "bar" : "line"} series={[{ name: bowlMetric, points: bowlingPoints, tone: "yellow" }]}/>
    </section>
    <section className="analytics-card"><h2>Wicket returns</h2><p>Bowling appearances in this sample, grouped by credited wickets.</p>
      <CricketBreakdown unit="matches" segments={bowling.length ? [
        {label: "No wickets", value: bowling.filter((row) => row.wickets_taken === 0).length},
        {label: "One wicket", value: bowling.filter((row) => row.wickets_taken === 1).length},
        {label: "Two wickets", value: bowling.filter((row) => row.wickets_taken === 2).length},
        {label: "Three or more", value: bowling.filter((row) => row.wickets_taken >= 3).length},
      ] : []}/>
    </section>
    {dismissalTypes.size>0 && <section className="analytics-card"><h2>Bowling dismissals</h2><p>Recorded credited dismissal types within the selected match sample.</p>
      <AnalyticsDonut unit="wickets" items={[...dismissalTypes].sort(([a],[b])=>a.localeCompare(b)).map(([label,value])=>({label:label.replaceAll("_"," "),value}))}/>
    </section>}
  </div>;
  const fieldSample = completed.filter((row) => hasFielded(row) && row.catches + row.runouts + row.stumpings > 0).slice().reverse();
  return <div className="cricket-analytics cricket-analytics-grid">
    <section className="analytics-card"><h2>Fielding breakdown</h2><p>Career dismissals with a recorded fielding contribution.</p><CricketBreakdown segments={fieldBreakdown} unit="contributions"/></section>
    <section className="analytics-card"><h2>Fielding by match</h2><p>Matches with catches, run outs or stumpings attributed to this player.</p>
      <CricketChart title="Fielding by match" xLabel="Match in sample" yLabel="Contributions" kind="bar"
        series={[{ name: "Recorded contributions", points: fieldSample.map((row, i) => ({ x: i + 1, y: row.catches + row.runouts + row.stumpings, label: labelMatch(row), detail: row.catches + " catches · " + row.runouts + " run outs · " + row.stumpings + " stumpings" })) }]}/>
    </section>
  </div>;
}
