// Engine checks, run offline (no forecast: typical monthly weather).
import assert from "node:assert/strict";
import { adviseBlock, analyseWaterings, leachingFraction, wetness, soilEc, learnK, report } from "../public/js/engine.js";
import { demoState } from "../public/js/sim.js";

// wetness from calibration
assert.equal(wetness(2800, { dry: 2800, wet: 1250 }), 0);
assert.equal(wetness(1250, { dry: 2800, wet: 1250 }), 100);

// salinity: dry soil reads near zero, wetter / saltier soil reads higher
assert.equal(soilEc(3300, 25), 0);
assert.ok(soilEc(1000, 25) > soilEc(2000, 25));

// leaching need (FAO-29): brackish well water, date palm
assert.ok(Math.abs(leachingFraction(4.2, "date_palm") - 4.2 / (20 - 4.2)) < 1e-9);
assert.equal(leachingFraction(null, "date_palm"), 0);

// deep drainage detection
const H = 3600000;
const series = [
	{ t: 0, w50: 30, w90: 20 },
	{ t: 3 * H, w50: 40, w90: 30 },
];
const [ev] = analyseWaterings([{ start: 1, minutes: 60 }], series);
assert.equal(ev.drained, true);

// learning: two drained waterings cut by 15% each
assert.ok(Math.abs(learnK([{ start: 1, drained: true }, { start: 2, drained: true }], 0) - 0.85 * 0.85) < 1e-9);
// flushes are not counted as waste
assert.equal(learnK([{ start: 1, drained: true, flush: true }], 0), 1);

// the demo farm: habit drains, Saqi saves water on the flood block
const s = demoState("en", null);
const blockA = s.blocks[0];
const since = s.farm.adviceSince;
const before = report(blockA, s, since - 7 * 86400000, since - 1);
const after = report(blockA, s, since);
assert.ok(before.drained >= 5, `habit should drain most waterings, got ${before.drained}`);
assert.ok(after.savedLitres > 0, "Saqi should use less than the habit");
const advice = adviseBlock(blockA, s);
assert.ok(["water", "skip", "flush"].includes(advice.action));
assert.ok(advice.minutes == null || advice.minutes < blockA.usualMin * 1.6);

console.log("engine tests passed");
