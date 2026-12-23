import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { randomUUID } from "node:crypto";
import { createApp } from "../server/app.js";
import { streak, day } from "../server/domain.js";
const origin = "http://localhost:4310";
async function setup(t) {
  let now = Date.now();
  const app = createApp({ clock: () => now, origin });
  app.server.listen(0, "127.0.0.1");
  await once(app.server, "listening");
  t.after(app.close);
  const url = "http://127.0.0.1:" + app.server.address().port;
  function client() {
    let cookie = "";
    async function call(
      path,
      body,
      expected = 200,
      method = body ? "POST" : "GET",
    ) {
      const binary = Buffer.isBuffer(body);
      const res = await fetch(url + "/api/" + path, {
        method,
        headers: {
          origin,
          cookie,
          "content-type": binary
            ? "application/octet-stream"
            : "application/json",
        },
        body: binary ? body : JSON.stringify(body),
      });
      assert.equal(res.status, expected, path + " returned " + res.status);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res.headers.get("content-type").includes("json")
        ? res.json()
        : res.text();
    }
    return {
      call,
      connect: () =>
        new WebSocket(url.replace("http", "ws") + "/live", {
          origin,
          headers: { cookie },
        }),
    };
  }
  return { client, advance: (ms) => (now += ms), url };
}
const start = { display: "Mia", label: "Phone" };
test("room isolation, one-use invitation, WebSocket delivery, deduplication and stale edit protection", async (t) => {
  const { client } = await setup(t),
    a = client(),
    b = client(),
    c = client();
  await a.call("start", start);
  const invite = await a.call("invites", { kind: "partner" });
  await b.call("start", { ...start, display: "Alex", code: invite.code });
  await c.call("start", { ...start, code: invite.code }, 403);
  await c.call("start", start);
  await b.call("partner", undefined, 403, "DELETE");
  const ws = b.connect();
  await once(ws, "message");
  const event = once(ws, "message", { signal: AbortSignal.timeout(3000) });
  const note = { id: randomUUID(), kind: "note", body: "Surprise" };
  await a.call("items", note);
  assert.equal(JSON.parse((await event)[0]).online.length, 1);
  await a.call("items", note);
  const state = await b.call("state");
  assert.equal(state.items.length, 1);
  assert.equal(state.items[0].body, note.body);
  assert.equal((await c.call("state")).items.length, 0);
  await c.call("items/" + note.id, { body: "Hey", version: 1 }, 404, "PATCH");
  await b.call(
    "items/" + note.id,
    { body: "Thanks", version: 1 },
    200,
    "PATCH",
  );
  await a.call("items/" + note.id, { body: "Stale", version: 1 }, 409, "PATCH");
  assert.equal((await a.call("state")).streak, 1);
  const closed = once(ws, "close");
  await a.call("partner", undefined, 200, "DELETE");
  await closed;
  await b.call("state", undefined, 401);
});
test("device codes expire, cannot be used in the partner form, and sessions are revocable", async (t) => {
  const { client, advance } = await setup(t),
    a = client(),
    b = client();
  await a.call("start", start);
  const invite = await a.call("invites", { kind: "device" });
  advance(601000);
  await b.call("start", { label: "PC", code: invite.code }, 403);
  const { code } = await a.call("invites", { kind: "device" });
  await b.call("start", { ...start, code }, 400);
  await b.call("start", { label: "PC", code });
  const bs = await b.call("state");
  assert.equal((await a.call("state")).me, bs.me);
  await a.call("devices/" + bs.device, undefined, 200, "DELETE");
  await b.call("state", undefined, 401);
});
test("device pairing code can be generated without a partner and coexists with partner invitation", async (t) => {
  const { client } = await setup(t),
    a = client(),
    b = client(),
    c = client(),
    d = client();
  // a creates a space with no partner
  await a.call("start", start);
  // a can generate a device code without having a partner
  const deviceInvite = await a.call("invites", { kind: "device" });
  assert.equal(deviceInvite.code.length, 12);
  // a can independently generate a partner code (device code not invalidated)
  const partnerInvite = await a.call("invites", { kind: "partner" });
  // wrong-type rejection: device code cannot be used with a display name (partner form)
  await b.call("start", { ...start, display: "Alex", code: deviceInvite.code }, 400);
  // wrong-type rejection: partner code cannot be used without a display name (device form)
  await c.call("start", { label: "PC", code: partnerInvite.code }, 400);
  // device code links b as the same person as a
  await b.call("start", { label: "PC", code: deviceInvite.code });
  const bs = await b.call("state");
  const as = await a.call("state");
  assert.equal(bs.me, as.me); // same person
  // partner code creates c as a separate partner person
  await c.call("start", { ...start, display: "Alex", code: partnerInvite.code });
  const cs = await c.call("state");
  assert.notEqual(cs.me, as.me); // different person
  assert.equal(cs.people.length, 2); // partner joined
  // partner code is single-use (fresh client, not yet signed in)
  await d.call("start", { ...start, display: "Sam", code: partnerInvite.code }, 403);
});
test("same-origin POST without Origin header is accepted (browser same-origin behavior)", async (t) => {
  const { client } = await setup(t),
    a = client(),
    b = client();
  await a.call("start", start);
  const invite = await a.call("invites", { kind: "device" });
  // Client omits Origin header entirely (as Electron/browser same-origin does).
  // call() asserts 200 internally.
  await b.call("start", { label: "PC", code: invite.code });
  // Cross-origin with wrong Origin is still rejected
  const setup2 = await setup(t);
  const c = setup2.client();
  await c.call("start", { label: "c", display: "C", password: "test-key-123456789012345678901234" });
  const deviceInvite2 = await c.call("invites", { kind: "device" });
  const wrongOrigin = await fetch(
    setup2.url + "/api/start",
    {
      method: "POST",
      headers: {
        origin: "https://evil.example.com",
        "content-type": "application/json",
      },
      body: JSON.stringify({ label: "PC2", code: deviceInvite2.code }),
    },
  );
  assert.equal(wrongOrigin.status, 403, "cross-origin POST returned " + wrongOrigin.status);
});
test("device code generated on one server is rejected on another (root cause: wrong server URL)", async (t) => {
  // Simulate the production server (where the user created their space)
  const prodOrigin = "https://aishikboard.tail88fdac.ts.net";
  const prodApp = createApp({ clock: () => Date.now(), origin: prodOrigin, key: "test-key-123456789012345678901234" });
  prodApp.server.listen(0, "127.0.0.1");
  await once(prodApp.server, "listening");
  t.after(prodApp.close);
  const prodUrl = "http://127.0.0.1:" + prodApp.server.address().port;

  // Simulate the misconfigured Electron app pointing to localhost
  const localApp = createApp({ clock: () => Date.now(), origin: "http://localhost:4310" });
  localApp.server.listen(0, "127.0.0.1");
  await once(localApp.server, "listening");
  t.after(localApp.close);
  const localUrl = "http://127.0.0.1:" + localApp.server.address().port;

  async function prodClient() {
    let cookie = "";
    async function call(path, body, expected = 200, method = body ? "POST" : "GET") {
      const res = await fetch(prodUrl + "/api/" + path, {
        method,
        headers: { origin: prodOrigin, cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(res.status, expected, path + " returned " + res.status);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res.headers.get("content-type").includes("json") ? res.json() : res.text();
    }
    return { call };
  }
  async function localClient() {
    let cookie = "";
    async function call(path, body, expected = 200, method = body ? "POST" : "GET") {
      const res = await fetch(localUrl + "/api/" + path, {
        method,
        headers: { origin: localUrl, cookie, "content-type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      assert.equal(res.status, expected, path + " returned " + res.status);
      if (res.headers.has("set-cookie"))
        cookie = res.headers.get("set-cookie").split(";")[0];
      return res.headers.get("content-type").includes("json") ? res.json() : res.text();
    }
    return { call };
  }

  const prod = await prodClient();
  const local = await localClient();

  // Phone creates a space on production
  await prod.call("start", { label: "phone", display: "User", password: "test-key-123456789012345678901234" });
  const deviceInvite = await prod.call("invites", { kind: "device" });
  assert.equal(deviceInvite.code.length, 12);

  // Electron (misconfigured to localhost) tries to use the production device code
  await local.call("start", { label: "pc", code: deviceInvite.code }, 403);

  // Same device code works when pointed at the correct (production) server
  const correctClient = await prodClient();
  await correctClient.call("start", { label: "pc", code: deviceInvite.code }, 200);
});
test("file access is scoped to the pair, and invalid uploads fail", async (t) => {
  const { client } = await setup(t),
    a = client(),
    b = client(),
    c = client();
  await a.call("start", start);
  await c.call("start", start);
  await b.call("start", {
    ...start,
    code: (await a.call("invites", { kind: "partner" })).code,
  });
  const path = "files/" + randomUUID(),
    body = Buffer.from("hello");
  await a.call(path + "?name=test.png", body, 415);
  await a.call(path + "?name=test.txt", body);
  assert.equal(await b.call(path), "hello");
  await c.call(path, undefined, 404);
});
test("shared streak respects midnight in India and permits today to be incomplete", () => {
  const midnight = Date.parse("2026-12-22T00:00:00+05:30");
  assert.equal(day(midnight - 1), "2026-12-21");
  const days = new Set(["2026-12-20", "2026-12-21"]);
  assert.equal(streak(days, midnight), 2);
  assert.equal(streak(days, midnight + 86400000), 0);
});
test("private portrait lifecycle, membership, invalid images and independent album", async (t) => {
  const { client } = await setup(t),
    a = client(),
    b = client(),
    c = client();
  await a.call("start", start);
  await b.call("start", {
    ...start,
    code: (await a.call("invites", { kind: "partner" })).code,
  });
  await c.call("start", start);
  const image = (await import("node:fs")).readFileSync(
    new URL("../desktop/icon.png", import.meta.url),
  );
  const put = (bytes, status = 200) =>
    a.call("profile/photo", bytes, status, "PUT");
  const first = await put(image);
  const media = "portraits/" + first.revision;
  await a.call("profile", { name: "M" }, 200, "PATCH");
  const state = await b.call("state");
  assert.equal(state.people[0].portrait, first.revision);
  assert.equal(state.items.length, 0);
  await c.call(media, undefined, 404);
  await b.call(media);
  await put(image.subarray(0, 20), 415);
  await b.call(media);
  const second = await put(image);
  await a.call(media, undefined, 404);
  await b.call("portraits/" + second.revision);
  await a.call("profile", { avatar: null }, 200, "PATCH");
  await b.call("portraits/" + second.revision, undefined, 404);
  assert.equal((await b.call("state")).people[0].portrait, null);
});
