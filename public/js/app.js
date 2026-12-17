import { adviseBlock, blockArea, CROPS, METHODS, report, stakeSeries, dayKey, et0For } from "./engine.js";
import { load, save, uid, mergeRecords, refreshWeather, emptyState } from "./store.js";
import { bleSupported, pickNode, fixTimes } from "./ble.js";
import { demoState } from "./sim.js";
import { t, LANGS, dir, speechLang } from "./i18n.js";

let state = load();
let view = { tab: "today", sub: null, msg: null };
const app = document.getElementById("app");
const DAY = 86400000;

// ---------- helpers ----------

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const L = () => state.lang || "en";
const T = (key, vars) => t(L(), key, vars);
const num = (n, d = 0) => (n == null ? "–" : Number(n).toLocaleString(L() === "ar" ? "ar-AE" : "en-AE", { maximumFractionDigits: d }));
const litres = (l) => (Math.abs(l) >= 10000 ? T("u_m3", { n: num(l / 1000, 1) }) : T("u_litres", { n: num(l) }));
const blockName = (b) => esc(b.name);

function persist() {
	save(state);
}

function go(tab, sub = null) {
	view = { tab, sub, msg: null };
	render();
	window.scrollTo(0, 0);
}

function flash(msg) {
	view.msg = msg;
	render();
	setTimeout(() => {
		if (view.msg === msg) {
			view.msg = null;
			render();
		}
	}, 4000);
}

function reasonText(r) {
	switch (r.key) {
		case "r_not_due":
			return T("r_not_due", { n: Math.ceil(r.days) });
		case "r_still_wet":
			return T("r_still_wet", { w: r.w });
		case "r_cut":
		case "r_raise":
			return T(r.key, { pct: r.pct });
		case "r_rain":
			return T("r_rain", { mm: r.mm });
		case "r_et":
			return T(r.source === "forecast" ? "r_et" : "r_et_typical", { mm: num(r.et0, 1) });
		default:
			return T(r.key);
	}
}

function adviceLine(a) {
	if (a.action === "skip") return T("a_skip");
	if (a.minutes == null) return T("a_water_l", { l: litres(a.litres) });
	return T(a.action === "flush" ? "a_flush" : "a_water", { n: num(a.minutes) });
}

function speak(text) {
	if (!("speechSynthesis" in window)) return flash(T("no_voice"));
	const u = new SpeechSynthesisUtterance(text);
	u.lang = speechLang(L());
	const voice = speechSynthesis.getVoices().find((v) => v.lang.replace("_", "-").startsWith(u.lang.split("-")[0]));
	if (voice) u.voice = voice;
	else if (L() !== "en") flash(T("no_voice"));
	u.rate = 0.95;
	speechSynthesis.cancel();
	speechSynthesis.speak(u);
}


/** In-page dialog (instead of the browser's confirm/prompt). Resolves to
 * true/false, or to the typed value when `input` is given (null if cancelled). */
function ask(text, { input = null, value = "", ok = T("ok"), cancel = T("cancel") } = {}) {
	return new Promise((resolve) => {
		const el = document.getElementById("sheet");
		el.innerHTML = `<div class="sheet-bg"></div><form class="sheet" role="dialog" aria-modal="true">
			<p>${esc(text)}</p>
			${input ? `<input name="v" inputmode="${input}" value="${esc(value)}" autofocus>` : ""}
			<div class="row gap"><button type="button" data-no>${esc(cancel)}</button><button class="primary">${esc(ok)}</button></div>
		</form>`;
		const form = el.querySelector("form");
		const done = (v) => {
			el.innerHTML = "";
			resolve(v);
		};
		form.addEventListener("submit", (e) => {
			e.preventDefault();
			e.stopPropagation();
			done(input ? form.v.value : true);
		});
		el.querySelector("[data-no]").addEventListener("click", (e) => {
			e.stopPropagation();
			done(input ? null : false);
		});
		el.querySelector(".sheet-bg").addEventListener("click", () => done(input ? null : false));
		form.v?.focus();
	});
}

// ---------- screens ----------

