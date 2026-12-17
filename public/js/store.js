// Everything is kept on the phone (localStorage), so the app works with no signal.

const KEY = "saqi.v1";
const REC_KEY = "saqi.records.v1";

export function emptyState() {
	return {
		lang: null,
		farm: { name: "", lat: null, lon: null, wellValue: null, wellUnit: "us", adviceSince: null, demo: false },
		blocks: [],
		devices: {},
		records: {},
		log: [],
		weather: null,
	};
}

export function load() {
	try {
		const s = JSON.parse(localStorage.getItem(KEY) || "null");
		if (!s) return emptyState();
		s.records = JSON.parse(localStorage.getItem(REC_KEY) || "{}");
		return { ...emptyState(), ...s };
	} catch {
		return emptyState();
	}
}

export function save(state) {
	const { records, ...rest } = state;
	localStorage.setItem(KEY, JSON.stringify(rest));
	localStorage.setItem(REC_KEY, JSON.stringify(records));
}

export function uid(prefix) {
	return prefix + Math.random().toString(36).slice(2, 8);
}

/** Add new node records, skipping any we already have (by seq). */
export function mergeRecords(state, deviceId, recs) {
	const list = state.records[deviceId] ?? [];
	const have = new Set(list.map((r) => r.seq));
	let added = 0;
	for (const r of recs) {
		if (have.has(r.seq)) continue;
		list.push(r);
		added++;
	}
	list.sort((a, b) => a.t - b.t);
	state.records[deviceId] = list;
	return added;
}

// ---------- weather (Open-Meteo, free, no key) ----------

export async function refreshWeather(state) {
	const { lat, lon } = state.farm;
	if (lat == null || lon == null) return false;
	const url =
		`https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}` +
		"&daily=et0_fao_evapotranspiration,precipitation_sum,temperature_2m_max&past_days=14&forecast_days=7&timezone=auto";
	const res = await fetch(url);
	if (!res.ok) return false;
	const w = await res.json();
	if (!w.daily?.time) return false;
	state.weather = { daily: w.daily, fetched: Date.now(), lat, lon };
	return true;
}
