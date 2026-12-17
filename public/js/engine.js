// Saqi water engine: turns weather, crop, soil sensors and pump logs into
// today's watering advice for each block. Runs fully on the phone.
//
// Method: FAO-56 crop water use (ETc = ET0 x Kc), divided by how efficient the
// irrigation method is, then corrected by what the soil stakes show:
//  - water reaching the 90 cm sensor after a watering means it went past the
//    roots, so the next amounts are cut;
//  - the 50 cm layer drying out before the next watering means too little, so
//    amounts go up;
//  - salt is flushed on purpose, now and then, when the leaching need adds up
//    or the root-zone salinity rises, instead of over-watering every day.

export const CROPS = {
	// kc: FAO-56 mid-season crop coefficient. ece: soil salinity (dS/m) above
	// which yield starts to fall (FAO-29, Ayers and Westcot).
	date_palm: { kc: 0.95, ece: 4.0, perPlant: true, spacing: 8 },
	fodder: { kc: 0.9, ece: 7.0 },
	lawn: { kc: 0.85, ece: 6.0 },
	trees: { kc: 0.6, ece: 2.0, perPlant: true, spacing: 5 },
	vegetables: { kc: 1.0, ece: 2.0 },
};

export const METHODS = {
	// Share of the water that reaches the roots.
	flood: 0.6,
	bubbler: 0.75,
	sprinkler: 0.75,
	drip: 0.9,
};

// Typical daily ET0 for Abu Dhabi emirate by month (mm/day), used only when the
// phone has never had a signal to fetch the forecast.
const ET0_MONTHLY = [3.0, 3.8, 5.0, 6.5, 8.0, 8.8, 8.6, 8.2, 7.0, 5.5, 4.0, 3.0];

const DAY = 86400000;
const HOUR = 3600000;

export const RULES = {
	// Wetness is 0 in dry sand and 100 in sand soaked with water (calibrated at
	// install). Sand at field capacity reads about 25-30.
	stillWet50: 55, // % wetness at 50 cm: water still draining, skip
	dry50: 15, // % wetness at 50 cm before a watering: near wilting, water more
	deepRise: 4, // % rise at 90 cm within 12 h of a watering: drained past roots
	cutFactor: 0.85,
	raiseFactor: 1.1,
	kMin: 0.5,
	kMax: 1.4,
	flushDebtMm: 10, // flush salt once this much leaching water is owed (mm)
	salinityRise: 0.25, // or once root-zone salinity is 25% above its baseline
	flushMinDays: 7, // never flush more often than this
};

export function blockArea(block) {
	const crop = CROPS[block.crop] ?? CROPS.date_palm;
	if (crop.perPlant && block.plants) {
		const s = block.spacing || crop.spacing;
		return block.plants * s * s;
	}
	return block.areaM2 || 0;
}

