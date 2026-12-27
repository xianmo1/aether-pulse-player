import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  loadStore,
  updateStore,
  clearSession,
  clearAllAuthCredentials,
  exportSafeBackup,
  importSafeBackup,
  getSecretStorageMode,
  isMultiUserMode,
  normalizeSessionId,
} from './store.mjs';
import {
  searchNetease,
  getNeteaseSongUrl,
  getNeteaseLyric,
  getNeteaseAccount,
  createNeteaseQr,
  checkNeteaseQr,
  getNeteaseUserPlaylists,
  getNeteasePlaylistTracks,
  getNeteasePlaylistDetail,
  searchNeteaseAlbums,
  getNeteaseAlbumDetail,
  searchNeteasePlaylists,
  getNeteaseFeaturedPlaylists,
  NETEASE_CHARTS,
} from './providers/netease.mjs';
import {
  searchQQ,
  getQQSongUrl,
  getQQLyric,
  getQQAccount,
  getQQUserPlaylists,
  getQQPlaylistDetail,
  getQQChartTracks,
  searchQQAlbums,
  getQQAlbumDetail,
  searchQQPlaylists,
  getQQFeaturedPlaylists,
  createQQQr,
  checkQQQr,
  QQ_CHARTS,
} from './providers/qqmusic.mjs';
import {
  searchKugou,
  getKugouSongUrl,
  getKugouLyric,
  getKugouAccount,
  getKugouUserPlaylists,
  getKugouPlaylistDetail,
  getKugouChartTracks,
  searchKugouAlbums,
  getKugouAlbumDetail,
  searchKugouPlaylists,
  getKugouFeaturedPlaylists,
  createKugouQr,
  checkKugouQr,
  KUGOU_CHARTS,
} from './providers/kugou.mjs';
import {
  searchKuwo,
  getKuwoSongUrl,
  getKuwoLyric,
  getKuwoChartTracks,
  searchKuwoAlbums,
  getKuwoAlbumDetail,
  getKuwoFeaturedPlaylists,
  searchKuwoPlaylists,
  getKuwoPlaylistDetail,
  KUWO_CHARTS,
} from './providers/kuwo.mjs';
import {
  searchAudius,
  getAudiusSongUrl,
  getAudiusChartTracks,
  getAudiusFeaturedPlaylists,
  searchAudiusPlaylists,
  getAudiusPlaylistDetail,
  AUDIUS_CHARTS,
} from './providers/audius.mjs';
import { fetchLatestReleaseInfo } from './updater-core.mjs';
import {
  scanLocalFolders,
  getLocalLibrarySummary,
  getLocalTrackRecord,
  readLocalTrackCover,
  readLocalTrackLyric,
  getAudioMime,
} from './local-library.mjs';
import {
  startLanSyncSession,
  stopLanSyncSession,
  getLanSyncStatus,
  approveLanSyncImport,
  rejectLanSyncImport,
  isValidLanSyncTargetUrl,
  lanSyncRequest,
} from './lan-sync.mjs';
import {
  getOfflineCacheSummary,
  getCachedTrackEntry,
  getCachedAudioByKey,
  getCachedCoverByKey,
  getCachedLyric,
  cacheTrackFromUpstream,
  deleteCachedTrack,
  clearOfflineCache,
  enforceOfflineCacheLimit,
  normalizeCacheLimitMb,
} from './offline-cache.mjs';
import { buildDailyRecommendations } from './local-recommend.mjs';
import { TtlLruCache } from './ttl-cache.mjs';
import { ProviderCircuitBreaker } from './circuit-breaker.mjs';
import { createRequestMetrics } from './request-metrics.mjs';

const searchCache = new TtlLruCache({ maxEntries: 160, defaultTtlMs: 90_000 });
const lyricCache = new TtlLruCache({ maxEntries: 300, defaultTtlMs: 15 * 60_000 });
const requestMetrics = createRequestMetrics({ windowSize: 128 });
const providerBreaker = new ProviderCircuitBreaker({
  failureThreshold: 3,
  baseCooldownMs: 45_000,
  maxCooldownMs: 300_000,
});

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_PKG_VERSION = (() => {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
    return String(pkg.version || '1.3.0');
  } catch {
    return '1.3.0';
  }
})();
const DEFAULT_PUBLIC_DIR = path.join(__dirname, '..', 'public');
const DEFAULT_PORT = Number(process.env.PORT || 3920);
const DEFAULT_HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
};

const ALLOWED_PROXY_HOSTS = [
  '126.net',
  '163.com',
  'music.126.net',
  'qq.com',
  'qqmusic.qq.com',
  'gtimg.cn',
  'qlogo.cn',
  'tc.qq.com',
  'kugou.com',
  'kgimg.com',
  'kugou.net',
  'kuwo.cn',
  'audius.co',
];

function isAllowedProxyUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.toLowerCase();
    return ALLOWED_PROXY_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

const wallpaperBridge = {
  nowPlaying: null,
  cmdSeq: 0,
  lastCmd: null,
  orbitText: null,
  orbitTextUpdatedAt: 0,
};

function isLoopbackRemote(req) {
  const ip = String(req?.socket?.remoteAddress || '');
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function openExternalBrowserUrl(targetUrl) {
  try {
    const parsed = new URL(String(targetUrl || ''));
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;
    const safeUrl = parsed.toString();
    if (process.platform === 'win32') {
      // Launch via rundll32 url.dll (zero cmd.exe shell parsing -> preserves '&' query params safely!)
      const child = spawn('rundll32.exe', ['url.dll,FileProtocolHandler', safeUrl], {
        detached: true,
        stdio: 'ignore',
        windowsHide: true,
      });
      child.unref();
    } else if (process.platform === 'darwin') {
      const child = spawn('open', [safeUrl], { detached: true, stdio: 'ignore' });
      child.unref();
    } else {
      const child = spawn('xdg-open', [safeUrl], { detached: true, stdio: 'ignore' });
      child.unref();
    }
  } catch (err) {
    console.warn('[Aether Pulse] Failed to launch browser:', err?.message || err);
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 2 * 1024 * 1024) throw new Error('Payload too large');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function isPrivateIpv4Octets(a, b) {
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // RFC 6598 CGNAT / internal cloud metadata
  return false;
}

export function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '')
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.+$/, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h === '::1' ||
    h === '::' ||
    h === '0:0:0:0:0:0:0:1' ||
    h === '0:0:0:0:0:0:0:0' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const v4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const octets = v4.slice(1).map(Number);
    if (octets.some((n) => n < 0 || n > 255)) return true;
    return isPrivateIpv4Octets(octets[0], octets[1]);
  }
  // IPv4-mapped IPv6 in dotted form (::ffff:127.0.0.1) or WHATWG URL hex form (::ffff:7f00:1)
  const v6MappedDotted = h.match(/^(?:0{0,4}:){0,5}ffff:(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v6MappedDotted) {
    return isPrivateIpv4Octets(Number(v6MappedDotted[1]), Number(v6MappedDotted[2]));
  }
  const v6MappedHex = h.match(/^(?:0{0,4}:){0,5}:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (v6MappedHex) {
    const hi = parseInt(v6MappedHex[1], 16);
    return isPrivateIpv4Octets((hi >> 8) & 0xff, hi & 0xff);
  }
  if (/^(fc|fd|fe[89ab])/i.test(h)) return true;
  return false;
}

function sanitizeApiBase(raw) {
  const val = String(raw || '').trim().replace(/\/+$/, '');
  if (!val) return '';
  let u;
  try {
    u = new URL(val);
  } catch {
    throw new Error('自定义 API 地址格式无效');
  }
  if (isMultiUserMode()) {
    if (u.protocol !== 'https:' || isPrivateOrLocalHost(u.hostname)) {
      throw new Error('公网多用户模式下自定义 API 仅允许公网 HTTPS 地址');
    }
  } else if (u.protocol !== 'http:' && u.protocol !== 'https:') {
    throw new Error('自定义 API 地址必须以 http:// 或 https:// 开头');
  }
  return u.origin + u.pathname.replace(/\/+$/, '');
}

function safeStateView(store, { multiUser = isMultiUserMode(), hasSession = false } = {}) {
  return {
    serverMode: {
      multiUser,
      isolated: multiUser && hasSession,
      secretStorage: getSecretStorageMode(),
    },
    netease: {
      connected: Boolean(store.netease.cookie || store.netease.profile),
      hasCookie: Boolean(store.netease.cookie),
      apiBase: store.netease.apiBase || '',
      profile: store.netease.profile,
    },
    qq: {
      connected: Boolean(store.qq.cookie || store.qq.uin || store.qq.profile),
      hasCookie: Boolean(store.qq.cookie),
      uin: store.qq.uin || '',
      apiBase: store.qq.apiBase || '',
      profile: store.qq.profile,
    },
    kugou: {
      connected: Boolean(store.kugou?.cookie || store.kugou?.userid || store.kugou?.token || store.kugou?.profile),
      hasCookie: Boolean(store.kugou?.cookie || store.kugou?.token),
      userid: store.kugou?.userid || '',
      apiBase: store.kugou?.apiBase || '',
      profile: store.kugou?.profile || null,
    },
    preferences: store.preferences,
    customPlaylists: Array.isArray(store.customPlaylists) ? store.customPlaylists : [],
    favorites: Array.isArray(store.favorites) ? store.favorites : [],
    history: Array.isArray(store.history) ? store.history : [],
    localFolders: Array.isArray(store.localFolders) ? store.localFolders : [],
    charts: {
      netease: NETEASE_CHARTS,
      qq: QQ_CHARTS,
      kugou: KUGOU_CHARTS,
      kuwo: KUWO_CHARTS,
      audius: AUDIUS_CHARTS,
    },
    freeLibraries: ['kuwo', 'audius'],
  };
}

function similarityScore(queryTitle, queryArtist, candidate) {
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/\(.*?\)|（.*?）|\[.*?\]|【.*?】/g, '')
      .replace(/[^\p{L}\p{N}]+/gu, '');
  const qt = norm(queryTitle);
  const qa = norm(queryArtist);
  const ct = norm(candidate.title);
  const ca = norm(candidate.artist);
  let score = 0;
  if (qt && ct === qt) score += 60;
  else if (qt && (ct.includes(qt) || qt.includes(ct))) score += 35;
  if (qa && ca && (ca.includes(qa) || qa.includes(ca))) score += 40;
  if (!candidate.vip) score += 10;
  return score;
}

