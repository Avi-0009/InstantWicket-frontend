import { segmentStops } from "@/lib/analyticsMath";
import { useState } from "react";
import "./../../styles/analytics.css";

export type Segment = { label: string; value: number; detail?: string };
const accents = ["#ffff00", "#7c7c7c", "#d4d4d4", "#c14154", "#53535c"];
const fmt = new Intl.NumberFormat(undefined, {maximumFractionDigits:1});

export function AnalyticsDonut({ items, unit = "runs" }: { items: Segment[]; unit?: string }) {
  const [selected, setSelected] = useState<number>();
  const total = items.reduce((sum, item) => sum + item.value, 0);
  if (!items.length) return <div className="cricket-chart-empty"><strong>Distribution unavailable</strong><span>No classified figures were recorded.</span></div>;
  const active = selected === undefined ? undefined : items[selected];
  const stops = segmentStops(items.map(item=>item.value));
  return <div className="analytics-donut">
    <div className="analytics-ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="analytics-ring-track" cx="60" cy="60" r="48" fill="none" strokeWidth="13"/>
        {items.map((item, i) => {
          const { start, size } = stops[i];
          return size > 0 && <circle key={item.label} cx="60" cy="60" r="48" pathLength="100" fill="none" stroke={accents[i % accents.length]}
            strokeWidth={selected === i ? 17 : 13} strokeDasharray={size + " " + (100-size)} strokeDashoffset={-start}
            transform="rotate(-90 60 60)" opacity={selected === undefined || selected === i ? 1 : 0.38}/>;
        })}
      </svg>
      <div className="analytics-ring-label"><strong key={active?.label ?? "total"}>{fmt.format(active?.value ?? total)}</strong><span>{unit}</span></div>
    </div>
    <ul aria-label="Distribution values">{items.map((item, i) => <li key={item.label}><button type="button" aria-pressed={selected === i} onClick={() => setSelected(selected === i ? undefined : i)}>
      <i aria-hidden="true" style={{background:accents[i % accents.length]}}/><span>{item.label}</span><strong>{fmt.format(item.value)}</strong>
    </button></li>)}</ul>
    {active && <p className="analytics-donut-detail" role="status">{active.label} · {total ? fmt.format(active.value / total * 100) : "0"}% {active.detail && "· " + active.detail}</p>}
  </div>;
}

export function AnalyticsRadar({ items }: { items: Segment[] }) {
  const [active, setActive] = useState<number>();
  return <div className="analytics-radar">
    <svg aria-hidden="true" viewBox="0 0 190 190">
      {[.25,.5,.75,1].map((scale) => <polygon key={scale} className="analytics-radar-grid" points={items.map((_, i) => coordinate(i, scale, items.length)).join(" ")}/>)}
      {items.map((item,i) => <line key={item.label} className="analytics-radar-grid" x1="95" y1="95" x2={coordinate(i,1,items.length)[0]} y2={coordinate(i,1,items.length)[1]}/>)}
      <polygon className="analytics-radar-data" points={items.map((item,i) => coordinate(i,item.value / 100,items.length)).join(" ")}/>
      {items.map((item,i) => <circle key={item.label} className="analytics-radar-dot" cx={coordinate(i,item.value/100,items.length)[0]} cy={coordinate(i,item.value/100,items.length)[1]} r={active===i ? 5 : 3}/>)}
    </svg>
    <ul>{items.map((item,i) => <li key={item.label}><button type="button" aria-pressed={active===i} onClick={() => setActive(active===i ? undefined : i)}>{item.label}<strong>{fmt.format(item.value)}%</strong></button></li>)}</ul>
    {active !== undefined && <p role="status">{items[active]?.detail}</p>}
  </div>;
}
function coordinate(n:number, scale:number, count:number) {
  const angle = n / count * Math.PI * 2 - Math.PI/2;
  return [95 + 79 * scale * Math.cos(angle), 95 + 79 * scale * Math.sin(angle)];
}