function render() {
	document.documentElement.lang = L();
	document.documentElement.dir = dir(L());
	if (!state.lang) return (app.innerHTML = langScreen(true));
	if (!state.farm.name && !state.farm.demo && view.tab !== "farm" && view.tab !== "feedback") return (app.innerHTML = startScreen());
	const screens = { today, sensors, report: reportScreen, farm, feedback, lang: () => langScreen(false) };
	app.innerHTML = `
		${state.farm.demo ? `<div class="demo">${T("demo_banner")} <button data-act="leave-demo" class="link">${T("demo_leave")}</button></div>` : ""}
		<main>${(screens[view.tab] || today)()}</main>
		${view.msg ? `<div class="toast" role="status">${esc(view.msg)}</div>` : ""}
		${tabs()}`;
}

function tabs() {
	const tab = (id, icon, label) => `<button data-go="${id}" class="${view.tab === id ? "on" : ""}" aria-label="${label}"><span class="i">${icon}</span><span>${label}</span></button>`;
	return `<nav class="tabs">
		${tab("today", "💧", T("tab_today"))}
		${tab("sensors", "📡", T("tab_sensors"))}
		${tab("report", "📊", T("tab_report"))}
		${tab("farm", "🌴", T("tab_farm"))}
	</nav>`;
}

function langScreen(first) {
	return `<main class="center">
		${first ? `<div class="logo">💧 Saqi <span>ساقي</span></div><p class="muted">${t("en", "tagline")}</p>` : `<h1>${T("language")}</h1>`}
		<div class="langs">${LANGS.map((l) => `<button data-lang="${l.code}" class="big ${l.code === L() && !first ? "primary" : ""}">${l.name}</button>`).join("")}</div>
		${first ? "" : `<button data-go="farm" class="link">${T("back")}</button>`}
	</main>`;
}

function startScreen() {
	return `<main class="center">
		<div class="logo">💧 Saqi</div>
		<p class="lead">${T("tagline")}</p>
		<p class="muted">${T("start_what")}</p>
		<button data-act="new-farm" class="big primary">${T("start_setup")}</button>
		<button data-act="demo" class="big">${T("start_demo")}</button>
		<p class="small muted">${T("start_demo_note")}</p>
		<button data-go="lang" class="link">🌐 ${T("language")}</button>
	</main>`;
}

function today() {
	const now = Date.now();
	const w = et0For(state.weather, now);
	const date = new Date().toLocaleDateString(L() === "ar" ? "ar-AE" : L(), { weekday: "long", day: "numeric", month: "long" });
	if (!state.blocks.length) {
		return `<h1>${esc(state.farm.name)}</h1><p class="muted">${date}</p>
			<div class="card"><p>${T("no_blocks")}</p><button data-act="add-block" class="primary">${T("add_block")}</button></div>`;
	}
	const advice = state.blocks.map((b) => [b, adviseBlock(b, state, now)]);
	const totalL = advice.reduce((s, [, a]) => s + (a.action === "skip" ? 0 : a.litres), 0);
	const alerts = alertsList(advice, now);
	const spoken = advice.map(([b, a]) => `${b.name}: ${adviceLine(a)}.`).join(" ");
	return `
		<header class="head">
			<div><h1>${esc(state.farm.name)}</h1><p class="muted">${date}</p></div>
			<button data-speak="${esc(spoken)}" class="round" aria-label="${T("listen")}">🔊</button>
		</header>
		<div class="weather">☀️ ${w.tmax != null ? `${num(w.tmax)}°C · ` : ""}${T("et0_today", { mm: num(w.mm, 1) })}${w.source !== "forecast" ? ` · <span class="warn">${T("weather_typical")}</span>` : ""}</div>
		${alerts.length ? `<div class="alerts">${alerts.map((a) => `<div class="alert ${a.level}">${a.text}</div>`).join("")}</div>` : ""}
		${advice.map(([b, a]) => adviceCard(b, a)).join("")}
		<p class="small muted center">${T("total_today", { l: litres(totalL) })}</p>`;
}

function adviceCard(b, a) {
	const cls = a.action === "skip" ? "skip" : a.action === "flush" ? "flush" : "water";
	const doneToday = state.log.some((l) => l.blockId === b.id && l.type === "done" && dayKey(l.t) === dayKey(Date.now()));
	const latest = a.latest;
	return `<section class="card advice ${cls}">
		<div class="row"><h2>${blockName(b)}</h2><span class="tag">${T("crop_" + b.crop)}</span></div>
		<div class="big-line">${a.action === "skip" ? "⏸" : a.action === "flush" ? "🧂" : "💧"} ${adviceLine(a)}</div>
		${a.action !== "skip" && a.minutes != null ? `<div class="muted">${litres(a.litres)}</div>` : ""}
		<ul class="reasons">${a.reasons.map((r) => `<li>${reasonText(r)}</li>`).join("")}</ul>
		${latest ? depthBars(latest) : ""}
		<div class="row gap">
			<button data-speak="${esc(`${b.name}: ${adviceLine(a)}. ${a.reasons.map(reasonText).join(". ")}`)}">🔊 ${T("listen")}</button>
			${a.action !== "skip" ? (doneToday ? `<span class="ok">✓ ${T("done_logged")}</span>` : `<button data-done="${b.id}" data-min="${a.minutes ?? ""}" data-flush="${a.action === "flush" ? 1 : ""}" class="primary">✓ ${T("done")}</button>`) : ""}
		</div>
	</section>`;
}

