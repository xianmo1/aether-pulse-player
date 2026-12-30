import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  nativeImage,
  screen,
  globalShortcut,
  shell,
  safeStorage,
  dialog,
  clipboard,
  powerMonitor,
  powerSaveBlocker,
} from 'electron';
import { createDesktopUpdater } from './updater.mjs';
import { registerSecretCipher } from '../server/store.mjs';
import { loadWindowState, saveWindowState } from './window-state.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.join(__dirname, '..');

const isMac = process.platform === 'darwin';

// Persist NetEase/QQ/KuGou sessions & preferences cleanly in userData (writable even in Program Files / Applications)
process.env.AETHER_DATA_DIR = path.join(app.getPath('userData'), 'data');

// Ensure hardware WebGL2 GPU acceleration works smoothly
app.commandLine.appendSwitch('ignore-gpu-blocklist');
app.commandLine.appendSwitch('enable-webgl');
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;
let lyricsWindow = null;
let tray = null;
let gateway = null;
let desktopUpdater = null;
let isQuitting = false;
let lyricsLocked = false;
let wallpaperModeActive = false;
let wallpaperBlockerId = null;
let lastRendererRecoverMs = 0;
const MAIN_WIN_STATE_PATH = path.join(process.env.AETHER_DATA_DIR, 'window-state.json');
const LYRICS_WIN_STATE_PATH = path.join(process.env.AETHER_DATA_DIR, 'lyrics-window-state.json');
let lastLyricState = {
  main: '♪ Aether Pulse · 星云律动 ♪',
  sub: '等待播放...',
  pct: 0,
  title: 'Aether Pulse',
  artist: '',
  playing: false,
  colors: ['#2ed9ff', '#ad47ff', '#ff61b8'],
};

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function getIconPath() {
  const ico = path.join(APP_ROOT, 'build', 'icon.ico');
  const png = path.join(APP_ROOT, 'build', 'icon.png');
  return process.platform === 'win32' ? ico : png;
}

function sendToMain(channel, ...args) {
  if (mainWindow && !mainWindow.isDestroyed() && mainWindow.webContents && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, ...args);
  }
}

function sendMainCommand(cmd) {
  sendToMain('desktop:command', cmd);
}

function setLyricsClickThrough(locked) {
  lyricsLocked = Boolean(locked);
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.setIgnoreMouseEvents(lyricsLocked, { forward: true });
    lyricsWindow.webContents.send('lyrics:lockState', lyricsLocked);
  }
  refreshTrayMenu();
}

