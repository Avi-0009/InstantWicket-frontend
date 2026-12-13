import assert from "node:assert/strict";
import test from "node:test";
import { canScore, getChase, matchResult, matchTeams, statusLabel } from "../src/lib/matchday.ts";

const match = {
  status: "ongoing",
  score: 0, wickets: 0, legal_balls: 0, target: null, overs_limit: 4,
  toss_winner_team_id: "a", toss_decision: "bat",
  team_a_id: "a", team_a_name: "Harbour Lions", team_a_score: 0, team_a_wickets: 0, team_a_balls: 0,
  team_b_id: "b", team_b_name: "Westfield Strikers", team_b_score: 0, team_b_wickets: 0, team_b_balls: 0,
  winner_team_id: null, created_by: "creator", umpire_id: "umpire",
};

test("readiness is distinct from a recorded zero", () => {
  const ready = { ...match, score: null, wickets: null, legal_balls: null };
  assert.equal(statusLabel(ready), "Not started");
  assert.deepEqual(matchTeams(ready).map(({ hasInnings }) => hasInnings), [false, false]);
  assert.equal(statusLabel(match), "Live");
  assert.deepEqual(matchTeams(match).map(({ hasInnings }) => hasInnings), [true, false]);
});

test("live details identify the batting team and preserve an initial zero", () => {
  const live = { batting_team_id: "b", current_score: 0, wickets: 0, legal_balls: 0, target_runs: 43 };
  const [first, second] = matchTeams({ ...match, team_a_score: 42 }, live);
  assert.equal(first.runs, 42);
  assert.deepEqual([second.runs, second.wickets, second.balls, second.hasInnings], [0, 0, 0, true]);
});

test("chase math uses real target and legal balls", () => {
  const chase = getChase(match, { current_score: 18, legal_balls: 5, target_runs: 43 });
  assert.deepEqual(chase, { target: 43, needed: 25, remaining: 19, progress: 18 / 43 });
  assert.deepEqual(getChase({ ...match, score: 44, legal_balls: 24, target: 43 }), {
    target: 43, needed: 0, remaining: 0, progress: 1,
  });
  assert.equal(getChase({ ...match, score: 30, target: 43, status: "completed" }), null);
  assert.equal(getChase({ ...match, score: null, target: 43 }), null);
  assert.equal(getChase(match), null);
});

test("scoring is reserved for the creator or umpire of an ongoing match", () => {
  assert.equal(canScore(match, "creator"), true);
  assert.equal(canScore(match, "umpire"), true);
  assert.equal(canScore(match, "spectator"), false);
  assert.equal(canScore({ ...match, status: "completed" }, "creator"), false);
});

test("results follow the recorded winner or two scored innings", () => {
  assert.equal(matchResult({ ...match, status: "completed", winner_team_id: "b" }), "Westfield Strikers won");
  assert.equal(matchResult({ ...match, status: "completed", target: 1 }), "Match tied");
  assert.equal(matchResult({ ...match, status: "completed", score: null }), "Match complete");
});

test("final result distinguishes margins, ties and abandoned matches", () => {
  assert.equal(matchResult({...match, winner_team_id: match.team_a_id, result_type: "runs", result_margin: 3}), match.team_a_name + " won by 3 runs");
  assert.equal(matchResult({...match, winner_team_id: match.team_b_id, result_type: "wickets", result_margin: 1}), match.team_b_name + " won by 1 wicket");
  assert.equal(matchResult({...match, result_type: "tie"}), "Match tied");
  assert.equal(matchResult({...match, result_type: "no_result"}), "No result");
});
