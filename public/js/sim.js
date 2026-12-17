// Demo farm: a SIMULATION on real Liwa coordinates and real weather, so anyone
// can try Saqi without hardware. A simple three-layer sand model makes the
// stake readings: watering fills the top layer, water above field capacity
// drains down a layer, and what passes 90 cm is lost below the roots.
// For the first 7 days the farm waters by habit; from day 8 it follows Saqi.

import { adviseBlock, blockArea, CROPS, et0For } from "./engine.js";
import { emptyState } from "./store.js";
import { t } from "./i18n.js";

const DAY = 86400000;
const HALF_HOUR = 1800000;
// sand: water content as a share of volume
const SAT = 0.36;
const FC = 0.1;
const WP = 0.04;
const LAYER_MM = 350; // each sensor sees a 35 cm layer
const ROOT_SHARE = [0.5, 0.35, 0.15]; // where palm roots take water from
const DEFAULT_CAL = { dry: 2800, wet: 1250 };
// Water lands on part of the block only (palm basins, bubbler rings). The stake
// sits in that wet zone, so depths and uptake there are higher than the block average.
const WET_SHARE = { flood: 0.25, bubbler: 0.2, drip: 0.15, sprinkler: 1 };

export function demoState(lang, weather, now = Date.now()) {
	seed = 42;
	const s = emptyState();
	const start = startOfDay(now) - 14 * DAY;
	s.lang = lang;
	s.weather = weather;
	s.farm = {
		name: t(lang, "demo_farm"),
		lat: 23.135,
		lon: 53.78,
		wellValue: 4200,
		wellUnit: "us",
		adviceSince: start + 7 * DAY,
		demo: true,
		demoCreated: now,
	};
	s.blocks = [
		{ id: "bA", name: t(lang, "demo_block", { x: "A" }), crop: "date_palm", method: "flood", plants: 120, spacing: 8, flowLpm: 600, usualMin: 150, usualEvery: 1, every: 1, stakeId: "sq-demo-a", pumpId: "sq-demo-p", created: start },
		{ id: "bB", name: t(lang, "demo_block", { x: "B" }), crop: "date_palm", method: "bubbler", plants: 80, spacing: 8, flowLpm: 300, usualMin: 120, usualEvery: 1, every: 1, stakeId: "sq-demo-b", pumpId: null, created: start },
	];
	const cal = { m25: DEFAULT_CAL, m50: DEFAULT_CAL, m90: DEFAULT_CAL, ec: { cell: 1 } };
	s.devices = {
		"sq-demo-a": { id: "sq-demo-a", name: "Saqi-DEMO-A", kind: "stake", blockId: "bA", cal, lastSync: now, bat: 3980, demo: true },
		"sq-demo-b": { id: "sq-demo-b", name: "Saqi-DEMO-B", kind: "stake", blockId: "bB", cal, lastSync: now, bat: 4010, demo: true },
		"sq-demo-p": { id: "sq-demo-p", name: "Saqi-DEMO-P", kind: "pump", blockId: "bA", cal: {}, lastSync: now, bat: 3950, demo: true },
	};
	s.records = { "sq-demo-a": [], "sq-demo-b": [], "sq-demo-p": [] };

	for (const block of s.blocks) simulateBlock(s, block, start, now);
	return s;
}

