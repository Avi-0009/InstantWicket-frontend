import assert from "node:assert/strict";
import test from "node:test";
import { spectatorDeliveryEvents } from "../src/lib/sportEvents.ts";
import { boundarySplit, hasBowled, rate } from "../src/lib/cricketFigures.ts";

const board = (id, sequence, previous, boundary, extraType = null, freeHit = false) => ({
  innings_id: "innings", legal_balls: 0, current_score: 0, wickets: 0,
  latest_delivery_id: id, latest_delivery_seq: sequence, previous_delivery_id: previous,
  latest_boundary: boundary, latest_extra_type: extraType, next_free_hit: freeHit,
});
test("delivery IDs distinguish identical boundaries, duplicate polls, undo and poll gaps", () => {
  const start = board(null, null, null, null);
  const four1 = board("a", 5, null, 4);
  const four2 = board("b", 9, "a", 4);
  assert.deepEqual(spectatorDeliveryEvents(null, four1), []);
  assert.deepEqual(spectatorDeliveryEvents(start, four1), ["4"]);
  assert.deepEqual(spectatorDeliveryEvents(four1, four2), ["4"]);
  assert.deepEqual(spectatorDeliveryEvents(four2, four2), []);
  assert.deepEqual(spectatorDeliveryEvents(four2, four1), []);
  assert.deepEqual(spectatorDeliveryEvents(start, four2), []);
  assert.deepEqual(spectatorDeliveryEvents(four2, board("c", 10, "b", 0)), []);
});
test("authoritative free-hit and dismissal events ignore repeated no-balls", () => {
  const zero = board("a", 1, null, 0);
  const first = board("b", 2, "a", 0, "no_ball", true);
  const next = board("c", 3, "b", 6, "no_ball", true);
  assert.deepEqual(spectatorDeliveryEvents(zero, first), ["FREE_HIT"]);
  assert.deepEqual(spectatorDeliveryEvents(first, next), ["6"]);
  assert.deepEqual(spectatorDeliveryEvents(next, {...board("d", 4, "c", 0), latest_wicket: true}), ["WICKET"]);
});
test("undefined cricket rates and inconsistent boundary counters stay unavailable", () => {
  assert.equal(rate(0, 4), 0);
  assert.equal(rate(15, 0), null);
  assert.equal(rate(5, 3, 6), 10);
  assert.deepEqual(boundarySplit(24, 2, 2), [8, 12, 4]);
  assert.equal(boundarySplit(19, 2, 2), null);
  assert.equal(boundarySplit(24, NaN, 2), null);
  assert.equal(hasBowled({balls_bowled:0,runs_conceded:3,wickets_taken:0}),true);
  assert.equal(hasBowled({balls_bowled:0,runs_conceded:0,wickets_taken:0}),false);
});
