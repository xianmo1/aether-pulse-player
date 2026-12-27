// Aether Pulse Desktop Native In-App Downloader & Self-Installer (Windows NSIS/Portable + macOS arm64/x64)
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { app, shell } from 'electron';
import {
  buildCandidateUrls,
  cleanupStaleUpdateTemps,
  fetchLatestReleaseInfo,
  isValidSha256Hex,
  normalizeVersion,
  readStreamWithIdleTimeout,
} from '../server/updater-core.mjs';

const CHROME_DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const execFileAsync = promisify(execFile);

function shellQuotePosix(str) {
  return `'${String(str ?? '').replace(/'/g, `'\\''`)}'`;
}

function sanitizeAssetFilename(rawName) {
  const clean = path
    .basename(String(rawName || 'Aether-Pulse-Update.exe'))
    .replace(/[\r\n\0"&|<>^%!`$]/g, '_')
    .trim();
  return clean || 'Aether-Pulse-Update.exe';
}

function isExpectedBinaryMagic(filePath) {
  let fd = null;
  try {
    fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(4);
    const bytesRead = fs.readSync(fd, buf, 0, 4, 0);
    if (bytesRead < 4) return false;
    const ext = path.extname(filePath).toLowerCase();
    if (ext === '.exe') return buf[0] === 0x4d && buf[1] === 0x5a; // 'MZ'
    if (ext === '.zip') return buf[0] === 0x50 && buf[1] === 0x4b; // 'PK'
    if (ext === '.appimage') return buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46; // '\x7fELF'
    // Reject HTML/text error pages served by misbehaving mirrors
    const ascii = buf.toString('ascii').trim().toLowerCase();
    if (ascii.startsWith('<') || ascii.startsWith('{')) return false;
    return true;
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try { fs.closeSync(fd); } catch { /* ignore */ }
    }
  }
}