function depthBars(r) {
	const bar = (label, w) => `<div class="depth"><span>${label}</span><div class="bar"><i style="width:${Math.round(w ?? 0)}%"></i></div><b>${w == null ? "–" : Math.round(w)}</b></div>`;
	const ago = Math.round((Date.now() - r.t) / 3600000);
	return `<div class="depths">
		${bar("25 cm", r.w25)}${bar("50 cm", r.w50)}${bar("90 cm", r.w90)}
		<div class="small muted">${T("soil_wetness")} · ${T("hours_ago", { n: num(ago) })}</div>
	</div>`;
}

function alertsList(advice, now) {
	const out = [];
	for (const [b, a] of advice) {
		const recent = a.events.filter((e) => e.drained && !e.flush && e.start > now - 3 * DAY);
		for (const e of recent.slice(-1)) {
			out.push({ level: "bad", text: T("al_drained", { b: blockName(b), day: new Date(e.start).toLocaleDateString(L() === "ar" ? "ar-AE" : L(), { weekday: "long" }), n: num(e.minutes) }) });
		}
		if (a.action === "flush") out.push({ level: "warn", text: T("al_salt", { b: blockName(b) }) });
	}
	for (const d of Object.values(state.devices)) {
		if (d.demo) continue;
		if (d.lastSync && now - d.lastSync > 2 * DAY) out.push({ level: "warn", text: T("al_sync", { name: esc(d.name) }) });
		if (d.bat && d.bat < 3450) out.push({ level: "warn", text: T("al_battery", { name: esc(d.name) }) });
	}
	return out;
}

function sensors() {
	const devs = Object.values(state.devices);
	return `<h1>${T("tab_sensors")}</h1>
		${bleSupported() ? "" : `<div class="alert warn">${T("ble_unsupported")}</div>`}
		<div class="card">
			<p>${T("sync_how")}</p>
			<button data-act="sync" class="big primary" ${bleSupported() ? "" : "disabled"}>📡 ${T("sync_btn")}</button>
		</div>
		${devs.length ? devs.map(deviceCard).join("") : `<p class="muted">${T("no_sensors")}</p>`}
		<p class="small muted">${T("build_your_own")} <a href="https://github.com/ihsan-96/saqi/blob/main/hardware/build-guide.md" target="_blank" rel="noopener">${T("build_guide")}</a></p>`;
}

function deviceCard(d) {
	const block = state.blocks.find((b) => b.id === d.blockId);
	const recs = state.records[d.id] ?? [];
	const opts = state.blocks.map((b) => `<option value="${b.id}" ${b.id === d.blockId ? "selected" : ""}>${blockName(b)}</option>`).join("");
	return `<section class="card">
		<div class="row"><h2>${d.kind === "stake" ? "🌱" : "⚙️"} ${esc(d.name)}</h2><span class="tag">${T(d.kind === "stake" ? "kind_stake" : "kind_pump")}</span></div>
		<div class="small muted">${T("records_n", { n: num(recs.length) })} · ${d.lastSync ? T("synced_ago", { n: num(Math.round((Date.now() - d.lastSync) / 3600000)) }) : ""}${d.bat ? ` · 🔋 ${num(d.bat / 1000, 2)} V` : ""}</div>
		<label>${T("in_block")} <select data-assign="${d.id}"><option value="">–</option>${opts}</select></label>
		${d.kind === "stake" && block ? chart(block) : ""}
		${d.kind === "stake" && !d.demo ? `<details><summary>${T("calibrate")}</summary>
			<p class="small">${T("cal_how")}</p>
			<div class="row gap wrap">
				<button data-cal="dry" data-dev="${d.id}">${T("cal_dry")}</button>
				<button data-cal="wet" data-dev="${d.id}">${T("cal_wet")}</button>
				<button data-cal="salt" data-dev="${d.id}">${T("cal_salt")}</button>
			</div></details>` : ""}
		${d.kind === "pump" && !d.demo ? `<details><summary>${T("pump_sense")}</summary><p class="small">${T("pump_sense_how")}</p>
			<label>${T("pump_threshold")} <input type="number" min="1" max="200" value="${d.vib ?? 3}" data-vib="${d.id}"></label></details>` : ""}
		<button data-forget="${d.id}" class="link danger">${T("forget")}</button>
	</section>`;
}

