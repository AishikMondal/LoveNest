const fs = require("node:fs");
const path = require("node:path");
const { app, BrowserWindow, ipcMain } = require("electron");
const config = path.join(app.getPath("userData"), "server.txt");
function setup(onSave) {
  const w = new BrowserWindow({
    width: 540,
    height: 390,
    resizable: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, "setup.cjs"),
      sandbox: true,
      nodeIntegration: false,
      contextIsolation: true,
    },
  });
  w.loadFile(path.join(__dirname, "connect.html"));
  const save = (e, value) => {
    if (e.sender !== w.webContents || typeof value !== "string") return;
    try {
      const url = new URL(value);
      if (
        (url.protocol !== "https:" &&
          !/^http:\/\/localhost:431[01]$/.test(url.origin)) ||
        url.username ||
        url.password ||
        url.pathname !== "/" ||
        url.search ||
        url.hash
      )
        throw Error();
      fs.writeFileSync(config, url.origin);
      onSave();
      w.close();
    } catch {
      e.reply("invalid");
    }
  };
  ipcMain.on("configure", save);
  w.on("closed", () => ipcMain.removeListener("configure", save));
}
module.exports = setup;
