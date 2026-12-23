const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("nest", {
  sync: (items) => ipcRenderer.send("widgets", items),
  action: (name, value) => ipcRenderer.send("action", name, value),
  getServer: () => ipcRenderer.invoke("get-server"),
  listen: (fn) => {
    const cb = (_, msg) => fn(msg);
    ipcRenderer.on("update", cb);
    ipcRenderer.send("ready");
    return () => ipcRenderer.removeListener("update", cb);
  },
});
