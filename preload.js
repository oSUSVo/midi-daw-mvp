const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("miniDaw", {
  saveProject: (project) => ipcRenderer.invoke("project:save", project),
  openProject: () => ipcRenderer.invoke("project:open"),
});
