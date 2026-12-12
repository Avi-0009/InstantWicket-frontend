import type { PlayerStats } from "@/hooks/usePlayerQueries";
import { useChartTheme } from "@/hooks/useChartTheme";
import {
  Chart as ChartJS, ArcElement, Filler, Legend, LineElement, PointElement, RadialLinearScale, Tooltip,
} from "chart.js";
import { PolarArea, Radar } from "react-chartjs-2";

ChartJS.register(ArcElement, Filler, Legend, LineElement, PointElement, RadialLinearScale, Tooltip);

export default function PlayerAnalytics({ stats }: { stats: PlayerStats | null | undefined }) {
  const chart = useChartTheme();
  if (!stats?.career_matches) return null;

  const fours = (stats.career_fours ?? 0) * 4;
  const sixes = (stats.career_sixes ?? 0) * 6;
  const other = Math.max(0, (stats.career_runs ?? 0) - fours - sixes);
  const labels = ["Fours", "Sixes", "Wickets", "Catches", "Run-outs", "Stumpings"];
  const totals = [stats.career_fours, stats.career_sixes, stats.career_wickets, stats.career_catches, stats.career_runouts, stats.career_stumpings].map((count) => count ?? 0);
  const base = { responsive: true, maintainAspectRatio: false, animation: chart.animation };

  return (
    <section className="grid min-w-0 gap-4 md:grid-cols-2" aria-label="Player analytics">
      <div className="foundation-card min-w-0 p-4">
        <h3 className="mb-3 text-sm font-semibold">Career event totals</h3>
        <div className="h-56">
          <Radar
            role="img"
            aria-label={labels.map((label, index) => `${label}: ${totals[index]}`).join(". ")}
            data={{
              labels,
              datasets: [{ label: "Career totals", data: totals, borderColor: chart.series[0], backgroundColor: chart.series[0] + "28", borderWidth: 2 }],
            }}
            options={{
              ...base,
              scales: { r: { grid: { color: chart.grid }, angleLines: { color: chart.grid }, pointLabels: { color: chart.text }, ticks: { display: false } } },
              plugins: { legend: { display: false } },
            }}
          />
        </div>
      </div>
      <div className="foundation-card min-w-0 p-4">
        <h3 className="mb-3 text-sm font-semibold">Run composition</h3>
        <div className="h-56">
          <PolarArea
            role="img"
            aria-label={`Runs from fours: ${fours}. Runs from sixes: ${sixes}. Other runs: ${other}.`}
            data={{
              labels: ["Fours", "Sixes", "Other runs"],
              datasets: [{ data: [fours, sixes, other], backgroundColor: [chart.series[1], chart.series[4], chart.series[0]], borderColor: chart.surface }],
            }}
            options={{
              ...base,
              scales: { r: { grid: { color: chart.grid }, ticks: { display: false } } },
              plugins: { legend: { position: "bottom", labels: { color: chart.text } } },
            }}
          />
        </div>
      </div>
    </section>
  );
}
