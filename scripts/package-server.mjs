// Build a separate allow-listed npm artifact. The Electron workspace stays private.
import {
  mkdirSync,
  copyFileSync,
  cpSync,
  readFileSync,
  writeFileSync,
  chmodSync,
  mkdtempSync,
} from "node:fs";
import { resolve } from "node:path";
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
const name = process.argv[2] || "lovenest-pair-server";
if (!/^(?:@[a-z0-9-]+\/)?[a-z][a-z0-9-]+$/.test(name))
  throw Error("Choose a lowercase npm package name");
mkdirSync("release", { recursive: true });
const dir = mkdtempSync(resolve("release/server-"));
mkdirSync(dir + "/server");
for (const file of [
  "main.js",
  "app.js",
  "domain.js",
  "portrait.js",
  "schema.sql",
])
  copyFileSync("server/" + file, dir + "/server/" + file);
cpSync("dist", dir + "/dist", { recursive: true });
writeFileSync(
  dir + "/package.json",
  JSON.stringify(
    {
      name,
      version: pkg.version,
      description:
        "Private spaces for two, with real-time notes, shared photos and a browser dashboard",
      type: "module",
      engines: pkg.engines,
      dependencies: pkg.dependencies,
      bin: { "lovenest-server": "cli.js" },
      files: ["server", "dist", "cli.js"],
    },
    null,
    2,
  ),
);
writeFileSync(
  dir + "/cli.js",
  `#!/usr/bin/env node
import {homedir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
if(process.argv.includes('--help')){
 console.log('lovenest-server starts the LoveNest API and website on http://localhost:4310. Set LOVENEST_DATA to override ~/.lovenest.')
 process.exit(0)
}
process.env.LOVENEST_DATA ||= join(homedir(),'.lovenest')
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
await import('./server/main.js')
`,
);
chmodSync(dir + "/cli.js", 0o755);
writeFileSync(
  dir + "/README.md",
  "# LoveNest server\n\nRun `npx " +
    name +
    "` with Node.js 24.14+. Open http://localhost:4310 and use a separate browser profile to try pairing. The API guide is at /api/docs. Persistent SQLite data lives in ~/.lovenest unless you set LOVENEST_DATA to an absolute directory. Back it up privately. This package runs the website and server. Native desktop widgets require the separate Electron client. The host can read content. Use HTTPS, PUBLIC_ORIGIN and a private CREATE_KEY for remote hosting. Do not expose the default localhost configuration.\n",
);
console.log(dir);
