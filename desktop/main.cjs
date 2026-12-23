const {
  app,
  BrowserWindow,
  ipcMain,
  Menu,
  Tray,
  nativeImage,
  screen,
  session,
  dialog,
} = require("electron");
const fs = require("node:fs"),
  path = require("node:path");
const config = path.join(app.getPath("userData"), "server.txt");
const icon = path.join(__dirname, "icon.png");
// Default server for preconfigured personal distribution. Override with
// LOVENEST_DEFAULT_SERVER environment variable at build time for other
// deployments. Never silently falls back to localhost.
const DEFAULT_SERVER =
  process.env.LOVENEST_DEFAULT_SERVER ||
  "https://aishikboard.tail88fdac.ts.net";
const prefs = {
  top: true,
  auto: true,
  paused: false,
  hidden: false,
  startup: false,
  pins: [],
  bounds: {},
  seen: [],
};
let dashboard,
  tray,
  quitting = false,
  origin,
  storage,
  items = [],
  first = true;
const windows = new Map();
const opts = {
  icon,
  webPreferences: {
    preload: path.join(__dirname, "preload.cjs"),
    contextIsolation: true,
    sandbox: true,
    nodeIntegration: false,
    webSecurity: true,
  },
};
function persist() {
  fs.writeFileSync(storage, JSON.stringify(prefs));
}
function push(win, item) {
  if (win && !win.isDestroyed())
    win.webContents.send("update", {
      ...prefs,
      seen: undefined,
      bounds: undefined,
      item,
    });
}
function show() {
  if (!dashboard || dashboard.isDestroyed()) return;
  dashboard.show();
  dashboard.focus();
}
function clamp(b) {
  const area = screen.getDisplayMatching(b).workArea;
  const width = Math.min(area.width, Math.max(145, Math.min(650, b.width)));
  const height = Math.min(area.height, Math.max(145, Math.min(650, b.height)));
  return {
    width,
    height,
    x: Math.max(area.x, Math.min(area.x + area.width - width, b.x)),
    y: Math.max(area.y, Math.min(area.y + area.height - height, b.y)),
  };
}
function spawn(it, index) {
  const area = screen.getPrimaryDisplay().workArea;
  const bounds = clamp(
    prefs.bounds[it.id] || {
      width: 270,
      height: 250,
      x: area.x + area.width - 310 - (index % 2) * 290,
      y: area.y + 45 + Math.floor(index / 2) * 265,
    },
  );
  const w = new BrowserWindow({
    ...opts,
    ...bounds,
    transparent: true,
    frame: false,
    resizable: false,
    skipTaskbar: true,
    show: false,
    alwaysOnTop: prefs.top,
    backgroundColor: "#00000000",
  });
  windows.set(it.id, w);
  w.on("moved", () => {
    prefs.bounds[it.id] = w.getBounds();
    persist();
  });
  w.on("closed", () => {
    windows.delete(it.id);
    if (!quitting && prefs.pins.includes(it.id)) dismiss(it.id);
  });
  w.once("ready-to-show", () => {
    if (!prefs.hidden && !w.isDestroyed()) w.showInactive();
  });
  w.loadURL(origin + "/?widget").catch(() => {});
}
function dismiss(id) {
  prefs.pins = prefs.pins.filter((x) => x !== id);
  render();
}
function pin(id) {
  const item = items.find((x) => x.id === id);
  if (!item) return;
  prefs.pins = [
    ...prefs.pins.filter(
      (x) =>
        x !== id &&
        (item.kind !== "heart" ||
          items.find((y) => y.id === x)?.kind !== "heart"),
    ),
    id,
  ].slice(-4);
}
function render() {
  for (const [id, w] of windows) if (!prefs.pins.includes(id)) w.destroy();
  prefs.pins.forEach((id, i) => {
    const item = items.find((x) => x.id === id);
    if (!item) return;
    if (!windows.has(id)) spawn(item, i);
    const w = windows.get(id);
    if (prefs.hidden) w.hide();
    else if (!w.isVisible() && !w.webContents.isLoading()) w.showInactive();
    w.setAlwaysOnTop(prefs.top);
    push(w, item);
  });
  push(dashboard);
  persist();
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: "Open LoveNest", click: show },
      {
        label: "Connect to server…",
        click: () => {
          require("./connect.cjs")((newOrigin) => {
            origin = newOrigin;
            fs.writeFileSync(config, origin);
            if (dashboard && !dashboard.isDestroyed()) {
              dashboard.loadURL(origin + "/").catch(() => {});
            }
          });
        },
      },
      {
        label: prefs.hidden ? "Show widgets" : "Hide widgets",
        click: () => {
          prefs.hidden = !prefs.hidden;
          render();
        },
      },
      {
        label: prefs.paused ? "Resume hearts" : "Pause hearts",
        click: () => {
          prefs.paused = !prefs.paused;
          render();
        },
      },
      { label: "Quit LoveNest", click: () => app.quit() },
    ]),
  );
}
function trusted(e) {
  return (
    e.senderFrame === e.sender.mainFrame &&
    new URL(e.senderFrame.url).origin === origin
  );
}
ipcMain.on("widgets", (e, list) => {
  if (
    !trusted(e) ||
    e.sender !== dashboard.webContents ||
    !Array.isArray(list) ||
    list.length > 1500
  )
    return;
  items = list.filter(
    (x) =>
      x &&
      typeof x.id === "string" &&
      /^[a-f0-9-]{36}$/.test(x.id) &&
      ["photo", "note", "heart"].includes(x.kind) &&
      typeof x.body === "string" &&
      x.body.length <= 800,
  );
  const ids = items.map((it) => it.id);
  prefs.pins = prefs.pins.filter((id) => ids.includes(id));
  if (prefs.auto && (!first || prefs.initialized))
    for (const it of items.slice().reverse())
      if (!prefs.seen.includes(it.id) && it.incoming) pin(it.id);
  prefs.initialized = true;
  first = false;
  prefs.seen = ids;
  render();
});
ipcMain.on("ready", (e) => {
  if (!trusted(e)) return;
  if (e.sender === dashboard.webContents) push(dashboard);
  for (const [id, w] of windows)
    if (w.webContents === e.sender)
      push(
        w,
        items.find((x) => x.id === id),
      );
});
ipcMain.on("action", (e, name, value) => {
  if (!trusted(e)) return;
  if (e.sender === dashboard.webContents) {
    if (name === "reset") {
      items = [];
      prefs.pins = [];
      prefs.initialized = false;
      prefs.seen = [];
      first = true;
    }
    if (name === "showHeart") {
      pin(value);
    }
    if (name === "pin") {
      if (prefs.pins.includes(value)) return dismiss(value);
      pin(value);
      prefs.hidden = false;
    }
    if (
      ["hidden", "top", "paused", "auto", "startup"].includes(name) &&
      typeof value === "boolean"
    ) {
      prefs[name] = value;
      if (name === "startup" && app.isPackaged)
        app.setLoginItemSettings({ openAtLogin: value, args: ["--quiet"] });
    }
  } else
    for (const [id, w] of windows)
      if (w.webContents === e.sender) {
        if (name === "dismiss") return dismiss(id);
        if (name === "paused") prefs.paused = !!value;
        if (name === "smaller" || name === "larger") {
          const b = w.getBounds(),
            d = name === "larger" ? 45 : -45;
          w.setBounds(
            clamp({ ...b, width: b.width + d, height: b.height + d }),
          );
          prefs.bounds[id] = w.getBounds();
        }
      }
  render();
});
ipcMain.handle("get-server", () => origin);
ipcMain.handle("change-server", () => {
  return new Promise((resolve) => {
    require("./connect.cjs")((newOrigin) => {
      origin = newOrigin;
      fs.writeFileSync(config, origin);
      if (dashboard && !dashboard.isDestroyed()) {
        dashboard.loadURL(origin + "/").catch(() => {});
      }
      resolve(newOrigin);
    });
  });
});
app.on("before-quit", () => (quitting = true));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", show);
  app
    .whenReady()
    .then(() => {
      if (!fs.existsSync(config)) {
        fs.writeFileSync(config, DEFAULT_SERVER);
      }
      origin = (process.env.LOVENEST_URL || fs.readFileSync(config, "utf8"))
        .trim()
        .replace(/\/$/, "");
      if (
        !/^http:\/\/localhost:431[01]$/.test(origin) &&
        (!origin.startsWith("https://") || new URL(origin).origin !== origin)
      ) {
        dialog.showErrorBox(
          "LoveNest",
          "Invalid server URL in " +
            config +
            ". Use Connect to server… from the tray to set a valid HTTPS address.",
        );
        app.quit();
        return;
      }
      storage = path.join(
        app.getPath("userData"),
        "widgets-" +
          require("node:crypto")
            .createHash("sha256")
            .update(origin)
            .digest("hex")
            .slice(0, 12) +
          ".json",
      );
      if (fs.existsSync(storage))
        Object.assign(prefs, JSON.parse(fs.readFileSync(storage, "utf8")));
      app.on("web-contents-created", (_, c) => {
        c.setWindowOpenHandler(() => ({ action: "deny" }));
        c.on("will-navigate", (e) => e.preventDefault());
      });
      session.defaultSession.setPermissionRequestHandler((_, p, done) =>
        done(false),
      );
      session.defaultSession.on("will-download", (e, it) => {
        if (!it.getURL().startsWith(origin + "/api/files/")) e.preventDefault();
        else it.setSaveDialogOptions({ title: "Save shared file" });
      });
      Menu.setApplicationMenu(null);
      tray = new Tray(
        nativeImage.createFromPath(icon).resize({ width: 24, height: 24 }),
      );
      tray.setToolTip("LoveNest");
      tray.on("click", show);
      dashboard = new BrowserWindow({
        ...opts,
        title: "LoveNest",
        width: 1000,
        height: 925,
        minWidth: 390,
        minHeight: 540,
        backgroundColor: "#fff4f1",
        show: !process.argv.includes("--quiet"),
      });
      dashboard.on("close", (e) => {
        if (!quitting) {
          e.preventDefault();
          dashboard.hide();
        }
      });
      render();
      let loadAttempts = 0;
      const MAX_LOAD_ATTEMPTS = 5;
      const BACKOFF_MS = [2000, 4000, 8000, 16000, 30000];
      let loadTimer = null;
      function clearLoadTimer() {
        if (loadTimer) {
          clearTimeout(loadTimer);
          loadTimer = null;
        }
      }
      function showConnectionError() {
        const btns = ["Retry", "Change server", "Quit"];
        dialog
          .showMessageBox(dashboard, {
            type: "error",
            title: "LoveNest connection error",
            message: "Could not connect to " + origin,
            detail:
              "Check your internet connection and make sure the server address is correct.\n" +
              origin,
            buttons: btns,
            cancelId: 2,
          })
          .then((result) => {
            if (result.response === 0) {
              // Retry
              attemptLoad();
            } else if (result.response === 1) {
              // Change server
              require("./connect.cjs")((newOrigin) => {
                origin = newOrigin;
                fs.writeFileSync(config, origin);
                attemptLoad();
              });
            } else {
              app.quit();
            }
          });
      }
      function attemptLoad() {
        clearLoadTimer();
        loadAttempts++;
        if (loadAttempts > MAX_LOAD_ATTEMPTS) {
          showConnectionError();
          return;
        }
        dashboard.loadURL(origin + "/").catch((err) => {
          if (quitting) return;
          const delay = BACKOFF_MS[Math.min(loadAttempts - 1, BACKOFF_MS.length - 1)];
          loadTimer = setTimeout(attemptLoad, delay);
        });
      }
      attemptLoad();
      screen.on("display-removed", () => {
        for (const w of windows.values()) w.setBounds(clamp(w.getBounds()));
      });
    })
    .catch((err) => {
      dialog.showErrorBox("LoveNest", err.message + "\n" + config);
      app.quit();
    });
}