/** 7-day chart: wetness at three depths, with waterings marked. */
function chart(block) {
	const series = stakeSeries(block, state).filter((r) => r.t > Date.now() - 7 * DAY);
	if (series.length < 2) return "";
	const W = 320,
		H = 120;
	const t0 = series[0].t,
		t1 = series.at(-1).t;
	const vals = series.flatMap((r) => [r.w25, r.w50, r.w90]).filter((v) => v != null);
	const lo = Math.max(0, Math.min(...vals) - 2),
		hi = Math.min(100, Math.max(...vals) + 2);
	const x = (t) => ((t - t0) / Math.max(1, t1 - t0)) * W;
	const y = (w) => H - 4 - ((w - lo) / Math.max(1, hi - lo)) * (H - 8);
	const line = (key, cls) => `<polyline class="${cls}" vector-effect="non-scaling-stroke" points="${series.filter((r) => r[key] != null).map((r) => `${x(r.t).toFixed(1)},${y(r[key]).toFixed(1)}`).join(" ")}"/>`;
	const pumpRecs = (state.records[block.pumpId] ?? []).filter((r) => r.t >= t0);
	const doneRecs = state.log.filter((l) => l.blockId === block.id && l.type === "done" && l.t >= t0);
	const marks = (pumpRecs.length ? pumpRecs : doneRecs).map((r) => `<line class="water" vector-effect="non-scaling-stroke" x1="${x(r.t)}" x2="${x(r.t)}" y1="0" y2="${H}"/>`).join("");
	return `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" class="chart" role="img" aria-label="${T("chart_label")}">
		${marks}${line("w25", "d25")}${line("w50", "d50")}${line("w90", "d90")}
	</svg>
	<div class="legend small"><span class="d25">25 cm</span> <span class="d50">50 cm</span> <span class="d90">90 cm</span> <span class="water">${T("waterings")}</span></div>`;
}

function reportScreen() {
	if (!state.blocks.length) return `<h1>${T("tab_report")}</h1><p class="muted">${T("no_blocks")}</p>`;
	const since = state.farm.adviceSince ?? Math.min(...state.blocks.map((b) => b.created ?? Date.now()));
	const days = Math.max(1, Math.round((Date.now() - since) / DAY));
	const rows = state.blocks.map((b) => [b, report(b, state, since), report(b, state, since - 7 * DAY, since - 1)]);
	const saved = rows.reduce((s, [, r]) => s + r.savedLitres, 0);
	const used = rows.reduce((s, [, r]) => s + r.usedLitres, 0);
	const usual = rows.reduce((s, [, r]) => s + r.usualLitres, 0);
	return `<h1>${T("tab_report")}</h1>
		<p class="muted">${T("report_since", { n: num(days) })}</p>
		<div class="stats">
			<div class="stat"><b>${litres(Math.max(0, saved))}</b><span>${T("st_saved")}</span></div>
			<div class="stat"><b>${usual ? num((saved / usual) * 100) : "–"}%</b><span>${T("st_less")}</span></div>
		</div>
		${rows
			.map(
				([b, r, before]) => `<section class="card">
			<h2>${blockName(b)}</h2>
			<table class="kv">
				<tr><td>${T("st_used")}</td><td>${litres(r.usedLitres)} ${r.measured ? `<span class="tag">${T("measured")}</span>` : ""}</td></tr>
				<tr><td>${T("st_usual")}</td><td>${litres(r.usualLitres)}</td></tr>
				<tr><td>${T("st_saved")}</td><td><b>${litres(r.savedLitres)}</b></td></tr>
				<tr><td>${T("st_drained")}</td><td>${num(r.drained)} / ${num(r.waterings)}</td></tr>
				${before.waterings ? `<tr><td>${T("st_drained_before")}</td><td>${num(before.drained)} / ${num(before.waterings)}</td></tr>` : ""}
				<tr><td>${T("st_salt")}</td><td>${r.salinityChange == null ? "–" : `${r.salinityChange > 0 ? "▲" : "▼"} ${num(Math.abs(r.salinityChange) * 100)}%`}</td></tr>
			</table>
		</section>`
			)
			.join("")}
		<p class="small muted">${T("report_note", { used: litres(used) })}</p>
		<button data-act="share" class="big primary">📤 ${T("share_owner")}</button>
		<button data-go="feedback" class="big">💬 ${T("give_feedback")}</button>`;
}

