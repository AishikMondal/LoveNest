// Deployment check: prove node:sqlite and the sharp native pipeline work on
// this host (run from the app root: node deploy/verify-arm64.mjs).
console.log("platform:", process.platform, process.arch, "node", process.version);
const { DatabaseSync } = await import("node:sqlite");
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE t(a)");
db.prepare("INSERT INTO t VALUES(?)").run(42);
console.log("node:sqlite OK -> row:", db.prepare("SELECT a FROM t").get().a);
db.close();
const sharp = (await import("sharp")).default;
console.log("sharp version:", sharp.versions.sharp);
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);
const webp = await sharp(png).resize(4, 4).webp().toBuffer();
console.log("sharp native pipeline OK -> webp bytes:", webp.length);