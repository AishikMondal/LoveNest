// Public-endpoint security + functional suite for a running LoveNest deployment.
// Usage (on the server host, so CREATE_KEY is read board-side and never printed):
//   node deploy/test-public.mjs /home/arduino/lovenest/lovenest.env
// Reads PUBLIC_ORIGIN and CREATE_KEY from the env file, exercises the FULL
// public path (TLS, Funnel, origin checks, WebSockets) and creates DISPOSABLE
// test spaces - wipe the data directory afterwards for a pristine deployment.
// Exits non-zero if any check fails.
import { readFileSync } from "node:fs";
import { randomBytes, randomUUID } from "node:crypto";
import { WebSocket } from "ws";

const envFile = process.argv[2];
if (!envFile) {
  console.error("usage: node deploy/test-public.mjs <env-file>");
  process.exit(2);
}
const env = Object.fromEntries(
  readFileSync(envFile, "utf8")
    .split("\n")
    .filter((l) => l.includes("=") && !l.trim().startsWith("#"))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()]),
);
const BASE = env.PUBLIC_ORIGIN;
const KEY = env.CREATE_KEY;
if (!BASE || !KEY) {
  console.error("env file must define PUBLIC_ORIGIN and CREATE_KEY");
  process.exit(2);
}

let pass = 0,
  fail = 0;
const check = (name, cond) => {
  cond ? pass++ : fail++;
  console.log((cond ? "PASS " : "FAIL ") + name);
};
const cookieOf = (res) => {
  const all = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  const c = all.find((s) => /^(__Host-)?nest=/.test(s));
  return { pair: c ? c.split(";")[0] : "", raw: c || "" };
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
  const c = cookieOf(res);
  return { status: res.status, cookie: c.pair, rawCookie: c.raw, res };
}
const post = (p, body, cookie, origin = BASE) => req("POST", p, { body, cookie, origin });

try {
  // --- public reachability + TLS (fetch fails outright on an invalid cert) ---
  const health = await fetch(BASE + "/api/health").then((r) => r.json());
  check("public HTTPS health ok (valid TLS cert)", health.ok === true);
  check("public instance locked (CREATE_KEY set)", health.locked === true);
  const root = await fetch(BASE + "/");
  check("frontend served over HTTPS", root.status === 200 && (await root.text()).length > 0);

  // --- unauthorized access rejection ---
  check("unauthenticated /api/state -> 401", (await req("GET", "/api/state")).status === 401);
  check("start without key -> 403", (await post("/api/start", { label: "x" })).status === 403);
  check("start wrong key -> 403", (await post("/api/start", { label: "x", password: "wrong" })).status === 403);
  check(
    "items with foreign Origin -> 403 (CSRF)",
    (await post("/api/items", { id: randomUUID(), kind: "note", body: "x" }, "", "https://evil.test")).status === 403,
  );

  // --- owner space + secure cookie attributes ---
  const a = await post("/api/start", { label: "pub-owner", display: "Owner", password: KEY });
  check("owner space created over public URL -> 200", a.status === 200);
  const A = a.cookie;
  check(
    "cookie is __Host- prefixed, Secure, HttpOnly, SameSite=Strict",
    a.rawCookie.startsWith("__Host-nest=") &&
      /;\s*Secure/i.test(a.rawCookie) &&
      /;\s*HttpOnly/i.test(a.rawCookie) &&
      /SameSite=Strict/i.test(a.rawCookie),
  );

  // --- partner pairing (single-use) ---
  const inv = await post("/api/invites", { kind: "partner" }, A);
  const code = inv.status === 200 ? (await inv.res.json()).code : "";
  check("owner created partner invite", !!code);
  const b = await post("/api/start", { code, label: "pub-partner", display: "Partner" });
  check("partner joined with code -> 200", b.status === 200);
  const B = b.cookie;
  check("invite code is single-use (reuse -> 403)", (await post("/api/start", { code, label: "p2", display: "P2" })).status === 403);
  check("partner cannot create partner invite -> 409", (await post("/api/invites", { kind: "partner" }, B)).status === 409);

  // --- notes + real-time synchronization over the public WebSocket ---
  const note = await post("/api/items", { id: randomUUID(), kind: "note", body: "public note" }, A);
  check("owner note -> 200", note.status === 200);
  const wsUrl = BASE.replace(/^http/, "ws") + "/live";
  let syncMsg = null;
  {
    const ws = new WebSocket(wsUrl, { headers: { cookie: B, origin: BASE } });
    const opened = await new Promise((res) => {
      ws.on("open", () => res(true));
      ws.on("error", () => res(false));
      setTimeout(() => res(false), 6000);
    });
    check("partner WebSocket accepted over wss", opened);
    if (opened) {
      ws.on("message", (m) => {
        try { syncMsg = JSON.parse(m.toString()); } catch { syncMsg = null; }
      });
      await post("/api/items", { id: randomUUID(), kind: "note", body: "sync probe" }, A);
      await new Promise((r) => setTimeout(r, 6000));
      ws.close();
    }
  }
  check("realtime sync: partner WS notified of owner change", !!syncMsg && Array.isArray(syncMsg.online));
  const stateB = await req("GET", "/api/state", { cookie: B }).then((r) => r.res.json());
  check("partner sees owner note via state", stateB.items.some((i) => i.body === "public note"));

  // --- photos: upload + private access ---
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
    "base64",
  );
  const fid = randomUUID();
  const up = await req("POST", "/api/files/" + fid + "?name=pic.png", { body: png, cookie: A, origin: BASE, type: "application/octet-stream" });
  check("png upload accepted over public URL", up.status === 200);
  const got = await req("GET", "/api/files/" + fid, { cookie: A });
  check("owner fetches own photo -> 200 image/png", got.status === 200 && got.res.headers.get("content-type") === "image/png");
  check("photo without cookie -> 401", (await req("GET", "/api/files/" + fid)).status === 401);

  // --- space isolation (second disposable space must not see the first) ---
  const c = await post("/api/start", { label: "pub-owner2", display: "Owner2", password: KEY });
  check("second space created -> 200", c.status === 200);
  check("file from other space -> 404", (await req("GET", "/api/files/" + fid, { cookie: c.cookie })).status === 404);

  // --- WebSocket auth enforcement ---
  const wsTest = (headers) =>
    new Promise((resolve) => {
      const s = new WebSocket(wsUrl, { headers });
      const t = setTimeout(() => { try { s.terminate(); } catch {} resolve(false); }, 6000);
      s.on("open", () => { clearTimeout(t); s.close(); resolve(true); });
      s.on("close", () => { clearTimeout(t); resolve(false); });
      s.on("error", () => {});
    });
  check("websocket without cookie rejected", !(await wsTest({ origin: BASE })));
  check("websocket with foreign Origin rejected", !(await wsTest({ cookie: A, origin: "https://evil.test" })));

  // --- rate limiting (last: it locks start/invite for the rest of the minute) ---
  let limited = 0;
  for (let i = 0; i < 20; i++) {
    const r = await post("/api/invites", { kind: "device" }, A);
    if (r.status === 429) limited++;
  }
  check("rate limiter engages through Funnel (429s in burst)", limited > 0);
} catch (e) {
  fail++;
  console.log("FAIL suite error:", e.message);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);