function farm() {
	if (view.sub?.startsWith("block:")) return blockForm(view.sub.slice(6));
	const f = state.farm;
	return `<h1>${T("tab_farm")}</h1>
		<form class="card" data-form="farm">
			<label>${T("farm_name")}<input name="name" required value="${esc(f.name)}" placeholder="${T("farm_name_ph")}"></label>
			<label>${T("location")}</label>
			<div class="row gap"><input name="lat" inputmode="decimal" placeholder="lat" value="${f.lat ?? ""}"><input name="lon" inputmode="decimal" placeholder="lon" value="${f.lon ?? ""}"></div>
			<button type="button" data-act="locate">📍 ${T("use_location")}</button>
			<label>${T("well_salinity")}<span class="small muted">${T("well_how")}</span>
				<div class="row gap"><input name="wellValue" inputmode="numeric" value="${f.wellValue ?? ""}">
				<select name="wellUnit"><option value="us" ${f.wellUnit !== "ppm" ? "selected" : ""}>µS/cm</option><option value="ppm" ${f.wellUnit === "ppm" ? "selected" : ""}>ppm (TDS)</option></select></div></label>
			<button class="primary">${T("save")}</button>
		</form>
		<h2>${T("blocks")}</h2>
		${state.blocks.map((b) => `<button class="card list" data-go="farm" data-sub="block:${b.id}"><b>${blockName(b)}</b><span class="muted">${T("crop_" + b.crop)} · ${T("m_" + b.method)} · ${num(blockArea(b))} m²</span></button>`).join("")}
		<button data-act="add-block">＋ ${T("add_block")}</button>
		<h2>${T("settings")}</h2>
		<button data-go="lang">🌐 ${T("language")}: ${LANGS.find((l) => l.code === L())?.name}</button>
		<button data-go="feedback">💬 ${T("give_feedback")}</button>
		<button data-act="reset" class="link danger">${T("reset_all")}</button>`;
}

function blockForm(id) {
	const b = state.blocks.find((x) => x.id === id) ?? { id, name: "", crop: "date_palm", method: "flood", plants: "", areaM2: "", flowLpm: "", usualMin: "", usualEvery: 1, every: 1 };
	const sel = (name, opts, cur, prefix) => `<select name="${name}">${opts.map((o) => `<option value="${o}" ${o === cur ? "selected" : ""}>${T(prefix + o)}</option>`).join("")}</select>`;
	const devOpts = (kind, cur) => `<option value="">–</option>` + Object.values(state.devices).filter((d) => d.kind === kind).map((d) => `<option value="${d.id}" ${d.id === cur ? "selected" : ""}>${esc(d.name)}</option>`).join("");
	const perPlant = CROPS[b.crop]?.perPlant;
	return `<h1>${b.name ? blockName(b) : T("add_block")}</h1>
		<form class="card" data-form="block" data-id="${id}">
			<label>${T("block_name")}<input name="name" required value="${esc(b.name)}" placeholder="${T("block_name_ph")}"></label>
			<label>${T("crop")}${sel("crop", Object.keys(CROPS), b.crop, "crop_")}</label>
			<label>${T("method")}${sel("method", Object.keys(METHODS), b.method, "m_")}</label>
			<label class="${perPlant ? "" : "hide"}" data-per-plant>${T("plants")}<input name="plants" inputmode="numeric" value="${b.plants ?? ""}"></label>
			<label class="${perPlant ? "hide" : ""}" data-per-area>${T("area")}<input name="areaM2" inputmode="numeric" value="${b.areaM2 ?? ""}"></label>
			<label>${T("flow")}<span class="small muted">${T("flow_how")}</span><input name="flowLpm" inputmode="decimal" required value="${b.flowLpm ?? ""}"></label>
			<details><summary>${T("bucket_test")}</summary>
				<div class="row gap"><label>${T("bucket_l")}<input id="bk-l" inputmode="decimal" value="20"></label><label>${T("bucket_s")}<input id="bk-s" inputmode="decimal"></label><label>${T("bucket_n")}<input id="bk-n" inputmode="numeric" value="1"></label></div>
				<button type="button" data-act="bucket">${T("bucket_calc")}</button>
			</details>
			<label>${T("usual_min")}<input name="usualMin" inputmode="numeric" value="${b.usualMin ?? ""}"></label>
			<label>${T("usual_every")}<input name="usualEvery" inputmode="numeric" value="${b.usualEvery ?? 1}"></label>
			<label>${T("every")}<input name="every" inputmode="numeric" value="${b.every ?? 1}"></label>
			<label>${T("kind_stake")}<select name="stakeId">${devOpts("stake", b.stakeId)}</select></label>
			<label>${T("kind_pump")}<select name="pumpId">${devOpts("pump", b.pumpId)}</select></label>
			<button class="primary">${T("save")}</button>
			${state.blocks.some((x) => x.id === id) ? `<button type="button" data-del-block="${id}" class="link danger">${T("delete")}</button>` : ""}
			<button type="button" data-go="farm" class="link">${T("back")}</button>
		</form>`;
}

