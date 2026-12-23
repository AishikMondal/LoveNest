// Isolated test server for destructive pairing tests.
// Uses a disposable in-memory database — never touches production.
import { createApp } from "../server/app.js";
import { once } from "node:events";

const origin = "http://localhost:4399";
const app = createApp({ clock: () => Date.now(), origin, key: "test-key-123456789012345678901234" });
app.server.listen(4399, "127.0.0.1");
await once(app.server, "listening");
console.log("Test server listening on http://127.0.0.1:4399");

// Keep process alive
setInterval(() => {}, 3600000);