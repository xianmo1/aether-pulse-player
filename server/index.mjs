import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import {
  loadStore,
  updateStore,
  clearSession,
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
  NETEASE_CHARTS,
} from './providers/netease.mjs';
import {
  searchQQ,
  getQQSongUrl,
  getQQLyric,
  getQQAccount,
  getQQUserPlaylists,
  getQQPlaylistTracks,
  getQQChartTracks,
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
  getKugouPlaylistTracks,
  getKugouChartTracks,
  createKugouQr,
  checkKugouQr,
  KUGOU_CHARTS,
} from './providers/kugou.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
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

function isPrivateOrLocalHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h) return true;
  if (h === 'localhost' || h === '::1' || h === '0.0.0.0' || h.endsWith('.local') || h.endsWith('.internal')) {
    return true;
  }
  if (/^127\./.test(h) || /^10\./.test(h) || /^192\.168\./.test(h) || /^169\.254\./.test(h)) return true;
  const m172 = h.match(/^172\.(\d+)\./);
  if (m172 && Number(m172[1]) >= 16 && Number(m172[1]) <= 31) return true;
  if (/^(fc|fd|fe80)/i.test(h)) return true;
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
    charts: {
      netease: NETEASE_CHARTS,
      qq: QQ_CHARTS,
      kugou: KUGOU_CHARTS,
    },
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

async function handleProxyAudio(req, res, urlObj) {
  const target = urlObj.searchParams.get('url') || '';
  const platform = urlObj.searchParams.get('platform') || '';
  if (!target || !isAllowedProxyUrl(target)) {
    return sendJson(res, 400, { error: 'Invalid or disallowed audio URL' });
  }
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    Referer:
      platform === 'qq'
        ? 'https://y.qq.com/'
        : platform === 'kugou'
          ? 'https://www.kugou.com/'
          : 'https://music.163.com/',
  };
  if (req.headers.range) {
    headers.Range = req.headers.range;
  }
  const upstream = await fetchWithConnectTimeout(target, { headers }, 18000);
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
  if (upstream.body) {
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
  const upstream = await fetchWithConnectTimeout(
    target,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
        Referer:
          target.includes('gtimg') || target.includes('qq.com')
            ? 'https://y.qq.com/'
            : target.includes('kgimg') || target.includes('kugou')
              ? 'https://www.kugou.com/'
              : 'https://music.163.com/',
      },
    },
    12000
  );
  res.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') || 'image/jpeg',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'public, max-age=86400',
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
  const fullPath = path.join(publicDir, safePath);
  if (!fullPath.startsWith(publicDir)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  if (!fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    res.writeHead(404);
    res.end('Not Found');
    return;
  }
  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(fullPath).pipe(res);
}

