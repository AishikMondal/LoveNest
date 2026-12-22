const { ipcRenderer } = require("electron");
window.addEventListener("DOMContentLoaded", () => {
  document.querySelector("form").onsubmit = (e) => {
    e.preventDefault();
    ipcRenderer.send("configure", document.querySelector("input").value);
  };
  ipcRenderer.on(
    "invalid",
    () =>
      (document.querySelector("#error").textContent =
        "Use an HTTPS address without a path or a local development URL."),
  );
});
