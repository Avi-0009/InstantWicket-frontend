import assert from "node:assert/strict";
import test from "node:test";
import { authReturnPath } from "../src/lib/authReturn.ts";
import { ratio, recorded, uniqueMatchHistory } from "../src/lib/playerRecords.ts";
import { confirmedDeliveryEvents, currentOverDeliveries, freeHitFromRecent, spectatorDeliveryEvents } from "../src/lib/sportEvents.ts";
import { matchTeams } from "../src/lib/matchday.ts";

test("authentication returns only to supported internal protected destinations", () => {
  assert.equal(authReturnPath("/profile"), "/profile");
  assert.equal(authReturnPath("/settings?edit=1"), "/settings?edit=1");
  for (const unsafe of [null, "//example.invalid", "/profile\\example.invalid", "/profiled", "/auth"]) assert.equal(authReturnPath(unsafe), "/");
});
test("statistics retain zero, skip undefined averages, and deduplicate history", () => {
  assert.equal(recorded(0), "0");
  assert.equal(recorded(null), "—");
  assert.equal(ratio(0, 2), "0.00");
  assert.equal(ratio(7, 0), "—");
  assert.equal(ratio(30, 6), "5.00");
  assert.deepEqual(uniqueMatchHistory([[{match_id:"1"}],[{match_id:"1"},{match_id:"2"}]]).map((m)=>m.match_id),["1","2"]);
});
test("recorded zero and missing innings remain different", () => {
  const rows = matchTeams({ team_a_id:"a", team_b_id:"b", team_a_name:"A", team_b_name:"B", toss_winner_team_id:null, toss_decision:null, team_a_score:0, team_a_wickets:0, team_a_balls:0, team_b_score:null, team_b_wickets:null, team_b_balls:null });
  assert.equal(rows[0].hasInnings,true);
  assert.equal(rows[1].hasInnings,false);
});
test("scorer celebrations use bat runs and recorded free-hit transitions", () => {
  assert.deepEqual(confirmedDeliveryEvents(0,false,"wide",false),[]);
  assert.deepEqual(confirmedDeliveryEvents(4,false,"no_ball",false),["4","FREE_HIT"]);
  assert.deepEqual(confirmedDeliveryEvents(0,true,"no_ball",true),["WICKET"]);
  assert.deepEqual(confirmedDeliveryEvents(6,false,undefined,false),["6"]);
  assert.equal(freeHitFromRecent(["NB","WD","3WD"]),true);
  assert.equal(freeHitFromRecent(["NB","WD","4"]),false);
});
test("watching ignores history, extras, gaps and repeated snapshots", () => {
  const a={innings_id:"one",legal_balls:1,current_score:4,wickets:0,recent_balls:["4"]};
  const b={...a,legal_balls:2,current_score:8,recent_balls:["4","4"]};
  const wide={...a,current_score:8,recent_balls:["4","4WD"]};
  const missed={...b,legal_balls:4};
  assert.deepEqual(spectatorDeliveryEvents(null,a),[]);
  assert.deepEqual(spectatorDeliveryEvents(a,b),["4"]);
  assert.deepEqual(spectatorDeliveryEvents(b,b),[]);
  assert.deepEqual(spectatorDeliveryEvents(a,wide),[]);
  assert.deepEqual(spectatorDeliveryEvents(a,missed),[]);
  assert.deepEqual(spectatorDeliveryEvents(a,{...a,innings_id:"two"}),[]);
});
test("the current over keeps illegal balls without counting legal slots", () => {
  assert.deepEqual(currentOverDeliveries(["0","4","WD","NB","0","WD"],7),["WD","NB","0","WD"]);
  assert.deepEqual(currentOverDeliveries(["0","4","WD"],6),["WD"]);
  assert.deepEqual(currentOverDeliveries(["0","WD","0","NB","0","WD","0","WD","0","WD"],5),["0","WD","0","NB","0","WD","0","WD","0","WD"]);
});