export function createGatewayServer({ publicDir = DEFAULT_PUBLIC_DIR } = {}) {
  return http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
  const { pathname } = urlObj;

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Aether-Session',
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
        version: '1.0.0',
        multiUser,
      });
    }

    if (pathname === '/api/state' && req.method === 'GET') {
      const store = loadStore(sessionId);
      return sendJson(res, 200, safeStateView(store, stateMeta));
    }

    if (pathname === '/api/session/reset' && req.method === 'POST') {
      const fresh = clearSession(sessionId);
      return sendJson(res, 200, { ok: true, state: safeStateView(fresh, stateMeta) });
    }

    if (pathname === '/api/preferences' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const next = updateStore((s) => {
        s.preferences = { ...s.preferences, ...body };
        return s;
      }, sessionId);
      return sendJson(res, 200, { ok: true, preferences: next.preferences });
    }

    // Unified tri-platform search (NetEase + QQ + KuGou)
    if (pathname === '/api/search' && req.method === 'GET') {
      const q = (urlObj.searchParams.get('q') || '').trim();
      const platform = urlObj.searchParams.get('platform') || 'all';
      const limit = Math.min(40, Math.max(1, Number(urlObj.searchParams.get('limit') || 15)));
      if (!q) return sendJson(res, 200, { tracks: [], errors: {} });

      const store = loadStore(sessionId);
      const errors = {};

      const [ncmTracks, qqTracks, kgTracks] = await Promise.all([
        platform === 'all' || platform === 'netease'
          ? searchNetease(q, {
              limit,
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
            }).catch((e) => {
              errors.netease = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'qq'
          ? searchQQ(q, {
              limit,
              cookie: store.qq.cookie,
              apiBase: store.qq.apiBase,
            }).catch((e) => {
              errors.qq = e.message;
              return [];
            })
          : Promise.resolve([]),
        platform === 'all' || platform === 'kugou'
          ? searchKugou(q, {
              limit,
              cookie: store.kugou?.cookie,
              apiBase: store.kugou?.apiBase,
            }).catch((e) => {
              errors.kugou = e.message;
              return [];
            })
          : Promise.resolve([]),
      ]);

      const merged = [];
      const maxLen = Math.max(ncmTracks.length, qqTracks.length, kgTracks.length);
      for (let i = 0; i < maxLen; i++) {
        if (ncmTracks[i]) merged.push(ncmTracks[i]);
        if (qqTracks[i]) merged.push(qqTracks[i]);
        if (kgTracks[i]) merged.push(kgTracks[i]);
      }
      return sendJson(res, 200, {
        tracks: merged,
        counts: { netease: ncmTracks.length, qq: qqTracks.length, kugou: kgTracks.length },
        errors,
      });
    }

    // Charts (NetEase + QQ + KuGou)
    const chartMatch = pathname.match(/^\/api\/charts\/(netease|qq|kugou)\/([^/]+)$/);
    if (chartMatch && req.method === 'GET') {
      const [, platform, id] = chartMatch;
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
            : await getKugouChartTracks(id, {
                cookie: store.kugou?.cookie,
                limit: 40,
              });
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

    // Specific playlist tracks (supports NetEase, QQ, KuGou public playlist ID import!)
    const plMatch = pathname.match(/^\/api\/playlist\/(netease|qq|kugou)\/([^/]+)$/);
    if (plMatch && req.method === 'GET') {
      const [, platform, id] = plMatch;
      const store = loadStore(sessionId);
      const tracks =
        platform === 'netease'
          ? await getNeteasePlaylistTracks(id, {
              cookie: store.netease.cookie,
              apiBase: store.netease.apiBase,
              limit: 80,
            })
          : platform === 'qq'
            ? await getQQPlaylistTracks(id, {
                cookie: store.qq.cookie,
                apiBase: store.qq.apiBase,
                limit: 80,
              })
            : await getKugouPlaylistTracks(id, {
                cookie: store.kugou?.cookie,
                apiBase: store.kugou?.apiBase,
                limit: 80,
              });
      return sendJson(res, 200, { platform, id, tracks });
    }

    // Track playable stream URL (NetEase + QQ + KuGou)
    if (pathname === '/api/track/url' && req.method === 'GET') {
      const platform = urlObj.searchParams.get('platform');
      const id = urlObj.searchParams.get('id') || '';
      const mediaMid = urlObj.searchParams.get('mediaMid') || '';
      const store = loadStore(sessionId);
      const quality = urlObj.searchParams.get('quality') || store.preferences.audioQuality || 'exhigh';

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
      return sendJson(res, 400, { error: 'Unsupported platform' });
    }

    // 3-Platform Cross-Match Fallback (NetEase <-> QQ <-> KuGou)
    if (pathname === '/api/track/match' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const { title = '', artist = '', excludePlatform = '' } = body;
      const targets = ['netease', 'qq', 'kugou'].filter((p) => p !== excludePlatform);
      const query = `${title} ${artist}`.trim();
      const store = loadStore(sessionId);
      const quality = store.preferences.audioQuality || 'exhigh';

      for (const targetPlatform of targets) {
        try {
          const candidates =
            targetPlatform === 'netease'
              ? await searchNetease(query, { limit: 6, cookie: store.netease.cookie, apiBase: store.netease.apiBase })
              : targetPlatform === 'qq'
                ? await searchQQ(query, { limit: 6, cookie: store.qq.cookie, apiBase: store.qq.apiBase })
                : await searchKugou(query, { limit: 6, cookie: store.kugou?.cookie, apiBase: store.kugou?.apiBase });
          const ranked = candidates
            .map((c) => ({ track: c, score: similarityScore(title, artist, c) }))
            .sort((a, b) => b.score - a.score);

          for (const item of ranked.slice(0, 2)) {
            const urlRes =
              targetPlatform === 'netease'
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
            if (urlRes.url) {
              return sendJson(res, 200, {
                matched: true,
                sourcePlatform: targetPlatform,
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

    // Lyrics (NetEase YRC/LRC + QQ LRC + KuGou KRC/LRC)
    if (pathname === '/api/lyric' && req.method === 'GET') {
      const platform = urlObj.searchParams.get('platform');
      const id = urlObj.searchParams.get('id') || '';
      const store = loadStore(sessionId);
      if (platform === 'netease') {
        const lyric = await getNeteaseLyric(id, {
          cookie: store.netease.cookie,
          apiBase: store.netease.apiBase,
        });
        return sendJson(res, 200, lyric);
      }
      if (platform === 'qq') {
        const lyric = await getQQLyric(id, {
          cookie: store.qq.cookie,
          apiBase: store.qq.apiBase,
        });
        return sendJson(res, 200, lyric);
      }
      if (platform === 'kugou') {
        const lyric = await getKugouLyric(id, {
          keyword: urlObj.searchParams.get('keyword') || '',
          duration: Number(urlObj.searchParams.get('duration') || 0),
          albumId: urlObj.searchParams.get('albumId') || '',
          cookie: store.kugou?.cookie,
          apiBase: store.kugou?.apiBase,
        });
        return sendJson(res, 200, lyric);
      }
      return sendJson(res, 400, { error: 'Unsupported platform' });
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
    if (pathname === '/api/proxy/audio' && req.method === 'GET') {
      return await handleProxyAudio(req, res, urlObj);
    }
    if (pathname === '/api/proxy/image' && req.method === 'GET') {
      return await handleProxyImage(req, res, urlObj);
    }

    // Static files
    if (req.method === 'GET') {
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
          close: () => new Promise((r) => server.close(() => r())),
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
