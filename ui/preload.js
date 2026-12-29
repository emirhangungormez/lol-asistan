const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('api', {
  on: (ch, fn) => { if (['state', 'catalog'].includes(ch)) ipcRenderer.on(ch, (_e, v) => fn(v)); },
  act: (name, v) => ipcRenderer.invoke('action', name, v),
});