async function fetchWithConnectTimeout(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Upstream connect timeout')), timeoutMs);
  try {
    const res = await fetch(url, { ...options, signal: controller.signal });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

function pipeWebBodySafely(webBody, req, res) {
  const stream = Readable.fromWeb(webBody);
  stream.on('error', () => {
    if (!res.writableEnded) res.end();
  });
  res.on('error', () => {
    stream.destroy();
  });
  req.on('close', () => {
    if (!res.writableEnded) stream.destroy();
  });
  stream.pipe(res);
}

async function fetchMediaFollowingPublicRedirects(startUrl, headers = {}, timeoutMs = 18000, maxHops = 5, method = 'GET') {
  let currentUrl = startUrl;
  for (let hop = 0; hop <= maxHops; hop++) {
    const res = await fetchWithConnectTimeout(
      currentUrl,
      { method, headers, redirect: 'manual' },
      timeoutMs
    );
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (!loc) return res;
      try { await res.body?.cancel?.(); } catch {}
      const next = new URL(loc, currentUrl);
      if ((next.protocol !== 'http:' && next.protocol !== 'https:') || isPrivateOrLocalHost(next.hostname)) {
        throw new Error('Blocked unsafe redirect host');
      }
      // Drop platform-specific Referer when redirected to third-party CDN (e.g. Audius -> R2)
      const nextHeaders = { ...headers };
      if (next.hostname !== new URL(currentUrl).hostname) {
        delete nextHeaders.Referer;
      }
      headers = nextHeaders;
      currentUrl = next.toString();
      continue;
    }
    return res;
  }
  throw new Error('Too many redirects');
}

async function handleProxyAudio(req, res, urlObj) {
  const target = urlObj.searchParams.get('url') || '';
  const platform = urlObj.searchParams.get('platform') || '';
  if (!target || !isAllowedProxyUrl(target)) {
    return sendJson(res, 400, { error: 'Invalid or disallowed audio URL' });
  }
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  };
  if (platform === 'qq') headers.Referer = 'https://y.qq.com/';
  else if (platform === 'kugou') headers.Referer = 'https://www.kugou.com/';
  else if (platform === 'kuwo') headers.Referer = 'https://www.kuwo.cn/';
  else if (platform !== 'audius') headers.Referer = 'https://music.163.com/';

  const isHead = req.method === 'HEAD';
  if (req.headers.range && !isHead) {
    headers.Range = req.headers.range;
  }
  let upstream;
  try {
    upstream = await fetchMediaFollowingPublicRedirects(target, headers, 18000, 5, isHead ? 'HEAD' : 'GET');
  } catch {
    return sendJson(res, 502, { error: 'Invalid or upstream audio fetch failed' });
  }
  const outHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Expose-Headers': 'Content-Length, Content-Range, Accept-Ranges',
    'Content-Type': upstream.headers.get('content-type') || 'audio/mpeg',
    'Accept-Ranges': upstream.headers.get('accept-ranges') || 'bytes',
  };
  const cl = upstream.headers.get('content-length');
  const cr = upstream.headers.get('content-range');
  if (cl) outHeaders['Content-Length'] = cl;
  if (cr) outHeaders['Content-Range'] = cr;

  res.writeHead(upstream.status, outHeaders);
  if (!isHead && upstream.body) {
    pipeWebBodySafely(upstream.body, req, res);
  } else {
    res.end();
  }
}

async function handleProxyImage(req, res, urlObj) {
  const target = urlObj.searchParams.get('url') || '';
  if (!target || !isAllowedProxyUrl(target)) {
    return sendJson(res, 400, { error: 'Invalid or disallowed image URL' });
  }
  const imgHeaders = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
  };
  if (target.includes('gtimg') || target.includes('qq.com')) imgHeaders.Referer = 'https://y.qq.com/';
  else if (target.includes('kgimg') || target.includes('kugou')) imgHeaders.Referer = 'https://www.kugou.com/';
  else if (target.includes('kuwo.cn')) imgHeaders.Referer = 'https://www.kuwo.cn/';
  else if (!target.includes('audius')) imgHeaders.Referer = 'https://music.163.com/';

  let upstream;
  try {
    upstream = await fetchMediaFollowingPublicRedirects(target, imgHeaders, 10000);
  } catch {
    res.writeHead(404, { 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    res.end();
    return;
  }
  res.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': upstream.ok ? 'public, max-age=86400' : 'no-store',
  });
  if (upstream.body) {
    pipeWebBodySafely(upstream.body, req, res);
  } else {
    res.end();
  }
}

