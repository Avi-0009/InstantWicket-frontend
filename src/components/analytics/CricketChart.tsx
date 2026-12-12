import { useEffect, useId, useRef, useState } from "react";
import type { PointerEvent, KeyboardEvent } from "react";
import "../../styles/analytics.css";

export interface ChartPoint {
  x: number;
  y: number;
  label: string;
  detail?: string;
  wicket?: boolean;
  highlight?: boolean;
}

export interface ChartSeries {
  name: string;
  points: ChartPoint[];
  tone?: "yellow" | "ink" | "grey";
  dashed?: boolean;
}

const number = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const tickStep = (max: number) => {
  const magnitude = 10 ** Math.floor(Math.log10(Math.max(max, 1) / 4));
  const units = max / (4 * magnitude);
  return (units <= 1 ? 1 : units <= 2 ? 2 : units <= 2.5 ? 2.5 : units <= 5 ? 5 : 10) * magnitude;
};

export function CricketChart({ title, yLabel, xLabel, series, kind = "line", formatX = number.format, xMax, integerY = true }: {
  title: string;
  yLabel: string;
  xLabel: string;
  series: ChartSeries[];
  kind?: "line" | "bar";
  formatX?: (value: number) => string;
  xMax?: number;
  integerY?: boolean;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(500);
  const [selected, setSelected] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [tableLimit, setTableLimit] = useState(36);
  const id = useId();
  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(230, Math.floor(entry.contentRect.width))));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);
  const values = series.flatMap((group, index) => group.points.map((point) => ({ point, group, index })))
    .filter(({point}) => Number.isFinite(point.x) && Number.isFinite(point.y))
    .sort((a, b) => a.point.x - b.point.x || a.index - b.index);
  if (!values.length) return <div className="cricket-chart-empty"><strong>No recorded data for this chart</strong><span>{title} will appear when figures are available.</span></div>;
  const left = 40, top = 24, bottom = 181, right = width - 16;
  const xEnd = Math.max(xMax ?? 0, 1, ...values.map(({point}) => point.x));
  const step = Math.max(integerY ? 1 : .25, tickStep(Math.max(...values.map(({point}) => point.y))));
  const yEnd = Math.max(step, Math.ceil(Math.max(...values.map(({point}) => point.y)) / step) * step);
  const x = (value: number) => left + value / (xEnd + (kind === "bar" ? 0.55 : 0)) * (right - left);
  const y = (value: number) => bottom - (value / yEnd) * (bottom - top);
  const active = selected === null ? undefined : values[Math.min(selected, values.length - 1)];
  const bars = Math.max(3, Math.min(36, (right - left) * .68 / Math.max(xEnd, 1)));
  const horizontal = Math.max(1, Math.ceil(xEnd / (width < 430 ? 4 : 7)));
  const xTicks = Array.from({ length: Math.floor(xEnd / horizontal) + 1 }, (_, i) => i * horizontal);
  const yTicks = Array.from({ length: Math.round(yEnd / step) + 1 }, (_, i) => i * step);
  function choose(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - rect.left, py = event.clientY - rect.top;
    let closest = 0, best = Infinity;
    values.forEach(({point}, index) => {
      const distance = Math.abs(px - x(point.x)) * 3 + Math.abs(py - y(point.y));
      if (distance <= best) { closest = index; best = distance; }
    });
    setSelected(closest);
  }
  function handleKeys(event: KeyboardEvent<HTMLDivElement>) {
    const key = event.key;
    if (key === "Escape") { setSelected(null); return; }
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(key)) return;
    event.preventDefault();
    setSelected((current) => key === "Home" ? 0 : key === "End" ? values.length - 1 :
      Math.max(0, Math.min(values.length - 1, (current ?? (key === "ArrowRight" ? -1 : values.length)) + (key === "ArrowRight" ? 1 : -1))));
  }
  return <figure className="cricket-chart" aria-label={title}>
    <div className="cricket-chart-legend">
      {series.map((group, index) => <span key={group.name}><i data-tone={group.tone ?? (index ? "grey" : "ink")} data-dashed={group.dashed}/>{group.name}</span>)}
      {values.some(({point}) => point.wicket) && <span><i data-tone="wicket"/>Wicket</span>}
    </div>
    <div className="cricket-chart-focus" ref={box} tabIndex={0} role="group" aria-label={title + " plot"} aria-describedby={id} onKeyDown={handleKeys}>
      <svg aria-hidden="true" className="cricket-chart-svg" viewBox={"0 0 " + width + " 222"}
        onPointerMove={(event) => { if (event.pointerType === "mouse") choose(event); }}
        onPointerDown={choose}>
        <text x={left} y={12} className="cricket-chart-unit">{yLabel}</text>
        {yTicks.map((tick) => <g key={tick}><line x1={left} x2={right} y1={y(tick)} y2={y(tick)} className="cricket-chart-grid"/><text x={left - 6} y={y(tick) + 4} textAnchor="end">{number.format(tick)}</text></g>)}
        {xTicks.map((tick) => <text key={tick} x={x(tick)} y={bottom + 18} textAnchor="middle">{formatX(tick)}</text>)}
        <text x={right} y={219} textAnchor="end" className="cricket-chart-unit">{xLabel}</text>
        {series.map((group, index) => <g key={group.name} data-tone={group.tone ?? (index ? "grey" : "ink")}>
          {kind === "line" && <polyline className="cricket-chart-line" data-dashed={group.dashed}
            points={group.points.map((p) => x(p.x) + "," + y(p.y)).join(" ")}/>}
          {group.points.map((p, idx) => kind === "bar" ?
            <g key={idx} data-highlight={p.highlight}><rect className="cricket-chart-bar" x={x(p.x) - bars / 2} y={p.y ? y(p.y) : bottom - 2} width={bars} height={Math.max(2, bottom - y(p.y))} rx={2}/>{p.wicket && <circle className="cricket-chart-wicket" cx={x(p.x)} cy={Math.max(4, y(p.y) - 7)} r={3.5}/>}</g> :
            (p.wicket || group.points.length <= 18) && <circle key={idx} className={p.wicket ? "cricket-chart-wicket" : "cricket-chart-dot"} cx={x(p.x)} cy={y(p.y)} r={p.wicket ? 4.3 : 2.7}/>)}
        </g>)}
        {active && <g><line className="cricket-chart-crosshair" x1={x(active.point.x)} x2={x(active.point.x)} y1={top} y2={bottom}/><circle className="cricket-chart-active" cx={x(active.point.x)} cy={y(active.point.y)} r={5}/></g>}
      </svg>
      <div className="cricket-chart-readout" id={id} aria-live="polite">
        {active ? <><strong>{active.point.label}</strong><span>{active.group.name} · {number.format(active.point.y)}{active.point.detail ? " · " + active.point.detail : ""}</span></> :
          <span>Tap the plot or use ← and → to inspect a point.</span>}
      </div>
    </div>
    <button className="product-link cricket-chart-table-toggle" type="button" aria-expanded={expanded} aria-controls={id + "-data"} onClick={() => setExpanded(!expanded)}>{expanded ? "Hide chart data" : "Show chart data"}</button>
    <div id={id + "-data"} hidden={!expanded}>{expanded && <><div className="sports-table-wrap"><table className="sports-table"><thead><tr><th scope="col">Record</th><th scope="col">Series</th><th scope="col">{yLabel}</th><th scope="col">Details</th></tr></thead><tbody>{values.slice(0, tableLimit).map(({point, group}, n) => <tr key={n}><th scope="row">{point.label}</th><td>{group.name}</td><td>{number.format(point.y)}</td><td>{point.detail ?? "—"}</td></tr>)}</tbody></table></div>
    {values.length > tableLimit && <button type="button" className="product-button" onClick={() => setTableLimit(tableLimit + 70)}>More chart data</button>}</>}</div>
  </figure>;
}

export function CricketBreakdown({ segments, unit = "runs", maxValue }: { segments: { label: string; value: number }[]; unit?: string; maxValue?: number }) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);
  if (!segments.length) return <div className="cricket-chart-empty">No classified figures recorded.</div>;
  return <div className="cricket-breakdown">
    <div className="cricket-breakdown-track" aria-hidden="true">
      {segments.filter((segment) => segment.value > 0).map((segment) => <i key={segments.indexOf(segment)} data-band={segments.indexOf(segment) % 7} style={{ flexGrow: segment.value }}/>)}
      {maxValue !== undefined && maxValue > total && <span style={{ flexGrow: maxValue - total }}/> }
    </div>
    <dl>{segments.map((segment, index) => <div key={index}><dt><i aria-hidden="true" data-band={index % 7}/>{segment.label}</dt><dd>{number.format(segment.value)} <small>{unit}{total > 0 ? " · " + Math.round(segment.value / total * 100) + "%" : ""}</small></dd></div>)}</dl>
  </div>;
}
