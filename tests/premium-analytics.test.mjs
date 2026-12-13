import test from "node:test";
import assert from "node:assert/strict";
import { segmentStops } from "../src/lib/analyticsMath.ts";

test("donut segments do not overlap and preserve a recorded zero", () => {
  assert.deepEqual(segmentStops([10,0,5,5]), [{start:0,size:50},{start:50,size:0},{start:50,size:25},{start:75,size:25}]);
  assert.deepEqual(segmentStops([0,0]), [{start:0,size:0},{start:0,size:0}]);
});
