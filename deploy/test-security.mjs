// Runtime security suite for the LoveNest server (Phase 4 gate).
// Usage:
//   node deploy/test-security.mjs --managed                 # spawns a throwaway server (port 4399, temp data, test key)
//   node deploy/test-security.mjs <BASE_URL> <CREATE_KEY>   # against a running instance
// Exits non-zero if any check fails. Notes: invite EXPIRATION (10 min) is not
// waited out here; it is covered by the static audit of app.js invite handling.
import { spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebSocket } from "ws";

const managed = process.argv[2] === "--managed";
const PORT = 4399;
const KEY = managed ? randomBytes(24).toString("hex") : process.argv[3];
const DATA = managed ? join(tmpdir(), "ln-sec-" + randomBytes(6).toString("hex")) : "";
const BASE = managed ? "http://localhost:" + PORT : process.argv[2];
let child;
if (managed) {
  child = spawn(process.execPath, ["server/main.js"], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(PORT), BIND: "127.0.0.1", LOVENEST_DATA: DATA, CREATE_KEY: KEY },
    stdio: "ignore",
  });
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(BASE + "/api/health");
      if (r.ok) break;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
}

let pass = 0,
  fail = 0;
const check = (name, cond) => {
  cond ? pass++ : fail++;
  console.log((cond ? "PASS " : "FAIL ") + name);
};
const cookieOf = (res) => {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const c = all.find((s) => /^(nest|__Host-nest)=/.test(s));
  return c ? c.split(";")[0] : "";
};
async function req(method, path, { body, cookie, origin, type } = {}) {
  const h = {};
  if (cookie) h.cookie = cookie;
  if (origin) h.origin = origin;
  if (type) h["content-type"] = type;
  else if (body !== undefined) h["content-type"] = "application/json";
  const res = await fetch(BASE + path, {
    method,
    headers: h,
    body: body === undefined ? undefined : type ? body : JSON.stringify(body),
  });
  return { status: res.status, cookie: cookieOf(res), res };
}
const post = (p, body, cookie, origin = BASE) => req("POST", p, { body, cookie, origin });

try {
  const health = await fetch(BASE + "/api/health").then((r) => r.json());
  check("health ok", health.ok === true);
  check("health locked (CREATE_KEY set)", health.locked === true);

  check("unauthenticated /api/state -> 401", (await req("GET", "/api/state")).status === 401);
  check("start without key -> 403", (await post("/api/start", { label: "x" })).status === 403);
  check("start wrong key -> 403", (await post("/api/start", { label: "x", password: "wrong" })).status === 403);

  const a = await post("/api/start", { label: "owner", password: KEY });
  check("start with CREATE_KEY -> 200 + cookie", a.status === 200 && a.cookie.length > 4);
  const A = a.cookie;

  check(
    "items with foreign Origin -> 403 (CSRF)",
    (await post("/api/items", { id: randomUUID(), kind: "note", body: "x" }, A, "https://evil.test")).status === 403,
  );
  const note = await post("/api/items", { id: randomUUID(), kind: "note", body: "hello" }, A);
  check("owner note with same Origin -> 200", note.status === 200);

  const inv = await post("/api/invites", { kind: "partner" }, A);
  const code = inv.res.status === 200 ? (await inv.res.json()).code : "";
  check("owner created partner invite", !!code);

  const b = await post("/api/start", { code, label: "partner", display: "Partner" });
  check("partner joined with code -> 200 + cookie", b.status === 200 && b.cookie.length > 4);
  const B = b.cookie;
  check("invite code is single-use (reuse -> 403)", (await post("/api/start", { code, label: "p2", display: "P2" })).status === 403);

  const c = await post("/api/start", { label: "owner2", password: KEY });
  check("second space created with key -> 200", c.status === 200);
  const C = c.cookie;

  check("partner cannot create partner invite -> 409", (await post("/api/invites", { kind: "partner" }, B)).status === 409);
  check("owner cannot pair twice -> 409", (await post("/api/invites", { kind: "partner" }, A)).status === 409);

  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const fid = randomUUID();
  const up = await req("POST", "/api/files/" + fid + "?name=pic.png", { body: png, cookie: A, origin: BASE, type: "application/octet-stream" });
  check("png upload accepted", up.status === 200);
  const got = await req("GET", "/api/files/" + fid, { cookie: A });
  check("owner fetches own file -> 200 image/png", got.status === 200 && got.res.headers.get("content-type") === "image/png");
  check("file without cookie -> 401", (await req("GET", "/api/files/" + fid)).status === 401);
  check("file from other space -> 404", (await req("GET", "/api/files/" + fid, { cookie: C })).status === 404);

  const pnote = await post("/api/items", { id: randomUUID(), kind: "note", body: "from partner" }, B);
  const pnoteId = pnote.status === 200 ? (await pnote.res.json()).id : null;
  const state = await req("GET", "/api/state", { cookie: A }).then((r) => r.res.json());
  check("partner note visible to owner", !!pnoteId && state.items.some((i) => i.id === pnoteId));
  const sb = await req("GET", "/api/state", { cookie: B }).then((r) => r.res.json());
  const sc = await req("GET", "/api/state", { cookie: C }).then((r) => r.res.json());
  check("space A has 2 people", sb.people.length === 2);
  check("space B isolated (1 person, 0 items)", sc.people.length === 1 && sc.items.length === 0);

  let limited = 0;
  for (let i = 0; i < 20; i++) {
    const r = await post("/api/invites", { kind: "device" }, A);
    if (r.status === 429) limited++;
  }
  check("rate limiter engages (429s in burst)", limited > 0);

  const wsTest = (headers) =>
    new Promise((resolve) => {
      const s = new WebSocket("ws://localhost:" + PORT + "/live", { headers });
      const t = setTimeout(() => {
        try { s.terminate(); } catch {}
        resolve(false);
      }, 4000);
      s.on("open", () => {
        clearTimeout(t);
        s.close();
        resolve(true);
      });
      s.on("close", () => { clearTimeout(t); resolve(false); });
      s.on("error", () => {});
    });
  check("websocket without cookie rejected", !(await wsTest({ origin: BASE })));
  check("websocket with foreign Origin rejected", !(await wsTest({ cookie: A, origin: "https://evil.test" })));
  check("websocket with cookie + Origin accepted", await wsTest({ cookie: A, origin: BASE }));
} finally {
  if (child) child.kill();
  if (DATA) rmSync(DATA, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);