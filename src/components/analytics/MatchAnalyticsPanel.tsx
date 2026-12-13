import { useState } from "react";
import type { InningsAnalytics, RecordedOver } from "@/types/analytics";
import type { ScorecardEntry } from "@/types/api";
import { getOvers } from "@/utils/helpers";
import { rate } from "@/lib/cricketFigures";
import { AnalyticsDonut } from "./AnalyticsShapes";
import { CricketBreakdown, CricketChart } from "./CricketChart";
import type { ChartSeries } from "./CricketChart";

export interface TeamSummary { id: string; name: string; runs: number|null; wickets: number|null; balls: number|null }
const endLabels: Record<string,string> = { wicket:"Wicket", batters_changed:"Batters changed", innings_ended:"Innings ended", record_gap:"Archive gap", last_recorded_delivery:"Last recorded delivery" };
const ball = (p:number) => Math.floor((p-1)/6) + "." + ((p-1)%6+1);
const whole = new Intl.NumberFormat();
const decimal = new Intl.NumberFormat(undefined,{maximumFractionDigits:2});
const display = (n:number|null|undefined) => n == null ? "—" : whole.format(n);
const teamsTone = ["yellow","ink","grey"] as const;

export function MatchAnalyticsSummary({ teams, innings }: {teams:TeamSummary[]; innings:InningsAnalytics[]}) {
  return <header className="analytics-hero">
    <div className="analytics-hero-label"><i aria-hidden="true"/> MATCH INTELLIGENCE</div>
    <h2>Match analytics</h2>
    <div className="analytics-scoreline">{teams.map((team) => {
      const entry=innings.find((i)=>i.team_id===team.id);
      const runs=entry?.score ?? team.runs, wickets=entry?.wickets ?? team.wickets, balls=entry?.legal_balls ?? team.balls;
      return <div key={team.id}><span>{team.name}</span><strong key={runs}>{display(runs)}{wickets == null ? "" : "/"+wickets}</strong><small>{balls == null ? "Overs unavailable" : getOvers(balls)+" overs"}</small></div>;
    })}</div>
  </header>;
}

function Heatmap({ overs }: {overs:RecordedOver[]}) {
  const [picked, setPicked] = useState(0);
  const available=overs.filter((over)=>over.outcomes);
  const selection=available[Math.min(picked,available.length-1)];
  if (!selection?.outcomes) return null;
  const columns = [
    ["dot","Dot"],["in_play","Scoring"],["boundary","Boundary"],["wicket","Wicket"],["illegal","Illegal"],["unclassified","Unclassified"],
  ] as const;
  return <section className="analytics-card cricket-analytics-wide"><h3>Delivery outcomes</h3>
    <p>Each tile is one recorded over. Brighter sections represent more deliveries of that outcome.</p>
    <div className="analytics-heat-grid">{available.map((over,i) => <button type="button" key={over.number}
      aria-pressed={selection.number===over.number} onClick={()=>setPicked(i)} aria-label={"Inspect over "+over.number}>
      <span>{over.number}</span><span className="analytics-heat-cells" aria-hidden="true">{columns.map(([key]) => <i key={key} data-outcome={key}
        style={{opacity: Math.min(1,(over.outcomes?.[key] ?? 0)/5) * .8 + .12}}/>)}</span>
    </button>)}</div>
    <dl aria-live="polite" className="analytics-heat-legend" aria-label={"Outcomes for over "+selection.number}>{columns.map(([key,label])=><div key={key}><dt><i data-outcome={key}/>{label}</dt><dd>{selection.outcomes![key]}</dd></div>)}</dl>
  </section>;
}

