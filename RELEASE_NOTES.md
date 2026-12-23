LoveNest v0.2.0 — A shared desktop for two

## Features
- **Profile photos**: Upload, preview, replace, and remove during onboarding or in Settings. Independent partner portraits, separate from the shared album.
- **Photo album**: Upload JPEG/PNG images to the shared album with private access and persistence across restarts.
- **Device linking**: One-time device codes for linking phones/tablets, with revocable sessions under Settings.
- **Real-time sync**: WebSocket delivery for notes, hearts, photos, and profile updates across devices.
- **Concurrency control**: Optimistic locking with conflict detection on concurrent edits.
- **Streak tracking**: Consecutive India calendar days when both partners create or edit content.
- **Content types**: Notes, dates, goals, bouncing hearts, and file sharing (JPEG, PNG, PDF, UTF-8 text up to 5 MiB).
- **System tray**: Show/hide dashboard, pause/resume widgets, server selection, quiet startup, quit.
- **Desktop widgets**: Transparent borderless floating widgets for notes, photos, and animated Three.js hearts with drag, resize, pin, always-on-top, and position persistence.
- **Windows integration**: Startup opt-in, low idle resource usage, installer with server selection.
- **Security**: HttpOnly device cookies (180 days), hashed session/invitation tokens, exact origin checks, scoped reads, validated IPC, sandboxed renderer.
- **Storage**: SQLite WAL mode with transactions, attachment bytes in database for single-file backups.

## Installation
1. Download **LoveNest Setup 0.2.0.exe** (124 MB, unsigned)
2. Run the installer — it will install for the current user
3. Launch LoveNest from the Start Menu or desktop shortcut
4. On first launch, choose **Start your own space** and create your profile
5. Invite your partner using the pairing code (valid 10 minutes)
6. Both partners can now send notes, hearts, photos, and plan dates

## Requirements
- Windows 10/11 x64
- A running LoveNest server (local or hosted) — the installer includes the desktop client only
- For local use: run `npm start` after `npm run build` in the source directory, or use the published npm server package

## Verification
- SHA-256: 9DEB75F3DE73AB785523EA93D53789D089FBC440BB51E1CDE8F30D252E4BB91F
- All 5 integration tests pass
- Production build verified
- Windows x64 installer smoke-tested

## Notes
- This is an **unsigned** installer. Windows SmartScreen may prompt on first run.
- The desktop client requires a server. For remote access, deploy the server per deploy/README.md.
- No personal data, photos, or tokens are included in this release.