export function createDesktopUpdater({ onStateChange, onBeforeInstallQuit } = {}) {
  const isPortable = Boolean(process.env.PORTABLE_EXECUTABLE_FILE);
  const canAutoInstall = process.platform === 'win32' || process.platform === 'darwin' || process.platform === 'linux';
  const tempDir = path.join(app.getPath('temp'), 'aether-pulse-updates');

  let abortCtrl = null;
  let downloadRunId = 0;
  let cancelledRunId = 0;
  let state = {
    status: 'idle', // idle | checking | available | up-to-date | downloading | downloaded | installing | error
    currentVersion: normalizeVersion(app.getVersion()),
    latestVersion: '',
    hasUpdate: false,
    releaseInfo: null,
    percent: 0,
    transferred: 0,
    total: 0,
    speedBps: 0,
    mirrorId: 'auto',
    mirrorLabel: '',
    filePath: '',
    assetName: '',
    sha256: '',
    sha256Verified: false,
    error: '',
    platform: process.platform,
    arch: process.arch,
    isPortable,
    canAutoInstall,
  };

  function emit(patch = {}) {
    state = { ...state, ...patch };
    if (typeof onStateChange === 'function') {
      onStateChange({ ...state });
    }
    return { ...state };
  }

  function getState() {
    return { ...state };
  }

  async function checkForUpdates({ currentVersionOverride = '' } = {}) {
    const curVer = normalizeVersion(currentVersionOverride || app.getVersion());
    emit({ status: 'checking', currentVersion: curVer, error: '' });
    try {
      const info = await fetchLatestReleaseInfo({
        currentVersion: curVer,
        platform: process.platform,
        arch: process.arch,
        isPortable,
      });
      return emit({
        status: info.hasUpdate ? 'available' : 'up-to-date',
        currentVersion: info.currentVersion,
        latestVersion: info.latestVersion,
        hasUpdate: info.hasUpdate,
        releaseInfo: info,
        assetName: info.recommendedAsset?.name || '',
        error: '',
      });
    } catch (err) {
      return emit({ status: 'error', error: err?.message || '检查更新失败' });
    }
  }

  function cancelDownload() {
    cancelledRunId = downloadRunId;
    const active = abortCtrl;
    abortCtrl = null;
    if (active) {
      try {
        active.abort(new Error('已取消下载'));
      } catch {
        // ignore
      }
    }
    return emit({
      status: state.hasUpdate ? 'available' : 'idle',
      percent: 0,
      transferred: 0,
      speedBps: 0,
      error: '',
    });
  }

  async function downloadUpdate({ downloadUrl = '', assetName = '', mirrorId = 'auto', expectedSha256 = '' } = {}) {
    const rawUrl = downloadUrl || state.releaseInfo?.recommendedAsset?.url || '';
    const fileName = sanitizeAssetFilename(assetName || state.releaseInfo?.recommendedAsset?.name || 'Aether-Pulse-Update.exe');
    const targetSha256 = String(expectedSha256 || state.releaseInfo?.recommendedAsset?.sha256 || '')
      .trim()
      .toLowerCase();
    if (!rawUrl) {
      return emit({ status: 'error', error: '当前平台暂无可用的更新安装包链接' });
    }

    const runId = ++downloadRunId;
    if (abortCtrl) {
      try { abortCtrl.abort(new Error('新的下载任务已启动')); } catch { /* ignore */ }
      abortCtrl = null;
    }
    fs.mkdirSync(tempDir, { recursive: true });
    cleanupStaleUpdateTemps(tempDir);
    const targetPath = path.join(tempDir, fileName);
    const partPath = `${targetPath}.part`;

    const candidates = buildCandidateUrls(rawUrl, mirrorId);
    let lastError = '所有下载节点均失败，请稍后重试';

    for (const cand of candidates) {
      if (cancelledRunId === runId || runId !== downloadRunId) {
        return getState();
      }
      const attemptCtrl = new AbortController();
      abortCtrl = attemptCtrl;
      const connectTimer = setTimeout(() => attemptCtrl.abort(new Error('节点连接超时')), 15000);
      try {
        emit({
          status: 'downloading',
          percent: 0,
          transferred: 0,
          total: state.releaseInfo?.recommendedAsset?.size || 0,
          speedBps: 0,
          mirrorId: cand.mirrorId,
          mirrorLabel: cand.label,
          assetName: fileName,
          filePath: '',
          error: '',
        });

        const res = await fetch(cand.url, {
          headers: { 'User-Agent': CHROME_DESKTOP_UA },
          redirect: 'follow',
          signal: attemptCtrl.signal,
        });
        clearTimeout(connectTimer);
        if (!res.ok || !res.body) {
          throw new Error(`HTTP ${res.status}`);
        }
        const ct = String(res.headers.get('content-type') || '').toLowerCase();
        if (ct.includes('text/html')) {
          throw new Error('镜像返回网页错误页');
        }

        const total = Number(res.headers.get('content-length') || state.releaseInfo?.recommendedAsset?.size || 0);
        const writer = fs.createWriteStream(partPath);
        const hasher = crypto.createHash('sha256');
        const reader = res.body.getReader();
        let transferred = 0;
        let lastEmitAt = Date.now();
        let lastBytes = 0;

        try {
          await readStreamWithIdleTimeout(reader, {
            idleTimeoutMs: 30000,
            abortController: attemptCtrl,
            onChunk: async (value) => {
              const chunk = Buffer.from(value);
              hasher.update(chunk);
              transferred += chunk.byteLength;
              if (!writer.write(chunk)) {
                await new Promise((r) => writer.once('drain', r));
              }
              const now = Date.now();
              if (now - lastEmitAt >= 180) {
                const dt = Math.max(0.05, (now - lastEmitAt) / 1000);
                const speedBps = Math.round((transferred - lastBytes) / dt);
                const percent = total > 0 ? Math.min(99, Math.round((transferred / total) * 100)) : 0;
                emit({ transferred, total, percent, speedBps });
                lastEmitAt = now;
                lastBytes = transferred;
              }
            },
          });
          await new Promise((resolve, reject) => {
            writer.on('finish', resolve);
            writer.on('error', reject);
            writer.end();
          });
        } catch (streamErr) {
          writer.destroy();
          try { fs.unlinkSync(partPath); } catch { /* ignore */ }
          throw streamErr;
        }

        if (cancelledRunId === runId || runId !== downloadRunId) {
          try { fs.unlinkSync(partPath); } catch { /* ignore */ }
          return getState();
        }

        // Validate size (> 2MB), binary magic header, and strict SHA-256 integrity against official manifest
        const stat = fs.statSync(partPath);
        const actualSha256 = hasher.digest('hex');
        if (stat.size < 2 * 1024 * 1024 || !isExpectedBinaryMagic(partPath)) {
          try { fs.unlinkSync(partPath); } catch { /* ignore */ }
          throw new Error('下载文件头校验失败，正在自动切换备用加速节点');
        }
        if (isValidSha256Hex(targetSha256) && actualSha256 !== targetSha256) {
          try { fs.unlinkSync(partPath); } catch { /* ignore */ }
          throw new Error('SHA-256 完整性校验不匹配（疑似镜像异常），已拦截并切换下一节点');
        }

        try { fs.unlinkSync(targetPath); } catch { /* ignore */ }
        fs.renameSync(partPath, targetPath);
        if (abortCtrl === attemptCtrl) abortCtrl = null;
        return emit({
          status: 'downloaded',
          percent: 100,
          transferred: stat.size,
          total: stat.size,
          speedBps: 0,
          filePath: targetPath,
          sha256: actualSha256,
          sha256Verified: isValidSha256Hex(targetSha256),
          error: '',
        });
      } catch (err) {
        clearTimeout(connectTimer);
        if (abortCtrl === attemptCtrl) abortCtrl = null;
        if (
          cancelledRunId === runId ||
          runId !== downloadRunId ||
          (attemptCtrl.signal.aborted && String(err?.message || '').includes('已取消'))
        ) {
          try { fs.unlinkSync(partPath); } catch { /* ignore */ }
          return getState();
        }
        lastError = `${cand.label}: ${err?.message || err}`;
      }
    }

    abortCtrl = null;
    if (cancelledRunId === runId || runId !== downloadRunId) {
      return getState();
    }
    return emit({ status: 'error', error: lastError });
  }

  async function installUpdateNow() {
    const filePath = state.filePath;
    if (!filePath || !fs.existsSync(filePath)) {
      return emit({ status: 'error', error: '更新安装包不存在，请重新下载' });
    }
    emit({ status: 'installing', error: '' });

    try {
      if (process.platform === 'win32') {
        const helperBat = path.join(tempDir, 'apply-aether-update.cmd');
        if (isPortable && process.env.PORTABLE_EXECUTABLE_FILE) {
          const targetExe = process.env.PORTABLE_EXECUTABLE_FILE;
          const script = [
            '@echo off',
            'chcp 65001 >nul',
            'timeout /t 2 /nobreak >nul',
            `copy /Y "${filePath}" "${targetExe}" >nul`,
            'if errorlevel 1 (',
            `  start "" "${filePath}"`,
            ') else (',
            `  start "" "${targetExe}"`,
            ')',
            'del "%~f0" >nul 2>&1',
          ].join('\r\n');
          fs.writeFileSync(helperBat, script, 'utf8');
        } else {
          // Windows NSIS silent upgrade + automatic relaunch into the newly installed version
          const currentExe = process.execPath;
          const script = [
            '@echo off',
            'chcp 65001 >nul',
            'timeout /t 2 /nobreak >nul',
            `start /wait "" "${filePath}" /S`,
            `if exist "${currentExe}" start "" "${currentExe}"`,
            'del "%~f0" >nul 2>&1',
          ].join('\r\n');
          fs.writeFileSync(helperBat, script, 'utf8');
        }

        const child = spawn('cmd.exe', ['/c', helperBat], {
          detached: true,
          stdio: 'ignore',
          windowsHide: true,
        });
        child.unref();
        if (typeof onBeforeInstallQuit === 'function') onBeforeInstallQuit();
        setTimeout(() => app.quit(), 250);
        return { ok: true, launched: true };
      }

      if (process.platform === 'darwin') {
        const ext = path.extname(filePath).toLowerCase();
        if (ext === '.zip') {
          const extractDir = path.join(tempDir, `extract-${Date.now()}`);
          fs.mkdirSync(extractDir, { recursive: true });
          await execFileAsync('/usr/bin/ditto', ['-xk', filePath, extractDir]);
          const entries = fs.readdirSync(extractDir);
          const appName = entries.find((e) => e.endsWith('.app'));
          if (!appName) throw new Error('更新包内未找到 .app 应用');
          const extractedApp = path.join(extractDir, appName);
          await execFileAsync('/usr/bin/xattr', ['-cr', extractedApp]).catch(() => {});

          const exePath = app.getPath('exe');
          const appIdx = exePath.indexOf('.app/');
          const currentAppBundle = appIdx > 0 ? exePath.slice(0, appIdx + 4) : '';
          const canOverwrite =
            currentAppBundle &&
            !currentAppBundle.startsWith('/Volumes/') &&
            !currentAppBundle.includes('AppTranslocation');

          if (canOverwrite) {
            const helperSh = path.join(tempDir, 'apply-aether-update.sh');
            const qCur = shellQuotePosix(currentAppBundle);
            const qBackup = shellQuotePosix(`${currentAppBundle}.aether-old`);
            const qExt = shellQuotePosix(extractedApp);
            const qDir = shellQuotePosix(extractDir);
            const qSelf = shellQuotePosix(helperSh);
            const sh = [
              '#!/bin/sh',
              'sleep 1.5',
              `rm -rf ${qBackup}`,
              `if mv ${qCur} ${qBackup} && mv ${qExt} ${qCur}; then`,
              `  rm -rf ${qBackup}`,
              `  xattr -cr ${qCur} 2>/dev/null || true`,
              `  open ${qCur}`,
              'else',
              `  [ ! -e ${qCur} ] && [ -e ${qBackup} ] && mv ${qBackup} ${qCur}`,
              'fi',
              `rm -rf ${qDir} ${qSelf}`,
            ].join('\n');
            fs.writeFileSync(helperSh, sh, { mode: 0o755 });
            const child = spawn('/bin/sh', [helperSh], { detached: true, stdio: 'ignore' });
            child.unref();
            if (typeof onBeforeInstallQuit === 'function') onBeforeInstallQuit();
            setTimeout(() => app.quit(), 250);
            return { ok: true, launched: true };
          }

          await shell.openPath(extractedApp);
          return { ok: true, launched: true };
        }

        // .dmg fallback
        await shell.openPath(filePath);
        return { ok: true, launched: true };
      }

      if (process.platform === 'linux') {
        fs.chmodSync(filePath, 0o755);
        const currentAppImage = process.env.APPIMAGE || '';
        if (currentAppImage && fs.existsSync(currentAppImage)) {
          try {
            fs.accessSync(path.dirname(currentAppImage), fs.constants.W_OK);
            const helperSh = path.join(tempDir, 'apply-aether-linux-update.sh');
            const qSrc = shellQuotePosix(filePath);
            const qDst = shellQuotePosix(currentAppImage);
            const qSelf = shellQuotePosix(helperSh);
            const sh = [
              '#!/bin/sh',
              'sleep 1.5',
              `mv -f ${qSrc} ${qDst} || cp -f ${qSrc} ${qDst}`,
              `chmod +x ${qDst}`,
              `${qDst} >/dev/null 2>&1 &`,
              `rm -f ${qSelf}`,
            ].join('\n');
            fs.writeFileSync(helperSh, sh, { mode: 0o755 });
            const child = spawn('/bin/sh', [helperSh], { detached: true, stdio: 'ignore' });
            child.unref();
            if (typeof onBeforeInstallQuit === 'function') onBeforeInstallQuit();
            setTimeout(() => app.quit(), 250);
            return { ok: true, launched: true };
          } catch {
            // fallback to revealing the executable AppImage in file manager
          }
        }
        shell.showItemInFolder(filePath);
        return { ok: true, launched: true };
      }

      await shell.openPath(filePath);
      return { ok: true, launched: true };
    } catch (err) {
      return emit({ status: 'error', error: `启动安装失败: ${err?.message || err}` });
    }
  }

  return {
    getState,
    checkForUpdates,
    downloadUpdate,
    cancelDownload,
    installUpdateNow,
  };
}
