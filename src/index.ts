// Saqi server. The app itself is static (public/) and works offline on the
// phone; the server only stores tester feedback for the hackathon record.

interface Env {
	DB: D1Database;
	ADMIN_KEY: string;
}

const SCHEMA = `CREATE TABLE IF NOT EXISTS feedback (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	created_at TEXT NOT NULL DEFAULT (datetime('now')),
	lang TEXT, role TEXT, easy INTEGER, would_use TEXT,
	liked TEXT, confusing TEXT, missing TEXT, today TEXT,
	demo INTEGER, blocks INTEGER, sensors INTEGER
)`;

const json = (data: unknown, status = 200) =>
	new Response(JSON.stringify(data, null, 2), { status, headers: { "content-type": "application/json; charset=utf-8" } });

const clip = (v: unknown, n = 1000) => (typeof v === "string" ? v.slice(0, n) : null);

export default {
	async fetch(req: Request, env: Env): Promise<Response> {
		const url = new URL(req.url);
		if (url.pathname === "/api/feedback") {
			await env.DB.prepare(SCHEMA).run();
			if (req.method === "POST") {
				const origin = req.headers.get("origin");
				if (origin && origin !== url.origin) return json({ error: "forbidden" }, 403);
				let b: Record<string, unknown>;
				try {
					b = await req.json();
				} catch {
					return json({ error: "bad json" }, 400);
				}
				await env.DB.prepare(
					"INSERT INTO feedback (lang, role, easy, would_use, liked, confusing, missing, today, demo, blocks, sensors) VALUES (?,?,?,?,?,?,?,?,?,?,?)"
				)
					.bind(clip(b.lang, 5), clip(b.role, 20), Number(b.easy) || null, clip(b.use, 10), clip(b.liked), clip(b.confusing), clip(b.missing), clip(b.today), b.demo ? 1 : 0, Number(b.blocks) || 0, Number(b.sensors) || 0)
					.run();
				return json({ ok: true });
			}
			if (req.method === "GET" && env.ADMIN_KEY && url.searchParams.get("key") === env.ADMIN_KEY) {
				const { results } = await env.DB.prepare("SELECT * FROM feedback ORDER BY id DESC").all();
				return json(results);
			}
			return json({ error: "not found" }, 404);
		}
		return new Response("Not found", { status: 404 });
	},
} satisfies ExportedHandler<Env>;