function createDesktopLyricsWindow() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.show();
    lyricsWindow.focus();
    return lyricsWindow;
  }

  const display = screen.getPrimaryDisplay();
  const { width: sw, height: sh } = display.workAreaSize;
  const winW = Math.min(820, Math.round(sw * 0.62));
  const winH = 138;
  const savedLyrics = loadWindowState(LYRICS_WIN_STATE_PATH, screen.getAllDisplays(), {
    width: winW,
    height: winH,
    minWidth: 360,
    minHeight: 96,
  });

  lyricsWindow = new BrowserWindow({
    width: savedLyrics.width,
    height: savedLyrics.height,
    x: savedLyrics.x,
    y: savedLyrics.y,
    frame: false,
    transparent: true,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: true,
    hasShadow: false,
    roundedCorners: false,
    minimizable: false,
    maximizable: false,
    backgroundColor: '#00000000',
    webPreferences: {
      preload: path.join(__dirname, 'desktop-lyrics-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  lyricsWindow.setAlwaysOnTop(true, 'screen-saver');
  lyricsWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  lyricsWindow.loadFile(path.join(__dirname, 'desktop-lyrics.html'));

  lyricsWindow.webContents.on('did-finish-load', () => {
    lyricsWindow?.webContents.send('lyrics:state', lastLyricState);
    lyricsWindow?.webContents.send('lyrics:lockState', lyricsLocked);
  });

  let lyricsSaveTimer = null;
  const scheduleLyricsSave = () => {
    if (!lyricsWindow || lyricsWindow.isDestroyed()) return;
    clearTimeout(lyricsSaveTimer);
    lyricsSaveTimer = setTimeout(() => {
      if (lyricsWindow && !lyricsWindow.isDestroyed()) {
        saveWindowState(LYRICS_WIN_STATE_PATH, lyricsWindow.getBounds());
      }
    }, 350);
  };
  lyricsWindow.on('move', scheduleLyricsSave);
  lyricsWindow.on('resize', scheduleLyricsSave);

  lyricsWindow.on('closed', () => {
    clearTimeout(lyricsSaveTimer);
    lyricsWindow = null;
    lyricsLocked = false;
    sendToMain('desktop:lyricsToggled', false);
    refreshTrayMenu();
  });

  sendToMain('desktop:lyricsToggled', true);
  refreshTrayMenu();
  return lyricsWindow;
}

function toggleDesktopLyrics() {
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.close();
    return false;
  }
  createDesktopLyricsWindow();
  return true;
}

function refreshTrayMenu() {
  if (!tray) return;
  const menu = Menu.buildFromTemplate([
    {
      label: '显示 Aether Pulse 主窗口',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
      },
    },
    { type: 'separator' },
    { label: '播放 / 暂停', click: () => sendMainCommand('togglePlay') },
    { label: '上一首', click: () => sendMainCommand('prev') },
    { label: '下一首', click: () => sendMainCommand('next') },
    { type: 'separator' },
    {
      label: lyricsWindow && !lyricsWindow.isDestroyed() ? '关闭桌面悬浮歌词' : '开启桌面悬浮歌词',
      click: () => toggleDesktopLyrics(),
    },
    {
      label: lyricsLocked ? '解锁悬浮歌词（恢复拖动）' : '锁定悬浮歌词（鼠标穿透）',
      enabled: Boolean(lyricsWindow && !lyricsWindow.isDestroyed()),
      click: () => setLyricsClickThrough(!lyricsLocked),
    },
    {
      label: wallpaperModeActive ? '退出壁纸屏保模式 (W)' : '进入壁纸屏保模式 (W)',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
        sendMainCommand('toggleWallpaperMode');
      },
    },
    { type: 'separator' },
    {
      label: '检查新版本更新...',
      click: () => {
        if (mainWindow) {
          mainWindow.show();
          mainWindow.focus();
        }
        sendMainCommand('checkUpdate');
      },
    },
    { type: 'separator' },
    {
      label: '退出 Aether Pulse',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function setupMacApplicationMenu() {
  if (!isMac) return;
  const template = [
    {
      label: app.name,
      submenu: [
        { role: 'about', label: '关于 Aether Pulse' },
        {
          label: '检查更新...',
          click: () => {
            if (mainWindow) {
              mainWindow.show();
              mainWindow.focus();
            }
            sendMainCommand('checkUpdate');
          },
        },
        { type: 'separator' },
        { role: 'services', label: '服务' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 Aether Pulse' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        {
          label: '退出 Aether Pulse',
          accelerator: 'Command+Q',
          click: () => {
            isQuitting = true;
            app.quit();
          },
        },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '拷贝' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '播放控制',
      submenu: [
        { label: '播放 / 暂停', accelerator: 'CommandOrControl+P', click: () => sendMainCommand('togglePlay') },
        { label: '上一首', accelerator: 'CommandOrControl+Left', click: () => sendMainCommand('prev') },
        { label: '下一首', accelerator: 'CommandOrControl+Right', click: () => sendMainCommand('next') },
        { type: 'separator' },
        { label: '开启 / 关闭桌面悬浮歌词', accelerator: 'CommandOrControl+Shift+L', click: () => toggleDesktopLyrics() },
      ],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { role: 'togglefullscreen', label: '进入全屏幕' },
        { type: 'separator' },
        { role: 'close', label: '隐藏到菜单栏' },
        { role: 'front', label: '前置全部窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createTray() {
  try {
    const iconImg = nativeImage.createFromPath(getIconPath());
    const traySize = isMac ? 18 : process.platform === 'linux' ? 22 : 16;
    tray = new Tray(iconImg.isEmpty() ? nativeImage.createEmpty() : iconImg.resize({ width: traySize, height: traySize }));
    tray.setToolTip('Aether Pulse · 星云律动');
    tray.on('double-click', () => {
      if (mainWindow) {
        mainWindow.show();
        mainWindow.focus();
      }
    });
    refreshTrayMenu();
  } catch (err) {
    // Some minimal Linux Wayland/GNOME desktops omit StatusNotifierItem/AppIndicator tray support
    tray = null;
    console.warn('[Aether Pulse] Tray unavailable on this desktop environment:', err?.message || err);
  }
}

async function createMainWindow() {
  // Enable OS-native credential encryption (Windows DPAPI / macOS Keychain / Linux Secret Service) before opening session store
  try {
    if (safeStorage?.isEncryptionAvailable?.()) {
      registerSecretCipher({
        label:
          process.platform === 'darwin'
            ? 'macos-keychain'
            : process.platform === 'linux'
              ? 'linux-secret-service'
              : 'windows-dpapi',
        encrypt: (plain) => safeStorage.encryptString(String(plain)).toString('base64'),
        decrypt: (b64) => safeStorage.decryptString(Buffer.from(String(b64), 'base64')),
      });
    }
  } catch {
    // Falls back cleanly to 0600 local file permissions if OS keyring is locked/unavailable
  }

  if (!gateway) {
    const { startGateway } = await import('../server/index.mjs');
    gateway = await startGateway({
      port: Number(process.env.PORT || 3920),
      host: '127.0.0.1',
      publicDir: path.join(APP_ROOT, 'public'),
    });
  }

  const macWindowOpts = isMac
    ? {
        titleBarStyle: 'hiddenInset',
        trafficLightPosition: { x: 24, y: 36 },
        vibrancy: 'under-window',
        visualEffectState: 'active',
      }
    : {
        frame: false,
      };

  const savedMain = loadWindowState(MAIN_WIN_STATE_PATH, screen.getAllDisplays(), {
    width: 1380,
    height: 860,
    minWidth: 1020,
    minHeight: 660,
  });

  mainWindow = new BrowserWindow({
    x: savedMain.x,
    y: savedMain.y,
    width: savedMain.width,
    height: savedMain.height,
    minWidth: 1020,
    minHeight: 660,
    ...macWindowOpts,
    backgroundColor: '#05060f',
    icon: getIconPath(),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (savedMain.isMaximized && !mainWindow.isMaximized()) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  let mainSaveTimer = null;
  const persistMainBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed() || mainWindow.isFullScreen()) return;
    const isMaximized = mainWindow.isMaximized();
    const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
    saveWindowState(MAIN_WIN_STATE_PATH, { ...bounds, isMaximized });
  };
  const scheduleMainBoundsSave = () => {
    clearTimeout(mainSaveTimer);
    mainSaveTimer = setTimeout(persistMainBounds, 400);
  };
  mainWindow.on('resize', scheduleMainBoundsSave);
  mainWindow.on('move', scheduleMainBoundsSave);
  mainWindow.on('maximize', persistMainBounds);
  mainWindow.on('unmaximize', persistMainBounds);

  const sendPowerState = (phase) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('desktop:powerState', phase);
    }
  };
  mainWindow.on('minimize', () => sendPowerState('paused'));
  mainWindow.on('hide', () => sendPowerState('paused'));
  mainWindow.on('restore', () => sendPowerState('resumed'));
  mainWindow.on('show', () => sendPowerState('resumed'));

  // Renderer GPU/OOM crash resilience: auto-reload cleanly with a 4s anti-loop cooldown
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    const now = Date.now();
    console.warn('[Aether Pulse] Renderer process gone:', details?.reason || 'unknown');
    if (isQuitting || !mainWindow || mainWindow.isDestroyed() || !gateway?.url) return;
    if (now - lastRendererRecoverMs > 4000) {
      lastRendererRecoverMs = now;
      setTimeout(() => {
        if (!isQuitting && mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(gateway.url).catch(() => {});
        }
      }, 350);
    }
  });

  // Open external links in system browser safely
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  mainWindow.on('close', (e) => {
    clearTimeout(mainSaveTimer);
    persistMainBounds();
    if (!isQuitting && tray) {
      e.preventDefault();
      mainWindow.hide();
    }
  });
  mainWindow.on('closed', () => {
    clearTimeout(mainSaveTimer);
    mainWindow = null;
  });

  await mainWindow.loadURL(gateway.url);
}

// IPC Handlers
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (!mainWindow) return false;
  if (mainWindow.isMaximized()) {
    mainWindow.unmaximize();
    return false;
  }
  mainWindow.maximize();
  return true;
});
ipcMain.handle('window:close', () => {
  if (!mainWindow) return;
  if (tray) {
    mainWindow.hide();
  } else {
    isQuitting = true;
    app.quit();
  }
});
ipcMain.handle('window:quit', () => {
  isQuitting = true;
  app.quit();
});
ipcMain.handle('dialog:pickFolder', async () => {
  const result = await dialog.showOpenDialog(mainWindow || undefined, {
    title: '选择本地音乐文件夹',
    properties: ['openDirectory'],
  });
  if (result.canceled || !result.filePaths?.length) return null;
  return result.filePaths[0];
});
ipcMain.handle('clipboard:writeImageDataUrl', (_e, dataUrl) => {
  try {
    if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return false;
    const img = nativeImage.createFromDataURL(dataUrl);
    if (img.isEmpty()) return false;
    clipboard.writeImage(img);
    return true;
  } catch {
    return false;
  }
});
ipcMain.handle('window:setWallpaperMode', (_e, enabled) => {
  wallpaperModeActive = Boolean(enabled);
  if (mainWindow && !mainWindow.isDestroyed()) {
    try {
      mainWindow.setFullScreen(wallpaperModeActive);
      if (wallpaperModeActive) {
        mainWindow.show();
        mainWindow.focus();
      }
    } catch {
      // ignore if WM blocks fullscreen
    }
  }
  try {
    if (wallpaperModeActive) {
      if (wallpaperBlockerId === null || !powerSaveBlocker.isStarted(wallpaperBlockerId)) {
        wallpaperBlockerId = powerSaveBlocker.start('prevent-display-sleep');
      }
    } else if (wallpaperBlockerId !== null && powerSaveBlocker.isStarted(wallpaperBlockerId)) {
      powerSaveBlocker.stop(wallpaperBlockerId);
      wallpaperBlockerId = null;
    }
  } catch {
    // ignore powerSaveBlocker errors on minimal Linux WMs
  }
  refreshTrayMenu();
  return wallpaperModeActive;
});

ipcMain.handle('lyrics:toggle', () => toggleDesktopLyrics());
ipcMain.handle('lyrics:isOpen', () => Boolean(lyricsWindow && !lyricsWindow.isDestroyed()));
ipcMain.handle('lyrics:setLock', (_e, locked) => {
  setLyricsClickThrough(locked);
  return lyricsLocked;
});
ipcMain.on('lyrics:push', (_e, payload) => {
  lastLyricState = { ...lastLyricState, ...payload };
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.webContents.send('lyrics:state', lastLyricState);
  }
});
ipcMain.on('lyrics:command', (_e, cmd) => {
  if (cmd === 'close') {
    lyricsWindow?.close();
  } else if (cmd === 'lock') {
    setLyricsClickThrough(true);
  } else if (cmd === 'unlock') {
    setLyricsClickThrough(false);
  } else {
    sendMainCommand(cmd);
  }
});

// In-App Auto-Updater IPC Handlers (China-Accelerated Mirrors + Self-Install)
function ensureDesktopUpdater() {
  if (!desktopUpdater) {
    desktopUpdater = createDesktopUpdater({
      onStateChange: (nextState) => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.webContents.send('updater:state', nextState);
        }
      },
      onBeforeInstallQuit: () => {
        isQuitting = true;
      },
    });
  }
  return desktopUpdater;
}

