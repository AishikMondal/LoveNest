import { join } from "node:path";
import { mkdirSync } from "node:fs";
import { createApp } from "./app.js";
const port = Number(process.env.PORT || 4310);
const origin = process.env.PUBLIC_ORIGIN || "http://localhost:" + port;
const key = process.env.CREATE_KEY;
const host = process.env.BIND || "127.0.0.1";
if (new URL(origin).origin !== origin)
  throw Error("Use a bare origin, without trailing slash");
if (
  (host !== "127.0.0.1" || origin !== "http://localhost:" + port) &&
  (!key || key.length < 20 || !origin.startsWith("https:"))
)
  throw Error(
    "Remote service requires HTTPS PUBLIC_ORIGIN and a CREATE_KEY (20+ characters)",
  );
const data = process.env.LOVENEST_DATA || "data";
mkdirSync(data, { recursive: true, mode: 0o700 });
const app = createApp({ file: join(data, "lovenest.sqlite"), origin, key });
app.server.listen(port, host, () =>
  console.log("LoveNest is ready at " + origin),
);