function serveStatic(req, res, pathname, publicDir = DEFAULT_PUBLIC_DIR) {
  let relPath = pathname === '/' ? '/index.html' : pathname;
  try {
    relPath = decodeURIComponent(relPath);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }
  const safePath = path.normalize(relPath).replace(/^(\.\.[/\\])+/, '');
  const resolvedPublic = path.resolve(publicDir);
  const fullPath = path.resolve(resolvedPublic, safePath.replace(/^[/\\]+/, ''));
  if (fullPath !== resolvedPublic && !fullPath.startsWith(resolvedPublic + path.sep)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let stat;
  try {
    stat = fs.statSync(fullPath);
  } catch {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  if (stat.isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': String(stat.size),
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  const rs = fs.createReadStream(fullPath);
  rs.on('error', () => {
    if (!res.writableEnded) res.end();
  });
  rs.pipe(res);
}

export function sanitizeTrackForStorage(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const platform = String(raw.platform || 'netease').slice(0, 16);
  const id = String(raw.id || '').slice(0, 128);
  const uid = String(raw.uid || `${platform}:${id}`).slice(0, 160);
  if (!uid || !raw.title) return null;
  const rawCover = String(raw.cover || '').trim();
  const safeCover = rawCover.toLowerCase().startsWith('blob:') ? '' : rawCover.slice(0, 600);
  const out = {
    uid,
    platform,
    id,
    songId: raw.songId ? String(raw.songId).slice(0, 64) : '',
    mediaMid: raw.mediaMid ? String(raw.mediaMid).slice(0, 128) : '',
    albumId: raw.albumId ? String(raw.albumId).slice(0, 128) : '',
    emixsongid: raw.emixsongid ? String(raw.emixsongid).slice(0, 128) : '',
    hash: raw.hash ? String(raw.hash).slice(0, 128) : '',
    hash320: raw.hash320 ? String(raw.hash320).slice(0, 128) : '',
    sqHash: raw.sqHash ? String(raw.sqHash).slice(0, 128) : '',
    hiresHash: raw.hiresHash ? String(raw.hiresHash).slice(0, 128) : '',
    title: String(raw.title).slice(0, 200),
    artist: String(raw.artist || '未知歌手').slice(0, 200),
    album: String(raw.album || '').slice(0, 200),
    cover: safeCover,
    duration: Number.isFinite(Number(raw.duration)) ? Math.max(0, Number(raw.duration)) : 0,
    vip: Boolean(raw.vip),
    fee: Number(raw.fee || 0),
  };
  if (raw.isLocal || platform === 'local') {
    out.isLocal = true;
    if (raw.localId) out.localId = String(raw.localId).slice(0, 128);
    if (raw.fileName) out.fileName = String(raw.fileName).slice(0, 260);
  }
  return out;
}

function interleaveLists(...lists) {
  const out = [];
  const maxLen = Math.max(0, ...lists.map((l) => l.length));
  for (let i = 0; i < maxLen; i++) {
    for (const l of lists) {
      if (l[i]) out.push(l[i]);
    }
  }
  return out;
}

export function createGatewayServer({ publicDir = DEFAULT_PUBLIC_DIR } = {}) {
  return http.createServer(async (req, res) => {
  const reqStartMs = Date.now();
  let urlObj;
  try {
    urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  } catch {
    return sendJson(res, 400, { error: 'Malformed request URL or Host header' });
  }
  const { pathname } = urlObj;
  res.on('finish', () => {
    requestMetrics.record(pathname, Date.now() - reqStartMs, res.statusCode);
  });

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Range, X-Aether-Session',
    });
    res.end();
    return;
  }

  const multiUser = isMultiUserMode();
  const sessionId = normalizeSessionId(req.headers['x-aether-session']);
  const stateMeta = { multiUser, hasSession: Boolean(sessionId) };

  try {
    if (pathname === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        name: 'Aether Pulse Gateway',
        version: APP_PKG_VERSION,
        multiUser,
        caches: {
          search: searchCache.getStats(),
          lyric: lyricCache.getStats(),
        },
        providers: providerBreaker.getSnapshot(),
        metrics: requestMetrics.getSnapshot(),
      });
    }

    if (pathname === '/api/update/check' && req.method === 'GET') {
      const currentVersion = urlObj.searchParams.get('current') || APP_PKG_VERSION;
      const platform = urlObj.searchParams.get('platform') || process.platform;
      const arch = urlObj.searchParams.get('arch') || process.arch;
      const isPortable = urlObj.searchParams.get('portable') === '1';
      const info = await fetchLatestReleaseInfo({ currentVersion, platform, arch, isPortable });
      return sendJson(res, 200, info);
    }

    if (pathname === '/api/state' && req.method === 'GET') {
      const store = loadStore(sessionId);
      return sendJson(res, 200, safeStateView(store, stateMeta));
    }

    if (pathname === '/api/session/reset' && req.method === 'POST') {
      const fresh = clearSession(sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(fresh, stateMeta) });
    }

    if (pathname === '/api/auth/clear-all' && req.method === 'POST') {
      const next = clearAllAuthCredentials(sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(next, stateMeta) });
    }

    if (pathname === '/api/favorites' && req.method === 'GET') {
      const s = loadStore(sessionId);
      return sendJson(res, 200, { ok: true, favorites: Array.isArray(s.favorites) ? s.favorites : [] });
    }

    if (pathname === '/api/favorites/toggle' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const track = sanitizeTrackForStorage(body?.track);
      if (!track) return sendJson(res, 400, { error: 'Missing track payload' });
      const key = `${track.platform || 'local'}:${track.id || track.title}`;
      let liked = false;
      const next = updateStore((s) => {
        const list = Array.isArray(s.favorites) ? s.favorites : [];
        const idx = list.findIndex((t) => `${t.platform || 'local'}:${t.id || t.title}` === key);
        if (idx >= 0) {
          list.splice(idx, 1);
          liked = false;
        } else {
          list.unshift({ ...track, likedAt: Date.now() });
          liked = true;
        }
        s.favorites = list.slice(0, 1000);
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, liked, favorites: next.favorites });
    }

    if (pathname === '/api/history' && req.method === 'GET') {
      const s = loadStore(sessionId);
      return sendJson(res, 200, { ok: true, history: Array.isArray(s.history) ? s.history : [] });
    }

    if (pathname === '/api/history/add' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const track = sanitizeTrackForStorage(body?.track);
      if (!track) return sendJson(res, 400, { error: 'Missing track payload' });
      const key = `${track.platform || 'local'}:${track.id || track.title}`;
      const next = updateStore((s) => {
        const list = Array.isArray(s.history) ? s.history : [];
        const existingIdx = list.findIndex((t) => `${t.platform || 'local'}:${t.id || t.title}` === key);
        const prevCount = existingIdx >= 0 ? Number(list[existingIdx].playCount || 1) : 0;
        if (existingIdx >= 0) list.splice(existingIdx, 1);
        list.unshift({ ...track, playedAt: Date.now(), playCount: prevCount + 1 });
        s.history = list.slice(0, 200);
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, history: next.history });
    }

    if (pathname === '/api/history' && req.method === 'DELETE') {
      const next = updateStore((s) => {
        s.history = [];
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, history: next.history });
    }

    if (pathname === '/api/backup/export' && req.method === 'GET') {
      return sendJson(res, 200, exportSafeBackup(sessionId));
    }

    if (pathname === '/api/backup/import' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const summary = importSafeBackup(body, sessionId);
      const fresh = loadStore(sessionId);
      return sendJson(res, 200, { ...summary, state: safeStateView(fresh, stateMeta) });
    }

    // ==================== LOCAL-FIRST DAILY RECOMMEND / PRIVATE FM (Zero Account) ====================
    if (pathname === '/api/recommend/daily' && req.method === 'GET') {
      const s = loadStore(sessionId);
      const dateKey = String(urlObj.searchParams.get('date') || '').trim();
      const refreshSalt = String(urlObj.searchParams.get('salt') || '').trim();
      const localSummary = !isMultiUserMode() ? getLocalLibrarySummary(s.localFolders || []) : { tracks: [] };
      const rec = await buildDailyRecommendations({
        history: s.history || [],
        favorites: s.favorites || [],
        customPlaylists: s.customPlaylists || [],
        localTracks: localSummary.tracks || [],
        dateKey: refreshSalt ? `${dateKey || new Date().toISOString().slice(0, 10)}:${refreshSalt}` : dateKey,
        limit: 20,
        searchOnlineFn: (q, lim) => searchKuwo(q, { limit: lim }),
      });
      return sendJson(res, 200, rec);
    }

    // ==================== LOCAL MUSIC LIBRARY (Desktop / Self-Hosted Single-User Only) ====================
    if (pathname === '/api/local/library' && req.method === 'GET') {
      if (isMultiUserMode()) {
        return sendJson(res, 200, { ok: true, supported: false, folders: [], totalTracks: 0, tracks: [], artists: [], albums: [] });
      }
      const s = loadStore(sessionId);
      const folders = Array.isArray(s.localFolders) ? s.localFolders : [];
      const cur = getLocalLibrarySummary(folders);
      if (folders.length > 0 && cur.scannedAt === 0) {
        return sendJson(res, 200, { supported: true, ...scanLocalFolders(folders) });
      }
      return sendJson(res, 200, { supported: true, ...cur });
    }

    if (pathname === '/api/local/folders' && req.method === 'POST') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: '云端多用户模式不支持服务端本地目录扫描' });
      const body = await readJsonBody(req);
      const folder = String(body?.folder || '').trim();
      if (!folder) return sendJson(res, 400, { error: '请提供有效的本地文件夹路径' });
      const resolved = path.resolve(folder);
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
        return sendJson(res, 400, { error: `文件夹不存在或无法访问: ${resolved}` });
      }
      const next = updateStore((s) => {
        const list = Array.isArray(s.localFolders) ? s.localFolders : [];
        if (!list.includes(resolved)) list.push(resolved);
        s.localFolders = list.slice(0, 20);
        return s;
      }, sessionId);
      const summary = scanLocalFolders(next.localFolders);
      return sendJson(res, 200, { supported: true, ...summary });
    }

    if (pathname === '/api/local/folders' && req.method === 'DELETE') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: 'Not available in multi-user mode' });
      const folder = String(urlObj.searchParams.get('folder') || '').trim();
      const resolved = folder ? path.resolve(folder) : '';
      const next = updateStore((s) => {
        s.localFolders = (s.localFolders || []).filter((f) => path.resolve(f) !== resolved);
        return s;
      }, sessionId);
      const summary = scanLocalFolders(next.localFolders);
      return sendJson(res, 200, { supported: true, ...summary });
    }

    if (pathname === '/api/local/rescan' && req.method === 'POST') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: 'Not available in multi-user mode' });
      const s = loadStore(sessionId);
      const summary = scanLocalFolders(s.localFolders || []);
      return sendJson(res, 200, { supported: true, ...summary });
    }

    if (pathname.startsWith('/api/local/cover/') && req.method === 'GET') {
      const id = decodeURIComponent(pathname.slice('/api/local/cover/'.length));
      const cover = readLocalTrackCover(id);
      if (!cover?.data) return sendJson(res, 404, { error: 'No embedded cover' });
      res.writeHead(200, {
        'Content-Type': cover.mime || 'image/jpeg',
        'Content-Length': cover.data.length,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(cover.data);
      return;
    }

    if (pathname.startsWith('/api/local/stream/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const id = decodeURIComponent(pathname.slice('/api/local/stream/'.length));
      const rec = getLocalTrackRecord(id);
      if (!rec) return sendJson(res, 404, { error: 'Local track not found' });
      const stat = fs.statSync(rec.filePath);
      const total = stat.size;
      const mime = getAudioMime(rec.filePath);
      const range = req.headers.range;
      if (range && range.startsWith('bytes=')) {
        const [startStr, endStr] = range.slice(6).split('-');
        const start = Math.max(0, parseInt(startStr, 10) || 0);
        const end = endStr ? Math.min(total - 1, parseInt(endStr, 10)) : total - 1;
        if (start >= total || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const chunkLen = end - start + 1;
        res.writeHead(206, {
          'Content-Type': mime,
          'Content-Length': chunkLen,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(rec.filePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(rec.filePath).pipe(res);
      return;
    }

    // ==================== EPHEMERAL LAN QR BIDIRECTIONAL SYNC ====================
    if (pathname === '/api/sync/lan/status' && req.method === 'GET') {
      return sendJson(res, 200, getLanSyncStatus());
    }

    if (pathname === '/api/sync/lan/start' && req.method === 'POST') {
      if (isMultiUserMode()) {
        return sendJson(res, 403, { error: '云端多用户模式请直接使用 JSON 备份导出/导入' });
      }
      const body = await readJsonBody(req).catch(() => ({}));
      const info = await startLanSyncSession({
        tls: Boolean(body?.tls),
        getExportData: () => exportSafeBackup(sessionId),
        applyImportData: (payload) => importSafeBackup(payload, sessionId),
      });
      return sendJson(res, 200, info);
    }

    if (pathname === '/api/sync/lan/stop' && req.method === 'POST') {
      return sendJson(res, 200, await stopLanSyncSession());
    }

    if (pathname === '/api/sync/lan/approve' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const resApprove = approveLanSyncImport(String(body?.id || '').trim());
      return sendJson(res, resApprove.ok ? 200 : 400, resApprove);
    }

    if (pathname === '/api/sync/lan/reject' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const resReject = rejectLanSyncImport(String(body?.id || '').trim());
      return sendJson(res, resReject.ok ? 200 : 400, resReject);
    }

    // ==================== OFFLINE AUDIO CACHE (Auto-Cache Played Tracks + LRU Eviction) ====================
    if (pathname === '/api/cache/status' && req.method === 'GET') {
      if (isMultiUserMode()) {
        return sendJson(res, 200, { ok: true, supported: false, enabled: false, maxMb: 512, maxBytes: 512 * 1024 * 1024, usedBytes: 0, totalTracks: 0, tracks: [] });
      }
      const s = loadStore(sessionId);
      return sendJson(res, 200, getOfflineCacheSummary({
        enabled: s.preferences?.offlineCacheEnabled !== false,
        maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
      }));
    }

    if (pathname === '/api/cache/config' && req.method === 'POST') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: '云端多用户模式不支持服务端离线缓存' });
      const body = await readJsonBody(req);
      const next = updateStore((s) => {
        if (body.enabled !== undefined) s.preferences.offlineCacheEnabled = Boolean(body.enabled);
        if (body.maxMb !== undefined) s.preferences.offlineCacheMaxMb = normalizeCacheLimitMb(body.maxMb);
        return s;
      }, sessionId);
      enforceOfflineCacheLimit(next.preferences.offlineCacheMaxMb);
      return sendJson(res, 200, getOfflineCacheSummary({
        enabled: next.preferences.offlineCacheEnabled !== false,
        maxMb: next.preferences.offlineCacheMaxMb,
      }));
    }

    if (pathname === '/api/cache/prefetch' && req.method === 'POST') {
      if (isMultiUserMode()) return sendJson(res, 200, { ok: false, skipped: true });
      const s = loadStore(sessionId);
      if (s.preferences?.offlineCacheEnabled === false) {
        return sendJson(res, 200, { ok: true, skipped: true, reason: 'disabled' });
      }
      const body = await readJsonBody(req);
      const track = body?.track;
      const audioUrl = String(body?.audioUrl || '').trim();
      if (!track?.platform || !track?.id || !audioUrl || !isAllowedProxyUrl(audioUrl)) {
        return sendJson(res, 400, { error: 'Invalid track or disallowed audio URL for offline cache' });
      }
      const existing = getCachedTrackEntry(track.platform, track.id, { touch: true });
      if (existing) {
        return sendJson(res, 200, { ok: true, alreadyCached: true, key: existing.key });
      }
      const maxMb = s.preferences?.offlineCacheMaxMb ?? 512;
      cacheTrackFromUpstream({
        track,
        audioUrl,
        coverUrl: String(body?.coverUrl || track.cover || ''),
        lyric: body?.lyric || null,
        qualityLabel: String(body?.qualityLabel || ''),
        br: Number(body?.br || 0),
        maxMb,
      }).catch(() => {});
      return sendJson(res, 200, { ok: true, queued: true });
    }

    if (pathname.startsWith('/api/cache/item/') && req.method === 'DELETE') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: 'Not available in multi-user mode' });
      const key = decodeURIComponent(pathname.slice('/api/cache/item/'.length));
      const s = loadStore(sessionId);
      return sendJson(res, 200, deleteCachedTrack(key, {
        enabled: s.preferences?.offlineCacheEnabled !== false,
        maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
      }));
    }

    if (pathname === '/api/cache' && req.method === 'DELETE') {
      if (isMultiUserMode()) return sendJson(res, 403, { error: 'Not available in multi-user mode' });
      const s = loadStore(sessionId);
      return sendJson(res, 200, clearOfflineCache({
        enabled: s.preferences?.offlineCacheEnabled !== false,
        maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
      }));
    }

    if (pathname.startsWith('/api/cache/cover/') && req.method === 'GET') {
      const key = decodeURIComponent(pathname.slice('/api/cache/cover/'.length));
      const cov = getCachedCoverByKey(key);
      if (!cov) return sendJson(res, 404, { error: 'Cached cover not found' });
      const stat = fs.statSync(cov.filePath);
      res.writeHead(200, {
        'Content-Type': cov.mime || 'image/jpeg',
        'Content-Length': stat.size,
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
      });
      fs.createReadStream(cov.filePath).pipe(res);
      return;
    }

    if (pathname.startsWith('/api/cache/stream/') && (req.method === 'GET' || req.method === 'HEAD')) {
      const key = decodeURIComponent(pathname.slice('/api/cache/stream/'.length));
      const rec = getCachedAudioByKey(key);
      if (!rec) return sendJson(res, 404, { error: 'Cached audio not found' });
      const stat = fs.statSync(rec.filePath);
      const total = stat.size;
      const range = req.headers.range;
      if (range && range.startsWith('bytes=')) {
        const [startStr, endStr] = range.slice(6).split('-');
        const start = Math.max(0, parseInt(startStr, 10) || 0);
        const end = endStr ? Math.min(total - 1, parseInt(endStr, 10)) : total - 1;
        if (start >= total || end < start) {
          res.writeHead(416, { 'Content-Range': `bytes */${total}` });
          res.end();
          return;
        }
        const chunkLen = end - start + 1;
        res.writeHead(206, {
          'Content-Type': rec.mime,
          'Content-Length': chunkLen,
          'Content-Range': `bytes ${start}-${end}/${total}`,
          'Accept-Ranges': 'bytes',
          'Access-Control-Allow-Origin': '*',
        });
        if (req.method === 'HEAD') { res.end(); return; }
        fs.createReadStream(rec.filePath, { start, end }).pipe(res);
        return;
      }
      res.writeHead(200, {
        'Content-Type': rec.mime,
        'Content-Length': total,
        'Accept-Ranges': 'bytes',
        'Access-Control-Allow-Origin': '*',
      });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(rec.filePath).pipe(res);
      return;
    }

    if (pathname === '/api/sync/lan/pull' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const targetUrl = String(body?.url || '').trim();
      if (!isValidLanSyncTargetUrl(targetUrl)) {
        return sendJson(res, 400, { error: '同步链接格式无效，仅允许局域网设备的 /sync/<令牌> 地址' });
      }
      const resp = await lanSyncRequest(`${targetUrl}${targetUrl.includes('?') ? '&' : '?'}format=json`, {
        method: 'GET',
        headers: { Accept: 'application/json', 'X-Aether-Sync': '1' },
        expectedFingerprint: String(body?.tlsFingerprint || '').trim(),
      });
      if (!resp.ok) return sendJson(res, 502, { error: `连接对方失败 (HTTP ${resp.status})，请确认双方在同一 Wi-Fi 且二维码未过期` });
      const payload = resp.json();
      const summary = importSafeBackup(payload, sessionId);
      const fresh = loadStore(sessionId);
      return sendJson(res, 200, { ...summary, state: safeStateView(fresh, stateMeta) });
    }

    if (pathname === '/api/sync/lan/push' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const targetUrl = String(body?.url || '').trim();
      if (!isValidLanSyncTargetUrl(targetUrl)) {
        return sendJson(res, 400, { error: '同步链接格式无效，仅允许局域网设备的 /sync/<令牌> 地址' });
      }
      const myData = exportSafeBackup(sessionId);
      const resp = await lanSyncRequest(targetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Aether-Sync': '1' },
        body: JSON.stringify(myData),
        expectedFingerprint: String(body?.tlsFingerprint || '').trim(),
        timeoutMs: 65000,
      });
      let result = {};
      try { result = resp.json(); } catch {}
      if (!resp.ok) return sendJson(res, 502, { error: result.error || `推送失败 (HTTP ${resp.status})` });
      return sendJson(res, 200, { ok: true, remoteSummary: result });
    }

    if (pathname === '/api/preferences' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const next = updateStore((s) => {
        s.preferences = { ...s.preferences, ...body };
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, preferences: next.preferences });
    }

    // Unified multi-platform + free library search (NetEase + QQ + KuGou + Kuwo Free + Audius Open)
    if (pathname === '/api/search' && req.method === 'GET') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      const platform = urlObj.searchParams.get('platform') || 'all';
      const limit = Math.min(40, Math.max(1, Number(urlObj.searchParams.get('limit') || 15)));
      if (!q) return sendJson(res, 200, { tracks: [], errors: {} });

      const store = loadStore(sessionId);
      const hasCustomApi = Boolean(store.netease?.apiBase || store.qq?.apiBase || store.kugou?.apiBase);
      const runSearch = async () => {
        const errors = {};
        const wantFree = platform === 'all' || platform === 'free';

        const [kwTracks, ncmTracks, qqTracks, kgTracks, audTracks] = await Promise.all([
          wantFree || platform === 'kuwo'
            ? providerBreaker.execute('kuwo', () => searchKuwo(q, { limit })).catch((e) => {
                errors.kuwo = e.message;
                return [];
              })
            : Promise.resolve([]),
          platform === 'all' || platform === 'netease'
            ? providerBreaker
                .execute('netease', () =>
                  searchNetease(q, {
                    limit,
                    cookie: store.netease.cookie,
                    apiBase: store.netease.apiBase,
                  })
                )
                .catch((e) => {
                  errors.netease = e.message;
                  return [];
                })
            : Promise.resolve([]),
          platform === 'all' || platform === 'qq'
            ? providerBreaker
                .execute('qq', () =>
                  searchQQ(q, {
                    limit,
                    cookie: store.qq.cookie,
                    apiBase: store.qq.apiBase,
                  })
                )
                .catch((e) => {
                  errors.qq = e.message;
                  return [];
                })
            : Promise.resolve([]),
          platform === 'all' || platform === 'kugou'
            ? providerBreaker
                .execute('kugou', () =>
                  searchKugou(q, {
                    limit,
                    cookie: store.kugou?.cookie,
                    apiBase: store.kugou?.apiBase,
                  })
                )
                .catch((e) => {
                  errors.kugou = e.message;
                  return [];
                })
            : Promise.resolve([]),
          wantFree || platform === 'audius'
            ? providerBreaker
                .execute('audius', () => searchAudius(q, { limit: platform === 'all' ? Math.min(6, limit) : limit }))
                .catch((e) => {
                  errors.audius = e.message;
                  return [];
                })
            : Promise.resolve([]),
        ]);

        const merged =
          platform === 'free'
            ? interleaveLists(kwTracks, audTracks)
            : interleaveLists(kwTracks, ncmTracks, qqTracks, kgTracks, audTracks);
        return {
          tracks: merged,
          counts: {
            netease: ncmTracks.length,
            qq: qqTracks.length,
            kugou: kgTracks.length,
            kuwo: kwTracks.length,
            audius: audTracks.length,
            free: kwTracks.length + audTracks.length,
          },
          errors,
        };
      };

      if (hasCustomApi) {
        return sendJson(res, 200, await runSearch());
      }
      const cacheKey = `${platform}|${limit}|${q.toLowerCase()}`;
      const { value: payload, cacheStatus } = await searchCache.getOrCompute(cacheKey, runSearch, {
        shouldCache: (v) => Array.isArray(v?.tracks) && v.tracks.length > 0,
      });
      res.setHeader('X-Aether-Cache', cacheStatus);
      return sendJson(res, 200, payload);
    }

    // Charts (NetEase + QQ + KuGou + Kuwo Free + Audius Open)
    const chartMatch = pathname.match(/^\/api\/charts\/(netease|qq|kugou|kuwo|audius)\/([^/]+)$/);
    if (chartMatch && req.method === 'GET') {
      const [, platform, rawId] = chartMatch;
      const id = decodeURIComponent(rawId);
      const store = loadStore(sessionId);
      const tracks =
        platform === 'netease'
          ? await getNeteasePlaylistTracks(id, {
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
              limit: 40,
            })
          : platform === 'qq'
            ? await getQQChartTracks(id, {
                cookie: store.qq.cookie,
                limit: 40,
              })
            : platform === 'kugou'
              ? await getKugouChartTracks(id, {
                  cookie: store.kugou?.cookie,
                  limit: 40,
                })
              : platform === 'kuwo'
                ? await getKuwoChartTracks(id, { limit: 40 })
                : await getAudiusChartTracks(id, { limit: 40 });
      return sendJson(res, 200, { platform, id, tracks });
    }

    // User playlists across all 3 linked platforms
    if (pathname === '/api/playlists' && req.method === 'GET') {
      const store = loadStore(sessionId);
      const [ncm, qq, kugou] = await Promise.all([
        store.netease.profile?.uid
          ? getNeteaseUserPlaylists(store.netease.profile.uid, {
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
            }).catch(() => [])
          : Promise.resolve([]),
        store.qq.profile?.uid || store.qq.uin
          ? getQQUserPlaylists(store.qq.profile?.uid || store.qq.uin, {
              cookie: store.qq.cookie,
              apiBase: store.qq.apiBase,
            }).catch(() => [])
          : Promise.resolve([]),
        store.kugou?.userid || store.kugou?.apiBase
          ? getKugouUserPlaylists({
              cookie: store.kugou.cookie,
              userid: store.kugou.userid,
              token: store.kugou.token,
              apiBase: store.kugou.apiBase,
            }).catch(() => [])
          : Promise.resolve([]),
      ]);
      return sendJson(res, 200, { netease: ncm, qq, kugou });
    }

    // Specific playlist tracks + metadata (supports NetEase, QQ, KuGou, Kuwo Free, Audius Open!)
    const plMatch = pathname.match(/^\/api\/playlist\/(netease|qq|kugou|kuwo|audius)\/([^/]+)$/);
    if (plMatch && req.method === 'GET') {
      const [, platform, rawId] = plMatch;
      const id = decodeURIComponent(rawId);
      const store = loadStore(sessionId);
      const detail =
        platform === 'netease'
          ? await getNeteasePlaylistDetail(id, {
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
              limit: 80,
            })
          : platform === 'qq'
            ? await getQQPlaylistDetail(id, {
                cookie: store.qq.cookie,
                apiBase: store.qq.apiBase,
                limit: 80,
              })
            : platform === 'kugou'
              ? await getKugouPlaylistDetail(id, {
                  cookie: store.kugou?.cookie,
                  apiBase: store.kugou?.apiBase,
                  limit: 80,
                })
              : platform === 'kuwo'
                ? await getKuwoPlaylistDetail(id, { limit: 80 })
                : await getAudiusPlaylistDetail(id, { limit: 80 });
      return sendJson(res, 200, { platform, id, playlist: detail.playlist, tracks: detail.tracks });
    }

    // Discover / search public playlists across all platforms + Free Libraries
    if (pathname === '/api/playlists/discover' && req.method === 'GET') {
      const platform = urlObj.searchParams.get('platform') || 'all';
      const q = (urlObj.searchParams.get('q') || '').trim();
      const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
      const store = loadStore(sessionId);
      const errors = {};
      const wantFree = platform === 'all' || platform === 'free';
      const [kw, ncm, qq, kg, aud] = await Promise.all([
        wantFree || platform === 'kuwo'
          ? (q ? searchKuwoPlaylists(q, { limit }) : getKuwoFeaturedPlaylists({ limit })).catch((e) => {
              errors.kuwo = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'netease'
          ? (q
              ? searchNeteasePlaylists(q, { limit, cookie: store.netease.cookie, apiBase: store.netease.apiBase })
              : getNeteaseFeaturedPlaylists({ limit, cookie: store.netease.cookie, apiBase: store.netease.apiBase })
            ).catch((e) => {
              errors.netease = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'qq'
          ? (q
              ? searchQQPlaylists(q, { limit, cookie: store.qq.cookie })
              : getQQFeaturedPlaylists({ limit, cookie: store.qq.cookie })
            ).catch((e) => {
              errors.qq = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'kugou'
          ? (q
              ? searchKugouPlaylists(q, { limit, cookie: store.kugou?.cookie })
              : getKugouFeaturedPlaylists({ limit, cookie: store.kugou?.cookie })
            ).catch((e) => {
              errors.kugou = e.message;
              return [];
            })
          : Promise.resolve([]),
        wantFree || platform === 'audius'
          ? (q ? searchAudiusPlaylists(q, { limit: Math.min(6, limit) }) : getAudiusFeaturedPlaylists({ limit: Math.min(6, limit) })).catch((e) => {
              errors.audius = e.message;
              return [];
            })
          : Promise.resolve([]),
      ]);
      return sendJson(res, 200, {
        playlists: platform === 'free' ? interleaveLists(kw, aud) : interleaveLists(kw, ncm, qq, kg, aud),
        counts: { netease: ncm.length, qq: qq.length, kugou: kg.length, kuwo: kw.length, audius: aud.length },
        errors,
      });
    }

    // Search albums across all platforms + Free Lossless Library
    if (pathname === '/api/albums/search' && req.method === 'GET') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      const platform = urlObj.searchParams.get('platform') || 'all';
      const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
      if (!q) return sendJson(res, 200, { albums: [], counts: { netease: 0, qq: 0, kugou: 0, kuwo: 0 }, errors: {} });
      const store = loadStore(sessionId);
      const errors = {};
      const [kw, ncm, qq, kg] = await Promise.all([
        platform === 'all' || platform === 'free' || platform === 'kuwo'
          ? searchKuwoAlbums(q, { limit }).catch((e) => {
              errors.kuwo = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'netease'
          ? searchNeteaseAlbums(q, { limit, cookie: store.netease.cookie, apiBase: store.netease.apiBase }).catch((e) => {
              errors.netease = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'qq'
          ? searchQQAlbums(q, { limit, cookie: store.qq.cookie }).catch((e) => {
              errors.qq = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'kugou'
          ? searchKugouAlbums(q, { limit, cookie: store.kugou?.cookie }).catch((e) => {
              errors.kugou = e.message;
              return [];
            })
          : Promise.resolve([]),
      ]);
      return sendJson(res, 200, {
        albums: interleaveLists(kw, ncm, qq, kg),
        counts: { netease: ncm.length, qq: qq.length, kugou: kg.length, kuwo: kw.length },
        errors,
      });
    }

    // Album detail + full album tracks (NetEase + QQ + KuGou + Kuwo Free)
    const albumMatch = pathname.match(/^\/api\/album\/(netease|qq|kugou|kuwo)\/([^/]+)$/);
    if (albumMatch && req.method === 'GET') {
      const [, platform, rawId] = albumMatch;
      const id = decodeURIComponent(rawId);
      const store = loadStore(sessionId);
      const detail =
        platform === 'netease'
          ? await getNeteaseAlbumDetail(id, { cookie: store.netease.cookie, apiBase: store.netease.apiBase })
          : platform === 'qq'
            ? await getQQAlbumDetail(id, { cookie: store.qq.cookie, limit: 80 })
            : platform === 'kugou'
              ? await getKugouAlbumDetail(id, { cookie: store.kugou?.cookie, limit: 80 })
              : await getKuwoAlbumDetail(id, { limit: 80 });
      return sendJson(res, 200, { platform, id, album: detail.album, tracks: detail.tracks });
    }

    // Custom Playlists CRUD (fully isolated per-device in multi-user mode!)
    if (pathname === '/api/custom-playlists' && req.method === 'GET') {
      const store = loadStore(sessionId);
      return sendJson(res, 200, { playlists: Array.isArray(store.customPlaylists) ? store.customPlaylists : [] });
    }

    if (pathname === '/api/custom-playlists' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const name = String(body.name || '').trim().slice(0, 60);
      if (!name) return sendJson(res, 400, { error: '请输入歌单名称' });
      const description = String(body.description || '').trim().slice(0, 200);
      const rawTracks = Array.isArray(body.tracks) ? body.tracks : [];
      const seen = new Set();
      const tracks = [];
      for (const rt of rawTracks) {
        const clean = sanitizeTrackForStorage(rt);
        if (clean && !seen.has(clean.uid)) {
          seen.add(clean.uid);
          tracks.push(clean);
        }
        if (tracks.length >= 500) break;
      }
      const cover = String(body.cover || tracks.find((t) => t.cover)?.cover || '').slice(0, 600);
      const nowIso = new Date().toISOString();
      const created = {
        id: `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        name,
        description,
        cover,
        tracks,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      const next = updateStore((s) => {
        const list = Array.isArray(s.customPlaylists) ? s.customPlaylists : [];
        if (list.length >= 50) throw new Error('自定义播放列表数量已达上限（50 个）');
        s.customPlaylists = [created, ...list];
        return s;
      }, sessionId);
      return sendJson(res, 201, { ok: true, playlist: created, playlists: next.customPlaylists });
    }

    const cplTrackDelMatch = pathname.match(/^\/api\/custom-playlists\/([^/]+)\/tracks\/([^/]+)$/);
    if (cplTrackDelMatch && req.method === 'DELETE') {
      const plId = decodeURIComponent(cplTrackDelMatch[1]);
      const trackUid = decodeURIComponent(cplTrackDelMatch[2]);
      let updatedPl = null;
      const next = updateStore((s) => {
        const list = Array.isArray(s.customPlaylists) ? s.customPlaylists : [];
        const target = list.find((p) => p.id === plId);
        if (!target) throw new Error('未找到该自定义播放列表');
        target.tracks = (target.tracks || []).filter((t) => t.uid !== trackUid);
        if (!target.cover || !target.tracks.some((t) => t.cover === target.cover)) {
          target.cover = target.tracks.find((t) => t.cover)?.cover || '';
        }
        target.updatedAt = new Date().toISOString();
        updatedPl = target;
        s.customPlaylists = list;
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, playlist: updatedPl, playlists: next.customPlaylists });
    }

    const cplTracksAddMatch = pathname.match(/^\/api\/custom-playlists\/([^/]+)\/tracks$/);
    if (cplTracksAddMatch && req.method === 'POST') {
      const plId = decodeURIComponent(cplTracksAddMatch[1]);
      const body = await readJsonBody(req);
      const incoming = Array.isArray(body.tracks) ? body.tracks : body.track ? [body.track] : [];
      if (!incoming.length) return sendJson(res, 400, { error: '没有可添加的曲目' });
      let updatedPl = null;
      let addedCount = 0;
      const next = updateStore((s) => {
        const list = Array.isArray(s.customPlaylists) ? s.customPlaylists : [];
        const target = list.find((p) => p.id === plId);
        if (!target) throw new Error('未找到该自定义播放列表');
        target.tracks = Array.isArray(target.tracks) ? target.tracks : [];
        const existing = new Set(target.tracks.map((t) => t.uid));
        for (const rt of incoming) {
          const clean = sanitizeTrackForStorage(rt);
          if (clean && !existing.has(clean.uid) && target.tracks.length < 500) {
            existing.add(clean.uid);
            target.tracks.push(clean);
            addedCount += 1;
          }
        }
        if (!target.cover) {
          target.cover = target.tracks.find((t) => t.cover)?.cover || '';
        }
        target.updatedAt = new Date().toISOString();
        updatedPl = target;
        s.customPlaylists = list;
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, addedCount, playlist: updatedPl, playlists: next.customPlaylists });
    }

    const cplMatch = pathname.match(/^\/api\/custom-playlists\/([^/]+)$/);
    if (cplMatch && req.method === 'PATCH') {
      const plId = decodeURIComponent(cplMatch[1]);
      const body = await readJsonBody(req);
      let updatedPl = null;
      const next = updateStore((s) => {
        const list = Array.isArray(s.customPlaylists) ? s.customPlaylists : [];
        const target = list.find((p) => p.id === plId);
        if (!target) throw new Error('未找到该自定义播放列表');
        if (body.name !== undefined) {
          const nm = String(body.name).trim().slice(0, 60);
          if (!nm) throw new Error('歌单名称不能为空');
          target.name = nm;
        }
        if (body.description !== undefined) {
          target.description = String(body.description).trim().slice(0, 200);
        }
        if (Array.isArray(body.tracks)) {
          const seen = new Set();
          target.tracks = body.tracks
            .map(sanitizeTrackForStorage)
            .filter((t) => t && !seen.has(t.uid) && seen.add(t.uid))
            .slice(0, 500);
        }
        if (body.cover !== undefined) {
          target.cover = String(body.cover || '').slice(0, 600);
        } else if (!target.cover) {
          target.cover = (target.tracks || []).find((t) => t.cover)?.cover || '';
        }
        target.updatedAt = new Date().toISOString();
        updatedPl = target;
        s.customPlaylists = list;
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, playlist: updatedPl, playlists: next.customPlaylists });
    }

    if (cplMatch && req.method === 'DELETE') {
      const plId = decodeURIComponent(cplMatch[1]);
      const next = updateStore((s) => {
        const list = Array.isArray(s.customPlaylists) ? s.customPlaylists : [];
        s.customPlaylists = list.filter((p) => p.id !== plId);
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, playlists: next.customPlaylists });
    }

    // Track playable stream URL (NetEase + QQ + KuGou)
    if (pathname === '/api/track/url' && req.method === 'GET') {
      const platform = urlObj.searchParams.get('platform');
      const id = urlObj.searchParams.get('id') || '';
      const mediaMid = urlObj.searchParams.get('mediaMid') || '';
      const store = loadStore(sessionId);
      const quality = urlObj.searchParams.get('quality') || store.preferences.audioQuality || 'exhigh';
      const bypassCache = urlObj.searchParams.get('bypassCache') === '1';

      // Offline-first playback: serve directly from local disk cache when present (works with zero internet!)
      if (!isMultiUserMode() && !bypassCache && ['netease', 'qq', 'kugou', 'kuwo', 'audius'].includes(platform)) {
        const cached = getCachedTrackEntry(platform, id, { touch: true });
        if (cached) {
          const streamUrl = `/api/cache/stream/${encodeURIComponent(cached.key)}`;
          return sendJson(res, 200, {
            url: streamUrl,
            proxyUrl: streamUrl,
            cached: true,
            cacheKey: cached.key,
            br: cached.br || 0,
            type: cached.audioExt || 'mp3',
            level: cached.audioExt === 'flac' ? 'lossless' : 'exhigh',
            qualityLabel: cached.qualityLabel || '离线缓存',
            isTrial: false,
          });
        }
      }

      if (platform === 'netease') {
        const result = await getNeteaseSongUrl(id, {
          quality,
          cookie: store.netease.cookie,
          apiBase: store.netease.apiBase,
        });
        return sendJson(res, 200, {
          ...result,
          proxyUrl: result.url
            ? `/api/proxy/audio?platform=netease&url=${encodeURIComponent(result.url)}`
            : '',
        });
      }
      if (platform === 'qq') {
        const result = await getQQSongUrl(id, {
          mediaMid,
          quality,
          cookie: store.qq.cookie,
          uin: store.qq.uin,
          apiBase: store.qq.apiBase,
        });
        return sendJson(res, 200, {
          ...result,
          proxyUrl: result.url
            ? `/api/proxy/audio?platform=qq&url=${encodeURIComponent(result.url)}`
            : '',
        });
      }
      if (platform === 'kugou') {
        const result = await getKugouSongUrl(id, {
          albumId: urlObj.searchParams.get('albumId') || '',
          emixsongid: urlObj.searchParams.get('emixsongid') || '',
          hash320: urlObj.searchParams.get('hash320') || '',
          sqHash: urlObj.searchParams.get('sqHash') || '',
          hiresHash: urlObj.searchParams.get('hiresHash') || '',
          quality,
          cookie: store.kugou?.cookie,
          userid: store.kugou?.userid,
          token: store.kugou?.token,
          apiBase: store.kugou?.apiBase,
        });
        return sendJson(res, 200, {
          ...result,
          proxyUrl: result.url
            ? `/api/proxy/audio?platform=kugou&url=${encodeURIComponent(result.url)}`
            : '',
        });
      }
      if (platform === 'kuwo') {
        const needCover = urlObj.searchParams.get('needCover') === '1';
        const result = await getKuwoSongUrl(id, { quality, needCover });
        return sendJson(res, 200, {
          ...result,
          proxyUrl: result.url
            ? `/api/proxy/audio?platform=kuwo&url=${encodeURIComponent(result.url)}`
            : '',
        });
      }
      if (platform === 'local_lib') {
        const rec = getLocalTrackRecord(id);
        if (!rec) return sendJson(res, 404, { error: '本地曲目文件不存在或已被移除，请重新扫描文件夹' });
        const streamUrl = `/api/local/stream/${encodeURIComponent(id)}`;
        const ext = path.extname(rec.filePath).replace(/^\./, '').toLowerCase() || 'audio';
        return sendJson(res, 200, {
          url: streamUrl,
          proxyUrl: streamUrl,
          level: ['flac', 'wav', 'alac', 'ape'].includes(ext) ? 'lossless' : 'exhigh',
          type: ext,
          br: ['flac', 'wav'].includes(ext) ? 960000 : 320000,
          isTrial: false,
          localSource: true,
        });
      }
      if (platform === 'audius') {
        const result = await getAudiusSongUrl(id);
        return sendJson(res, 200, {
          ...result,
          proxyUrl: result.url
            ? `/api/proxy/audio?platform=audius&url=${encodeURIComponent(result.url)}`
            : '',
        });
      }
      return sendJson(res, 400, { error: 'Unsupported platform' });
    }

    // Smart Cross-Platform + Open Lossless Audio Library Fallback
    if (pathname === '/api/track/match' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { title = '', artist = '', excludePlatform = '', requireFull = false } = body;
      // Prioritize open lossless library (Kuwo) first, then commercial siblings, then Audius open library
      const targets = ['kuwo', 'netease', 'qq', 'kugou', 'audius'].filter((p) => p !== excludePlatform);
      const query = `${title} ${artist}`.trim();
      const store = loadStore(sessionId);
      const quality = body.quality || store.preferences.audioQuality || 'exhigh';

      for (const targetPlatform of targets) {
        try {
          const candidates =
            targetPlatform === 'kuwo'
              ? await searchKuwo(query, { limit: 6 })
              : targetPlatform === 'audius'
                ? await searchAudius(query, { limit: 5 })
                : targetPlatform === 'netease'
                  ? await searchNetease(query, { limit: 6, cookie: store.netease.cookie, apiBase: store.netease.apiBase })
                  : targetPlatform === 'qq'
                    ? await searchQQ(query, { limit: 6, cookie: store.qq.cookie, apiBase: store.qq.apiBase })
                    : await searchKugou(query, { limit: 6, cookie: store.kugou?.cookie, apiBase: store.kugou?.apiBase });
          const ranked = candidates
            .map((c) => ({ track: c, score: similarityScore(title, artist, c) }))
            .filter((x) => x.score >= 30)
            .sort((a, b) => b.score - a.score);

          for (const item of ranked.slice(0, 3)) {
            const urlRes =
              targetPlatform === 'kuwo'
                ? await getKuwoSongUrl(item.track.id, { quality })
                : targetPlatform === 'audius'
                  ? await getAudiusSongUrl(item.track.id)
                  : targetPlatform === 'netease'
                    ? await getNeteaseSongUrl(item.track.id, { quality, cookie: store.netease.cookie, apiBase: store.netease.apiBase })
                    : targetPlatform === 'qq'
                      ? await getQQSongUrl(item.track.id, {
                          mediaMid: item.track.mediaMid,
                          quality,
                          cookie: store.qq.cookie,
                          uin: store.qq.uin,
                          apiBase: store.qq.apiBase,
                        })
                      : await getKugouSongUrl(item.track.id, {
                          albumId: item.track.albumId,
                          emixsongid: item.track.emixsongid,
                          hash320: item.track.hash320,
                          sqHash: item.track.sqHash,
                          hiresHash: item.track.hiresHash,
                          quality,
                          cookie: store.kugou?.cookie,
                          userid: store.kugou?.userid,
                          token: store.kugou?.token,
                          apiBase: store.kugou?.apiBase,
                        });
            if (urlRes.url && (!requireFull || !urlRes.isTrial)) {
              return sendJson(res, 200, {
                matched: true,
                sourcePlatform: targetPlatform,
                freeSource: Boolean(urlRes.freeSource || targetPlatform === 'kuwo' || targetPlatform === 'audius'),
                track: item.track,
                stream: {
                  ...urlRes,
                  proxyUrl: `/api/proxy/audio?platform=${targetPlatform}&url=${encodeURIComponent(urlRes.url)}`,
                },
              });
            }
          }
        } catch {
          // try next platform
        }
      }
      return sendJson(res, 200, { matched: false, sourcePlatform: targets[0] });
    }

    // Lyrics (NetEase YRC/LRC + QQ LRC + KuGou KRC/LRC + Kuwo Free LRC + Offline Cache Fallback)
    if (pathname === '/api/lyric' && req.method === 'GET') {
      const platform = urlObj.searchParams.get('platform');
      const id = urlObj.searchParams.get('id') || '';
      const store = loadStore(sessionId);
      const cachedLrc = !isMultiUserMode() ? getCachedLyric(platform, id) : null;
      if (cachedLrc && urlObj.searchParams.get('preferCache') === '1') {
        return sendJson(res, 200, { ...cachedLrc, cached: true });
      }
      try {
        if (platform === 'local_lib') {
          return sendJson(res, 200, readLocalTrackLyric(id));
        }
        if (platform === 'audius') {
          return sendJson(res, 200, { lrc: '', tlyric: '', yrc: '' });
        }
        if (!['netease', 'qq', 'kugou', 'kuwo'].includes(platform)) {
          return sendJson(res, 400, { error: 'Unsupported platform' });
        }
        const fetchLyric = async () => {
          if (platform === 'netease') {
            return getNeteaseLyric(id, {
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
            });
          }
          if (platform === 'qq') {
            return getQQLyric(id, {
              cookie: store.qq.cookie,
              apiBase: store.qq.apiBase,
            });
          }
          if (platform === 'kugou') {
            return getKugouLyric(id, {
              keyword: urlObj.searchParams.get('keyword') || '',
              duration: Number(urlObj.searchParams.get('duration') || 0),
              albumId: urlObj.searchParams.get('albumId') || '',
              cookie: store.kugou?.cookie,
              apiBase: store.kugou?.apiBase,
            });
          }
          return getKuwoLyric(id);
        };
        const lrcKey = `${platform}:${id}`;
        const { value: lyric, cacheStatus } = await lyricCache.getOrCompute(lrcKey, fetchLyric, {
          shouldCache: (v) => Boolean(v && (v.lrc || v.yrc || v.tlyric)),
        });
        res.setHeader('X-Aether-Cache', cacheStatus);
        return sendJson(res, 200, lyric);
      } catch (lrcErr) {
        if (cachedLrc) return sendJson(res, 200, { ...cachedLrc, cached: true });
        throw lrcErr;
      }
    }

    // NetEase Auth
    if (pathname === '/api/auth/netease/qr/create' && req.method === 'POST') {
      const store = loadStore(sessionId);
      const qr = await createNeteaseQr({ apiBase: store.netease.apiBase });
      return sendJson(res, 200, qr);
    }

    if (pathname === '/api/auth/netease/qr/check' && req.method === 'GET') {
      const key = urlObj.searchParams.get('key') || '';
      const store = loadStore(sessionId);
      const status = await checkNeteaseQr(key, { apiBase: store.netease.apiBase });
      if (status.code === 803 && status.cookie) {
        const profile = await getNeteaseAccount({
          cookie: status.cookie,
          apiBase: store.netease.apiBase,
        }).catch(() => null);
        const next = updateStore((s) => {
          s.netease.cookie = status.cookie;
          s.netease.profile = profile;
          s.netease.updatedAt = new Date().toISOString();
          return s;
        }, sessionId);
        return sendJson(res, 200, { ...status, profile, state: safeStateView(next, stateMeta) });
      }
      return sendJson(res, 200, status);
    }

    if (pathname === '/api/auth/netease/config' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const store = loadStore(sessionId);
      const cookie = body.cookie !== undefined ? String(body.cookie).trim() : store.netease.cookie;
      const apiBase =
        body.apiBase !== undefined ? sanitizeApiBase(body.apiBase) : store.netease.apiBase;
      const profile = cookie ? await getNeteaseAccount({ cookie, apiBase }).catch(() => null) : null;
      const next = updateStore((s) => {
        s.netease.cookie = cookie;
        s.netease.apiBase = apiBase;
        s.netease.profile = profile;
        s.netease.updatedAt = new Date().toISOString();
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, profile, state: safeStateView(next, stateMeta) });
    }

    if (pathname === '/api/auth/netease/logout' && req.method === 'POST') {
      const next = updateStore((s) => {
        s.netease.cookie = '';
        s.netease.profile = null;
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(next, stateMeta) });
    }

    // QQ Music Auth
    if (pathname === '/api/auth/qq/qr/create' && req.method === 'POST') {
      const qr = await createQQQr();
      return sendJson(res, 200, qr);
    }

    if (pathname === '/api/auth/qq/qr/check' && req.method === 'GET') {
      const token = urlObj.searchParams.get('token') || '';
      const status = await checkQQQr(token);
      if (status.code === 0 && status.cookie) {
        const store = loadStore(sessionId);
        const profile = await getQQAccount({
          cookie: status.cookie,
          uin: status.uin,
          apiBase: store.qq.apiBase,
        }).catch(() => ({
          uid: status.uin,
          nickname: status.nickname || `QQ用户 ${status.uin}`,
          avatar: status.uin ? `https://q1.qlogo.cn/g?b=qq&nk=${status.uin}&s=100` : '',
        }));
        const next = updateStore((s) => {
          s.qq.cookie = status.cookie;
          s.qq.uin = status.uin || s.qq.uin;
          s.qq.profile = profile;
          s.qq.updatedAt = new Date().toISOString();
          return s;
        }, sessionId);
        return sendJson(res, 200, { ...status, profile, state: safeStateView(next, stateMeta) });
      }
      return sendJson(res, 200, status);
    }

    if (pathname === '/api/auth/qq/config' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const store = loadStore(sessionId);
      const cookie = body.cookie !== undefined ? String(body.cookie).trim() : store.qq.cookie;
      const uin = body.uin !== undefined ? String(body.uin).trim() : store.qq.uin;
      const apiBase = body.apiBase !== undefined ? sanitizeApiBase(body.apiBase) : store.qq.apiBase;
      const profile =
        cookie || uin ? await getQQAccount({ cookie, uin, apiBase }).catch(() => null) : null;
      const next = updateStore((s) => {
        s.qq.cookie = cookie;
        s.qq.uin = uin || profile?.uid || '';
        s.qq.apiBase = apiBase;
        s.qq.profile = profile;
        s.qq.updatedAt = new Date().toISOString();
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, profile, state: safeStateView(next, stateMeta) });
    }

    if (pathname === '/api/auth/qq/logout' && req.method === 'POST') {
      const next = updateStore((s) => {
        s.qq.cookie = '';
        s.qq.uin = '';
        s.qq.profile = null;
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(next, stateMeta) });
    }

    // KuGou Music Auth
    if (pathname === '/api/auth/kugou/qr/create' && req.method === 'POST') {
      const store = loadStore(sessionId);
      const qr = await createKugouQr({ apiBase: store.kugou?.apiBase });
      return sendJson(res, 200, qr);
    }

    if (pathname === '/api/auth/kugou/qr/check' && req.method === 'GET') {
      const key = urlObj.searchParams.get('key') || '';
      const store = loadStore(sessionId);
      const status = await checkKugouQr(key, { apiBase: store.kugou?.apiBase });
      if (status.status === 4 && (status.token || status.userid)) {
        const profile = {
          uid: status.userid,
          nickname: status.nickname || `酷狗用户 (${status.userid})`,
          avatar: status.avatar || '',
        };
        const next = updateStore((s) => {
          s.kugou = {
            ...(s.kugou || {}),
            userid: status.userid,
            token: status.token,
            profile,
            updatedAt: new Date().toISOString(),
          };
          return s;
        }, sessionId);
        return sendJson(res, 200, { ...status, profile, state: safeStateView(next, stateMeta) });
      }
      return sendJson(res, 200, status);
    }

    if (pathname === '/api/auth/kugou/config' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const store = loadStore(sessionId);
      const prev = store.kugou || {};
      const cookie = body.cookie !== undefined ? String(body.cookie).trim() : prev.cookie || '';
      const userid = body.userid !== undefined ? String(body.userid).trim() : prev.userid || '';
      const token = body.token !== undefined ? String(body.token).trim() : prev.token || '';
      const apiBase = body.apiBase !== undefined ? sanitizeApiBase(body.apiBase) : prev.apiBase || '';
      const profile =
        cookie || userid || token
          ? await getKugouAccount({ cookie, userid, token, apiBase }).catch(() => null)
          : null;
      const next = updateStore((s) => {
        s.kugou = { cookie, userid, token, apiBase, profile, updatedAt: new Date().toISOString() };
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, profile, state: safeStateView(next, stateMeta) });
    }

    if (pathname === '/api/auth/kugou/logout' && req.method === 'POST') {
      const next = updateStore((s) => {
        s.kugou = { cookie: '', userid: '', token: '', apiBase: s.kugou?.apiBase || '', profile: null, updatedAt: null };
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(next, stateMeta) });
    }

    // Proxies
    if (pathname === '/api/proxy/audio' && (req.method === 'GET' || req.method === 'HEAD')) {
      return await handleProxyAudio(req, res, urlObj);
    }
    if (pathname === '/api/proxy/image' && req.method === 'GET') {
      return await handleProxyImage(req, res, urlObj);
    }

    // Wallpaper Engine <-> Pop-Out Web Player Local Bridge
    if (pathname === '/api/wallpaper/open-web' && req.method === 'POST') {
      if (!isLoopbackRemote(req)) {
        return sendJson(res, 403, { error: 'Loopback access only' });
      }
      const body = await readJsonBody(req);
      const allowedTabs = new Set(['search', 'albums', 'playlists', 'custom', 'charts', 'queue', 'accounts', 'orbit']);
      const tab = allowedTabs.has(body.tab) ? body.tab : 'search';
      const rawHostPort = String(req.headers.host || `127.0.0.1:${DEFAULT_PORT}`)
        .trim()
        .replace(/^0\.0\.0\.0/, '127.0.0.1');
      const hostPort = /^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(rawHostPort)
        ? rawHostPort
        : `127.0.0.1:${DEFAULT_PORT}`;
      const params = new URLSearchParams({ from: 'wallpaper', tab });
      if (body.platform && ['netease', 'qq', 'kugou'].includes(body.platform)) params.set('platform', body.platform);
      if (body.albumId) params.set('albumId', String(body.albumId).slice(0, 80));
      const targetUrl = `http://${hostPort}/?${params.toString()}`;
      openExternalBrowserUrl(targetUrl);
      return sendJson(res, 200, { ok: true, url: targetUrl });
    }

    if (pathname === '/api/wallpaper/now-playing' && req.method === 'POST') {
      const body = await readJsonBody(req);
      wallpaperBridge.nowPlaying = {
        uid: String(body.uid || ''),
        title: String(body.title || '').slice(0, 200),
        artist: String(body.artist || '').slice(0, 200),
        album: String(body.album || '').slice(0, 200),
        albumId: String(body.albumId || '').slice(0, 80),
        cover: String(body.cover || '').slice(0, 1200),
        platform: String(body.platform || 'demo').slice(0, 24),
        qualityText: String(body.qualityText || '').slice(0, 60),
        playing: Boolean(body.playing),
        currentTime: Number(body.currentTime) || 0,
        duration: Number(body.duration) || 0,
        lyric: body.lyric && typeof body.lyric === 'object' ? body.lyric : null,
        updatedAt: Date.now(),
      };
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/wallpaper/now-playing' && req.method === 'GET') {
      return sendJson(res, 200, {
        nowPlaying: wallpaperBridge.nowPlaying,
        serverTime: Date.now(),
        orbitText: wallpaperBridge.orbitText,
        orbitTextUpdatedAt: wallpaperBridge.orbitTextUpdatedAt,
      });
    }

    if (pathname === '/api/wallpaper/command' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const allowedCmds = new Set(['toggle', 'play', 'pause', 'next', 'prev', 'seek', 'quality', 'volume', 'cross-match']);
      if (!allowedCmds.has(body.cmd)) {
        return sendJson(res, 400, { error: 'Invalid command' });
      }
      wallpaperBridge.cmdSeq += 1;
      wallpaperBridge.lastCmd = {
        seq: wallpaperBridge.cmdSeq,
        cmd: body.cmd,
        value: body.value ?? null,
        at: Date.now(),
      };
      return sendJson(res, 200, { ok: true, seq: wallpaperBridge.cmdSeq });
    }

    if (pathname === '/api/wallpaper/command' && req.method === 'GET') {
      const since = Number(urlObj.searchParams.get('since') || 0);
      return sendJson(res, 200, {
        seq: wallpaperBridge.cmdSeq,
        command: wallpaperBridge.cmdSeq > since ? wallpaperBridge.lastCmd : null,
      });
    }

    if (pathname === '/api/wallpaper/orbit-text' && req.method === 'POST') {
      const body = await readJsonBody(req);
      wallpaperBridge.orbitText = String(body.text || '').slice(0, 1000);
      wallpaperBridge.orbitTextUpdatedAt = Date.now();
      return sendJson(res, 200, { ok: true, orbitText: wallpaperBridge.orbitText, updatedAt: wallpaperBridge.orbitTextUpdatedAt });
    }

    // Static files (GET + HEAD)
    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req, res, pathname, publicDir);
    }

    sendJson(res, 404, { error: 'Route not found' });
  } catch (err) {
    if (!res.headersSent) {
      sendJson(res, 500, { error: err?.message || 'Internal server error' });
    } else if (!res.writableEnded) {
      res.end();
    }
  }
  });
}

export function startGateway({
  port = DEFAULT_PORT,
  host = DEFAULT_HOST,
  publicDir = DEFAULT_PUBLIC_DIR,
} = {}) {
  return new Promise((resolve, reject) => {
    const server = createGatewayServer({ publicDir });
    const tryListen = (p) => {
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE' && p !== 0) {
          tryListen(0);
        } else {
          reject(err);
        }
      });
      server.listen(p, host, () => {
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : p;
        const url = `http://${host}:${actualPort}`;
        resolve({
          server,
          port: actualPort,
          url,
          close: async () => {
            await stopLanSyncSession().catch(() => {});
            await new Promise((r) => server.close(() => r()));
          },
        });
      });
    };
    tryListen(port);
  });
}

process.on('uncaughtException', (err) => {
  console.error('[Aether Pulse] Uncaught exception:', err?.message || err);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Aether Pulse] Unhandled rejection:', reason);
});

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  startGateway().then(({ url }) => {
    console.log(`\n  ✦ AETHER PULSE Gateway running at ${url}\n`);
  });
}