function feedback() {
	const roles = ["worker", "owner", "gardener", "engineer", "other"];
	return `<h1>${T("fb_title")}</h1>
		<p class="muted">${T("fb_intro")}</p>
		<form class="card" data-form="feedback">
			<label>${T("fb_role")}<select name="role">${roles.map((r) => `<option value="${r}">${T("role_" + r)}</option>`).join("")}</select></label>
			<label>${T("fb_easy")}<select name="easy">${[5, 4, 3, 2, 1].map((n) => `<option>${n}</option>`).join("")}</select></label>
			<label>${T("fb_use")}<select name="use"><option value="yes">${T("yes")}</option><option value="maybe">${T("maybe")}</option><option value="no">${T("no")}</option></select></label>
			<label>${T("fb_liked")}<textarea name="liked" rows="2"></textarea></label>
			<label>${T("fb_confusing")}<textarea name="confusing" rows="2"></textarea></label>
			<label>${T("fb_missing")}<textarea name="missing" rows="2"></textarea></label>
			<label>${T("fb_today")}<textarea name="today" rows="2" placeholder="${T("fb_today_ph")}"></textarea></label>
			<p class="small muted">${T("fb_privacy")}</p>
			<button class="primary">${T("send")}</button>
		</form>`;
}

// ---------- actions ----------

async function syncNode() {
	let session;
	try {
		flash(T("sync_searching"));
		session = await pickNode();
		const info = await session.info();
		let dev = state.devices[info.id];
		if (!dev) {
			const isPump = await ask(T("ask_is_pump_q", { name: info.id }), { ok: T("kind_pump"), cancel: T("kind_stake") });
			if (isPump !== null && (isPump ? "pump" : "stake") !== info.kind) {
				await session.send(isPump ? "K2" : "K1");
				flash(T("kind_set_press_again"));
				return;
			}
			dev = { id: info.id, name: session.name, kind: info.kind, blockId: state.blocks[0]?.id ?? null, cal: {}, lastSeq: -1, anchor: null };
			state.devices[info.id] = dev;
			const b = state.blocks.find((x) => x.id === dev.blockId);
			if (b) b[dev.kind === "stake" ? "stakeId" : "pumpId"] = b[dev.kind === "stake" ? "stakeId" : "pumpId"] || dev.id;
		}
		flash(T("sync_reading"));
		const raw = await session.dump(dev.lastSeq + 1);
		const phoneNow = Date.now();
		const recs = fixTimes(raw, dev.kind, info.now, phoneNow, dev.anchor);
		const added = mergeRecords(state, dev.id, recs);
		if (raw.length) dev.lastSeq = Math.max(dev.lastSeq, ...raw.map((r) => r.seq));
		await session.setClock();
		dev.anchor = { dev: Math.floor(phoneNow / 1000), phone: phoneNow };
		dev.lastSync = phoneNow;
		dev.bat = info.bat;
		dev.vib = info.vib;
		if (!state.farm.adviceSince) state.farm.adviceSince = phoneNow;
		persist();
		session.disconnect();
		flash(T("sync_done", { n: num(added), name: dev.name }));
	} catch (err) {
		session?.disconnect();
		if (err?.name === "NotFoundError") return flash(T("sync_cancelled"));
		console.error(err);
		flash(T("sync_failed"));
	}
}

