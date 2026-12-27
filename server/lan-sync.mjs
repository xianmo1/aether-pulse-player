// Aether Pulse Hardened Ephemeral LAN Bidirectional Sync Server (Zero-Cloud Wi-Fi PC <-> Phone Transfer)
// Security Hardening (v1.6.0):
//   1. 16-byte (128-bit / 32-hex) cryptographically random session token with 5-minute TTL
//   2. Zero wildcard CORS headers (in-app requests use local gateway / native bridge)
//   3. Per-IP consecutive 403 rate limit (10 failed attempts -> IP banned for remainder of session)
//   4. Explicit desktop user confirmation required before any POST import merge (shows source IP + counts)
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import {
  generateEphemeralLanTlsCert,
  normalizeFingerprint,
} from './lan-tls.mjs';

const MAX_SYNC_BODY_BYTES = 5 * 1024 * 1024;
const MAX_CONSECUTIVE_403 = 10;
const CONFIRM_TIMEOUT_MS = 60 * 1000;

let activeSession = null;

export function isPrivateLanIpv4(ip = '') {
  const s = String(ip || '').trim();
  const parts = s.split('.');
  if (parts.length !== 4) return false;
  const nums = [];
  for (const p of parts) {
    if (!/^\d{1,3}$/.test(p)) return false;
    const n = Number(p);
    if (!Number.isInteger(n) || n < 0 || n > 255) return false;
    nums.push(n);
  }
  if (nums[0] === 192 && nums[1] === 168) return true;
  if (nums[0] === 10) return true;
  if (nums[0] === 172 && nums[1] >= 16 && nums[1] <= 31) return true;
  return false;
}