ipcMain.handle('updater:getState', () => ensureDesktopUpdater().getState());
ipcMain.handle('updater:check', (_e, opts) => ensureDesktopUpdater().checkForUpdates(opts || {}));
ipcMain.handle('updater:download', (_e, opts) => ensureDesktopUpdater().downloadUpdate(opts || {}));
ipcMain.handle('updater:cancel', () => ensureDesktopUpdater().cancelDownload());
ipcMain.handle('updater:install', () => ensureDesktopUpdater().installUpdateNow());
ipcMain.handle('shell:openExternal', (_e, url) => {
  if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
    return shell.openExternal(url);
  }
  return false;
});

app.whenReady().then(async () => {
  setupMacApplicationMenu();
  await createMainWindow();
  createTray();

  // Power & Lock-Screen resilience: pause GPU rendering cleanly on sleep/lock and restore on wake/unlock
  try {
    const notifyPower = (phase) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('desktop:powerState', phase);
      }
    };
    powerMonitor.on('suspend', () => notifyPower('paused'));
    powerMonitor.on('lock-screen', () => notifyPower('paused'));
    powerMonitor.on('resume', () => notifyPower('resumed'));
    powerMonitor.on('unlock-screen', () => notifyPower('resumed'));
  } catch {
    // ignore if powerMonitor unavailable on headless/minimal desktop
  }

  // Global Media Keys
  try {
    globalShortcut.register('MediaPlayPause', () => sendMainCommand('togglePlay'));
    globalShortcut.register('MediaNextTrack', () => sendMainCommand('next'));
    globalShortcut.register('MediaPreviousTrack', () => sendMainCommand('prev'));
  } catch {
    // ignore if another media app exclusively claims global media keys
  }
});

app.on('activate', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.show();
    mainWindow.focus();
  } else {
    createMainWindow();
  }
});

app.on('before-quit', () => {
  isQuitting = true;
  globalShortcut.unregisterAll();
  try {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isFullScreen()) {
      const isMaximized = mainWindow.isMaximized();
      const bounds = isMaximized ? mainWindow.getNormalBounds() : mainWindow.getBounds();
      saveWindowState(MAIN_WIN_STATE_PATH, { ...bounds, isMaximized });
    }
  } catch {
    // ignore bounds flush errors during teardown
  }
  try {
    if (wallpaperBlockerId !== null && powerSaveBlocker.isStarted(wallpaperBlockerId)) {
      powerSaveBlocker.stop(wallpaperBlockerId);
      wallpaperBlockerId = null;
    }
  } catch {
    // ignore
  }
  if (lyricsWindow && !lyricsWindow.isDestroyed()) {
    lyricsWindow.destroy();
  }
  if (gateway) {
    const gw = gateway;
    gateway = null;
    gw.close().catch(() => {});
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin' && isQuitting) {
    app.quit();
  }
});
