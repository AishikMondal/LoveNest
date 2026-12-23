import { portrait } from "./portrait.js";
import express from "express";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import { createHash, randomBytes, randomUUID as uid } from "node:crypto";
import { readFileSync } from "node:fs";
import { WebSocketServer } from "ws";
import { z } from "zod";
import { entry, fields, name, day, streak, fileType } from "./domain.js";
const hash = (x) => createHash("sha256").update(x).digest("hex");
function check(ok, message = "Unavailable", status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export function createApp({
  file = ":memory:",
  origin = "http://localhost:4310",
  key = "",
  demo = false,
  clock = Date.now,
} = {}) {
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL("schema.sql", import.meta.url), "utf8"));
  const one = (q, ...p) => db.prepare(q).get(...p),
    all = (q, ...p) => db.prepare(q).all(...p),
    run = (q, ...p) => db.prepare(q).run(...p);
  function atomic(f) {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = f();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  }
  const app = express(),
    server = createServer(app),
    wss = new WebSocketServer({ noServer: true, maxPayload: 256 });
  const secure = origin.startsWith("https:");
  if (secure) app.set("trust proxy", "loopback");
  const cookie = secure ? "__Host-nest" : demo ? "nestPreview" : "nest";
  function auth(req) {
    const token = req.headers.cookie
      ?.split(/; */)
      .find((c) => c.startsWith(cookie + "="))
      ?.split("=")[1];
    return (
      token &&
      one(
        "SELECT p.*,d.id device FROM devices d JOIN people p ON p.id=d.person WHERE token=? AND expires>?",
        hash(token),
        clock(),
      )
    );
  }
  function notify(space) {
    const clients = [...wss.clients].filter(
      (c) => c.user.space === space && c.readyState === 1,
    );
    const msg = JSON.stringify({
      online: [...new Set(clients.map((c) => c.user.id))],
    });
    for (const c of clients) c.send(msg);
  }
  server.on("upgrade", (req, socket, head) => {
    if (req.url != "/live" || req.headers.origin !== origin)
      return socket.destroy();
    const user = auth(req);
    if (!user) return socket.destroy();
    wss.handleUpgrade(req, socket, head, (c) => {
      c.user = user;
      c.ok = true;
      c.on("pong", () => (c.ok = true));
      c.on("error", () => c.terminate());
      c.on("close", () => notify(user.space));
      notify(user.space);
    });
  });
  const timer = setInterval(() => {
    for (const c of wss.clients) {
      if (
        !c.ok ||
        !one(
          "SELECT 1 FROM devices WHERE id=? AND expires>?",
          c.user.device,
          clock(),
        )
      )
        c.terminate();
      else {
        c.ok = false;
        c.ping();
      }
    }
  }, 25000);
  timer.unref();
  function revoke(id) {
    run(
      `DELETE FROM invites WHERE person=(SELECT person FROM devices WHERE id=?)`,
      id,
    );
    run("DELETE FROM devices WHERE id=?", id);
    for (const c of wss.clients) if (c.user.device === id) c.close(4001);
  }
  app.use(
    helmet({
      strictTransportSecurity: secure,
      contentSecurityPolicy: {
        directives: {
          "upgrade-insecure-requests": secure ? [] : null,
          "connect-src": ["'self'", origin.replace(/^http/, "ws")],
          "script-src": ["'self'"],
          "img-src": ["'self'", "blob:", "data:"],
        },
      },
    }),
  );
  app.use(
    "/api",
    (req, res, next) => {
      res.set("Cache-Control", "no-store");
      // Origin is a forbidden header name: browsers set it automatically for
      // cross-origin requests but omit it for same-origin requests. Only reject
      // when a cross-origin Origin is present and doesn't match our origin.
      if (req.method !== "GET" && req.headers.origin && req.headers.origin !== origin)
        return res.status(403).json({ error: "Check the server origin." });
      next();
    },
    express.json({ limit: "12kb" }),
  );
  app.get("/api/docs", (req, res) =>
    res.sendFile("api.html", { root: "dist" }),
  );
  app.get("/api/health", (req, res) =>
    res.json({ ok: one("SELECT 1 n").n === 1, locked: !!key }),
  );
  const gate = rateLimit({
    windowMs: 60000,
    limit: 16,
    message: { error: "Try again in a minute." },
  });
  app.post("/api/start", gate, (req, res) => {
    check(!auth(req), "Already signed in", 409);
    const { code, label, display, password } = z
      .object({
        code: z.string().trim().toUpperCase().max(20).default(""),
        label: name,
        display: name.optional(),
        password: z.string().max(200).optional(),
      })
      .parse(req.body);
    const token = randomBytes(32).toString("hex");
    const space = atomic(() => {
      let space = uid(),
        person = uid(),
        role = "owner";
      if (code) {
        const invite = one(
          "SELECT i.*,p.space FROM invites i JOIN people p ON i.person=p.id WHERE i.token=? AND i.expires>?",
          hash(code),
          clock(),
        );
        check(invite, "Invalid or expired invitation", 403);
        check(
          (invite.kind === "device") === !display,
          "Select the matching invite type",
          400,
        );
        run("DELETE FROM invites WHERE token=?", hash(code));
        space = invite.space;
        role = "partner";
        if (invite.kind === "device") person = invite.person;
        else
          check(
            !one(
              "SELECT 1 FROM people WHERE space=? AND role='partner'",
              space,
            ),
            "Already paired",
            409,
          );
      } else {
        check(
          !key || password === key,
          "A valid server setup key is required",
          403,
        );
        run("INSERT INTO spaces VALUES (?,?)", space, clock());
      }
      if (!one("SELECT 1 FROM people WHERE id=?", person))
        run(
          "INSERT INTO people(id,space,role,name) VALUES(?,?,?,?)",
          person,
          space,
          role,
          name.parse(display ?? label),
        );
      run(
        "INSERT INTO devices VALUES(?,?,?,?,?)",
        uid(),
        person,
        hash(token),
        label,
        clock() + 180 * 86400000,
      );
      return space;
    });
    res
      .cookie(cookie, token, {
        httpOnly: true,
        sameSite: "strict",
        secure,
        maxAge: 180 * 86400000,
      })
      .json({ ok: true });
    notify(space);
  });
  app.use("/api", (req, res, next) => {
    req.u = auth(req);
    if (!req.u)
      return res.status(401).json({ error: "Please connect this device." });
    next();
  });
  app.get("/api/state", ({ u }, res) => {
    const completed = all(
      "SELECT day FROM days WHERE space=? GROUP BY day HAVING count(*)=2",
      u.space,
    );
    res.json({
      me: u.id,
      device: u.device,
      people: all(
        "SELECT p.*,r.revision AS portrait FROM people p LEFT JOIN portraits r ON p.id=r.person WHERE p.space=? ORDER BY p.role",
        u.space,
      ),
      devices: all(
        "SELECT id,label,expires FROM devices WHERE person=? AND expires>?",
        u.id,
        clock(),
      ),
      items: all(
        "SELECT * FROM items WHERE space=? AND removed=0 ORDER BY created DESC,rowid DESC",
        u.space,
      ),
      streak: streak(new Set(completed.map((x) => x.day)), clock()),
      today: all(
        "SELECT person FROM days WHERE space=? AND day=?",
        u.space,
        day(clock()),
      ).map((x) => x.person),
    });
  });
  app.post("/api/invites", gate, ({ u, body }, res) => {
    const kind = z.enum(["device", "partner"]).parse(body.kind);
    if (kind === "partner")
      check(
        u.role === "owner" &&
          !one(
            "SELECT 1 FROM people WHERE space=? AND role='partner'",
            u.space,
          ),
        "Already paired",
        409,
      );
    const code = randomBytes(6).toString("hex").toUpperCase(),
      expires = clock() + 600000;
    run(
      "INSERT OR REPLACE INTO invites VALUES(?,?,?,?)",
      hash(code),
      u.id,
      kind,
      expires,
    );
    res.json({ code, expires });
  });
  app.delete("/api/devices/:id", ({ u, params }, res) => {
    check(
      one("SELECT 1 FROM devices WHERE id=? AND person=?", params.id, u.id),
      "Unknown device",
      404,
    );
    revoke(params.id);
    res.json({ ok: true });
    notify(u.space);
  });
  app.delete("/api/partner", ({ u }, res) => {
    check(u.role === "owner", "Owner only", 403);
    const p = one(
      "SELECT id FROM people WHERE space=? AND role='partner'",
      u.space,
    );
    check(p);
    for (const d of all("SELECT id FROM devices WHERE person=?", p.id))
      revoke(d.id);
    run("DELETE FROM days WHERE space=?", u.space);
    run("DELETE FROM people WHERE id=?", p.id);
    notify(u.space);
    res.json({ ok: true });
  });
  function item(u, id) {
    const it = one(
      "SELECT * FROM items WHERE id=? AND space=? AND removed=0",
      id,
      u.space,
    );
    check(it, "Item unavailable", 404);
    return it;
  }
  app.put(
    "/api/profile/photo",
    rateLimit({ limit: 15, windowMs: 60000 }),
    express.raw({ type: "application/octet-stream", limit: "5mb" }),
    async (req, res) => {
      const bytes = await portrait(req.body);
      const u = auth(req);
      check(u && u.device === req.u.device, "Reconnect this device.", 401);
      const revision = uid();
      atomic(() => {
        run(
          "INSERT OR REPLACE INTO portraits(person,revision,bytes) VALUES(?,?,?)",
          u.id,
          revision,
          bytes,
        );
        run("UPDATE people SET avatar=NULL WHERE id=?", u.id);
      });
      res.json({ revision });
      notify(u.space);
    },
  );
  app.get("/api/portraits/:revision", ({ u, params }, res) => {
    const photo = one(
      "SELECT r.bytes FROM portraits r JOIN people p ON p.id=r.person WHERE p.space=? AND r.revision=?",
      u.space,
      params.revision,
    );
    check(photo, "Photo unavailable", 404);
    res.type("image/webp").send(Buffer.from(photo.bytes));
  });
  app.patch("/api/profile", ({ u, body }, res) => {
    const patch = z
      .object({ name: name.optional(), avatar: z.uuid().nullable().optional() })
      .strict()
      .parse(body);
    check(
      patch.name !== undefined || patch.avatar !== undefined,
      "Choose a profile change.",
    );
    atomic(() => {
      if (patch.name !== undefined)
        run("UPDATE people SET name=? WHERE id=?", patch.name, u.id);
      if (patch.avatar !== undefined) {
        if (patch.avatar) check(item(u, patch.avatar).kind === "photo");
        run("DELETE FROM portraits WHERE person=?", u.id);
        run("UPDATE people SET avatar=? WHERE id=?", patch.avatar, u.id);
      }
    });
    res.json({ ok: true });
    notify(u.space);
  });
  function record(u) {
    run(
      "INSERT OR IGNORE INTO days VALUES(?,?,?)",
      u.space,
      u.id,
      day(clock()),
    );
  }
  function add(u, it, bytes, mime) {
    atomic(() => {
      const prev = one("SELECT space,author FROM items WHERE id=?", it.id);
      if (prev) {
        check(
          prev.space === u.space && prev.author === u.id,
          "ID conflict",
          409,
        );
        return;
      }
      check(
        one("SELECT count(*) n FROM items WHERE space=? AND removed=0", u.space)
          .n < 1500,
        "Archive full. Delete some items first.",
        409,
      );
      check(it.kind !== "date" || it.eventTime, "Choose a date");
      if (bytes)
        check(
          one(
            "SELECT coalesce(sum(size),0) n FROM items WHERE space=? AND removed=0",
            u.space,
          ).n +
            bytes.length <=
            256 * 1024 ** 2,
          "256 MB space limit reached",
          413,
        );
      run(
        "INSERT INTO items(id,space,author,editor,kind,body,color,eventTime,created,updated,size,mime) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
        it.id,
        u.space,
        u.id,
        u.id,
        it.kind,
        it.body,
        it.color || "rose",
        it.eventTime ?? null,
        clock(),
        clock(),
        bytes?.length || 0,
        mime || null,
      );
      if (bytes) run("INSERT INTO media VALUES(?,?)", it.id, bytes);
      record(u);
    });
    notify(u.space);
  }
  app.post("/api/items", ({ u, body }, res) => {
    const it = entry.parse(body);
    add(u, it);
    res.json({ id: it.id });
  });
  app.patch("/api/items/:id", ({ u, body, params }, res) => {
    const it = item(u, params.id),
      f = fields.parse(body);
    check(["note", "goal", "date"].includes(it.kind));
    check(it.kind !== "date" || f.eventTime, "Choose a date");
    check(
      body.version === it.version,
      "This changed on another device. Copy your draft and reopen the latest version.",
      409,
    );
    atomic(() => {
      run(
        "UPDATE items SET body=?,color=?,eventTime=?,done=?,updated=?,version=version+1,editor=? WHERE id=?",
        f.body,
        f.color,
        f.eventTime,
        Number(f.done),
        clock(),
        u.id,
        it.id,
      );
      record(u);
    });
    notify(u.space);
    res.json({ ok: true });
  });
  app.delete("/api/items/:id", ({ u, params, query }, res) => {
    const it = item(u, params.id);
    check(
      Number(query.version) === it.version,
      "Changed elsewhere. Refresh and retry.",
      409,
    );
    atomic(() => {
      run("DELETE FROM media WHERE id=?", it.id);
      run("UPDATE items SET removed=1,body='',size=0 WHERE id=?", it.id);
      run("UPDATE people SET avatar=NULL WHERE avatar=?", it.id);
    });
    notify(u.space);
    res.json({ ok: true });
  });
  app.post(
    "/api/files/:id",
    express.raw({ limit: "5mb", type: "application/octet-stream" }),
    ({ u, body, params, query }, res) => {
      const filename = z
        .string()
        .min(1)
        .max(120)
        .regex(/^[\p{L}\p{M}\p{N} _().-]+$/u)
        .parse(query.name);
      const mime = fileType(body, filename);
      check(mime, "Choose a valid JPEG, PNG, PDF or UTF-8 text file", 415);
      const id = z.uuid().parse(params.id);
      add(
        u,
        {
          id,
          body: filename,
          kind: mime.startsWith("image/") ? "photo" : "file",
        },
        body,
        mime,
      );
      res.json({ id });
    },
  );
  app.get("/api/files/:id", ({ u, params, query }, res) => {
    const it = item(u, params.id);
    check(it.mime, "Missing file", 404);
    if (it.kind !== "photo" || query.save) res.attachment(it.body);
    res
      .set("Content-Type", it.mime)
      .send(
        Buffer.from(one("SELECT bytes FROM media WHERE id=?", it.id).bytes),
      );
  });
  app.use(express.static("dist"));
  app.use((err, req, res, next) => {
    const status = err instanceof z.ZodError ? 400 : err.status || 500;
    if (status >= 500) console.error(err.code || "Unexpected error");
    res.status(status).json({
      error:
        status >= 500
          ? "Server error"
          : status === 413
            ? "Storage or upload limit exceeded"
            : err instanceof z.ZodError
              ? "Check required fields, filename and length."
              : err.message,
    });
  });
  return {
    server,
    db,
    close: () => {
      clearInterval(timer);
      for (const c of wss.clients) c.terminate();
      server.close();
      db.close();
    },
  };
}