export function ScorecardComparisons({ teams, figures, teamId }: {teams:TeamSummary[]; figures:ScorecardEntry[]; teamId?:string}) {
  const metrics = [
    { label:"Batting strike rate", unit:"Runs per 100 balls", compute:(p:ScorecardEntry) => rate(p.runs_scored,p.balls_played,100), detail:(p:ScorecardEntry)=>p.runs_scored+" runs · "+p.balls_played+" balls" },
    { label:"Bowling economy", unit:"Runs per over", compute:(p:ScorecardEntry) => rate(p.runs_conceded,p.balls_bowled,6), detail:(p:ScorecardEntry)=>p.runs_conceded+" conceded · "+getOvers(p.balls_bowled)+" overs" },
  ];
  return <>{metrics.map(({label,unit,compute,detail})=>{
    const values=figures.flatMap((p)=>{const value=compute(p);return value===null || (teamId && teamId!==p.team_id) ? [] : [{p,value}];});
    if (!values.length) return null;
    return <section key={label} className="analytics-card"><h3>{label}</h3><p>{unit} · Recorded scorecard</p>
      <CricketChart title={label} kind="bar" integerY={false} yLabel={unit} xLabel="Players" series={[{name:label,tone:"yellow",points:values.map(({p,value},i)=>({
        x:i+1,y:value,label:p.player_name,detail:(teams.find(t=>t.id===p.team_id)?.name ?? "Team unavailable")+" · "+detail(p),
      }))}]}/>
    </section>;
  })}</>;
}
export function MatchGraphs({ innings, picked, compare }: {innings:InningsAnalytics[]; picked:InningsAnalytics; compare:boolean}) {
  const group=compare ? innings : [picked];
  const plotGroups = (make:(i:InningsAnalytics)=>ChartSeries["points"]):ChartSeries[] => group.flatMap((entry, idx)=>{
    const points=make(entry);
    return points.length ? [{name:entry.team+" · "+entry.number+(entry.coverage==="partial"?" (partial)":""),tone:teamsTone[idx%3],dashed:entry.coverage==="partial",points}] : [];
  });
  const worm=plotGroups(i=>i.points.map(p=>({x:p.position,y:p.runs,label:i.team+" · "+ball(p.position),detail:p.runs+"/"+p.wickets,wicket:p.wicket})));
  const overs=plotGroups(i=>i.overs.map(o=>({x:o.number,y:o.runs,label:i.team+" · Over "+o.number,detail:o.legal_balls+" legal balls · "+o.wickets+" wickets",wicket:o.wickets>0,incomplete:o.legal_balls<6})));
  const rates=plotGroups(i=>i.points.flatMap(p=>p.current_rate==null?[]:[{x:p.position,y:p.current_rate,label:i.team+" · "+ball(p.position)}]));
  for(const i of group) {
    const points=i.points.flatMap(p=>p.required_rate==null?[]:[{x:p.position,y:p.required_rate,label:i.team+" · "+ball(p.position),detail:"Target "+i.target}]);
    if(points.length) rates.push({name:i.team+" required",tone:"red",dashed:true,points});
  }
  const wicketLines=plotGroups(i=>i.points.map(p=>({x:p.position,y:p.wickets,label:i.team+" · "+ball(p.position),wicket:p.wicket})));
  const extras=["wide","no_ball","bye","leg_bye","other_extras"].reduce((sum,key)=>sum+(picked.breakdown[key]??0),0);
  const unclassified=(picked.breakdown.unclassified_bat??0)+(picked.breakdown.unclassified_runs??0);
  const distribution=[
    {label:"Boundary runs", value:picked.breakdown.boundary??0},{label:"Other bat runs",value:picked.breakdown.other_bat??0},
    {label:"Extras",value:extras},...(unclassified?[{label:"Unclassified",value:unclassified}]:[]),
  ];
  const recordedOvers=picked.overs.filter(o=>o.outcomes);
  const dots=recordedOvers.reduce((sum,o)=>sum+(o.outcomes?.legal_dots??0),0);
  const legal=recordedOvers.reduce((sum,o)=>sum+o.legal_balls,0);
  const boundaries=recordedOvers.reduce((sum,o)=>sum+(o.outcomes?.bat_boundaries??0),0);
  const maxPair=Math.max(0,...picked.partnerships.map(p=>p.runs));
  const phases=Array.from(new Set(picked.overs.map(o=>Math.floor((o.number-1)/5)))).map((phase)=>({
    label:"Overs "+(phase*5+1)+"–"+(phase*5+5),
    value:picked.overs.filter(o=>Math.floor((o.number-1)/5)===phase).reduce((sum,o)=>sum+o.runs,0),
  }));
  return <div className="cricket-analytics-grid">
    <section className="analytics-card cricket-analytics-wide"><div className="analytics-card-header"><div><h3>Run progression</h3><p>Recorded runs at each legal slot. Wides and no-balls can share a slot.</p></div>{legal>0&&recordedOvers.length===picked.overs.length&&<dl className="analytics-fast-figures"><div><dt>Dot balls</dt><dd>{decimal.format(dots/legal*100)}%</dd></div><div><dt>Bat boundaries</dt><dd>{boundaries}</dd></div></dl>}</div>
      <CricketChart title="Run progression" yLabel="Runs" xLabel="Overs" formatX={getOvers} series={worm}/>
    </section>
    <section className="analytics-card"><h3>Over-by-over scoring</h3><p>Recorded runs. Dashed bars mark overs with fewer than six recorded legal balls.</p>
      <CricketChart title="Over-by-over scoring" kind="bar" yLabel="Runs" xLabel="Over" series={overs}/>
    </section>
    <section className="analytics-card"><h3>Run-rate comparison</h3><p>Current rates use legal balls. A dashed red line marks the chase target rate.</p>
      <CricketChart title="Run-rate comparison" kind="area" yLabel="Runs per over" xLabel="Overs" formatX={getOvers} integerY={false} series={rates}/>
    </section>
    <section className="analytics-card"><h3>Run distribution</h3><p>{picked.team} · Mutually exclusive sources of recorded runs.</p>
      <AnalyticsDonut items={Object.keys(picked.breakdown).length ? distribution : []}/>
    </section>
    <section className="analytics-card"><h3>Fall of wickets</h3><p>{picked.team} · Dismissals in delivery order.</p>
      {picked.falls.length ? <ol className="analytics-wicket-timeline">{picked.falls.map((fall)=><li key={fall.id}>
        <span>{fall.number ?? "W"}</span><div><strong>{fall.player || "Batter not recorded"}</strong>
        <small>{fall.over}.{fall.ball} · {fall.dismissal?.replaceAll("_"," ") ?? "Dismissal type unavailable"}</small></div>
        <strong>{fall.score == null ? "—" : fall.score+"/"+fall.number}</strong>
      </li>)}</ol> : <div className="cricket-chart-empty">No wickets in the available records.</div>}
    </section>
    <section className="analytics-card"><h3>Partnerships</h3><p>{picked.team} · Each stack uses the same run scale.</p>
      {picked.partnerships.length ? <ol className="cricket-partners">{picked.partnerships.map((p,i)=><li key={i}><strong>{p.a || "Batter"}{p.b?" & "+p.b:" · Solo"}</strong>
        <small className="analytics-secondary">{p.runs} runs · {p.legal_balls} legal balls · {endLabels[p.end] ?? "End unavailable"}</small>
        <CricketBreakdown maxValue={maxPair} segments={[{label:p.a||"Batter",value:p.a_runs},...(p.b?[{label:p.b,value:p.b_runs}]:[]),{label:"Extras",value:p.extras}]}/>
      </li>)}</ol>:<div className="cricket-chart-empty">No partnerships in the available records.</div>}
    </section>
    <section className="analytics-card"><h3>Wicket progression</h3><p>Recorded wickets by delivery position.</p><CricketChart title="Wicket progression" xLabel="Overs" yLabel="Wickets" formatX={getOvers} series={wicketLines}/></section>
    <section className="analytics-card"><h3>Scoring phases</h3><p>Recorded runs in five-over blocks.</p><CricketBreakdown segments={phases}/></section>
    {recordedOvers.length > 0 && <section className="analytics-card"><h3>Boundary frequency</h3><p>Recorded batting boundaries per over, including classified boundaries on no-balls.</p>
      <CricketChart title="Boundary frequency" xLabel="Over" yLabel="Boundaries" kind="bar" series={[{name:picked.team,tone:"yellow",points:recordedOvers.map(o=>({x:o.number,y:o.outcomes?.bat_boundaries??0,label:"Over "+o.number}))}]}/></section>}
    <Heatmap overs={picked.overs}/>
  </div>;
}
