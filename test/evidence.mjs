// Reproducible demo-farm evidence: the simulated Liwa farm, run on the real
// Open-Meteo weather saved on 17 Dec 2026 (test/liwa-weather-2026-12-17.json).
// Prints the before/after table used in the README and the deck.
import fs from "node:fs";
import { demoState } from "../public/js/sim.js";
import { report } from "../public/js/engine.js";

const w = JSON.parse(fs.readFileSync(new URL("./liwa-weather-2026-12-17.json", import.meta.url)));
const now = new Date("2026-12-17T20:00:00+04:00").getTime();
const s = demoState("en", { daily: w.daily }, now);
const since = s.farm.adviceSince;
const DAY = 86400000;
console.log("Block | before Saqi: drained | with Saqi: drained | water vs habit");
for (const b of s.blocks) {
	const before = report(b, s, since - 7 * DAY, since - 1);
	const after = report(b, s, since, now);
	const pct = Math.round((after.savedLitres / after.usualLitres) * 100);
	console.log(`${b.name} (${b.method}) | ${before.drained} of ${before.waterings} | ${after.drained} of ${after.waterings} | ${pct}% less (${Math.round(after.savedLitres / 1000)} m3)`);
}