function simulateBlock(s, block, start, now) {
	const area = blockArea(block);
	const kc = CROPS[block.crop].kc;
	const share = WET_SHARE[block.method] ?? 1;
	const theta = [0.09, 0.1, 0.07];
	let salt = [1.0, 1.0, 1.0]; // relative pore-water salinity
	let seq = 0;
	let pseq = 0;
	const stakeRecs = s.records[block.stakeId];
	// 21 days of spin-up by habit first, so the soil's salt is at its usual
	// level when the record starts
	for (let day = -21; start + day * DAY < now; day++) {
		const dayStart = start + day * DAY;
		const record = day >= 0;
		const waterAt = dayStart + 6 * 3600000 + rand(-900000, 900000);
		let minutes;
		let flush = false;
		if (dayStart < s.farm.adviceSince) {
			minutes = block.usualMin + Math.round(rand(-8, 8));
		} else {
			// follow Saqi: ask the engine what it would have said that morning
			const sub = { ...s, blocks: s.blocks, log: s.log, records: s.records };
			const adv = adviseBlock(block, sub, waterAt - 1);
			minutes = adv.action === "skip" ? 0 : adv.minutes;
			flush = adv.action === "flush";
		}
		let watered = false;
		const et = (et0For(s.weather, dayStart).mm * kc) / share;
		for (let t = dayStart; t < dayStart + DAY && t < now; t += HALF_HOUR) {
			if (!watered && t >= waterAt && minutes > 0) {
				watered = true;
				const depth = (minutes * block.flowLpm) / (area * share); // mm in the wet zone
				addWater(theta, salt, depth);
				if (record && block.pumpId) s.records[block.pumpId].push({ seq: pseq++, t: waterAt, minutes });
				if (record) s.log.push({ type: "done", blockId: block.id, t: waterAt + 60000, minutes, flush });
			}
			// evaporation and uptake, daytime only
			const h = new Date(t).getHours();
			if (h >= 7 && h < 19) {
				const take = et / 24; // mm in this half hour
				for (let i = 0; i < 3; i++) {
					const mm = take * ROOT_SHARE[i];
					const before = theta[i];
					theta[i] = Math.max(WP, theta[i] - mm / LAYER_MM);
					// salt stays behind when water is taken up
					if (theta[i] > 0) salt[i] *= before / theta[i];
				}
			}
			drainStep(theta, salt);
			if (record) stakeRecs.push(reading(seq++, t, theta, salt));
		}
	}
}

function addWater(theta, salt, mm) {
	// well water brings salt in; mixing dilutes or concentrates the top layer
	const room = (SAT - theta[0]) * LAYER_MM;
	const add = Math.min(mm, room);
	salt[0] = (salt[0] * theta[0] * LAYER_MM + 1.0 * add) / (theta[0] * LAYER_MM + add);
	theta[0] += add / LAYER_MM;
	let carry = mm - add;
	for (let i = 1; i < 3 && carry > 0; i++) {
		const r = (SAT - theta[i]) * LAYER_MM;
		const a = Math.min(carry, r);
		theta[i] += a / LAYER_MM;
		carry -= a;
	}
}

function drainStep(theta, salt) {
	// sand drains fast: half of the water above field capacity moves down each half hour
	for (let i = 0; i < 3; i++) {
		if (theta[i] <= FC) continue;
		const excess = (theta[i] - FC) * 0.5;
		theta[i] -= excess;
		if (i < 2) {
			// moving water carries salt down
			salt[i + 1] = (salt[i + 1] * theta[i + 1] + salt[i] * excess) / (theta[i + 1] + excess);
			theta[i + 1] = Math.min(SAT, theta[i + 1] + excess);
		}
	}
}

function reading(seq, t, theta, salt) {
	const raw = (th) => {
		const w = Math.min(1, th / SAT);
		return Math.round(DEFAULT_CAL.dry - w * (DEFAULT_CAL.dry - DEFAULT_CAL.wet) + rand(-15, 15));
	};
	// bulk soil EC (uS/cm) grows with both water content and pore salinity
	const ec = 1800 * (theta[1] / SAT) * salt[1] * 2 + rand(-20, 20);
	const rSoil = 1e6 / Math.max(ec, 1);
	const ecMv = Math.round((3300 * rSoil) / (1000 + rSoil));
	return { seq, t, m25: raw(theta[0]), m50: raw(theta[1]), m90: raw(theta[2]), ecMv, tempC: 23 + rand(-0.5, 0.5) };
}

// seeded noise, so every tester sees the same demo story
let seed = 42;
function rand(a, b) {
	seed = (seed * 1664525 + 1013904223) % 4294967296;
	return a + (seed / 4294967296) * (b - a);
}

function startOfDay(t) {
	const d = new Date(t);
	d.setHours(0, 0, 0, 0);
	return d.getTime();
}
