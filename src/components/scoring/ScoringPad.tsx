import { useState } from "react";
import { RotateCcw, UserMinus } from "lucide-react";

export type BallModifier = "WD" | "NB" | "BYE" | "LB" | "NB_BYE" | "NB_LB";
const extras = [["WD", "Wide"], ["NB", "No ball"], ["BYE", "Bye"], ["LB", "Leg bye"]] as const;

export default function ScoringPad({ canUndo, needsAssignments, onScore, modifier, setModifier, isFreeHit, onUndo, isCooldown }: {
  canUndo: boolean;
  needsAssignments: boolean;
  onScore: (runs: number, isWicket?: boolean, boundary?: boolean) => void;
  modifier: BallModifier | null;
  setModifier: (value: BallModifier | null) => void;
  isFreeHit: boolean;
  onUndo: () => void;
  isCooldown: boolean;
}) {
  const [more, setMore] = useState(false);
  const noBallByes = modifier === "NB_BYE" || modifier === "NB_LB";
  const choices = modifier === "WD" ? [0, 1, 2, 3, 4] : modifier === "BYE" || modifier === "LB" || noBallByes ? [1, 2, 3, 4] : [0, 1, 2, 3, 4, 6];
  return <fieldset className="score-pad" disabled={isCooldown} aria-label="Record a delivery">
    <div className="score-pad-top"><strong>Record delivery</strong>{isFreeHit && <span className="score-free">Free hit</span>}<small role="status">{isCooldown ? "Synchronizing…" : modifier ? (modifier === "NB_BYE" ? "No ball + byes" : modifier === "NB_LB" ? "No ball + leg byes" : extras.find(([value]) => value === modifier)?.[1]) + " selected" : "Runs off the bat"}</small></div>
    <div className="score-runs">{choices.map((runs) => <button type="button" key={runs} data-boundary={(modifier === null || modifier === "NB") && (runs === 4 || runs === 6)} disabled={needsAssignments} onClick={() => onScore(runs, false, (modifier === null || modifier === "NB") && (runs === 4 || runs === 6))} aria-label={runs ? runs + " runs" : modifier ? "Penalty only" : "Dot ball"}>{runs}</button>)}</div>
    <div className="score-extras">{extras.map(([value, title]) => <button type="button" key={value} aria-pressed={modifier === value || (value === "NB" && noBallByes)} onClick={() => setModifier(modifier === value ? null : value)}>{title}</button>)}</div>
    {(modifier === "NB" || noBallByes) && <div className="score-extras" aria-label="No-ball run type">
      <button type="button" aria-pressed={modifier === "NB"} onClick={() => setModifier("NB")}>Off bat</button><button type="button" aria-pressed={modifier === "NB_BYE"} onClick={() => setModifier("NB_BYE")}>With byes</button><button type="button" aria-pressed={modifier === "NB_LB"} onClick={() => setModifier("NB_LB")}>With leg byes</button>
    </div>}
    <div className="score-pad-actions"><button type="button" disabled={needsAssignments} onClick={() => onScore(0, true)}><UserMinus size={16}/> Wicket</button><button type="button" disabled={!canUndo} onClick={onUndo}><RotateCcw size={16}/> Undo ball</button><button type="button" aria-expanded={more} onClick={() => setMore(!more)}>Other runs</button></div>
    {more && <div className="score-extras">{(modifier === "WD" || modifier === "BYE" || modifier === "LB" || noBallByes ? [5, 6, 7, 8] : [4, 5, 6]).map((runs) => <button key={runs} type="button" disabled={needsAssignments} onClick={() => { setMore(false); onScore(runs); }}>{modifier === null || modifier === "NB" ? "All-run " + runs : runs + " runs"}</button>)}</div>}
  </fieldset>;
}
