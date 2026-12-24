// Aether Pulse Ephemeral LAN Bidirectional Sync Server (Zero-Cloud Wi-Fi PC <-> Phone Transfer)
// Binds a short-lived (5 min) random-token HTTP server on 0.0.0.0:0 strictly for credential-free JSON sync.
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';

const MAX_SYNC_BODY_BYTES = 5 * 1024 * 1024;

let activeSession = null;

export function isPrivateLanIpv4(ip = '') {
  const s = String(ip || '').trim();
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(s)) return true;
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(s)) return true;
  const m172 = s.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (m172) {
    const second = Number(m172[1]);
    return second >= 16 && second <= 31;
  }
  return false;
}

export function isValidLanSyncTargetUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:') return false;
    if (!isPrivateLanIpv4(u.hostname)) return false;
    if (!/^\/sync\/[a-f0-9]{8,32}$/i.test(u.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

export function getLanIpv4Addresses() {
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const [name, list] of Object.entries(ifaces || {})) {
    const lowerName = name.toLowerCase();
    const isVirtual = /vethernet|vmware|virtualbox|vbox|docker|wsl|hyper-v|zerotier|tailscale|clash|meta|utun/i.test(lowerName);
    for (const info of list || []) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (!isPrivateLanIpv4(info.address)) continue;
      let score = 0;
      if (info.address.startsWith('192.168.')) score += 30;
      else if (info.address.startsWith('10.')) score += 20;
      else score += 10;
      if (!isVirtual) score += 50;
      if (/wi-?fi|wlan|en0|eth|以太网|无线/i.test(lowerName)) score += 15;
      candidates.push({ ip: info.address, name, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.map((c) => c.ip);
}

function sendJson(res, status, obj) {
  const data = Buffer.from(JSON.stringify(obj), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': data.length,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

function renderMobileHelperHtml(syncUrl, summary) {
  const esc = (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const jsonUrl = `${syncUrl}?format=json`;
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>Aether Pulse 局域网跨端同步</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 20% 20%,#172047,#060914 70%);color:#eef4ff;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;padding:20px;box-sizing:border-box}
    .card{max-width:420px;width:100%;background:rgba(18,26,52,.72);border:1px solid rgba(255,255,255,.16);border-radius:24px;padding:24px;backdrop-filter:blur(22px);box-shadow:0 24px 60px rgba(0,0,0,.45)}
    h1{margin:0 0 8px;font-size:20px}
    p{margin:0 0 16px;color:#b8c9ee;font-size:13.5px;line-height:1.55}
    .stats{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:18px}
    .stat{background:rgba(255,255,255,.06);border-radius:14px;padding:10px;text-align:center}
    .stat strong{display:block;font-size:18px;color:#5ce1ff}
    .stat span{font-size:11px;color:#a8b8df}
    .url{background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.12);border-radius:12px;padding:10px;font-size:12px;word-break:break-all;color:#8ae8ff;margin-bottom:14px}
    .btn{display:block;width:100%;padding:12px;border-radius:14px;border:none;font-size:14px;font-weight:600;text-align:center;text-decoration:none;cursor:pointer;margin-bottom:10px;box-sizing:border-box}
    .primary{background:linear-gradient(135deg,#38d9ff,#8f6bff);color:#050916}
    .ghost{background:rgba(255,255,255,.1);color:#eef4ff;border:1px solid rgba(255,255,255,.18)}
  </style>
</head>
<body>
  <div class="card">
    <h1>Aether Pulse 局域网跨端同步</h1>
    <p>不含任何账号 Cookie/Token，仅同步自定义歌单、红心收藏、最近播放与音效/视觉偏好。</p>
    <div class="stats">
      <div class="stat"><strong>${summary.playlists}</strong><span>自定义歌单</span></div>
      <div class="stat"><strong>${summary.favorites}</strong><span>红心收藏</span></div>
      <div class="stat"><strong>${summary.history}</strong><span>播放历史</span></div>
    </div>
    <div class="url" id="syncUrlBox">${esc(syncUrl)}</div>
    <button class="btn primary" onclick="navigator.clipboard?.writeText('${esc(syncUrl)}').then(()=>this.textContent='已复制！请在手机 Aether Pulse 粘贴同步')">复制同步链接（在 App 中一键合并）</button>
    <a class="btn ghost" href="${esc(jsonUrl)}" download="aether-pulse-lan-backup.json">下载安全备份 JSON 文件</a>
  </div>
</body>
</html>`;
}

export async function stopLanSyncSession() {
  if (!activeSession) return { ok: true, stopped: false };
  const s = activeSession;
  activeSession = null;
  if (s.timer) clearTimeout(s.timer);
  await new Promise((resolve) => {
    try {
      s.server.close(() => resolve());
    } catch {
      resolve();
    }
  });
  return { ok: true, stopped: true };
}

export function getLanSyncStatus() {
  if (!activeSession) return { active: false };
  const remainingMs = Math.max(0, activeSession.expiresAt - Date.now());
  if (remainingMs <= 0) {
    stopLanSyncSession().catch(() => {});
    return { active: false };
  }
  return {
    active: true,
    token: activeSession.token,
    ip: activeSession.ip,
    ips: activeSession.ips,
    port: activeSession.port,
    syncUrl: activeSession.syncUrl,
    expiresAt: activeSession.expiresAt,
    remainingMs,
    transferCount: activeSession.transferCount,
  };
}

export async function startLanSyncSession({ getExportData, applyImportData, ttlMs = 5 * 60 * 1000 } = {}) {
  await stopLanSyncSession();

  const token = crypto.randomBytes(6).toString('hex');
  const expectedPath = `/sync/${token}`;
  const ips = getLanIpv4Addresses();
  const primaryIp = ips[0] || '127.0.0.1';

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://localhost');
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      });
      res.end();
      return;
    }

    if (reqUrl.pathname !== expectedPath) {
      return sendJson(res, 403, { error: 'Invalid or expired LAN sync token' });
    }

    if (req.method === 'GET') {
      try {
        const data = typeof getExportData === 'function' ? getExportData() : {};
        if (activeSession) activeSession.transferCount += 1;
        const wantsJson =
          reqUrl.searchParams.get('format') === 'json' ||
          String(req.headers.accept || '').includes('application/json') ||
          req.headers['x-aether-sync'] === '1';
        if (wantsJson) {
          return sendJson(res, 200, data);
        }
        const hostHeader = req.headers.host || `${primaryIp}:${activeSession?.port || ''}`;
        const html = renderMobileHelperHtml(`http://${hostHeader}${expectedPath}`, {
          playlists: Array.isArray(data.customPlaylists) ? data.customPlaylists.length : 0,
          favorites: Array.isArray(data.favorites) ? data.favorites.length : 0,
          history: Array.isArray(data.history) ? data.history.length : 0,
        });
        const buf = Buffer.from(html, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
        });
        res.end(buf);
      } catch (err) {
        sendJson(res, 500, { error: err?.message || 'Export failed' });
      }
      return;
    }

    if (req.method === 'POST') {
      const chunks = [];
      let total = 0;
      let aborted = false;
      req.on('data', (chunk) => {
        total += chunk.length;
        if (total > MAX_SYNC_BODY_BYTES) {
          aborted = true;
          sendJson(res, 413, { error: 'Sync payload exceeds 5MB limit' });
          req.destroy();
          return;
        }
        chunks.push(chunk);
      });
      req.on('end', () => {
        if (aborted) return;
        try {
          const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          const summary = typeof applyImportData === 'function' ? applyImportData(parsed) : { ok: true };
          if (activeSession) activeSession.transferCount += 1;
          sendJson(res, 200, { ok: true, ...summary });
        } catch (err) {
          sendJson(res, 400, { error: err?.message || 'Invalid JSON backup payload' });
        }
      });
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '0.0.0.0', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const syncUrl = `http://${primaryIp}:${port}${expectedPath}`;
  const expiresAt = Date.now() + ttlMs;
  const timer = setTimeout(() => {
    stopLanSyncSession().catch(() => {});
  }, ttlMs);
  if (typeof timer.unref === 'function') timer.unref();

  activeSession = {
    server,
    token,
    ip: primaryIp,
    ips,
    port,
    syncUrl,
    expiresAt,
    timer,
    transferCount: 0,
  };

  return {
    ok: true,
    active: true,
    token,
    ip: primaryIp,
    ips,
    port,
    syncUrl,
    expiresAt,
    ttlMs,
  };
}
