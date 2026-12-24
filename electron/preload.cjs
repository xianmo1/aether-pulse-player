const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('aetherDesktop', {
  isDesktop: true,
  platform: process.platform,
  windowMinimize: () => ipcRenderer.invoke('window:minimize'),
  windowMaximize: () => ipcRenderer.invoke('window:maximize'),
  windowClose: () => ipcRenderer.invoke('window:close'),
  quitApp: () => ipcRenderer.invoke('window:quit'),
  toggleDesktopLyrics: () => ipcRenderer.invoke('lyrics:toggle'),
  isDesktopLyricsOpen: () => ipcRenderer.invoke('lyrics:isOpen'),
  setDesktopLyricsLock: (locked) => ipcRenderer.invoke('lyrics:setLock', locked),
  pushLyricState: (payload) => ipcRenderer.send('lyrics:push', payload),
  onCommand: (callback) => {
    const handler = (_event, cmd) => callback(cmd);
    ipcRenderer.on('desktop:command', handler);
    return () => ipcRenderer.removeListener('desktop:command', handler);
  },
  onLyricsToggled: (callback) => {
    const handler = (_event, isOpen) => callback(isOpen);
    ipcRenderer.on('lyrics:toggled', handler);
    ipcRenderer.on('desktop:lyricsToggled', handler);
    return () => {
      ipcRenderer.removeListener('lyrics:toggled', handler);
      ipcRenderer.removeListener('desktop:lyricsToggled', handler);
    };
  },
  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
  pickMusicFolder: () => ipcRenderer.invoke('dialog:pickFolder'),
  updater: {
    getState: () => ipcRenderer.invoke('updater:getState'),
    check: (opts) => ipcRenderer.invoke('updater:check', opts || {}),
    download: (opts) => ipcRenderer.invoke('updater:download', opts || {}),
    cancel: () => ipcRenderer.invoke('updater:cancel'),
    install: () => ipcRenderer.invoke('updater:install'),
    onState: (callback) => {
      const handler = (_event, st) => callback(st);
      ipcRenderer.on('updater:state', handler);
      return () => ipcRenderer.removeListener('updater:state', handler);
    },
  },
});