async function calibrate(devId, which) {
	const dev = state.devices[devId];
	let session;
	try {
		flash(T("cal_press"));
		session = await pickNode();
		const info = await session.info();
		if (info.id !== devId) throw new Error("wrong node");
		const r = await session.live();
		dev.cal = dev.cal || {};
		if (which === "dry" || which === "wet") {
			for (const [k, v] of [["m25", r.a], ["m50", r.b], ["m90", r.c]]) dev.cal[k] = { ...(dev.cal[k] || { dry: 2800, wet: 1250 }), [which]: v };
		} else {
			const pen = Number(await ask(T("cal_salt_ask"), { input: "numeric" }));
			if (pen > 0 && r.ecMv > 0 && r.ecMv < 3295) {
				const rSoil = (1000 * r.ecMv) / (3300 - r.ecMv);
				dev.cal.ec = { cell: pen / (1e6 / rSoil) };
			}
		}
		persist();
		session.disconnect();
		flash(T("cal_saved"));
	} catch (err) {
		session?.disconnect();
		flash(T("sync_failed"));
	}
}

async function setVibration(devId, value) {
	let session;
	try {
		session = await pickNode();
		await session.send(`V${value}`);
		state.devices[devId].vib = value;
		persist();
		session.disconnect();
		flash(T("cal_saved"));
	} catch {
		session?.disconnect();
		flash(T("sync_failed"));
	}
}

async function shareReport() {
	const since = state.farm.adviceSince ?? Date.now() - 7 * DAY;
	const lines = [`Saqi · ${state.farm.name}`, T("report_since", { n: num(Math.round((Date.now() - since) / DAY)) })];
	for (const b of state.blocks) {
		const r = report(b, state, since);
		lines.push(`• ${b.name}: ${T("st_saved")} ${litres(r.savedLitres)}; ${T("st_drained")} ${r.drained}/${r.waterings}`);
	}
	const text = lines.join("\n");
	if (navigator.share) {
		try {
			await navigator.share({ text });
			return;
		} catch {}
	}
	location.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
}

