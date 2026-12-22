// Isolated preview in memory. This process never opens the real database.
import { createApp } from "./app.js";
import { randomUUID, createHash } from "node:crypto";

import { day } from "./domain.js";
const origin = "http://localhost:4311",
  { db, server } = createApp({ origin, demo: true });
const run = (sql, ...args) => db.prepare(sql).run(...args);
const now = Date.now(),
  space = randomUUID(),
  a = randomUUID(),
  b = randomUUID(),
  token = randomUUID();
run("INSERT INTO spaces VALUES(?,?)", space, now);
for (const [id, name, role] of [
  [a, "Alex", "owner"],
  [b, "Mia", "partner"],
]) {
  run("INSERT INTO people VALUES(?,?,?,?,?)", id, space, role, name, null);
  for (let i = 0; i < 127; i++)
    run("INSERT INTO days VALUES(?,?,?)", space, id, day(now - i * 86400000));
}
run(
  "INSERT INTO devices VALUES(?,?,?,?,?)",
  randomUUID(),
  a,
  createHash("sha256").update(token).digest("hex"),
  "Preview",
  now + 86400000,
);

for (const [i, [kind, body, color]] of [
  ["note", "Coffee date\nthis Saturday? ♡", "lemon"],
  ["note", "You make\nevery day happier", "rose"],
  ["note", "Don’t forget:\nour movie night!", "lilac"],
  ["note", "Proud of\nyou, always! ♡", "peach"],
  ["date", "Movie Night", "rose"],
  ["goal", "Watch a sunrise", "lemon"],
  ["goal", "Try pottery", "rose"],
  ["goal", "Picnic for two", "peach"],
].entries()) {
  const id = i % 2 ? a : b;
  run(
    "INSERT INTO items(id,space,author,editor,kind,body,color,created,updated,eventTime,done) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    randomUUID(),
    space,
    id,
    id,
    kind,
    body,
    color,
    now - i,
    now - i,
    kind === "date" ? new Date(now + 86400000 * 4).setHours(20, 0, 0, 0) : null,
    i === 5 || i === 6 ? 1 : 0,
  );
}
server.prependListener("request", (req, res) => {
  if (req.url === "/")
    res.setHeader(
      "Set-Cookie",
      "nestPreview=" + token + "; HttpOnly; Path=/; SameSite=Strict",
    );
});
server.listen(4311, "127.0.0.1", () =>
  console.log("Temporary preview at " + origin),
);
