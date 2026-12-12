import type { Match, ScorecardEntry } from "@/types/api";
import { useChartTheme } from "@/hooks/useChartTheme";
import {
  Chart as ChartJS, ArcElement, BarElement, CategoryScale, Filler,
  Legend, LinearScale, LineElement, PointElement, RadialLinearScale, Tooltip,
} from "chart.js";
import { Bar, PolarArea, Radar } from "react-chartjs-2";

ChartJS.register(ArcElement, BarElement, CategoryScale, Filler, Legend, LinearScale, LineElement, PointElement, RadialLinearScale, Tooltip);

interface Props {
  matchData: Match;
  scorecard: ScorecardEntry[];
}

export default function MatchAnalytics({ matchData, scorecard }: Props) {
  const chart = useChartTheme();
  const teams = [
    { id: matchData.team_a_id, name: matchData.team_a_name, runs: matchData.team_a_score ?? 0, balls: matchData.team_a_balls ?? 0, wickets: matchData.team_a_wickets ?? 0 },
    { id: matchData.team_b_id, name: matchData.team_b_name, runs: matchData.team_b_score ?? 0, balls: matchData.team_b_balls ?? 0, wickets: matchData.team_b_wickets ?? 0 },
  ].map((team) => {
    const boundaries = scorecard.filter((entry) => entry.team_id === team.id).reduce(
      (totals, entry) => ({ fours: totals.fours + (entry.fours ?? 0), sixes: totals.sixes + (entry.sixes ?? 0) }),
      { fours: 0, sixes: 0 },
    );
    return { ...team, ...boundaries };
  });
  const captions = teams.map(({ name, runs }) => `${name}: ${runs} runs`).join(". ");
  const fours = teams.reduce((sum, team) => sum + team.fours * 4, 0);
  const sixes = teams.reduce((sum, team) => sum + team.sixes * 6, 0);
  const other = Math.max(0, teams.reduce((sum, team) => sum + team.runs, 0) - fours - sixes);
  const legend = { position: "bottom" as const, labels: { color: chart.text } };
  const base = { responsive: true, maintainAspectRatio: false, animation: chart.animation };

  return (
    <section className="mt-8 space-y-4" aria-label="Match analytics">
      <h3 className="font-display text-xl font-bold">Match analytics</h3>
      <div className="foundation-card p-4">
        <h4 className="mb-3 text-sm font-semibold">Recorded innings totals</h4>
        <div className="h-46">
          <Bar
            aria-label={captions}
            role="img"
            data={{
              labels: teams.map(({ name }) => name),
              datasets: [{ label: "Runs", data: teams.map(({ runs }) => runs), backgroundColor: chart.series.slice(0, 2), borderRadius: 5 }],
            }}
            options={{
              ...base,
              indexAxis: "y",
              plugins: { legend: { display: false } },
              scales: {
                x: { beginAtZero: true, grid: { color: chart.grid }, ticks: { color: chart.text, precision: 0 } },
                y: { grid: { display: false }, ticks: { color: chart.text } },
              },
            }}
          />
        </div>
      </div>
      <div className="grid min-w-0 gap-4 md:grid-cols-2">
        <div className="foundation-card min-w-0 p-4">
          <h4 className="mb-3 text-sm font-semibold">Team comparison</h4>
          <div className="h-56">
            <Radar
              role="img"
              aria-label={teams.map((team) => `${team.name}, ${team.runs} runs, ${team.balls} balls, ${team.fours} fours, ${team.sixes} sixes, ${team.wickets} wickets lost`).join(". ")}
              data={{
                labels: ["Runs", "Legal balls", "Fours", "Sixes", "Wickets lost"],
                datasets: teams.map((team, i) => ({
                  label: team.name,
                  data: [team.runs, team.balls, team.fours, team.sixes, team.wickets],
                  borderColor: chart.series[i],
                  backgroundColor: chart.series[i] + "28",
                  borderWidth: 2,
                })),
              }}
              options={{
                ...base,
                scales: { r: { grid: { color: chart.grid }, angleLines: { color: chart.grid }, pointLabels: { color: chart.text }, ticks: { display: false } } },
                plugins: { legend },
              }}
            />
          </div>
        </div>
        <div className="foundation-card min-w-0 p-4">
          <h4 className="mb-3 text-sm font-semibold">Run composition</h4>
          <div className="h-56">
            <PolarArea
              role="img"
              aria-label={`Runs from fours: ${fours}. Runs from sixes: ${sixes}. Other runs: ${other}.`}
              data={{
                labels: ["Fours", "Sixes", "Other runs"],
                datasets: [{ data: [fours, sixes, other], backgroundColor: [chart.series[1], chart.series[4], chart.series[0]], borderColor: chart.surface }],
              }}
              options={{ ...base, scales: { r: { grid: { color: chart.grid }, ticks: { display: false } } }, plugins: { legend } }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