export function dayKey(t) {
	const d = new Date(t);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** ET0 (mm) for a day from the cached forecast, else the monthly typical value. */
export function et0For(weather, t) {
	const k = dayKey(t);
	const i = weather?.daily?.time?.indexOf(k) ?? -1;
	if (i >= 0 && weather.daily.et0_fao_evapotranspiration[i] != null) {
		return { mm: weather.daily.et0_fao_evapotranspiration[i], rain: weather.daily.precipitation_sum?.[i] ?? 0, tmax: weather.daily.temperature_2m_max?.[i], source: "forecast" };
	}
	return { mm: ET0_MONTHLY[new Date(t).getMonth()], rain: 0, tmax: null, source: "typical" };
}

// ---------- sensor readings ----------

/** Wetness 0-100 from a capacitive sensor's raw value and its two-point calibration. */
export function wetness(raw, cal) {
	const dry = cal?.dry ?? 2800;
	const wet = cal?.wet ?? 1250;
	if (raw == null || dry === wet) return null;
	return Math.max(0, Math.min(100, ((dry - raw) / (dry - wet)) * 100));
}

/** Soil conductivity (uS/cm at 25 C) from the bolt probe's divider voltage. */
export function soilEc(mv, tempC, cal) {
	if (mv == null || mv <= 0) return null;
	const vcc = 3300;
	const rRef = 1000;
	if (mv >= vcc - 5) return 0;
	const rSoil = (rRef * mv) / (vcc - mv); // ohms between the bolts
	const g = 1e6 / rSoil; // microsiemens
	const ec = g * (cal?.cell ?? 1);
	const t = tempC ?? 25;
	return ec / (1 + 0.02 * (t - 25));
}

/** Convert a stake record into wetness by depth, salinity and temperature. */
export function readStake(rec, device) {
	const cal = device?.cal ?? {};
	return {
		t: rec.t,
		w25: wetness(rec.m25, cal.m25),
		w50: wetness(rec.m50, cal.m50),
		w90: wetness(rec.m90, cal.m90),
		ec: soilEc(rec.ecMv, rec.tempC, cal.ec),
		tempC: rec.tempC,
	};
}

function valueAt(series, key, t) {
	// last reading at or before t
	let best = null;
	for (const r of series) {
		if (r.t <= t && r[key] != null) best = r;
		if (r.t > t) break;
	}
	return best?.[key] ?? null;
}

function maxBetween(series, key, a, b) {
	let m = null;
	for (const r of series) {
		if (r.t < a) continue;
		if (r.t > b) break;
		if (r[key] != null && (m == null || r[key] > m)) m = r[key];
	}
	return m;
}

function median(xs) {
	const s = xs.filter((x) => x != null).sort((a, b) => a - b);
	if (!s.length) return null;
	return s[Math.floor(s.length / 2)];
}

/**
 * Look at each watering of a block and what the stake saw.
 * Returns events with: drained (water reached 90 cm), dryBefore (50 cm was
 * too dry before it), flush (a planned salt flush, not counted as waste).
 */
export function analyseWaterings(waterings, series) {
	return waterings.map((w) => {
		const before50 = valueAt(series, "w50", w.start);
		const before90 = valueAt(series, "w90", w.start);
		const peak90 = maxBetween(series, "w90", w.start, w.start + 12 * HOUR);
		const drained = before90 != null && peak90 != null && peak90 - before90 >= RULES.deepRise;
		const dryBefore = before50 != null && before50 < RULES.dry50;
		return { ...w, before50, before90, peak90, drained, dryBefore };
	});
}

/** Waterings of a block, from its pump tag runs or the worker's "done" taps. */
export function wateringsFor(block, state) {
	const out = [];
	const pump = block.pumpId && state.devices[block.pumpId];
	if (pump) {
		for (const r of state.records[block.pumpId] ?? []) out.push({ start: r.t, minutes: r.minutes, source: "pump" });
	}
	for (const d of state.log.filter((l) => l.blockId === block.id && l.type === "done")) {
		// a "done" within an hour of a measured pump run is the same watering
		if (out.some((o) => Math.abs(o.start - d.t) < 3 * HOUR && o.source === "pump")) {
			const o = out.find((o) => Math.abs(o.start - d.t) < 3 * HOUR);
			o.flush = o.flush || d.flush;
			continue;
		}
		out.push({ start: d.t, minutes: d.minutes, flush: d.flush, source: "done" });
	}
	return out.sort((a, b) => a.start - b.start);
}

export function stakeSeries(block, state) {
	const dev = block.stakeId && state.devices[block.stakeId];
	if (!dev) return [];
	return (state.records[block.stakeId] ?? []).map((r) => readStake(r, dev)).sort((a, b) => a.t - b.t);
}

/**
 * Learned correction k for a block: starts at 1, cut each time water drained
 * past the roots, raised each time the soil was too dry before watering.
 * Only waterings since Saqi's advice started count.
 */
export function learnK(events, since) {
	let k = 1;
	for (const e of events) {
		if (e.start < since || e.flush) continue;
		if (e.drained) k *= RULES.cutFactor;
		else if (e.dryBefore) k *= RULES.raiseFactor;
		k = Math.max(RULES.kMin, Math.min(RULES.kMax, k));
	}
	return k;
}

/** Leaching requirement (share of applied water) from well-water salinity. */
export function leachingFraction(wellEcDsM, crop) {
	if (!wellEcDsM) return 0;
	const ece = (CROPS[crop] ?? CROPS.date_palm).ece;
	const lr = wellEcDsM / (5 * ece - wellEcDsM);
	return Math.max(0, Math.min(0.5, lr));
}

/** Well water EC in dS/m from what the pen shows. */
export function wellEcDsM(farm) {
	if (!farm.wellValue) return null;
	if (farm.wellUnit === "ppm") return farm.wellValue / 640;
	return farm.wellValue / 1000; // uS/cm
}

/**
 * Today's advice for one block.
 * Returns { action: "water"|"skip"|"flush", minutes, litres, mm, reasons[], ... }
 */
export function adviseBlock(block, state, now = Date.now()) {
	const farm = state.farm;
	const crop = CROPS[block.crop] ?? CROPS.date_palm;
	const eff = METHODS[block.method] ?? METHODS.flood;
	const area = blockArea(block);
	const every = Math.max(1, block.every || 1);
	const series = stakeSeries(block, state);
	const waterings = wateringsFor(block, state);
	const events = analyseWaterings(waterings, series);
	const since = block.adviceSince ?? farm.adviceSince ?? 0;
	const k = series.length ? learnK(events, since) : 1;
	const reasons = [];

	// water needed until the next watering: sum of ETc for the next `every` days
	let etcMm = 0;
	let rainMm = 0;
	for (let d = 0; d < every; d++) {
		const w = et0For(state.weather, now + d * DAY);
		etcMm += w.mm * crop.kc;
		rainMm += w.rain || 0;
	}
	const today = et0For(state.weather, now);
	const effRain = rainMm * 0.8;
	let netMm = Math.max(0, etcMm - effRain);
	if (effRain >= 2) reasons.push({ key: "r_rain", mm: round(effRain, 1) });

	const grossMm = (netMm / eff) * k;
	if (k < 0.97) reasons.push({ key: "r_cut", pct: Math.round((1 - k) * 100) });
	if (k > 1.03) reasons.push({ key: "r_raise", pct: Math.round((k - 1) * 100) });

	// salt: leaching water owed. Every watering that reached 90 cm already
	// washed salt down, so the debt only builds up since the last watering that
	// drained (or the last planned flush). This is what lets Saqi stop the daily
	// over-watering: salt is flushed on purpose, every week or two.
	const lr = leachingFraction(wellEcDsM(farm), block.crop);
	const lastWash = [...events].reverse().find((e) => e.flush || e.drained)?.start ?? block.created ?? since;
	const daysSinceWash = Math.max(0, (now - lastWash) / DAY);
	const debtMm = ((et0Avg(state.weather, lastWash, now) * crop.kc * lr) / (1 - lr)) * daysSinceWash;
	const salinityRising = isSalinityRising(series, now, block.ecBaseline);

	// is today a watering day? Judge from the state before today's first
	// watering, so the advice stays the same after the worker taps Done.
	const today0 = startOfDay(now);
	const firstToday = waterings.find((w) => w.start >= today0)?.start ?? Infinity;
	const last = [...waterings].reverse().find((w) => w.start < today0);
	const daysSinceWater = last ? (today0 - startOfDay(last.start)) / DAY : Infinity;
	const latest = [...series].reverse().find((r) => r.t < Math.min(now, firstToday)) ?? series.at(-1);
	const fresh = latest && now - latest.t < 2 * DAY;

	let action = "water";
	if (last && daysSinceWater < every) {
		action = "skip";
		reasons.unshift({ key: "r_not_due", days: every - daysSinceWater });
	}
	if (action === "water" && fresh && latest.w50 != null && latest.w50 >= RULES.stillWet50) {
		action = "skip";
		reasons.unshift({ key: "r_still_wet", w: Math.round(latest.w50) });
	}
	if (action === "water" && netMm === 0) {
		action = "skip";
		reasons.unshift({ key: "r_rain_enough" });
	}

	let flushMm = 0;
	const lastFlush = [...events].reverse().find((e) => e.flush)?.start;
	const flushRested = !lastFlush || now - lastFlush >= RULES.flushMinDays * DAY;
	if (action === "water" && lr > 0 && flushRested && (debtMm >= RULES.flushDebtMm || salinityRising)) {
		action = "flush";
		// the flush adds the owed leaching water on top of today's need, capped
		// so one watering is never more than three normal ones
		flushMm = Math.min(Math.max(debtMm, RULES.flushDebtMm) / eff, 2 * grossMm);
		reasons.unshift({ key: salinityRising ? "r_salt_rising" : "r_salt_due" });
	}

	const mm = action === "skip" ? 0 : grossMm + flushMm;
	const litres = mm * area; // 1 mm over 1 m2 = 1 litre
	const minutes = block.flowLpm > 0 ? Math.round(litres / block.flowLpm) : null;

	if (action !== "skip") reasons.push({ key: "r_et", et0: round(today.mm, 1), source: today.source });
	if (!series.length) reasons.push({ key: "r_no_stake" });
	else if (!fresh) reasons.push({ key: "r_sync_needed" });

	return {
		blockId: block.id,
		action,
		minutes,
		litres: Math.round(litres),
		mm: round(mm, 1),
		k: round(k, 2),
		lr: round(lr, 3),
		debtMm: round(debtMm, 1),
		salinityRising,
		latest,
		events,
		reasons,
	};
}

/**
 * Salt in the root zone. Bulk soil conductivity rises with water as well as
 * salt, so compare conductivity per unit of wetness at 50 cm: a rising ratio
 * means saltier soil water.
 */
export function salinityIndex(r) {
	if (r?.ec == null || r.w50 == null || r.w50 < 5) return null;
	return r.ec / r.w50;
}

function isSalinityRising(series, now, baseline) {
	const recent = median(series.filter((r) => r.t > now - DAY).map(salinityIndex));
	const base = baseline ?? median(series.slice(0, 48 * 3).map(salinityIndex));
	if (recent == null || !base) return false;
	return (recent - base) / base >= RULES.salinityRise;
}

function et0Avg(weather, a, b) {
	const days = Math.max(1, Math.round((b - a) / DAY));
	let s = 0;
	for (let i = 0; i < days; i++) s += et0For(weather, a + i * DAY).mm;
	return s / days;
}

function startOfDay(t) {
	const d = new Date(t);
	d.setHours(0, 0, 0, 0);
	return d.getTime();
}

function round(x, n) {
	const p = 10 ** n;
	return Math.round(x * p) / p;
}

/**
 * Water report for a block over a period: water used against the farm's usual
 * habit, drained waterings, salinity trend.
 */
export function report(block, state, from, to = Date.now()) {
	const waterings = wateringsFor(block, state).filter((w) => w.start >= from && w.start <= to);
	const series = stakeSeries(block, state);
	const events = analyseWaterings(waterings, series);
	const usual = block.usualMin || 0;
	const usualEvery = Math.max(1, block.usualEvery || 1);
	const days = Math.max(1, (to - from) / DAY);
	const usedMin = waterings.reduce((s, w) => s + (w.minutes || 0), 0);
	const usualTotalMin = (usual * days) / usualEvery;
	const flow = block.flowLpm || 0;
	const ecs = series.filter((r) => r.t >= from && r.t <= to).map(salinityIndex).filter((x) => x != null);
	const firstEc = median(ecs.slice(0, 48));
	const lastEc = median(ecs.slice(-48));
	return {
		waterings: waterings.length,
		usedLitres: Math.round(usedMin * flow),
		usualLitres: Math.round(usualTotalMin * flow),
		savedLitres: Math.round((usualTotalMin - usedMin) * flow),
		drained: events.filter((e) => e.drained && !e.flush).length,
		measured: waterings.some((w) => w.source === "pump"),
		salinityChange: firstEc && lastEc ? (lastEc - firstEc) / firstEc : null,
	};
}