async function sendFeedback(form) {
	const data = Object.fromEntries(new FormData(form));
	data.lang = L();
	data.demo = !!state.farm.demo;
	data.blocks = state.blocks.length;
	data.sensors = Object.values(state.devices).filter((d) => !d.demo).length;
	try {
		const res = await fetch("/api/feedback", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
		if (!res.ok) throw new Error();
		go("today");
		flash(T("fb_thanks"));
	} catch {
		flash(T("fb_offline"));
	}
}

async function locate(form) {
	if (!navigator.geolocation) return;
	navigator.geolocation.getCurrentPosition(
		(p) => {
			form.lat.value = p.coords.latitude.toFixed(4);
			form.lon.value = p.coords.longitude.toFixed(4);
		},
		() => flash(T("no_location")),
		{ enableHighAccuracy: true, timeout: 15000 }
	);
}

async function updateWeather() {
	if (!navigator.onLine) return;
	const fresh = state.weather && Date.now() - state.weather.fetched < 6 * 3600000 && state.weather.lat === state.farm.lat;
	if (fresh) return;
	try {
		if (await refreshWeather(state)) {
			persist();
			render();
		}
	} catch {}
}

// ---------- events ----------

document.addEventListener("click", async (e) => {
	const el = e.target.closest("button, a");
	if (!el) return;
	const d = el.dataset;
	if (d.lang) {
		state.lang = d.lang;
		persist();
		return go(state.farm.name || state.farm.demo ? view.tab === "lang" ? "farm" : view.tab : "today");
	}
	if (d.go) return go(d.go, d.sub ?? null);
	if (d.speak) return speak(d.speak);
	if (d.done) {
		const b = state.blocks.find((x) => x.id === d.done);
		const n = Number(await ask(T("done_ask", { b: b.name }), { input: "numeric", value: d.min || "" }));
		if (!n) return;
		state.log.push({ type: "done", blockId: b.id, t: Date.now(), minutes: n, flush: !!d.flush });
		persist();
		return flash(T("done_thanks"));
	}
	if (d.cal) return calibrate(d.dev, d.cal);
	if (d.forget) {
		if (!(await ask(T("forget_ask")))) return;
		delete state.devices[d.forget];
		delete state.records[d.forget];
		for (const b of state.blocks) {
			if (b.stakeId === d.forget) b.stakeId = null;
			if (b.pumpId === d.forget) b.pumpId = null;
		}
		persist();
		return render();
	}
	if (d.delBlock) {
		if (!(await ask(T("delete_ask")))) return;
		state.blocks = state.blocks.filter((b) => b.id !== d.delBlock);
		persist();
		return go("farm");
	}
	switch (d.act) {
		case "demo": {
			flash(T("demo_loading"));
			const tmp = { farm: { lat: 23.135, lon: 53.78 } };
			try {
				await refreshWeather(tmp);
			} catch {}
			state = demoState(L(), tmp.weather ?? null);
			persist();
			return go("today");
		}
		case "leave-demo":
			if (!(await ask(T("demo_leave_ask")))) return;
			state = { ...emptyState(), lang: L() };
			persist();
			return go("today");
		case "new-farm":
			return go("farm");
		case "add-block":
			return go("farm", "block:" + uid("b"));
		case "sync":
			return syncNode();
		case "share":
			return shareReport();
		case "locate":
			return locate(el.form);
		case "bucket": {
			const l = Number(document.getElementById("bk-l").value);
			const s = Number(document.getElementById("bk-s").value);
			const n = Number(document.getElementById("bk-n").value) || 1;
			if (l > 0 && s > 0) el.form.flowLpm.value = ((l / s) * 60 * n).toFixed(0);
			return;
		}
		case "reset":
			if (!(await ask(T("reset_ask")))) return;
			state = { ...emptyState(), lang: L() };
			persist();
			return go("today");
	}
});

document.addEventListener("change", (e) => {
	const el = e.target;
	if (el.dataset.assign) {
		const dev = state.devices[el.dataset.assign];
		const key = dev.kind === "stake" ? "stakeId" : "pumpId";
		for (const b of state.blocks) if (b[key] === dev.id) b[key] = null;
		dev.blockId = el.value || null;
		const b = state.blocks.find((x) => x.id === el.value);
		if (b) b[key] = dev.id;
		persist();
		return render();
	}
	if (el.dataset.vib) return setVibration(el.dataset.vib, Number(el.value));
	if (el.name === "crop") {
		const per = CROPS[el.value]?.perPlant;
		el.form.querySelector("[data-per-plant]").classList.toggle("hide", !per);
		el.form.querySelector("[data-per-area]").classList.toggle("hide", per);
	}
});

document.addEventListener("submit", (e) => {
	e.preventDefault();
	const form = e.target;
	const f = Object.fromEntries(new FormData(form));
	const n = (v) => (v === "" || v == null ? null : Number(v));
	if (form.dataset.form === "farm") {
		const lat = n(f.lat),
			lon = n(f.lon);
		const moved = lat !== state.farm.lat || lon !== state.farm.lon;
		Object.assign(state.farm, { name: f.name.trim(), lat, lon, wellValue: n(f.wellValue), wellUnit: f.wellUnit, demo: false });
		if (moved) state.weather = null;
		persist();
		updateWeather();
		return state.blocks.length ? go("today") : go("farm", "block:" + uid("b"));
	}
	if (form.dataset.form === "block") {
		const id = form.dataset.id;
		const existing = state.blocks.find((b) => b.id === id);
		const b = { ...(existing ?? { id, created: Date.now() }), name: f.name.trim(), crop: f.crop, method: f.method, plants: n(f.plants), areaM2: n(f.areaM2), flowLpm: n(f.flowLpm), usualMin: n(f.usualMin), usualEvery: n(f.usualEvery) || 1, every: n(f.every) || 1, stakeId: f.stakeId || null, pumpId: f.pumpId || null };
		if (existing) Object.assign(existing, b);
		else state.blocks.push(b);
		for (const [key, devId] of [["stakeId", b.stakeId], ["pumpId", b.pumpId]]) if (devId && state.devices[devId]) state.devices[devId].blockId = id;
		persist();
		return go("today");
	}
	if (form.dataset.form === "feedback") return sendFeedback(form);
});

window.addEventListener("online", updateWeather);
if ("speechSynthesis" in window) speechSynthesis.getVoices();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
// an old demo farm would show stale readings: rebuild it
if (state.farm.demo && Date.now() - (state.farm.demoCreated ?? 0) > 12 * 3600000) {
	state = demoState(L(), state.weather?.lat === 23.135 ? state.weather : null);
	persist();
}
render();
updateWeather();
