const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('lyricsBridge', {
  onState: (cb) => {
    const handler = (_e, data) => cb(data);
    ipcRenderer.on('lyrics:state', handler);
    return () => ipcRenderer.removeListener('lyrics:state', handler);
  },
  onLockState: (cb) => {
    const handler = (_e, locked) => cb(locked);
    ipcRenderer.on('lyrics:lockState', handler);
    return () => ipcRenderer.removeListener('lyrics:lockState', handler);
  },
  sendCommand: (cmd) => ipcRenderer.send('lyrics:command', cmd),
});
