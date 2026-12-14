const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lyricsBridge', {
  onState: (cb) => ipcRenderer.on('lyrics:state', (_e, data) => cb(data)),
  onLockState: (cb) => ipcRenderer.on('lyrics:lockState', (_e, locked) => cb(locked)),
  sendCommand: (cmd) => ipcRenderer.send('lyrics:command', cmd),
});