export function isValidLanSyncTargetUrl(rawUrl = '') {
  try {
    const u = new URL(String(rawUrl || '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    if (!isPrivateLanIpv4(u.hostname)) return false;
    if (!/^\/sync\/[a-f0-9]{32}$/i.test(u.pathname)) return false;
    return true;
  } catch {
    return false;
  }
}

export async function lanSyncRequest(targetUrl, {
  method = 'GET',
  headers = {},
  body = null,
  expectedFingerprint = '',
  timeoutMs = 15000,
} = {}) {
  const u = new URL(targetUrl);
  const isHttps = u.protocol === 'https:';
  const rawFpInput = String(expectedFingerprint || u.searchParams.get('fp') || '').trim();
  const expectedFp = normalizeFingerprint(rawFpInput);
  if (isHttps && rawFpInput && expectedFp.length !== 64) {
    throw new Error('Invalid LAN TLS SHA-256 fingerprint format');
  }
  const transport = isHttps ? https : http;

  const verifyPeerCert = (sock) => {
    if (!isHttps || !expectedFp) return true;
    const peer = sock?.getPeerCertificate?.(true);
    const actualFp = normalizeFingerprint(peer?.fingerprint256 || '');
    if (actualFp.length !== 64) return false;
    return crypto.timingSafeEqual(Buffer.from(actualFp, 'hex'), Buffer.from(expectedFp, 'hex'));
  };

  return new Promise((resolve, reject) => {
    let settled = false;
    const fail = (err) => {
      if (settled) return;
      settled = true;
      reject(err);
    };
    const succeed = (val) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const req = transport.request(
      u,
      {
        method,
        headers,
        timeout: timeoutMs,
        ...(isHttps
          ? {
              // Ephemeral self-signed LAN certificate verified explicitly via SHA-256 fingerprint pinning before sending body
              rejectUnauthorized: false,
            }
          : {}),
      },
      (res) => {
        if (!verifyPeerCert(res.socket)) {
          res.resume();
          return fail(new Error('LAN TLS certificate SHA-256 fingerprint mismatch (possible MITM)'));
        }
        const chunks = [];
        let receivedBytes = 0;
        let overflowed = false;
        res.on('error', fail);
        res.on('data', (c) => {
          if (overflowed) return;
          receivedBytes += c.length;
          if (receivedBytes > MAX_SYNC_BODY_BYTES) {
            overflowed = true;
            res.destroy();
            req.destroy();
            return fail(new Error('LAN sync response exceeds 5MB limit'));
          }
          chunks.push(c);
        });
        res.on('end', () => {
          if (overflowed) return;
          const text = Buffer.concat(chunks).toString('utf8');
          succeed({
            ok: res.statusCode >= 200 && res.statusCode < 300,
            status: res.statusCode || 0,
            text,
            json() {
              return JSON.parse(text || '{}');
            },
          });
        });
      }
    );
    const sendPayload = () => {
      if (settled || req.destroyed) return;
      if (body !== null && body !== undefined) {
        req.write(typeof body === 'string' ? body : JSON.stringify(body));
      }
      req.end();
    };
    if (isHttps && expectedFp) {
      let sent = false;
      req.on('socket', (sock) => {
        const onSecure = () => {
          if (sent || settled) return;
          if (!verifyPeerCert(sock)) {
            const err = new Error('LAN TLS certificate SHA-256 fingerprint mismatch (possible MITM)');
            req.destroy(err);
            return fail(err);
          }
          sent = true;
          sendPayload();
        };
        if (sock.authorized !== undefined && sock.encrypted && sock.getPeerCertificate?.(true)?.fingerprint256) {
          onSecure();
        } else {
          sock.once('secureConnect', onSecure);
        }
      });
    } else {
      sendPayload();
    }
    req.on('timeout', () => {
      req.destroy(new Error('LAN sync request timeout'));
    });
    req.on('error', fail);
  });
}

export function normalizeRemoteIp(req) {
  const raw = String(req?.socket?.remoteAddress || req?.connection?.remoteAddress || 'unknown').trim();
  return raw.replace(/^::ffff:/i, '') || 'unknown';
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
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(data);
}

function renderMobileHelperHtml(syncUrl, summary) {
  const esc = (s) =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  const jsonUrl = `${syncUrl}${syncUrl.includes('?') ? '&' : '?'}format=json`;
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
    p{margin:0 0 14px;color:#b8c9ee;font-size:13.5px;line-height:1.55}
    .warn{background:rgba(255,190,85,.12);border:1px solid rgba(255,190,85,.35);color:#ffd892;border-radius:12px;padding:9px 12px;font-size:12px;margin-bottom:14px}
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
    <p>不含任何账号 Cookie/Token，仅同步自定义歌单、红心收藏、最近播放与偏好设置。</p>
    <div class="warn">安全提示：仅在可信 Wi-Fi 使用，公共网络有嗅探风险。</div>
    <div class="stats">
      <div class="stat"><strong>${summary.playlists}</strong><span>自定义歌单</span></div>
      <div class="stat"><strong>${summary.favorites}</strong><span>红心收藏</span></div>
      <div class="stat"><strong>${summary.history}</strong><span>播放历史</span></div>
    </div>
    <div class="url" id="syncUrlBox">${esc(syncUrl)}</div>
    <button class="btn primary" onclick="navigator.clipboard?.writeText(document.getElementById('syncUrlBox').textContent).then(()=>this.textContent='已复制！请在手机 Aether Pulse 粘贴同步')">复制同步链接（在 App 中一键合并）</button>
    <a class="btn ghost" href="${esc(jsonUrl)}" download="aether-pulse-lan-backup.json">下载安全备份 JSON 文件</a>
  </div>
</body>
</html>`;
}

function clearPendingImport(session, decision = 'cancelled') {
  if (!session?.pendingImport) return;
  const p = session.pendingImport;
  session.pendingImport = null;
  if (p.timer) clearTimeout(p.timer);
  try {
    p.resolve(decision);
  } catch {
    // ignore
  }
}

export async function stopLanSyncSession() {
  if (!activeSession) return { ok: true, stopped: false };
  const s = activeSession;
  activeSession = null;
  clearPendingImport(s, 'cancelled');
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
  if (!activeSession) return { active: false, pendingImport: null };
  const remainingMs = Math.max(0, activeSession.expiresAt - Date.now());
  if (remainingMs <= 0) {
    stopLanSyncSession().catch(() => {});
    return { active: false, pendingImport: null };
  }
  const pending = activeSession.pendingImport
    ? {
        id: activeSession.pendingImport.id,
        sourceIp: activeSession.pendingImport.sourceIp,
        playlistsCount: activeSession.pendingImport.playlistsCount,
        favoritesCount: activeSession.pendingImport.favoritesCount,
        historyCount: activeSession.pendingImport.historyCount,
        createdAt: activeSession.pendingImport.createdAt,
        expiresAt: activeSession.pendingImport.expiresAt,
      }
    : null;
  return {
    active: true,
    token: activeSession.token,
    ip: activeSession.ip,
    ips: activeSession.ips,
    port: activeSession.port,
    tls: Boolean(activeSession.tls),
    tlsFingerprint: activeSession.tlsFingerprint || '',
    syncUrl: activeSession.syncUrl,
    expiresAt: activeSession.expiresAt,
    remainingMs,
    transferCount: activeSession.transferCount,
    bannedIpCount: activeSession.bannedIps.size,
    pendingImport: pending,
  };
}

export function approveLanSyncImport(requestId) {
  if (!activeSession?.pendingImport) {
    return { ok: false, error: '当前没有待确认的局域网导入请求' };
  }
  if (requestId && activeSession.pendingImport.id !== requestId) {
    return { ok: false, error: '导入请求 ID 不匹配或已过期' };
  }
  const id = activeSession.pendingImport.id;
  clearPendingImport(activeSession, 'approved');
  return { ok: true, id, decision: 'approved' };
}

export function rejectLanSyncImport(requestId) {
  if (!activeSession?.pendingImport) {
    return { ok: false, error: '当前没有待确认的局域网导入请求' };
  }
  if (requestId && activeSession.pendingImport.id !== requestId) {
    return { ok: false, error: '导入请求 ID 不匹配或已过期' };
  }
  const id = activeSession.pendingImport.id;
  clearPendingImport(activeSession, 'rejected');
  return { ok: true, id, decision: 'rejected' };
}

export async function startLanSyncSession({
  getExportData,
  applyImportData,
  confirmImport = null,
  ttlMs = 5 * 60 * 1000,
  confirmTimeoutMs = CONFIRM_TIMEOUT_MS,
  tls = false,
} = {}) {
  await stopLanSyncSession();

  // 16-byte (128-bit) random hex token
  const token = crypto.randomBytes(16).toString('hex');
  const expectedPath = `/sync/${token}`;
  const ips = getLanIpv4Addresses();
  const primaryIp = ips[0] || '127.0.0.1';
  const failedAttemptsByIp = new Map();
  const bannedIps = new Set();
  const tlsBundle = tls ? generateEphemeralLanTlsCert({ ips: [primaryIp, ...ips] }) : null;
  const scheme = tlsBundle ? 'https' : 'http';

  const requestHandler = (req, res) => {
    const remoteIp = normalizeRemoteIp(req);

    // Per-IP session ban check (even if token is later guessed)
    if (bannedIps.has(remoteIp)) {
      return sendJson(res, 403, {
        error: 'Too many invalid sync attempts; IP blocked for remainder of session',
        banned: true,
      });
    }

    const reqUrl = new URL(req.url || '/', 'http://localhost');

    // Validate 16-byte token strictly before processing any method
    if (reqUrl.pathname !== expectedPath) {
      const nextFails = (failedAttemptsByIp.get(remoteIp) || 0) + 1;
      failedAttemptsByIp.set(remoteIp, nextFails);
      if (nextFails >= MAX_CONSECUTIVE_403) {
        bannedIps.add(remoteIp);
      }
      return sendJson(res, 403, {
        error: nextFails >= MAX_CONSECUTIVE_403
          ? 'Too many invalid sync attempts; IP blocked for remainder of session'
          : 'Invalid or missing LAN sync token',
        banned: nextFails >= MAX_CONSECUTIVE_403,
      });
    }

    // Valid token -> reset consecutive failure count for this IP
    failedAttemptsByIp.delete(remoteIp);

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
        const rawHost = String(req.headers.host || '').trim();
        const safeHost = /^[a-z0-9.\-:\[\]]+$/i.test(rawHost) ? rawHost : `${primaryIp}:${activeSession?.port || ''}`;
        const html = renderMobileHelperHtml(`${scheme}://${safeHost}${expectedPath}`, {
          playlists: Array.isArray(data.customPlaylists) ? data.customPlaylists.length : 0,
          favorites: Array.isArray(data.favorites) ? data.favorites.length : 0,
          history: Array.isArray(data.history) ? data.history.length : 0,
        });
        const buf = Buffer.from(html, 'utf8');
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Content-Length': buf.length,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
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
      req.on('end', async () => {
        if (aborted) return;
        let parsed;
        try {
          parsed = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
          if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
            throw new Error('Backup payload must be a JSON object');
          }
        } catch (err) {
          return sendJson(res, 400, { error: err?.message || 'Invalid JSON backup payload' });
        }

        const details = {
          id: crypto.randomBytes(6).toString('hex'),
          sourceIp: remoteIp,
          playlistsCount: Array.isArray(parsed.customPlaylists) ? parsed.customPlaylists.length : 0,
          favoritesCount: Array.isArray(parsed.favorites) ? parsed.favorites.length : 0,
          historyCount: Array.isArray(parsed.history) ? parsed.history.length : 0,
        };

        let decision = 'rejected';
        try {
          if (typeof confirmImport === 'function') {
            const approved = await confirmImport(details);
            decision = approved ? 'approved' : 'rejected';
          } else {
            const session = activeSession;
            if (!session) {
              return sendJson(res, 410, { error: 'LAN sync session ended' });
            }
            if (session.pendingImport) {
              return sendJson(res, 409, { error: '桌面端正在等待确认另一条同步请求，请稍后重试' });
            }
            decision = await new Promise((resolve) => {
              const timeoutMs = Math.max(1000, Number(confirmTimeoutMs) || CONFIRM_TIMEOUT_MS);
              const timer = setTimeout(() => {
                if (session.pendingImport?.id === details.id) {
                  session.pendingImport = null;
                }
                resolve('timeout');
              }, timeoutMs);
              if (typeof timer.unref === 'function') timer.unref();
              session.pendingImport = {
                ...details,
                createdAt: Date.now(),
                expiresAt: Date.now() + timeoutMs,
                timer,
                resolve,
              };
            });
          }
        } catch {
          decision = 'rejected';
        }

        if (decision === 'timeout') {
          return sendJson(res, 408, { error: '桌面端未在限时内确认本次导入，已自动取消' });
        }
        if (decision !== 'approved') {
          return sendJson(res, 403, { error: '桌面端已拒绝此次局域网同步导入', rejected: true });
        }

        try {
          const summary = typeof applyImportData === 'function' ? applyImportData(parsed) : { ok: true };
          if (activeSession) activeSession.transferCount += 1;
          sendJson(res, 200, { ok: true, confirmed: true, ...summary });
        } catch (err) {
          sendJson(res, 400, { error: err?.message || 'Import merge failed' });
        }
      });
      return;
    }

    sendJson(res, 405, { error: 'Method not allowed' });
  };

  const server = tlsBundle
    ? https.createServer({ key: tlsBundle.key, cert: tlsBundle.cert }, requestHandler)
    : http.createServer(requestHandler);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '0.0.0.0', () => resolve());
  });

  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  const syncUrl = `${scheme}://${primaryIp}:${port}${expectedPath}`;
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
    tls: Boolean(tlsBundle),
    tlsFingerprint: tlsBundle?.fingerprint256 || '',
    syncUrl,
    expiresAt,
    timer,
    transferCount: 0,
    failedAttemptsByIp,
    bannedIps,
    pendingImport: null,
  };

  return {
    ok: true,
    active: true,
    token,
    ip: primaryIp,
    ips,
    port,
    tls: Boolean(tlsBundle),
    tlsFingerprint: tlsBundle?.fingerprint256 || '',
    syncUrl,
    expiresAt,
    ttlMs,
  };
}
