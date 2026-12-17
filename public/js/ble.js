// Talks to Saqi nodes over Bluetooth (Web Bluetooth, Chrome on Android).
// Protocol: see firmware/saqi_node/saqi_node.ino.

export const SVC = "5a9c0001-0b5e-4c1a-9e6f-53a7c1000000";
const CH_INFO = "5a9c0002-0b5e-4c1a-9e6f-53a7c1000000";
const CH_CTRL = "5a9c0003-0b5e-4c1a-9e6f-53a7c1000000";
const CH_DATA = "5a9c0004-0b5e-4c1a-9e6f-53a7c1000000";
const REC = 18;

export function bleSupported() {
	return typeof navigator !== "undefined" && !!navigator.bluetooth;
}

/** Ask the user to pick a nearby Saqi node; returns a connected session. */
export async function pickNode() {
	const device = await navigator.bluetooth.requestDevice({
		filters: [{ namePrefix: "Saqi" }],
		optionalServices: [SVC],
	});
	return connect(device);
}

/** Reconnect to a node chosen before (Chrome keeps permission per device). */
export async function knownNodes() {
	if (!navigator.bluetooth?.getDevices) return [];
	return navigator.bluetooth.getDevices();
}

export async function connect(device) {
	const server = await device.gatt.connect();
	const svc = await server.getPrimaryService(SVC);
	const info = await svc.getCharacteristic(CH_INFO);
	const ctrl = await svc.getCharacteristic(CH_CTRL);
	const data = await svc.getCharacteristic(CH_DATA);
	await data.startNotifications();
	const enc = new TextEncoder();
	const dec = new TextDecoder();
	let listener = null;
	data.addEventListener("characteristicvaluechanged", (e) => listener?.(e.target.value));

	const session = {
		device,
		name: device.name,
		async info() {
			const v = await info.readValue();
			return JSON.parse(dec.decode(v));
		},
		async send(cmd) {
			await ctrl.writeValueWithResponse(enc.encode(cmd));
		},
		/** Collect records from seq onwards. */
		dump(fromSeq, onProgress) {
			return new Promise(async (resolve, reject) => {
				const recs = [];
				const timer = setTimeout(() => {
					listener = null;
					reject(new Error("timeout"));
				}, 120000);
				listener = (view) => {
					const n = view.getUint8(1);
					if (n === 0) {
						clearTimeout(timer);
						listener = null;
						resolve(recs);
						return;
					}
					for (let i = 0; i < n; i++) recs.push(parseRec(view, 2 + i * REC));
					onProgress?.(recs.length);
				};
				try {
					await session.send(`D${fromSeq}`);
				} catch (err) {
					clearTimeout(timer);
					reject(err);
				}
			});
		},
		/** Take one reading now (not stored on the node). */
		live() {
			return new Promise(async (resolve, reject) => {
				const timer = setTimeout(() => reject(new Error("timeout")), 8000);
				listener = (view) => {
					clearTimeout(timer);
					listener = null;
					resolve(parseRec(view, 2));
				};
				await session.send("L");
			});
		},
		async setClock() {
			await session.send(`T${Math.floor(Date.now() / 1000)}`);
		},
		disconnect() {
			try {
				session.send("S").catch(() => {});
			} catch {}
			setTimeout(() => device.gatt.disconnect(), 300);
		},
	};
	return session;
}

function parseRec(view, o) {
	const temp = view.getInt16(o + 16, true);
	return {
		seq: view.getUint32(o, true),
		t: view.getUint32(o + 4, true),
		a: view.getUint16(o + 8, true),
		b: view.getUint16(o + 10, true),
		c: view.getUint16(o + 12, true),
		ecMv: view.getUint16(o + 14, true),
		temp: temp === -32768 ? null : temp / 100,
	};
}

/**
 * Turn raw node records into app records with real times.
 * The node's clock drifts while it sleeps, and restarts from 0 after a flat
 * battery. We know two true points: when we last set its clock (anchor) and
 * now. Times in between are stretched to fit.
 */
export function fixTimes(raw, kind, devNow, phoneNow, anchor) {
	const out = [];
	const sinceBoot = devNow < 1_600_000_000; // clock never set since power-on
	for (const r of raw) {
		let t;
		if (sinceBoot || r.t < 1_600_000_000) {
			t = phoneNow - (devNow - r.t) * 1000;
		} else if (anchor && devNow > anchor.dev) {
			const drift = (phoneNow / 1000 - devNow) / (devNow - anchor.dev);
			t = (r.t + (r.t - anchor.dev) * drift) * 1000;
		} else {
			t = r.t * 1000;
		}
		if (kind === "stake") {
			out.push({ seq: r.seq, t: Math.round(t), m25: r.a, m50: r.b, m90: r.c, ecMv: r.ecMv, tempC: r.temp });
		} else {
			out.push({ seq: r.seq, t: Math.round(t), minutes: r.a });
		}
	}
	return out;
}
