# LoveNest ♡

A shared desk for two. Pin a note beside your work, send a bouncing heart from a phone, or put the next movie night on your calendar.

![Running demo](docs/dashboard.png)

[Profile photo controls](docs/profile.png) · [Phone view](docs/mobile.png) · [Three.js heart](docs/heart.png) · [Hosting](deploy/README.md) · [Windows handoff](OPENCODE.md)

## Try it on Windows

Extract the whole LoveNest folder. Open PowerShell there, alongside package.json. Use Node.js 24 LTS (24.14 or newer) and npm. Do not open index.html directly.

```powershell
npm ci
npm test
npm run build
npm run demo
```

Visit http://localhost:4311 for the populated demo. Alex and Mia, their notes, history and streak exist only in this separate demo. There are no bundled personal photos. All changes disappear when the demo server exits. Only Alex signs in automatically. Stop it with Ctrl+C. To see the sample space in Electron too, leave it running and use a second terminal.

```powershell
$env:LOVENEST_URL = "http://localhost:4311"
npm run desktop
```

Quit from the tray when finished. Close that second terminal or remove the override with `Remove-Item Env:LOVENEST_URL`.

## Start your own space

Run `npm start` after the build. Leave the server running. In a second terminal in this folder, run `npm run desktop`. The first desktop launch may download Electron. A browser can open http://localhost:4310 as well. The first page asks for your profile. Demo and real spaces use different sessions.

1. Create your space in Electron. Choose **Invite partner**. Open the website in a separate browser profile or private window and choose **Join partner**. Enter a second name and the code within ten minutes. One partner per space.
2. To add a phone to an existing profile, use **Link my device** on that profile. On the phone choose **Link device**. A device code gives the same access as your own account. Keep it to yourself. Use the hosting guide first for phone access. Localhost on the phone points at the phone.
3. Send a note from the second profile. Closing the dashboard leaves the tray and widgets active. Right-click the tray icon for hide, pause, server selection or quit. Reopen the dashboard by clicking the tray icon. Pin existing notes and photos from their detail views. Hover for size and dismiss controls. Drag the widget body. Dismissing never deletes shared data.
4. Share JPEG, PNG, PDF or UTF-8 text up to 5 MiB each. The space holds 256 MiB of active uploads and 1,500 active items. Choose a profile picture during signup, or click your own portrait → Add profile photo → Save profile. JPG, PNG and WebP portraits up to 5 MiB and 25 megapixels are center cropped to 384 pixels. They are visible to your partner and stay out of the album. Change or remove a portrait in Settings. You can also select an existing album photo as your avatar. Find documents under Our Space. Use Photos for images.
5. Calendar records instants and displays local time. Together counts consecutive India calendar days when both people created or edited something. Yesterday's streak survives until today ends. Viewing alone does not count.

## Distributing the web server through npm

The repository root is private to npm. After a production build, run `npm run stage:server -- @your-npm-user/lovenest-server` to prepare a separate package directory in release/. Use your actual npm account scope. Pack that directory using `npm pack ./release/server-XXXXXX --pack-destination release` with the generated folder name. Install and run the tarball in a clean directory before publishing. Its lovenest-server command starts the local website on port 4310. It stores data in ~/.lovenest unless LOVENEST_DATA is set to an absolute directory. Publishing source or npm files does not create an online service. Remote access still requires the deployment in deploy/README.md.

## Windows distribution

Run `npm run dist:win` on Windows x64 or use the manual Windows installer workflow in GitHub Actions. Output goes to release/. The installer is unsigned unless you configure signing. This is a client installer. Its dashboard loads from the selected server, which must be running. A hosted setup requires no Node.js on partner devices. Use **Connect to server…** in the tray to save the bare HTTPS origin, then restart. Use only a server you control and trust. The LOVENEST_URL environment variable overrides the saved selection.

Only the desktop client can show native widgets. Incoming partner notes, photos and hearts pop up by default after the initial sync. Up to four widgets stay visible, including one animated heart. Disable auto popups in Settings before screen sharing. Windows can hide floating windows during Show Desktop or exclusive full-screen apps. Quiet startup is intended for the installed build.

## Engineering notes

- **One service** serves compiled React at /, JSON under /api, and a WebSocket at /live. Visit [API guide](http://localhost:4310/api/docs) and [health](http://localhost:4310/api/health). Read public/api.html for an offline copy of the contract. No separate socket hosting provider is required.
- **Consistency** comes from SQLite transactions, uniqueness constraints for the two roles, and optimistic versions. The server checks membership before each read and write. Pairing consumes the code and creates a session in one transaction. Two people saving the same version get one accepted edit and one explicit conflict. Keep your draft and reopen the latest version.
- **Delivery** uses committed state as the source of truth. After a commit the server signals the pair to refresh. Clients refetch after reconnect, visibility changes and once a minute. UUIDs deduplicate retried creates. Deleted item IDs remain as tombstones to prevent accidental recreation. This deliberately favors simple recovery over sending a change log. A single process holds presence in memory.
- **Privacy** uses 180-day HttpOnly device cookies, hashed session and invitation tokens, exact origin checks, scoped reads, validated IPC and a sandboxed renderer. Invites expire after ten minutes. Removing a partner ends their sessions but keeps shared history, which future partners can see. Revoke devices under Settings. There is no email recovery. Link another device before clearing browser storage. If all sessions expire or are lost, administrator intervention is needed.
- **Storage** uses node:sqlite in WAL mode. The database in data/ also stores private attachment bytes, so one backup covers both. Stop the server before copying the whole data folder or use SQLite's online backup. Keep backups private. Archive deletion is logical for metadata, and server operators can read content. There is no end-to-end encryption or malware scanning.
- **Offline limits** apply. Newly composed notes can queue in localStorage on network failure while the page stays loaded. Other mutations require connectivity. A cold start requires a reachable server. A queued draft is local plaintext. There is no push delivery while the app is fully quit.
- **Scope** is a small private deployment. Full snapshots and synchronous SQLite operations are reasonable here. Measure response time and storage before growing. Moving to multiple servers requires shared event delivery, a shared database and private object storage. File checks validate signatures or text, not arbitrary document safety.

## Verification

The web production build, five integration tests and a Chromium test with independent desktop and phone-sized browser sessions passed in Linux. The browser test covered profile upload, replace, remove, live partner updates, invite, join, note, heart, album photo, reload and viewport width. The Three.js module loads on demand. Vite reports a size advisory for that module. Windows native behavior, installer signing, an actual phone, a hosted domain and long-run CPU/memory still need validation. Never include private data in screenshots or repository commits.

The heart geometry, logo and garden illustrations are included. Nunito and Caveat are served locally through Fontsource. Dependency licenses remain with their respective owners.
