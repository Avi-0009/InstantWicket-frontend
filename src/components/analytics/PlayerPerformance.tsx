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
  return <div className="product-segments" role="group" aria-label={label}>{items.map((item) =>
    <button key={item} type="button" aria-pressed={item === active} onClick={() => onPick(item)}>{item}</button>)}</div>;
}

function FormChart({ newest, hasMore, loading, loadMore }: { newest: PlayerMatchSummary[]; hasMore: boolean; loading: boolean; loadMore: () => void }) {
  const sample = newest.filter((row) => row.has_batted).slice(0, 5).reverse();
  const best = Math.max(0, ...sample.map((row) => row.runs_scored));
  const points = sample.map((row, i) => ({
    x: i + 1, y: row.runs_scored, label: labelMatch(row), highlight: row.runs_scored === best,
    detail: row.balls_played + " balls · " + labelDate(row),
  }));
  return <section className="product-section">
    <h2>Recent batting form</h2>
    <p>Most recent recorded batting performances in the loaded completed matches. Figures are match based.</p>
    <CricketChart key={sample.map((row) => row.match_id).join(",")} title="Recent batting form" kind="bar" yLabel="Runs" xLabel="Match date"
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
  const [range, setRange] = useState("Recent 5");
  const [batMetric, setBatMetric] = useState("Runs");
  const [bowlMetric, setBowlMetric] = useState("Wickets");
  const completed = rows.filter((row) => row.status === "completed");
  const batting = completed.filter((row) => row.has_batted).slice().reverse();
  const bowling = completed.filter(hasBowled).slice().reverse();
  const effectiveRange = range === "Loaded matches" && !hasMore ? "All recorded" : range;
  const careerSample = (range === "Recent 5" ? completed.slice(0, 5) : range === "Recent 10" ? completed.slice(0, 10) : completed).slice().reverse();
  const boundary = boundarySplit(stats.career_runs ?? NaN, stats.career_fours, stats.career_sixes);
  const battingPoints = battingSeries(batting, batMetric);
  const bowlingPoints = bowlingSeries(bowling, bowlMetric);
  const fieldBreakdown = [
    { label: "Catches", value: stats.career_catches },
    { label: "Run outs", value: stats.career_runouts },
    { label: "Stumpings", value: stats.career_stumpings },
  ].filter(({value}) => Number.isFinite(value));
  if (tab === "Overview") return <div className="cricket-analytics cricket-analytics-grid">
    <FormChart newest={completed} hasMore={hasMore} loading={loadingMore} loadMore={loadMore}/>
    <section className="product-section">
      <h2>Career progression</h2>
      <p>{effectiveRange === "All recorded" ? "Cumulative figures across the recorded completed match history." : "Cumulative figures within the selected match sample."}</p>
      <MetricSelector items={["Runs", "Wickets"]} label="Career progression metric" active={career === "runs" ? "Runs" : "Wickets"} onPick={(item) => setCareer(item === "Runs" ? "runs" : "wickets")}/>
      <MetricSelector items={["Recent 5", "Recent 10", ...(hasMore ? ["Loaded matches"] : ["All recorded"])]} label="Career progression range" active={effectiveRange} onPick={setRange}/>
      <CricketChart key={career + range} title={"Career " + career + " progression"} xLabel="Match in sample" yLabel={career === "runs" ? "Runs" : "Wickets"}
        series={[{ name: career === "runs" ? "Cumulative runs" : "Cumulative wickets", points: progression(careerSample, career), tone: "yellow" }]}/>
      {hasMore && range === "Loaded matches" && <button className="product-button" type="button" disabled={loadingMore} onClick={loadMore}>{loadingMore ? "Loading matches…" : "Load older match figures"}</button>}
    </section>
  </div>;
  if (tab === "Batting") return <div className="cricket-analytics cricket-analytics-grid">
    <section className="product-section">
      <h2>Batting performances</h2><p>Completed match figures. Sample average is cumulative runs per recorded dismissal.</p>
      <MetricSelector items={["Runs", "Strike rate", "Average", "Cumulative runs"]} label="Batting performance metric" active={batMetric} onPick={setBatMetric}/>
      <CricketChart key={batMetric} title={batMetric + " by match"} xLabel="Batting appearance in sample" yLabel={batMetric} integerY={batMetric !== "Strike rate" && batMetric !== "Average"} kind={batMetric === "Runs" ? "bar" : "line"} series={[{ name: batMetric, points: battingPoints, tone: "yellow" }]}/>
    </section>
    <section className="product-section"><h2>Boundary distribution</h2>
      <p>Career runs off the bat. Counts use the scorecard classification available at the time of recording.</p>
      {boundary ? <CricketBreakdown segments={[{label: "Runs from fours", value: boundary[0]}, {label: "Runs from sixes", value: boundary[1]}, {label: "Other recorded batting runs", value: boundary[2]}]}/> : <ProductState title="Boundary breakdown unavailable" detail="Recorded boundary counts and career runs cannot be reconciled."/>}
    </section>
  </div>;
  if (tab === "Bowling") return <div className="cricket-analytics cricket-analytics-grid">
    <section className="product-section"><h2>Bowling performances</h2><p>Recorded bowling figures from completed matches. Economy uses legal deliveries.</p>
      <MetricSelector items={["Wickets", "Economy", "Runs conceded", "Cumulative wickets"]} label="Bowling performance metric" active={bowlMetric} onPick={setBowlMetric}/>
      <CricketChart key={bowlMetric} title={bowlMetric + " by match"} xLabel="Bowling appearance in sample" yLabel={bowlMetric} integerY={bowlMetric !== "Economy"} kind={bowlMetric === "Wickets" || bowlMetric === "Runs conceded" ? "bar" : "line"} series={[{ name: bowlMetric, points: bowlingPoints, tone: "yellow" }]}/>
    </section>
    <section className="product-section"><h2>Wicket returns</h2><p>Completed bowling appearances in this sample, grouped by credited wickets.</p>
      <CricketBreakdown unit="matches" segments={bowling.length ? [
        {label: "No wickets", value: bowling.filter((row) => row.wickets_taken === 0).length},
        {label: "One wicket", value: bowling.filter((row) => row.wickets_taken === 1).length},
        {label: "Two wickets", value: bowling.filter((row) => row.wickets_taken === 2).length},
        {label: "Three or more", value: bowling.filter((row) => row.wickets_taken >= 3).length},
      ] : []}/>
    </section>
  </div>;
  const fieldSample = completed.filter((row) => hasFielded(row) && row.catches + row.runouts + row.stumpings > 0).slice().reverse();
  return <div className="cricket-analytics cricket-analytics-grid">
    <section className="product-section"><h2>Fielding breakdown</h2><p>Career dismissals with a recorded fielding contribution.</p><CricketBreakdown segments={fieldBreakdown} unit="contributions"/></section>
    <section className="product-section"><h2>Fielding by match</h2><p>Completed matches with catches, run outs or stumpings attributed to this player.</p>
      <CricketChart title="Fielding by match" xLabel="Match in sample" yLabel="Contributions" kind="bar"
        series={[{ name: "Recorded contributions", points: fieldSample.map((row, i) => ({ x: i + 1, y: row.catches + row.runouts + row.stumpings, label: labelMatch(row), detail: row.catches + " catches · " + row.runouts + " run outs · " + row.stumpings + " stumpings" })) }]}/>
    </section>
  </div>;
}
