// Standalone Zero-Server Tri-Platform Direct Engine for Android / iOS / HarmonyOS
// Runs NetEase Cloud Music, QQ Music & KuGou Music APIs directly on the phone's own internet!
import {
  aes128CbcEncryptBase64,
  aes128EcbEncryptHex,
  base64ToUtf8,
  decryptKrcBase64,
  md5Hex,
  randomBase62,
  rsaNoPaddingEncryptHex,
} from './mobile-crypto.js';
import {
  getMobileOfflineCacheSummary,
  getMobileCachedAudioUrl,
  getMobileCachedLyric,
  saveMobileCachedTrack,
  deleteMobileCachedTrack,
  clearMobileOfflineCache,
  enforceMobileCacheLimit,
} from './offline-cache-client.js';
import { MobileTtlCache } from './mobile-cache.js';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PRESET_KEY = '0CoJUm6Qyw8W8jud';
const WEAPI_IV = '0102030405060708';
const EAPI_KEY = 'e82ckenh8dichen8';
const KUGOU_WEB_SIGN_KEY = 'NVPh5oo715z5DIWAeQlhMDsWXXf4hgot';
const STORE_KEY = 'aether_mobile_direct_store_v1';
const MOBILE_APP_VERSION = '2.9.43';
const MOBILE_UPDATE_MIRRORS = [
  { id: 'gh-proxy-org', label: '国内极速主线 (gh-proxy.org)', prefix: 'https://gh-proxy.org/' },
  { id: 'gh-proxy', label: '国内首选 (gh-proxy.com)', prefix: 'https://gh-proxy.com/' },
  { id: 'ghproxy-net', label: '国内高速 (ghproxy.net)', prefix: 'https://ghproxy.net/' },
  { id: 'edgeone', label: '腾讯 EdgeOne 加速', prefix: 'https://edgeone.gh-proxy.org/' },
  { id: 'hk-proxy', label: '香港高速节点', prefix: 'https://hk.gh-proxy.org/' },
  { id: 'ddlc', label: '国内备用 (ddlc)', prefix: 'https://gh.ddlc.top/' },
  { id: 'direct', label: 'GitHub 官方直连', prefix: '' },
];

function deepClone(obj) {
  try {
    if (typeof structuredClone === 'function') return structuredClone(obj);
  } catch {
    // fallback for older Huawei/HarmonyOS WebViews (< Chromium 98)
  }
  return JSON.parse(JSON.stringify(obj));
}

export const NETEASE_CHARTS = [
  { id: '3778678', name: '网易云热歌榜', platform: 'netease' },
  { id: '19723756', name: '网易云飙升榜', platform: 'netease' },
  { id: '3779629', name: '网易云新歌榜', platform: 'netease' },
  { id: '2884035', name: '网易云原创榜', platform: 'netease' },
];

export const QQ_CHARTS = [
  { id: '26', name: 'QQ音乐热歌榜', platform: 'qq' },
  { id: '4', name: 'QQ音乐流行指数榜', platform: 'qq' },
  { id: '27', name: 'QQ音乐新歌榜', platform: 'qq' },
  { id: '62', name: 'QQ音乐飙升榜', platform: 'qq' },
];

export const KUGOU_CHARTS = [
  { id: '8888', name: '酷狗 TOP500', platform: 'kugou' },
  { id: '6666', name: '酷狗飙升榜', platform: 'kugou' },
  { id: '31308', name: '酷狗华语新歌榜', platform: 'kugou' },
];

export const KUWO_CHARTS = [
  { id: '16', name: '免费热歌榜', platform: 'kuwo' },
  { id: '93', name: '免费飙升榜', platform: 'kuwo' },
  { id: '17', name: '免费新歌榜', platform: 'kuwo' },
  { id: '158', name: '短视频热歌榜', platform: 'kuwo' },
];

export const AUDIUS_CHARTS = [
  { id: 'all', name: 'Audius 全球免费热榜', platform: 'audius' },
  { id: 'Electronic', name: 'Audius 电音律动', platform: 'audius' },
  { id: 'Lo-Fi', name: 'Audius Lo-Fi 专注', platform: 'audius' },
  { id: 'Ambient', name: 'Audius 氛围纯音', platform: 'audius' },
];

const DEFAULT_STORE = {
  netease: { cookie: '', apiBase: '', profile: null, updatedAt: null },
  qq: { cookie: '', uin: '', apiBase: '', profile: null, updatedAt: null },
  kugou: { cookie: '', userid: '', token: '', apiBase: '', profile: null, updatedAt: null },
  customPlaylists: [],
  favorites: [],
  history: [],
  preferences: {
    particlePreset: 'supernova',
    lyricMode: 'spatial',
    particleDensity: 0.72,
    audioQuality: 'exhigh',
    autoCrossMatch: true,
    performanceTier: 'auto',
    eqPreset: 'flat',
    eqGains: [0, 0, 0, 0, 0],
    playbackRate: 1.0,
    crossfadeSec: 0,
    loudnessNorm: false,
    offlineCacheEnabled: true,
    offlineCacheMaxMb: 512,
    crashReportEnabled: false,
  },
};

function createMemoryStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
  };
}

function getStorage() {
  try {
    if (typeof localStorage !== 'undefined') return localStorage;
  } catch {
    // ignore
  }
  return createMemoryStorage();
}

export function createMobileDirectEngine({
  rawFetch = (...args) => globalThis.fetch(...args),
  getLocalProxyBase = () => '',
  customTransport = null,
  storage = null,
} = {}) {
  const kv = storage || getStorage();
  const qqQrSessions = new Map();
  const mobileSearchCache = new MobileTtlCache({ maxEntries: 90, defaultTtlMs: 90_000 });
  const mobileChartCache = new MobileTtlCache({ maxEntries: 40, defaultTtlMs: 5 * 60_000 });
  const mobileLyricCache = new MobileTtlCache({ maxEntries: 160, defaultTtlMs: 15 * 60_000 });

  function loadStore() {
    try {
      const raw = kv.getItem(STORE_KEY);
      if (!raw) return deepClone(DEFAULT_STORE);
      const parsed = JSON.parse(raw);
      return {
        ...deepClone(DEFAULT_STORE),
        ...parsed,
        netease: { ...DEFAULT_STORE.netease, ...(parsed.netease || {}) },
        qq: { ...DEFAULT_STORE.qq, ...(parsed.qq || {}) },
        kugou: { ...DEFAULT_STORE.kugou, ...(parsed.kugou || {}) },
        preferences: { ...DEFAULT_STORE.preferences, ...(parsed.preferences || {}) },
        customPlaylists: Array.isArray(parsed.customPlaylists) ? parsed.customPlaylists : [],
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
        history: Array.isArray(parsed.history) ? parsed.history : [],
      };
    } catch {
      return deepClone(DEFAULT_STORE);
    }
  }

  function saveStore(next) {
    try {
      kv.setItem(STORE_KEY, JSON.stringify(next));
    } catch {
      // ignore quota error
    }
  }

  function updateStore(mutator) {
    const cur = loadStore();
    const next = mutator(cur) || cur;
    saveStore(next);
    return next;
  }

  function safeStateView(store) {
    return {
      serverMode: {
        multiUser: false,
        isolated: true,
        directMobile: true,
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
      customPlaylists: Array.isArray(store.customPlaylists) ? store.customPlaylists : [],
      customPlaylistsCount: Array.isArray(store.customPlaylists) ? store.customPlaylists.length : 0,
      favorites: Array.isArray(store.favorites) ? store.favorites : [],
      history: Array.isArray(store.history) ? store.history : [],
      preferences: store.preferences,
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

  function withBridgeTimeout(promise, ms, label = '原生直连通道') {
    const limit = Math.max(1000, Number(ms) || 15000);
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${label}请求超时 (${Math.round(limit / 1000)}s)`)), limit);
      Promise.resolve(promise).then(
        (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        (err) => {
          clearTimeout(timer);
          reject(err);
        }
      );
    });
  }

  // Native HTTP transport (routes via phone's loopback proxy or HarmonyOS ArkTS HTTP bridge — ZERO CORS!)
  async function nativeHttp({
    url,
    method = 'GET',
    headers = {},
    body = null,
    binary = false,
    followRedirects = true,
    timeoutMs = 12000,
  }) {
    const bridgeTimeoutMs = Math.max(4000, (Number(timeoutMs) || 12000) + 4000);
    if (customTransport) {
      return customTransport({ url, method, headers, body, binary, followRedirects, timeoutMs });
    }

    // 1. iOS WKScriptMessageHandler zero-socket native URLSession bridge (immune to background socket kills!)
    if (
      typeof window !== 'undefined' &&
      !window.__AetherIOSHttp?.request &&
      window.webkit?.messageHandlers?.aetherIOS
    ) {
      // Self-bootstrap the zero-port WKScriptMessageHandler bridge immediately so cold-start
      // searches NEVER race against CapacitorView.evaluateJavaScript() or fall back to 127.0.0.1.
      const pendingHttp = Object.create(null);
      let httpSeq = 0;
      const prevResolve = typeof window.__aetherIOSHttpResolve === 'function' ? window.__aetherIOSHttpResolve : null;
      window.__aetherIOSHttpResolve = function (id, respObj) {
        const entry = pendingHttp[id];
        if (!entry) {
          if (prevResolve) prevResolve(id, respObj);
          return;
        }
        delete pendingHttp[id];
        clearTimeout(entry.timer);
        entry.resolve(respObj);
      };
      window.__AetherIOSHttp = {
        request(reqJson) {
          return new Promise((resolve, reject) => {
            const id = `ios_http_js_${++httpSeq}_${Date.now()}`;
            const timer = setTimeout(() => {
              if (!pendingHttp[id]) return;
              delete pendingHttp[id];
              reject(new Error('iOS 原生网络请求超时，请检查网络连接'));
            }, 30000);
            pendingHttp[id] = { resolve, reject, timer };
            try {
              window.webkit.messageHandlers.aetherIOS.postMessage({
                action: 'httpRequest',
                payload: { id, reqJson: String(reqJson || '{}') },
              });
            } catch (e) {
              delete pendingHttp[id];
              clearTimeout(timer);
              reject(e);
            }
          });
        },
      };
    }
    if (typeof window !== 'undefined' && window.__AetherIOSHttp?.request) {
      let bridgeReturnedResponse = false;
      try {
        const rawResp = await withBridgeTimeout(
          window.__AetherIOSHttp.request(
            JSON.stringify({ url, method, headers, body, binary, followRedirects, timeoutMs })
          ),
          bridgeTimeoutMs,
          'iOS 原生直连'
        );
        bridgeReturnedResponse = true;
        const parsed = typeof rawResp === 'string' ? JSON.parse(rawResp) : rawResp;
        if (parsed?.error) throw new Error(parsed.error);
        return {
          status: Number(parsed?.status || 200),
          headers: parsed?.headers || {},
          setCookies: Array.isArray(parsed?.setCookies) ? parsed.setCookies : [],
          text: parsed?.text || '',
          base64: parsed?.base64 || '',
        };
      } catch (iosErr) {
        // Only fall through to localhost loopback proxy if the bridge itself could not invoke;
        // if URLSession already answered (or timed out), propagate its real error instead of double-faulting.
        if (bridgeReturnedResponse || !getLocalProxyBase()) throw iosErr;
      }
    }

    // 2. HarmonyOS NEXT ArkTS native HTTP bridge
    if (typeof window !== 'undefined' && window.__AetherHarmonyHttp?.request) {
      const rawResp = await withBridgeTimeout(
        window.__AetherHarmonyHttp.request(
          JSON.stringify({ url, method, headers, body, binary, followRedirects, timeoutMs })
        ),
        bridgeTimeoutMs,
        '鸿蒙原生直连'
      );
      const parsed = typeof rawResp === 'string' ? JSON.parse(rawResp) : rawResp;
      if (parsed?.error) throw new Error(parsed.error);
      return {
        status: Number(parsed?.status || 200),
        headers: parsed?.headers || {},
        setCookies: Array.isArray(parsed?.setCookies) ? parsed.setCookies : [],
        text: parsed?.text || '',
        base64: parsed?.base64 || '',
      };
    }

    // 3. Android / iOS built-in native localhost loopback proxy (127.0.0.1:3921+)
    const proxyBase = getLocalProxyBase();
    if (proxyBase) {
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? setTimeout(() => ctrl.abort(new Error('本地直连代理响应超时')), bridgeTimeoutMs) : null;
      try {
        let r;
        try {
          r = await rawFetch(`${proxyBase}/native/http`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ url, method, headers, body, binary, followRedirects, timeoutMs }),
            ...(ctrl ? { signal: ctrl.signal } : {}),
          });
        } catch (fetchErr) {
          const rawMsg = String(fetchErr?.message || fetchErr || '');
          if (/expected pattern|load failed|failed to fetch|networkerror/i.test(rawMsg)) {
            throw new Error('手机内置直连代理暂时不可用，请检查网络后重试或重启应用');
          }
          throw fetchErr;
        }
        const rawText = await r.text();
        let json = null;
        try {
          json = rawText ? JSON.parse(rawText) : null;
        } catch {
          throw new Error(`本地直连代理返回异常数据 (HTTP ${r.status})，请重试或重启应用`);
        }
        if (!json) throw new Error(`本地直连代理返回空响应 (HTTP ${r.status})`);
        if (json?.error) throw new Error(json.error);
        return {
          status: Number(json?.status || r.status),
          headers: json?.headers || {},
          setCookies: Array.isArray(json?.setCookies) ? json.setCookies : [],
          text: json?.text || '',
          base64: json?.base64 || '',
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    throw new Error('手机内置直连网络代理尚未就绪，请重启应用或在顶部「三平台账号」配置远程网关');
  }

  async function nativeJson(opts) {
    const r = await nativeHttp(opts);
    try {
      return { data: JSON.parse(r.text), setCookies: r.setCookies, status: r.status };
    } catch {
      throw new Error(`上游返回非 JSON 数据 (HTTP ${r.status})`);
    }
  }

  function makeAudioPlayUrl(platform, upstreamUrl) {
    if (!upstreamUrl) return '';
    const proxyBase = getLocalProxyBase();
    if (proxyBase) {
      return `${proxyBase}/api/proxy/audio?platform=${encodeURIComponent(platform)}&url=${encodeURIComponent(upstreamUrl)}`;
    }
    return upstreamUrl;
  }

  // ==================== SHARED UTILITIES ====================
  function parseCookieMap(cookie = '') {
    const map = new Map();
    for (const part of String(cookie).split(';')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      const eq = trimmed.indexOf('=');
      if (eq > 0) map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
    return map;
  }

  function mergeCookies(existing = '', setCookieHeaders = []) {
    const jar = parseCookieMap(existing);
    for (const header of setCookieHeaders || []) {
      const first = String(header).split(';')[0]?.trim();
      if (!first) continue;
      const eq = first.indexOf('=');
      if (eq > 0) jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
    return Array.from(jar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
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

  function sanitizeTrackForStorage(raw, { allowLocal = false } = {}) {
    if (!raw || typeof raw !== 'object') return null;
    const platform = String(raw.platform || (allowLocal ? 'local' : '')).trim();
    const id = String(raw.id || (allowLocal ? raw.title || '' : '')).trim();
    const allowed = allowLocal
      ? ['netease', 'qq', 'kugou', 'kuwo', 'audius', 'local', 'demo']
      : ['netease', 'qq', 'kugou', 'kuwo', 'audius'];
    if (!allowed.includes(platform) || !id || !raw.title) return null;
    const uid = String(raw.uid || `${platform}:${id}`).slice(0, 160);
    const rawCover = String(raw.cover || '').trim();
    const safeCover = rawCover.toLowerCase().startsWith('blob:') ? '' : rawCover.slice(0, 600);
    return {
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
  }

  // ==================== NETEASE CLOUD MUSIC DIRECT ====================
  function ncmExtractCsrf(cookie = '') {
    const m = String(cookie).match(/__csrf=([^;]+)/);
    return m ? m[1] : '';
  }

  function ncmWeapiEncrypt(obj) {
    const text = JSON.stringify(obj);
    const secretKey = randomBase62(16);
    const firstPass = aes128CbcEncryptBase64(text, PRESET_KEY, WEAPI_IV);
    const params = aes128CbcEncryptBase64(firstPass, secretKey, WEAPI_IV);
    const encSecKey = rsaNoPaddingEncryptHex(secretKey.split('').reverse().join(''));
    return { params, encSecKey };
  }

  function ncmEapiEncrypt(urlPath, obj) {
    const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
    const digest = md5Hex(`nobody${urlPath}use${text}md5forencrypt`);
    const data = `${urlPath}-36cd479b6b5-${text}-36cd479b6b5-${digest}`;
    return { params: aes128EcbEncryptHex(data, EAPI_KEY) };
  }

  function ncmHeaders(cookie = '', extra = {}) {
    const baseCookie = cookie
      ? `${cookie}; os=pc; appver=8.10.90`
      : 'os=pc; appver=8.10.90; NMTID=00O-aether-pulse';
    return {
      'User-Agent': DEFAULT_UA,
      Referer: 'https://music.163.com/',
      Origin: 'https://music.163.com',
      'Content-Type': 'application/x-www-form-urlencoded',
      Cookie: baseCookie,
      ...extra,
    };
  }

  async function ncmWeapiPost(endpoint, payload = {}, cookie = '') {
    const csrf = ncmExtractCsrf(cookie);
    const body = ncmWeapiEncrypt({ ...payload, csrf_token: csrf });
    const form = new URLSearchParams(body).toString();
    const url = `https://music.163.com${endpoint}${endpoint.includes('?') ? '&' : '?'}csrf_token=${encodeURIComponent(csrf)}`;
    return nativeJson({ url, method: 'POST', headers: ncmHeaders(cookie), body: form });
  }

  async function ncmEapiPost(apiPath, payload = {}, cookie = '') {
    const eapiPath = apiPath.replace(/^\/api/, '/eapi');
    const headerObj = {
      osver: '10.0.22631',
      deviceId: 'aether-pulse-mobile',
      appver: '8.10.90',
      versioncode: '140',
      mobilename: 'Mobile',
      buildver: String(Math.floor(Date.now() / 1000)),
      resolution: '1920x1080',
      __csrf: ncmExtractCsrf(cookie),
      os: 'pc',
      channel: '',
      requestId: `${Date.now()}_${Math.floor(Math.random() * 10000)}`,
    };
    const body = ncmEapiEncrypt(apiPath, { ...payload, header: JSON.stringify(headerObj) });
    const form = new URLSearchParams(body).toString();
    return nativeJson({
      url: `https://interface3.music.163.com${eapiPath}`,
      method: 'POST',
      headers: ncmHeaders(cookie, { 'User-Agent': 'NeteaseMusic/8.10.90 (Windows NT 10.0)' }),
      body: form,
    });
  }

  function ncmNormalizeTrack(song) {
    const artists = (song.ar || song.artists || []).map((a) => a.name).filter(Boolean);
    const album = song.al || song.album || {};
    const coverRaw = (album.picUrl || '').replace(/^http:/, 'https:');
    const cover = coverRaw && !coverRaw.includes('param=') ? `${coverRaw}?param=500y500` : coverRaw;
    return {
      uid: `netease:${song.id}`,
      platform: 'netease',
      id: String(song.id),
      albumId: String(album.id || ''),
      title: song.name || '未知曲目',
      artist: artists.join(' / ') || '未知歌手',
      album: album.name || '',
      cover,
      duration: Math.round((song.dt || song.duration || 0) / 1000),
      vip: song.fee === 1,
      fee: song.fee ?? 0,
    };
  }

  function ncmNormalizeAlbum(alb) {
    const coverRaw = (alb.picUrl || alb.blurPicUrl || '').replace(/^http:/, 'https:');
    const cover = coverRaw && !coverRaw.includes('param=') ? `${coverRaw}?param=500y500` : coverRaw;
    const artists = (alb.artists || (alb.artist ? [alb.artist] : [])).map((a) => a.name).filter(Boolean);
    const pub = alb.publishTime ? new Date(alb.publishTime).toISOString().slice(0, 10) : '';
    return {
      uid: `netease:alb:${alb.id}`,
      platform: 'netease',
      id: String(alb.id),
      name: alb.name || '未知专辑',
      artist: artists.join(' / ') || '未知歌手',
      cover,
      trackCount: Number(alb.size || 0),
      publishTime: pub,
      description: alb.description || '',
    };
  }

  function ncmNormalizePlaylist(pl) {
    const coverRaw = (pl.coverImgUrl || '').replace(/^http:/, 'https:');
    const cover = coverRaw && !coverRaw.includes('param=') ? `${coverRaw}?param=400y400` : coverRaw;
    return {
      uid: `netease:pl:${pl.id}`,
      platform: 'netease',
      id: String(pl.id),
      name: pl.name || '网易云歌单',
      cover,
      trackCount: Number(pl.trackCount || 0),
      playCount: Number(pl.playCount || 0),
      creator: pl.creator?.nickname || '',
    };
  }

  async function searchNetease(keyword, { limit = 15, cookie = '' } = {}) {
    try {
      const { data } = await ncmWeapiPost('/weapi/cloudsearch/get/web', { s: keyword, type: 1, limit, offset: 0, total: true }, cookie);
      const songs = data?.result?.songs || [];
      if (songs.length > 0) return songs.map(ncmNormalizeTrack);
    } catch {
      // fallback
    }
    const { data } = await ncmWeapiPost('/weapi/search/get', { s: keyword, type: 1, limit, offset: 0, total: true }, cookie);
    return (data?.result?.songs || []).map(ncmNormalizeTrack);
  }

  async function getNeteaseSongUrl(id, { quality = 'exhigh', cookie = '' } = {}) {
    const ladder = ['jymaster', 'sky', 'hires', 'lossless', 'exhigh', 'higher', 'standard'];
    const startIdx = Math.max(0, ladder.indexOf(quality));
    const levels = [quality, ...ladder.slice(startIdx)].filter((v, i, arr) => arr.indexOf(v) === i);
    for (const level of levels) {
      try {
        const encodeType = ['lossless', 'hires', 'jymaster', 'sky'].includes(level) ? 'flac' : 'mp3';
        const { data } = await ncmEapiPost('/api/song/enhance/player/url/v1', { ids: `[${id}]`, level, encodeType }, cookie);
        const item = data?.data?.[0];
        if (item?.url) {
          return {
            url: item.url.replace(/^http:/, 'https:'),
            br: item.br || 0,
            type: item.type || encodeType,
            level: item.level || level,
            isTrial: Boolean(item.freeTrialInfo),
            trialInfo: item.freeTrialInfo || null,
          };
        }
      } catch {
        // try next level
      }
    }
    const { data } = await ncmWeapiPost('/weapi/song/enhance/player/url/v1', { ids: `[${id}]`, level: 'standard', encodeType: 'mp3' }, cookie);
    const item = data?.data?.[0];
    return {
      url: item?.url ? item.url.replace(/^http:/, 'https:') : '',
      br: item?.br || 0,
      type: item?.type || 'mp3',
      level: item?.level || 'standard',
      isTrial: Boolean(item?.freeTrialInfo),
      trialInfo: item?.freeTrialInfo || null,
    };
  }

  async function getNeteaseLyric(id, { cookie = '' } = {}) {
    try {
      const { data } = await ncmEapiPost('/api/song/lyric/v1', { id: Number(id), cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 }, cookie);
      if (data?.lrc?.lyric || data?.yrc?.lyric) {
        return {
          lrc: data?.lrc?.lyric || '',
          tlyric: data?.tlyric?.lyric || '',
          yrc: data?.yrc?.lyric || '',
          ytlrc: data?.ytlrc?.lyric || '',
          romalrc: data?.romalrc?.lyric || '',
        };
      }
    } catch {
      // fallback
    }
    const { data } = await ncmWeapiPost('/weapi/song/lyric', { id: Number(id), lv: -1, tv: -1, kv: -1, rv: -1 }, cookie);
    return {
      lrc: data?.lrc?.lyric || '',
      tlyric: data?.tlyric?.lyric || '',
      yrc: data?.yrc?.lyric || '',
      ytlrc: '',
      romalrc: data?.romalrc?.lyric || '',
    };
  }

  async function getNeteaseAccount({ cookie = '' } = {}) {
    if (!cookie) return null;
    const { data } = await ncmWeapiPost('/weapi/w/nuser/account/get', {}, cookie);
    const p = data?.profile;
    if (!p) return null;
    return {
      uid: String(p.userId),
      nickname: p.nickname,
      avatar: (p.avatarUrl || '').replace(/^http:/, 'https:'),
      vipType: p.vipType || 0,
    };
  }

  async function getNeteasePlaylistDetail(playlistId, { cookie = '', limit = 80 } = {}) {
    const { data } = await ncmWeapiPost('/weapi/v6/playlist/detail', { id: playlistId, n: limit, s: 8 }, cookie);
    const playlist = data?.playlist;
    if (!playlist) return { playlist: null, tracks: [] };
    const directTracks = playlist.tracks || [];
    let tracks = directTracks.slice(0, limit).map(ncmNormalizeTrack);
    if (directTracks.length < Math.min(limit, playlist.trackCount || 0) && playlist.trackIds?.length) {
      const ids = playlist.trackIds.slice(0, limit).map((t) => ({ id: t.id }));
      const { data: detail } = await ncmWeapiPost('/weapi/v3/song/detail', { c: JSON.stringify(ids) }, cookie);
      if (detail?.songs?.length) tracks = detail.songs.map(ncmNormalizeTrack);
    }
    return {
      playlist: {
        ...ncmNormalizePlaylist(playlist),
        description: playlist.description || '',
        trackCount: playlist.trackCount || tracks.length,
      },
      tracks,
    };
  }

  async function searchNeteaseAlbums(keyword, { limit = 12, cookie = '' } = {}) {
    try {
      const { data } = await ncmEapiPost('/api/cloudsearch/pc', { s: keyword, type: 10, limit, offset: 0, total: true }, cookie);
      const list = data?.result?.albums || [];
      if (list.length) return list.map(ncmNormalizeAlbum);
    } catch {
      // fallback
    }
    const { data } = await ncmWeapiPost('/weapi/search/get', { s: keyword, type: 10, limit, offset: 0, total: true }, cookie);
    return (data?.result?.albums || []).map(ncmNormalizeAlbum);
  }

  async function getNeteaseAlbumDetail(albumId, { cookie = '' } = {}) {
    const { data } = await ncmWeapiPost(`/weapi/v1/album/${encodeURIComponent(albumId)}`, {}, cookie);
    if (!data?.album) return { album: null, tracks: [] };
    const album = ncmNormalizeAlbum(data.album);
    const tracks = (data?.songs || []).map((s) => {
      const t = ncmNormalizeTrack(s);
      if (!t.cover) t.cover = album.cover;
      if (!t.album) t.album = album.name;
      if (!t.albumId) t.albumId = album.id;
      return t;
    });
    return { album: { ...album, trackCount: album.trackCount || tracks.length }, tracks };
  }

  async function searchNeteasePlaylists(keyword, { limit = 12, cookie = '' } = {}) {
    try {
      const { data } = await ncmEapiPost('/api/cloudsearch/pc', { s: keyword, type: 1000, limit, offset: 0, total: true }, cookie);
      const list = data?.result?.playlists || [];
      if (list.length) return list.map(ncmNormalizePlaylist);
    } catch {
      // fallback
    }
    const { data } = await ncmWeapiPost('/weapi/search/get', { s: keyword, type: 1000, limit, offset: 0, total: true }, cookie);
    return (data?.result?.playlists || []).map(ncmNormalizePlaylist);
  }

  async function getNeteaseFeaturedPlaylists({ limit = 12, cookie = '' } = {}) {
    const { data } = await ncmWeapiPost('/weapi/playlist/list', { cat: '全部', order: 'hot', limit, offset: 0, total: true }, cookie);
    return (data?.playlists || []).map(ncmNormalizePlaylist);
  }

  // ==================== QQ MUSIC DIRECT ====================
  function qqHash33(str) {
    let e = 0;
    for (let i = 0; i < str.length; i++) e += (e << 5) + str.charCodeAt(i);
    return 2147483647 & e;
  }

  function qqExtractUin(cookie = '', explicitUin = '') {
    if (explicitUin) return String(explicitUin).replace(/^[a-zA-Z]+0*/, '') || '0';
    const map = parseCookieMap(cookie);
    const raw = map.get('uin') || map.get('o_cookie') || map.get('wxuin') || map.get('p_uin') || '';
    return raw.replace(/^[a-zA-Z]+0*/, '') || '0';
  }

  function qqHeaders(cookie = '', extra = {}) {
    const h = { 'User-Agent': DEFAULT_UA, Referer: 'https://y.qq.com/', Origin: 'https://y.qq.com', ...extra };
    if (cookie) h.Cookie = cookie;
    return h;
  }

  async function qqMusicu(payload, cookie = '') {
    const uin = qqExtractUin(cookie);
    const body = {
      comm: {
        ct: '19',
        cv: '1859',
        uin,
        format: 'json',
        inCharset: 'utf-8',
        outCharset: 'utf-8',
        platform: 'yqq.json',
        needNewCode: 1,
      },
      ...payload,
    };
    const { data } = await nativeJson({
      url: 'https://u.y.qq.com/cgi-bin/musicu.fcg',
      method: 'POST',
      headers: qqHeaders(cookie, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(body),
    });
    return data;
  }

  function qqCoverUrl(albumMid) {
    return albumMid ? `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumMid}.jpg` : '';
  }

  function qqNormalizeSong(item) {
    const mid = item.mid || item.songmid || '';
    const albumMid = item.album?.mid || item.albummid || '';
    const singers = (item.singer || []).map((s) => s.name || s.title).filter(Boolean);
    const payPlay = item.pay?.pay_play ?? item.pay?.payplay ?? 0;
    return {
      uid: `qq:${mid}`,
      platform: 'qq',
      id: mid,
      songId: String(item.id || item.songid || ''),
      mediaMid: item.file?.media_mid || item.strMediaMid || mid,
      albumId: albumMid,
      title: item.name || item.title || item.songname || '未知曲目',
      artist: singers.join(' / ') || '未知歌手',
      album: item.album?.name || item.album?.title || item.albumname || '',
      cover: qqCoverUrl(albumMid),
      duration: Number(item.interval || 0),
      vip: payPlay === 1,
      fee: payPlay,
    };
  }

  async function searchQQ(keyword, { limit = 15, cookie = '' } = {}) {
    try {
      const data = await qqMusicu(
        {
          req_0: {
            method: 'DoSearchForQQMusicDesktop',
            module: 'music.search.SearchCgiService',
            param: { num_per_page: limit, page_num: 1, query: keyword, search_type: 0 },
          },
        },
        cookie
      );
      const list = data?.req_0?.data?.body?.song?.list || [];
      if (list.length > 0) return list.map(qqNormalizeSong);
    } catch {
      // fallback
    }
    const u = new URL('https://c.y.qq.com/soso/fcgi-bin/client_search_cp');
    u.searchParams.set('w', keyword);
    u.searchParams.set('p', '1');
    u.searchParams.set('n', String(limit));
    u.searchParams.set('format', 'json');
    u.searchParams.set('cr', '1');
    u.searchParams.set('aggr', '1');
    const { data } = await nativeJson({ url: u.toString(), headers: qqHeaders(cookie) });
    return (data?.data?.song?.list || []).map(qqNormalizeSong);
  }

  async function getQQSongUrl(songmid, { mediaMid = '', quality = 'exhigh', cookie = '', uin = '' } = {}) {
    const activeUin = qqExtractUin(cookie, uin);
    const guid = String(Math.floor(1000000000 + Math.random() * 8999999999));
    const targetMedia = mediaMid || songmid;
    const allFormats = [
      { level: 'jymaster', prefix: 'AI00', ext: 'flac', br: 1411000 },
      { level: 'hires', prefix: 'RS01', ext: 'flac', br: 1411000 },
      { level: 'lossless', prefix: 'F000', ext: 'flac', br: 960000 },
      { level: 'exhigh', prefix: 'M800', ext: 'mp3', br: 320000 },
      { level: 'standard', prefix: 'M500', ext: 'mp3', br: 128000 },
      { level: 'standard', prefix: 'C400', ext: 'm4a', br: 128000 },
    ];
    const startIdx = Math.max(0, allFormats.findIndex((f) => f.level === quality));
    for (const fmt of allFormats.slice(startIdx)) {
      try {
        const data = await qqMusicu(
          {
            req_0: {
              module: 'vkey.GetVkeyServer',
              method: 'CgiGetVkey',
              param: {
                guid,
                songmid: [songmid],
                songtype: [0],
                uin: activeUin,
                loginflag: 1,
                platform: '20',
                filename: [`${fmt.prefix}${targetMedia}.${fmt.ext}`],
              },
            },
          },
          cookie
        );
        const info = data?.req_0?.data?.midurlinfo?.[0];
        const sip = data?.req_0?.data?.sip?.find((s) => s.startsWith('http')) || 'https://ws.stream.qqmusic.qq.com/';
        if (info?.purl) {
          return { url: `${sip.replace(/^http:/, 'https:')}${info.purl}`, br: fmt.br, type: fmt.ext, level: fmt.level, isTrial: false };
        }
      } catch {
        // try next format
      }
    }
    try {
      const data = await qqMusicu(
        {
          req_0: {
            module: 'vkey.GetVkeyServer',
            method: 'CgiGetVkey',
            param: { guid, songmid: [songmid], songtype: [0], uin: activeUin, loginflag: 1, platform: '20' },
          },
        },
        cookie
      );
      const info = data?.req_0?.data?.midurlinfo?.[0];
      const sip = data?.req_0?.data?.sip?.find((s) => s.startsWith('http')) || 'https://ws.stream.qqmusic.qq.com/';
      if (info?.purl) {
        return { url: `${sip.replace(/^http:/, 'https:')}${info.purl}`, br: 128000, type: 'm4a', level: 'standard', isTrial: false };
      }
    } catch {
      // ignore
    }
    return { url: '', br: 0, type: '', level: quality, isTrial: false };
  }

  async function getQQLyric(songmid, { cookie = '' } = {}) {
    const u = new URL('https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg');
    u.searchParams.set('songmid', songmid);
    u.searchParams.set('format', 'json');
    u.searchParams.set('nobase64', '0');
    u.searchParams.set('g_tk', '5381');
    const { data } = await nativeJson({
      url: u.toString(),
      headers: qqHeaders(cookie, { Referer: 'https://y.qq.com/portal/player.html' }),
    });
    return { lrc: base64ToUtf8(data?.lyric), tlyric: base64ToUtf8(data?.trans), yrc: '', qrc: '' };
  }

  async function getQQAccount({ cookie = '', uin = '' } = {}) {
    const activeUin = qqExtractUin(cookie, uin);
    if (!cookie && (!activeUin || activeUin === '0')) return null;
    try {
      const u = new URL('https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg');
      u.searchParams.set('cid', '205360838');
      u.searchParams.set('userid', activeUin);
      u.searchParams.set('reqfrom', '1');
      u.searchParams.set('format', 'json');
      const { data } = await nativeJson({ url: u.toString(), headers: qqHeaders(cookie) });
      const creator = data?.data?.creator;
      if (creator?.nick) {
        return {
          uid: activeUin,
          nickname: creator.nick,
          avatar: (creator.headpic || `https://q1.qlogo.cn/g?b=qq&nk=${activeUin}&s=100`).replace(/^http:/, 'https:'),
        };
      }
    } catch {
      // fallback
    }
    if (activeUin && activeUin !== '0') {
      return { uid: activeUin, nickname: `QQ音乐用户 (${activeUin})`, avatar: `https://q1.qlogo.cn/g?b=qq&nk=${activeUin}&s=100` };
    }
    return null;
  }

  async function getQQUserPlaylists(uin, { cookie = '' } = {}) {
    const activeUin = qqExtractUin(cookie, uin);
    if (!activeUin || activeUin === '0') return [];
    const playlists = [];
    try {
      const u = new URL('https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg');
      u.searchParams.set('cid', '205360838');
      u.searchParams.set('userid', activeUin);
      u.searchParams.set('reqfrom', '1');
      u.searchParams.set('format', 'json');
      const { data } = await nativeJson({ url: u.toString(), headers: qqHeaders(cookie) });
      for (const item of data?.data?.mymusic || []) {
        if (item.id) {
          playlists.push({
            uid: `qq:pl:${item.id}`,
            platform: 'qq',
            id: String(item.id),
            name: item.title || '我喜欢',
            cover: (item.laypic || item.picurl || '').replace(/^http:/, 'https:'),
            trackCount: Number(item.num0 || 0),
            creator: data?.data?.creator?.nick || activeUin,
          });
        }
      }
      for (const pl of data?.data?.mydiss?.list || []) {
        playlists.push({
          uid: `qq:pl:${pl.dissid}`,
          platform: 'qq',
          id: String(pl.dissid),
          name: pl.title,
          cover: (pl.picurl || '').replace(/^http:/, 'https:'),
          trackCount: Number(String(pl.subtitle || '').match(/\d+/)?.[0] || 0),
          creator: data?.data?.creator?.nick || activeUin,
        });
      }
    } catch {
      // ignore
    }
    return playlists;
  }

  async function getQQPlaylistDetail(dissid, { cookie = '', limit = 80 } = {}) {
    try {
      const data = await qqMusicu(
        {
          diss: {
            module: 'music.srfDissInfo.aiDissInfo',
            method: 'uniform_get_Dissinfo',
            param: { disstid: Number(dissid), song_begin: 0, song_num: limit, onlysonglist: 0, ctx: 1 },
          },
        },
        cookie
      );
      const d = data?.diss?.data;
      const list = d?.songlist || [];
      if (list.length > 0) {
        const dir = d?.dirinfo || {};
        return {
          playlist: {
            uid: `qq:pl:${dissid}`,
            platform: 'qq',
            id: String(dissid),
            name: dir.title || `QQ歌单 #${dissid}`,
            cover: (dir.picurl || '').replace(/^http:/, 'https:'),
            creator: dir.creator?.nick || '',
            description: dir.desc || '',
            trackCount: Number(dir.songnum || list.length),
          },
          tracks: list.slice(0, limit).map(qqNormalizeSong),
        };
      }
    } catch {
      // fallback
    }
    const u = new URL('https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg');
    u.searchParams.set('type', '1');
    u.searchParams.set('json', '1');
    u.searchParams.set('utf8', '1');
    u.searchParams.set('onlysong', '0');
    u.searchParams.set('disstid', String(dissid));
    u.searchParams.set('format', 'json');
    const { data } = await nativeJson({
      url: u.toString(),
      headers: qqHeaders(cookie, { Referer: `https://y.qq.com/n/ryqq/playlist/${dissid}` }),
    });
    const cd = data?.cdlist?.[0] || {};
    const list = cd.songlist || [];
    return {
      playlist: {
        uid: `qq:pl:${dissid}`,
        platform: 'qq',
        id: String(dissid),
        name: cd.dissname || `QQ歌单 #${dissid}`,
        cover: (cd.logo || '').replace(/^http:/, 'https:'),
        creator: cd.nickname || '',
        description: cd.desc || '',
        trackCount: Number(cd.songnum || list.length),
      },
      tracks: list.slice(0, limit).map(qqNormalizeSong),
    };
  }

  async function getQQChartTracks(topId = 26, { limit = 40, cookie = '' } = {}) {
    const data = await qqMusicu(
      { detail: { module: 'musicToplist.ToplistInfoServer', method: 'GetDetail', param: { topId: Number(topId), offset: 0, num: limit } } },
      cookie
    );
    return (data?.detail?.data?.songInfoList || []).map(qqNormalizeSong);
  }

  async function searchQQAlbums(keyword, { limit = 12, cookie = '' } = {}) {
    const data = await qqMusicu(
      { req_0: { module: 'music.search.SearchCgiService', method: 'DoSearchForQQMusicDesktop', param: { query: keyword, search_type: 2, num_per_page: limit, page_num: 1 } } },
      cookie
    );
    return (data?.req_0?.data?.body?.album?.list || []).map((a) => {
      const mid = a.albumMID || a.albumMid || '';
      const singers = Array.isArray(a.singer_list) ? a.singer_list.map((s) => s.name).filter(Boolean).join(' / ') : a.singerName || '未知歌手';
      return {
        uid: `qq:alb:${mid}`,
        platform: 'qq',
        id: mid,
        name: a.albumName || '未知专辑',
        artist: singers,
        cover: (a.albumPic || qqCoverUrl(mid)).replace(/^http:/, 'https:'),
        trackCount: Number(a.song_count || 0),
        publishTime: a.publicTime || '',
        description: '',
      };
    });
  }

  async function getQQAlbumDetail(albumMid, { limit = 80, cookie = '' } = {}) {
    const data = await qqMusicu(
      {
        info: { module: 'music.musichallAlbum.AlbumInfoServer', method: 'GetAlbumDetail', param: { albumMid } },
        songs: { module: 'music.musichallAlbum.AlbumSongList', method: 'GetAlbumSongList', param: { albumMid, begin: 0, num: limit, order: 2 } },
      },
      cookie
    );
    const basic = data?.info?.data?.basicInfo || {};
    const singers = (data?.info?.data?.singer?.singerList || []).map((s) => s.name).filter(Boolean);
    const cover = qqCoverUrl(basic.albumMid || albumMid);
    const tracks = (data?.songs?.data?.songList || []).map((entry) => {
      const t = qqNormalizeSong(entry.songInfo || entry);
      if (!t.cover) t.cover = cover;
      if (!t.albumId) t.albumId = albumMid;
      if (!t.album) t.album = basic.albumName || '';
      return t;
    });
    return {
      album: {
        uid: `qq:alb:${albumMid}`,
        platform: 'qq',
        id: albumMid,
        name: basic.albumName || tracks[0]?.album || '未知专辑',
        artist: singers.join(' / ') || tracks[0]?.artist || '未知歌手',
        cover,
        trackCount: Number(data?.songs?.data?.totalNum || tracks.length),
        publishTime: basic.publishDate || '',
        description: basic.desc || '',
      },
      tracks,
    };
  }

  async function searchQQPlaylists(keyword, { limit = 12, cookie = '' } = {}) {
    const data = await qqMusicu(
      { req_0: { module: 'music.search.SearchCgiService', method: 'DoSearchForQQMusicDesktop', param: { query: keyword, search_type: 3, num_per_page: limit, page_num: 1 } } },
      cookie
    );
    return (data?.req_0?.data?.body?.songlist?.list || []).map((pl) => ({
      uid: `qq:pl:${pl.dissid}`,
      platform: 'qq',
      id: String(pl.dissid),
      name: String(pl.dissname || 'QQ歌单').replace(/<\/?em>/gi, ''),
      cover: (pl.imgurl || '').replace(/^http:/, 'https:'),
      trackCount: Number(pl.song_count || 0),
      playCount: Number(pl.listennum || 0),
      creator: pl.creator?.name || '',
    }));
  }

  async function getQQFeaturedPlaylists({ limit = 12, cookie = '' } = {}) {
    const data = await qqMusicu(
      { recomPlaylist: { module: 'playlist.HotRecommendServer', method: 'get_hot_recommend', param: { async: 1, cmd: 2 } } },
      cookie
    );
    return (data?.recomPlaylist?.data?.v_hot || []).slice(0, limit).map((pl) => ({
      uid: `qq:pl:${pl.content_id}`,
      platform: 'qq',
      id: String(pl.content_id),
      name: pl.title || 'QQ精选歌单',
      cover: (pl.cover || '').replace(/^http:/, 'https:'),
      trackCount: Number(pl.song_count || 0),
      playCount: Number(pl.listen_num || 0),
      creator: pl.username || 'QQ音乐精选',
    }));
  }

  async function createQQQr() {
    const url = `https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=4&d=72&v=4&t=${Math.random()}&daid=383&pt_3rd_aid=100497308`;
    const r = await nativeHttp({
      url,
      headers: { 'User-Agent': DEFAULT_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
      binary: true,
    });
    let qrsig = '';
    for (const sc of r.setCookies || []) {
      const m = sc.match(/qrsig=([^;]+)/);
      if (m) { qrsig = m[1]; break; }
    }
    if (!qrsig) throw new Error('无法获取 QQ 登录二维码签名');
    const token = `qqqr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    qqQrSessions.set(token, { qrsig, ptqrtoken: qqHash33(qrsig), createdAt: Date.now() });
    return { token, qrimg: `data:image/png;base64,${r.base64}` };
  }

  async function checkQQQr(token) {
    const session = qqQrSessions.get(token);
    if (!session) return { code: 65, message: '二维码已过期，请刷新' };
    const u = new URL('https://ssl.ptlogin2.qq.com/ptqrlogin');
    u.searchParams.set('u1', 'https://graph.qq.com/oauth2.0/login_jump');
    u.searchParams.set('ptqrtoken', String(session.ptqrtoken));
    u.searchParams.set('ptredirect', '0');
    u.searchParams.set('h', '1');
    u.searchParams.set('t', '1');
    u.searchParams.set('g', '1');
    u.searchParams.set('from_ui', '1');
    u.searchParams.set('ptlang', '2052');
    u.searchParams.set('action', `0-0-${Date.now()}`);
    u.searchParams.set('js_ver', '24062015');
    u.searchParams.set('js_type', '1');
    u.searchParams.set('pt_uistyle', '40');
    u.searchParams.set('aid', '716027609');
    u.searchParams.set('daid', '383');
    u.searchParams.set('pt_3rd_aid', '100497308');

    const r = await nativeHttp({
      url: u.toString(),
      headers: { 'User-Agent': DEFAULT_UA, Referer: 'https://xui.ptlogin2.qq.com/', Cookie: `qrsig=${session.qrsig}` },
    });
    const matches = [...(r.text || '').matchAll(/'([^']*)'/g)].map((m) => m[1]);
    const statusCode = Number(matches[0] || -1);
    const redirectUrl = matches[2] || '';
    const msg = matches[4] || '';
    const nickname = matches[5] || '';

    if (statusCode === 0 && redirectUrl) {
      let cookieStr = mergeCookies('', r.setCookies);
      try {
        const r2 = await nativeHttp({
          url: redirectUrl,
          followRedirects: false,
          headers: { 'User-Agent': DEFAULT_UA, Cookie: cookieStr },
        });
        cookieStr = mergeCookies(cookieStr, r2.setCookies);
      } catch {
        // ignore redirect error
      }
      qqQrSessions.delete(token);
      return { code: 0, message: 'QQ扫码登录成功', cookie: cookieStr, uin: qqExtractUin(cookieStr), nickname };
    }
    return { code: statusCode, message: msg || (statusCode === 66 ? '等待扫码' : statusCode === 67 ? '已扫码，请在手机确认' : '二维码状态更新') };
  }

  // ==================== KUGOU MUSIC DIRECT ====================
  const KG_DEFAULT_MID = md5Hex('aether-pulse-kugou-mobile-v1');
  const KG_DEFAULT_DFID = '1sAetherPulse000000000001';

  function kgExtractAuth(cookie = '', userid = '', token = '') {
    const jar = parseCookieMap(cookie);
    return {
      userid: String(userid || jar.get('KugooID') || jar.get('userid') || jar.get('ku_userid') || '').trim(),
      token: String(token || jar.get('t') || jar.get('token') || jar.get('ku_token') || '').trim(),
      mid: jar.get('kg_mid') || KG_DEFAULT_MID,
      dfid: jar.get('kg_dfid') || KG_DEFAULT_DFID,
    };
  }

  function kgSignWebParams(params) {
    const sorted = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('');
    return md5Hex(`${KUGOU_WEB_SIGN_KEY}${sorted}${KUGOU_WEB_SIGN_KEY}`).toUpperCase();
  }

  function kgHeaders(cookie = '', extra = {}) {
    const { mid, dfid } = kgExtractAuth(cookie);
    return {
      'User-Agent': DEFAULT_UA,
      Referer: 'https://www.kugou.com/',
      Origin: 'https://www.kugou.com',
      Cookie: cookie ? `${cookie}; kg_mid=${mid}; kg_dfid=${dfid}` : `kg_mid=${mid}; kg_dfid=${dfid}`,
      ...extra,
    };
  }

  function kgFixCover(raw = '') {
    return raw ? String(raw).replace(/\{size\}/gi, '400').replace(/^http:/, 'https:') : '';
  }

  function kgNormalizeSong(item) {
    const hash = String(item.FileHash || item.hash || '').toUpperCase();
    let title = item.SongName || item.songname || item.FileName || item.filename || '未知曲目';
    let artist = item.SingerName || item.singername || '';
    if (!artist && typeof title === 'string' && title.includes(' - ')) {
      const parts = title.split(' - ');
      artist = parts[0].trim();
      title = parts.slice(1).join(' - ').trim();
    }
    const payType = Number(item.PayType ?? item.pay_type ?? item.privilege ?? 0);
    return {
      uid: `kugou:${hash}`,
      platform: 'kugou',
      id: hash,
      hash,
      hash320: String(item.HQFileHash || item['320hash'] || item.hash_320 || '').toUpperCase(),
      sqHash: String(item.SQFileHash || item.sqhash || item.hash_flac || '').toUpperCase(),
      hiresHash: String(item.ResFileHash || item.hash_high || '').toUpperCase(),
      albumId: String(item.AlbumID || item.album_id || ''),
      emixsongid: String(item.EMixSongID || item.e_mix_song_id || ''),
      title: String(title).replace(/<\/?em>/gi, '').trim(),
      artist: String(artist || '未知歌手').replace(/<\/?em>/gi, '').trim(),
      album: String(item.AlbumName || item.album_name || item.remark || '').replace(/<\/?em>/gi, ''),
      cover: kgFixCover(item.Image || item.album_sizable_cover || item.img || item.trans_param?.union_cover || ''),
      duration: Number(item.Duration || item.duration || 0),
      vip: payType === 3 || Number(item.Privilege || item.privilege || 0) >= 8,
      fee: payType,
    };
  }

  async function searchKugou(keyword, { limit = 15, cookie = '' } = {}) {
    try {
      const u = new URL('https://songsearch.kugou.com/song_search_v2');
      u.searchParams.set('keyword', keyword);
      u.searchParams.set('page', '1');
      u.searchParams.set('pagesize', String(limit));
      u.searchParams.set('platform', 'WebFilter');
      u.searchParams.set('filter', '2');
      u.searchParams.set('iscorrection', '1');
      const { data } = await nativeJson({ url: u.toString(), headers: kgHeaders(cookie) });
      const lists = data?.data?.lists || [];
      if (lists.length > 0) return lists.map(kgNormalizeSong);
    } catch {
      // fallback
    }
    const u2 = new URL('http://mobilecdn.kugou.com/api/v3/search/song');
    u2.searchParams.set('format', 'json');
    u2.searchParams.set('keyword', keyword);
    u2.searchParams.set('page', '1');
    u2.searchParams.set('pagesize', String(limit));
    u2.searchParams.set('showtype', '1');
    const { data } = await nativeJson({ url: u2.toString(), headers: kgHeaders(cookie) });
    return (data?.data?.info || []).map(kgNormalizeSong);
  }

  async function getKugouSongUrl(
    hash,
    { albumId = '', emixsongid = '', hash320 = '', sqHash = '', hiresHash = '', quality = 'exhigh', cookie = '', userid = '', token = '' } = {}
  ) {
    const auth = kgExtractAuth(cookie, userid, token);
    const candidates = [];
    if (['jymaster', 'hires'].includes(quality) && hiresHash) candidates.push({ h: hiresHash, level: 'hires', br: 1411000, ext: 'flac' });
    if (['jymaster', 'hires', 'lossless'].includes(quality) && sqHash) candidates.push({ h: sqHash, level: 'lossless', br: 960000, ext: 'flac' });
    if (['jymaster', 'hires', 'lossless', 'exhigh'].includes(quality) && hash320) candidates.push({ h: hash320, level: 'exhigh', br: 320000, ext: 'mp3' });
    candidates.push({ h: hash, level: 'standard', br: 128000, ext: 'mp3' });
    const seen = new Set();
    const unique = candidates.filter((c) => {
      const k = String(c.h || '').toUpperCase();
      if (!k || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    for (const cand of unique) {
      try {
        const params = {
          srcappid: '2919',
          clientver: '20000',
          clienttime: String(Date.now()),
          mid: auth.mid,
          uuid: auth.mid,
          dfid: auth.dfid,
          appid: '1014',
          platid: '4',
          encode_album_audio_id: emixsongid || '',
          hash: cand.h,
          album_id: albumId || '0',
        };
        if (auth.userid) params.userid = auth.userid;
        if (auth.token) params.token = auth.token;
        for (const k of Object.keys(params)) if (!params[k]) delete params[k];
        params.signature = kgSignWebParams(params);
        const u = new URL('https://wwwapi.kugou.com/play/songinfo');
        for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
        const { data } = await nativeJson({ url: u.toString(), headers: kgHeaders(cookie) });
        const d = data?.data;
        const playUrl = d?.play_url || d?.play_backup_url || '';
        if (playUrl) {
          return {
            url: playUrl.replace(/^http:/, 'https:'),
            br: d?.bitrate ? Number(d.bitrate) * 1000 : cand.br,
            type: playUrl.includes('.flac') ? 'flac' : cand.ext,
            level: cand.level,
            cover: kgFixCover(d?.img || ''),
            lyricInline: d?.lyrics || '',
            isTrial: Boolean(d?.is_free_part),
          };
        }
      } catch {
        // try next candidate
      }
    }
    return { url: '', br: 0, type: '', level: quality, isTrial: false };
  }

  async function getKugouLyric(hash, { keyword = '', duration = 0, albumId = '', cookie = '' } = {}) {
    try {
      const su = new URL('https://krcs.kugou.com/search');
      su.searchParams.set('ver', '1');
      su.searchParams.set('man', 'yes');
      su.searchParams.set('client', 'mobi');
      su.searchParams.set('hash', hash);
      if (keyword) su.searchParams.set('keyword', keyword);
      if (duration) su.searchParams.set('duration', String(Number(duration) * 1000));
      const { data } = await nativeJson({ url: su.toString(), headers: kgHeaders(cookie) });
      const cand = data?.candidates?.[0];
      if (cand?.id && cand?.accesskey) {
        let krcText = '';
        let lrcText = '';
        try {
          const ku = new URL('https://lyrics.kugou.com/download');
          ku.searchParams.set('ver', '1');
          ku.searchParams.set('client', 'pc');
          ku.searchParams.set('id', String(cand.id));
          ku.searchParams.set('accesskey', String(cand.accesskey));
          ku.searchParams.set('fmt', 'krc');
          ku.searchParams.set('charset', 'utf8');
          const { data: kj } = await nativeJson({ url: ku.toString(), headers: kgHeaders(cookie) });
          if (kj?.content) krcText = await decryptKrcBase64(kj.content);
        } catch {
          // fallback to LRC
        }
        if (!krcText) {
          const lu = new URL('https://lyrics.kugou.com/download');
          lu.searchParams.set('ver', '1');
          lu.searchParams.set('client', 'pc');
          lu.searchParams.set('id', String(cand.id));
          lu.searchParams.set('accesskey', String(cand.accesskey));
          lu.searchParams.set('fmt', 'lrc');
          lu.searchParams.set('charset', 'utf8');
          const { data: lj } = await nativeJson({ url: lu.toString(), headers: kgHeaders(cookie) });
          if (lj?.content) lrcText = base64ToUtf8(lj.content);
        }
        if (krcText || lrcText) return { lrc: lrcText, tlyric: '', yrc: '', qrc: '', krc: krcText };
      }
    } catch {
      // fallback
    }
    const info = await getKugouSongUrl(hash, { albumId, cookie });
    return { lrc: info.lyricInline || '', tlyric: '', yrc: '', qrc: '', krc: '' };
  }

  async function getKugouChartTracks(rankId = '8888', { limit = 40, cookie = '' } = {}) {
    const u = new URL('http://mobilecdnbj.kugou.com/api/v3/rank/song');
    u.searchParams.set('rankid', String(rankId));
    u.searchParams.set('page', '1');
    u.searchParams.set('pagesize', String(limit));
    u.searchParams.set('json', 'true');
    const { data } = await nativeJson({ url: u.toString(), headers: kgHeaders(cookie) });
    return (data?.data?.info || []).map(kgNormalizeSong);
  }

  async function getKugouPlaylistDetail(specialId, { limit = 80, cookie = '' } = {}) {
    const [infoRes, songRes] = await Promise.all([
      nativeJson({
        url: `http://mobilecdnbj.kugou.com/api/v3/special/info?specialid=${encodeURIComponent(specialId)}&json=true`,
        headers: kgHeaders(cookie),
      }).catch(() => ({ data: {} })),
      nativeJson({
        url: `http://mobilecdnbj.kugou.com/api/v3/special/song?specialid=${encodeURIComponent(specialId)}&page=1&pagesize=${limit}&json=true`,
        headers: kgHeaders(cookie),
      }),
    ]);
    const info = infoRes?.data?.data || {};
    const tracks = (songRes?.data?.data?.info || []).map(kgNormalizeSong);
    return {
      playlist: {
        uid: `kugou:pl:${specialId}`,
        platform: 'kugou',
        id: String(specialId),
        name: info.specialname || `酷狗歌单 #${specialId}`,
        cover: kgFixCover(info.imgurl || tracks[0]?.cover || ''),
        creator: info.nickname || '酷狗精选',
        description: info.intro || '',
        trackCount: Number(info.songcount || songRes?.data?.data?.total || tracks.length),
      },
      tracks,
    };
  }

  async function searchKugouAlbums(keyword, { limit = 12, cookie = '' } = {}) {
    const u = new URL('http://mobilecdn.kugou.com/api/v3/search/album');
    u.searchParams.set('format', 'json');
    u.searchParams.set('keyword', keyword);
    u.searchParams.set('page', '1');
    u.searchParams.set('pagesize', String(limit));
    const { data } = await nativeJson({ url: u.toString(), headers: kgHeaders(cookie) });
    return (data?.data?.info || []).map((a) => ({
      uid: `kugou:alb:${a.albumid}`,
      platform: 'kugou',
      id: String(a.albumid),
      name: String(a.albumname || '未知专辑').replace(/<\/?em>/gi, ''),
      artist: String(a.singername || '未知歌手').replace(/<\/?em>/gi, ''),
      cover: kgFixCover(a.imgurl || ''),
      trackCount: Number(a.songcount || 0),
      publishTime: String(a.publishtime || '').slice(0, 10),
      description: a.intro || '',
    }));
  }

  async function getKugouAlbumDetail(albumId, { limit = 80, cookie = '' } = {}) {
    const [infoRes, songRes] = await Promise.all([
      nativeJson({
        url: `http://mobilecdnbj.kugou.com/api/v3/album/info?albumid=${encodeURIComponent(albumId)}&json=true`,
        headers: kgHeaders(cookie),
      }).catch(() => ({ data: {} })),
      nativeJson({
        url: `http://mobilecdnbj.kugou.com/api/v3/album/song?albumid=${encodeURIComponent(albumId)}&page=1&pagesize=${limit}&json=true`,
        headers: kgHeaders(cookie),
      }),
    ]);
    const info = infoRes?.data?.data || {};
    const cover = kgFixCover(info.imgurl || '');
    const tracks = (songRes?.data?.data?.info || []).map((item) => {
      const t = kgNormalizeSong(item);
      if (!t.cover && cover) t.cover = cover;
      if (!t.album && info.albumname) t.album = info.albumname;
      if (!t.albumId) t.albumId = String(albumId);
      return t;
    });
    return {
      album: {
        uid: `kugou:alb:${albumId}`,
        platform: 'kugou',
        id: String(albumId),
        name: info.albumname || tracks[0]?.album || '未知专辑',
        artist: info.singername || tracks[0]?.artist || '未知歌手',
        cover,
        trackCount: Number(info.songcount || songRes?.data?.data?.total || tracks.length),
        publishTime: String(info.publishtime || '').slice(0, 10),
        description: info.intro || '',
      },
      tracks,
    };
  }

  async function searchKugouPlaylists(keyword, { limit = 12, cookie = '' } = {}) {
    const u = new URL('http://mobilecdn.kugou.com/api/v3/search/special');
    u.searchParams.set('format', 'json');
    u.searchParams.set('keyword', keyword);
    u.searchParams.set('page', '1');
    u.searchParams.set('pagesize', String(limit));
    const { data } = await nativeJson({ url: u.toString(), headers: kgHeaders(cookie) });
    return (data?.data?.info || []).map((pl) => ({
      uid: `kugou:pl:${pl.specialid}`,
      platform: 'kugou',
      id: String(pl.specialid),
      name: String(pl.specialname || '酷狗歌单').replace(/<\/?em>/gi, ''),
      cover: kgFixCover(pl.imgurl || ''),
      trackCount: Number(pl.songcount || 0),
      playCount: Number(pl.playcount || 0),
      creator: pl.nickname || '',
    }));
  }

  async function getKugouFeaturedPlaylists({ limit = 12, cookie = '' } = {}) {
    const { data } = await nativeJson({ url: 'http://m.kugou.com/plist/index&json=true', headers: kgHeaders(cookie) });
    return (data?.plist?.list?.info || []).slice(0, limit).map((pl) => ({
      uid: `kugou:pl:${pl.specialid}`,
      platform: 'kugou',
      id: String(pl.specialid),
      name: pl.specialname || '酷狗精选歌单',
      cover: kgFixCover(pl.imgurl || ''),
      trackCount: Number(pl.songcount || 0),
      playCount: Number(pl.playcount || 0),
      creator: pl.username || '酷狗精选',
    }));
  }

  // ==================== FREE LIBRARY 1: KUWO DIRECT (NO LOGIN / NO VIP) ====================
  function kwDecode(str = '') {
    return String(str || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/&lt;/gi, '<')
      .replace(/&gt;/gi, '>')
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/\\u0026/gi, '&')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function kwDecodeArtist(str = '') {
    return String(str || '')
      .replace(/&nbsp;/gi, ' ')
      .replace(/\\u0026/gi, ' / ')
      .replace(/&amp;/gi, ' / ')
      .replace(/&/g, ' / ')
      .replace(/&#39;|&apos;/gi, "'")
      .replace(/&quot;/gi, '"')
      .replace(/\s*\/\s*/g, ' / ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function kwParseLooseJson(rawText = '') {
    const text = String(rawText || '').trim();
    if (!text) return {};
    try {
      return JSON.parse(text);
    } catch {
      let out = '';
      let inSingle = false;
      let inDouble = false;
      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        const prev = i > 0 ? text[i - 1] : '';
        if (inSingle) {
          if (ch === "'" && prev !== '\\') {
            let j = i + 1;
            while (j < text.length && /\s/.test(text[j])) j++;
            const next = text[j] || '';
            if (next === ':' || next === ',' || next === '}' || next === ']' || next === '') {
              inSingle = false;
              out += '"';
            } else {
              out += "'";
            }
          } else if (ch === '"') {
            out += '\\"';
          } else if (ch === '\\' && text[i + 1] === "'") {
            out += "'";
            i++;
          } else {
            out += ch;
          }
        } else if (inDouble) {
          out += ch;
          if (ch === '"' && prev !== '\\') inDouble = false;
        } else if (ch === "'") {
          inSingle = true;
          out += '"';
        } else {
          if (ch === '"') inDouble = true;
          out += ch;
        }
      }
      try { return JSON.parse(out); } catch { return {}; }
    }
  }

  function kwNormalizeImgHost(urlStr = '') {
    return String(urlStr || '')
      .trim()
      .replace(/^http:/, 'https:')
      .replace(/^https:\/\/img\d*\.(?:kwcdn|sycdn)\.kuwo\.cn\//i, 'https://img4.kuwo.cn/')
      .replace(/\/star\/albumcover\/(?:120|240|300)\//, '/star/albumcover/500/');
  }

  function kwBuildCover(raw = '', artistFallback = '') {
    const s = String(raw || '').trim();
    if (s) {
      if (s.startsWith('http://') || s.startsWith('https://')) {
        return kwNormalizeImgHost(s);
      }
      const clean = s.replace(/^\/+/, '');
      if (clean.startsWith('120/') || clean.startsWith('240/') || clean.startsWith('300/')) {
        return `https://img4.kuwo.cn/star/albumcover/500/${clean.slice(4)}`;
      }
      if (clean.includes('/')) return `https://img4.kuwo.cn/star/albumcover/500/${clean}`;
    }
    const af = String(artistFallback || '').trim();
    if (af) {
      if (af.startsWith('http://') || af.startsWith('https://')) return kwNormalizeImgHost(af);
      return `https://img4.kuwo.cn/star/starheads/500/${af.replace(/^(?:120|240|300)\//, '')}`;
    }
    return '';
  }

  function kwHeaders(extra = {}) {
    return { 'User-Agent': DEFAULT_UA, Referer: 'https://www.kuwo.cn/', ...extra };
  }

  async function searchKuwo(keyword, { limit = 15 } = {}) {
    const q = String(keyword || '').trim();
    if (!q) return [];
    const url =
      `http://search.kuwo.cn/r.s?client=kt&all=${encodeURIComponent(q)}&pn=0&rn=${Math.min(40, limit)}` +
      '&uid=794762570&ver=kwplayer_ar_9.2.2.1&vipver=1&show_copyright_off=1&newver=1&ft=music' +
      '&cluster=0&strategy=2012&encoding=utf8&rformat=json&vermerge=1&mobi=1&issubtitle=1';
    const r = await nativeHttp({ url, headers: kwHeaders() });
    const data = kwParseLooseJson(r.text);
    return (data?.abslist || [])
      .map((s) => {
        const id = String(s.MUSICRID || s.DC_TARGETID || s.id || '').replace(/^MUSIC_/i, '');
        if (!id) return null;
        return {
          uid: `kuwo:${id}`,
          platform: 'kuwo',
          id,
          albumId: String(s.ALBUMID || s.albumid || ''),
          title: kwDecode(s.SONGNAME || s.NAME || '未知曲目'),
          artist: kwDecodeArtist(s.ARTIST || '未知歌手'),
          album: kwDecode(s.ALBUM || ''),
          cover: kwBuildCover(s.web_albumpic_short || s.hts_MVPIC || s.pic, s.web_artistpic_short),
          duration: Number(s.DURATION || 0),
          vip: false,
          freeSource: true,
          fee: 0,
        };
      })
      .filter(Boolean);
  }

  async function getKuwoCoverByRid(rid) {
    const cleanId = String(rid || '').replace(/^MUSIC_/i, '').trim();
    if (!cleanId) return '';
    try {
      const r = await nativeHttp({
        url: `http://artistpicserver.kuwo.cn/pic.web?corp=kuwo&type=rid_pic&pictype=500&size=500&rid=${encodeURIComponent(cleanId)}`,
        headers: kwHeaders(),
        timeoutMs: 3500,
      });
      const txt = (r.text || '').trim();
      if (txt.startsWith('http://') || txt.startsWith('https://')) return kwNormalizeImgHost(txt);
    } catch { /* ignore */ }
    return '';
  }

  async function getKuwoSongUrl(id, { quality = 'exhigh', needCover = false } = {}) {
    const rid = String(id || '').replace(/^MUSIC_/i, '').trim();
    if (!rid) return { url: '', br: 0, type: '', level: quality, isTrial: false };
    const coverPromise = needCover ? getKuwoCoverByRid(rid) : Promise.resolve('');
    const ladders = {
      jymaster: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
      sky: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
      hires: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
      lossless: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
      exhigh: ['320kmp3', '2000kflac', '192kmp3', '128kmp3'],
      higher: ['192kmp3', '320kmp3', '128kmp3'],
      standard: ['128kmp3', '320kmp3'],
    };
    const ladder = ladders[quality] || ladders.exhigh;
    for (const br of ladder) {
      try {
        const endpoint =
          `https://nmobi.kuwo.cn/mobi.s?f=web&user=0&source=kwplayer_ar_5.1.0.0_B_jiakong_vh.apk` +
          `&type=convert_url_with_sign&rid=${encodeURIComponent(rid)}&br=${encodeURIComponent(br)}`;
        const { data } = await nativeJson({ url: endpoint, headers: kwHeaders(), timeoutMs: 9000 });
        const d = data?.data;
        if (d?.url && Number(d.bitrate || 0) >= 64 && Number(d.duration || 0) > 15) {
          const kbps = Number(d.bitrate || 128);
          const fmt = String(d.format || 'mp3').toLowerCase();
          return {
            url: String(d.url).replace(/^http:/, 'https:'),
            br: kbps * 1000,
            type: fmt,
            level: fmt === 'flac' || kbps >= 900 ? 'lossless' : kbps >= 300 ? 'exhigh' : kbps >= 180 ? 'higher' : 'standard',
            isTrial: false,
            freeSource: true,
            cover: await coverPromise,
          };
        }
      } catch { /* next bitrate */ }
    }
    try {
      const r = await nativeHttp({
        url: `http://antiserver.kuwo.cn/anti.s?type=convert_url&rid=MUSIC_${encodeURIComponent(rid)}&format=mp3&response=url`,
        headers: kwHeaders(),
        timeoutMs: 8000,
      });
      const playUrl = (r.text || '').trim();
      if (playUrl.startsWith('http://') || playUrl.startsWith('https://')) {
        return { url: playUrl.replace(/^http:/, 'https:'), br: 128000, type: 'mp3', level: 'standard', isTrial: false, freeSource: true, cover: await coverPromise };
      }
    } catch { /* ignore */ }
    return { url: '', br: 0, type: '', level: quality, isTrial: false, cover: await coverPromise };
  }

  async function getKuwoLyric(id) {
    const rid = String(id || '').replace(/^MUSIC_/i, '').trim();
    if (!rid) return { lrc: '', tlyric: '', yrc: '' };
    const eps = [
      `https://kuwo.cn/openapi/v1/www/lyric/getlyric?musicId=${encodeURIComponent(rid)}`,
      `http://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(rid)}`,
    ];
    for (const url of eps) {
      try {
        const { data } = await nativeJson({ url, headers: kwHeaders({ Referer: 'https://m.kuwo.cn/' }), timeoutMs: 8000 });
        const list = data?.data?.lrclist;
        if (Array.isArray(list) && list.length > 0) {
          const lrc = list
            .map((row) => {
              const sec = Math.max(0, Number(row.time || 0));
              const m = Math.floor(sec / 60);
              const s = (sec % 60).toFixed(2).padStart(5, '0');
              return `[${String(m).padStart(2, '0')}:${s}]${String(row.lineLyric || '').trim()}`;
            })
            .join('\n');
          return { lrc, tlyric: '', yrc: '' };
        }
      } catch { /* next */ }
    }
    return { lrc: '', tlyric: '', yrc: '' };
  }

  async function getKuwoChartTracks(bangId = '16', { limit = 40 } = {}) {
    const { data } = await nativeJson({
      url: `http://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=${Math.min(60, limit)}&type=bang&data=content&id=${encodeURIComponent(bangId)}`,
      headers: kwHeaders(),
    });
    const tracks = (data?.musiclist || [])
      .map((s) => {
        const id = String(s.id || s.musicrid || '').replace(/^MUSIC_/i, '');
        if (!id) return null;
        return {
          uid: `kuwo:${id}`,
          platform: 'kuwo',
          id,
          albumId: String(s.albumid || ''),
          title: kwDecode(s.name || '未知曲目'),
          artist: kwDecodeArtist(s.artist || '未知歌手'),
          album: kwDecode(s.album || ''),
          cover: kwBuildCover(s.pic || s.albumpic || ''),
          duration: Number(s.duration || 0),
          vip: false,
          freeSource: true,
          fee: 0,
        };
      })
      .filter(Boolean);
    const missing = tracks.filter((t) => !t.cover).slice(0, 12);
    if (missing.length) {
      await Promise.all(missing.map(async (t) => { const c = await getKuwoCoverByRid(t.id); if (c) t.cover = c; }));
    }
    return tracks;
  }

  async function searchKuwoAlbums(keyword, { limit = 10 } = {}) {
    const r = await nativeHttp({
      url: `http://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=album&itemset=web_2013&client=kt&pn=0&rn=${Math.min(24, limit)}&rformat=json&encoding=utf8`,
      headers: kwHeaders(),
    });
    const data = kwParseLooseJson(r.text);
    return (data?.albumlist || [])
      .map((alb) => {
        const id = String(alb.albumid || alb.DC_TARGETID || '');
        if (!id) return null;
        return {
          uid: `kuwo:alb:${id}`,
          platform: 'kuwo',
          id,
          name: kwDecode(alb.name || '未知专辑'),
          artist: kwDecodeArtist(alb.artist || alb.aartist || '未知歌手'),
          cover: kwBuildCover(alb.pic || ''),
          trackCount: Number(alb.songnum || alb.musiccnt || 0),
          publishTime: String(alb.pub || ''),
          description: kwDecode(alb.info || ''),
        };
      })
      .filter(Boolean);
  }

  async function getKuwoAlbumDetail(albumId, { limit = 80 } = {}) {
    const r = await nativeHttp({
      url: `http://search.kuwo.cn/r.s?stype=albuminfo&albumid=${encodeURIComponent(albumId)}&show_copyright_off=1&alflac=1&pcmp4=1&encoding=utf8&plat=pc&vipver=MUSIC_9.1.1.2_BCS2`,
      headers: kwHeaders(),
    });
    const data = kwParseLooseJson(r.text);
    const albumCover = kwBuildCover(data?.img || data?.pic || '');
    const album = {
      uid: `kuwo:alb:${albumId}`,
      platform: 'kuwo',
      id: String(albumId),
      name: kwDecode(data?.name || '免费专辑'),
      artist: kwDecodeArtist(data?.artist || ''),
      cover: albumCover,
      trackCount: Number(data?.songnum || data?.musiclist?.length || 0),
      publishTime: String(data?.pub || ''),
      description: kwDecode(data?.info || ''),
    };
    const tracks = (data?.musiclist || [])
      .slice(0, limit)
      .map((s) => {
        const sid = String(s.id || s.musicrid || '').replace(/^MUSIC_/i, '');
        if (!sid) return null;
        return {
          uid: `kuwo:${sid}`,
          platform: 'kuwo',
          id: sid,
          albumId: String(albumId),
          title: kwDecode(s.name || '未知曲目'),
          artist: kwDecodeArtist(s.artist || album.artist || '未知歌手'),
          album: album.name,
          cover: kwBuildCover(s.pic || '') || albumCover,
          duration: Number(s.duration || 0),
          vip: false,
          freeSource: true,
          fee: 0,
        };
      })
      .filter(Boolean);
    return { album, tracks };
  }

  async function getKuwoFeaturedPlaylists({ limit = 10 } = {}) {
    const { data } = await nativeJson({
      url: `http://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList?loginUid=0&loginSid=0&appUid=76039576&pn=1&rn=${Math.min(24, limit)}&order=hot`,
      headers: kwHeaders(),
    });
    return (data?.data?.data || [])
      .map((pl) => ({
        uid: `kuwo:pl:${pl.id}`,
        platform: 'kuwo',
        id: String(pl.id),
        name: kwDecode(pl.name || '免费精选歌单'),
        cover: String(pl.img || '').replace(/^http:/, 'https:'),
        trackCount: Number(pl.total || 0),
        playCount: Number(pl.listencnt || 0),
        creator: kwDecode(pl.uname || '开放曲库'),
      }))
      .filter((p) => p.id);
  }

  async function searchKuwoPlaylists(keyword, { limit = 10 } = {}) {
    const r = await nativeHttp({
      url: `http://search.kuwo.cn/r.s?all=${encodeURIComponent(keyword)}&ft=playlist&itemset=web_2013&client=kt&pn=0&rn=${Math.min(24, limit)}&rformat=json&encoding=utf8`,
      headers: kwHeaders(),
    });
    const data = kwParseLooseJson(r.text);
    return (data?.abslist || [])
      .map((pl) => {
        const id = String(pl.playlistid || pl.DC_TARGETID || '');
        if (!id) return null;
        return {
          uid: `kuwo:pl:${id}`,
          platform: 'kuwo',
          id,
          name: kwDecode(pl.name || '免费歌单'),
          cover: String(pl.pic || '').replace(/^http:/, 'https:'),
          trackCount: Number(pl.songnum || 0),
          playCount: Number(pl.playcnt || 0),
          creator: kwDecode(pl.nickname || '开放曲库'),
        };
      })
      .filter(Boolean);
  }

  async function getKuwoPlaylistDetail(playlistId, { limit = 80 } = {}) {
    const { data } = await nativeJson({
      url: `http://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(playlistId)}&pn=0&rn=${Math.min(100, limit)}&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=MUSIC_9.0.5.0_W1&newver=1`,
      headers: kwHeaders(),
    });
    const cover = String(data?.pic || data?.pic200 || '').replace(/^http:/, 'https:');
    const playlist = {
      uid: `kuwo:pl:${playlistId}`,
      platform: 'kuwo',
      id: String(playlistId),
      name: kwDecode(data?.title || '免费精选歌单'),
      cover,
      trackCount: Number(data?.total || data?.musiclist?.length || 0),
      creator: kwDecode(data?.uname || '开放曲库'),
    };
    const tracks = (data?.musiclist || [])
      .slice(0, limit)
      .map((s) => {
        const sid = String(s.id || '').replace(/^MUSIC_/i, '');
        if (!sid) return null;
        return {
          uid: `kuwo:${sid}`,
          platform: 'kuwo',
          id: sid,
          albumId: String(s.albumid || ''),
          title: kwDecode(s.name || '未知曲目'),
          artist: kwDecodeArtist(s.artist || '未知歌手'),
          album: kwDecode(s.album || ''),
          cover: kwBuildCover(s.pic || '') || cover,
          duration: Number(s.duration || 0),
          vip: false,
          freeSource: true,
          fee: 0,
        };
      })
      .filter(Boolean);
    return { playlist, tracks };
  }

  // ==================== FREE LIBRARY 2: AUDIUS OPEN GLOBAL LIBRARY ====================
  const AUDIUS_BASE = 'https://api.audius.co/v1';
  const AUDIUS_APP = 'AetherPulse';

  function audPickArt(art) {
    if (!art || typeof art !== 'object') return '';
    return String(art['480x480'] || art['1000x1000'] || art['150x150'] || '').replace(/^http:/, 'https:');
  }

  function audNormTrack(t) {
    if (!t?.id) return null;
    return {
      uid: `audius:${t.id}`,
      platform: 'audius',
      id: String(t.id),
      albumId: '',
      title: String(t.title || 'Untitled Track').trim(),
      artist: String(t.user?.name || t.user?.handle || 'Independent Artist').trim(),
      album: String(t.genre || 'Audius Free Library').trim(),
      cover: audPickArt(t.artwork),
      duration: Number(t.duration || 0),
      vip: false,
      freeSource: true,
      fee: 0,
    };
  }

  function audNormPlaylist(pl) {
    if (!pl?.id) return null;
    return {
      uid: `audius:pl:${pl.id}`,
      platform: 'audius',
      id: String(pl.id),
      name: String(pl.playlist_name || 'Audius Free Playlist').trim(),
      cover: audPickArt(pl.artwork),
      trackCount: Number(pl.track_count || pl.playlist_contents?.length || 0),
      playCount: Number(pl.total_play_count || 0),
      creator: String(pl.user?.name || pl.user?.handle || 'Audius'),
    };
  }

  async function audiusGet(path, params = {}) {
    const qs = new URLSearchParams({ ...params, app_name: AUDIUS_APP });
    const { data } = await nativeJson({
      url: `${AUDIUS_BASE}${path}?${qs.toString()}`,
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
    });
    return data;
  }

  async function searchAudius(keyword, { limit = 15 } = {}) {
    const data = await audiusGet('/tracks/search', { query: keyword, limit: String(Math.min(30, limit)) });
    return (data?.data || []).filter((t) => t && !t.is_stream_gated).map(audNormTrack).filter(Boolean);
  }

  async function getAudiusSongUrl(id) {
    const tid = String(id || '').trim();
    if (!tid) return { url: '', br: 0, type: '', level: 'exhigh', isTrial: false };
    return {
      url: `${AUDIUS_BASE}/tracks/${encodeURIComponent(tid)}/stream?app_name=${AUDIUS_APP}`,
      br: 320000,
      type: 'mp3',
      level: 'exhigh',
      isTrial: false,
      freeSource: true,
    };
  }

  async function getAudiusChartTracks(genre = 'all', { limit = 40 } = {}) {
    const params = { limit: String(Math.min(50, limit)) };
    if (genre && genre !== 'all') params.genre = genre;
    const data = await audiusGet('/tracks/trending', params);
    return (data?.data || []).filter((t) => t && !t.is_stream_gated).map(audNormTrack).filter(Boolean);
  }

  async function getAudiusFeaturedPlaylists({ limit = 10 } = {}) {
    const data = await audiusGet('/playlists/trending', { limit: String(Math.min(20, limit)) });
    return (data?.data || []).map(audNormPlaylist).filter(Boolean);
  }

  async function searchAudiusPlaylists(keyword, { limit = 10 } = {}) {
    const data = await audiusGet('/playlists/search', { query: keyword, limit: String(Math.min(20, limit)) });
    return (data?.data || []).map(audNormPlaylist).filter(Boolean);
  }

  async function getAudiusPlaylistDetail(playlistId, { limit = 80 } = {}) {
    const [metaRes, tracksRes] = await Promise.all([
      audiusGet(`/playlists/${encodeURIComponent(playlistId)}`).catch(() => ({ data: [] })),
      audiusGet(`/playlists/${encodeURIComponent(playlistId)}/tracks`).catch(() => ({ data: [] })),
    ]);
    const plRaw = Array.isArray(metaRes?.data) ? metaRes.data[0] : metaRes?.data;
    const tracks = (tracksRes?.data || []).filter((t) => t && !t.is_stream_gated).slice(0, limit).map(audNormTrack).filter(Boolean);
    const playlist = plRaw
      ? audNormPlaylist(plRaw)
      : { uid: `audius:pl:${playlistId}`, platform: 'audius', id: String(playlistId), name: 'Audius 免费精选歌单', cover: tracks[0]?.cover || '', trackCount: tracks.length, creator: 'Audius' };
    return { playlist, tracks };
  }

  // ==================== FULL /api/* LOCAL ROUTER ====================
  function jsonResponse(payload, status = 200, extraHeaders = {}) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders },
    });
  }

  async function parseBody(init) {
    if (!init?.body) return {};
    if (typeof init.body === 'string') {
      try { return JSON.parse(init.body); } catch { return {}; }
    }
    return {};
  }

  async function handleApiRequest(pathAndQuery, init = {}) {
    const method = String(init.method || 'GET').toUpperCase();
    const urlObj = new URL(pathAndQuery, 'https://aether.local');
    const { pathname } = urlObj;

    try {
      if (pathname === '/api/health') {
        return jsonResponse({ ok: true, name: 'Aether Pulse Direct Mobile Engine', version: MOBILE_APP_VERSION, directMobile: true });
      }
      if (pathname === '/api/update/check' && method === 'GET') {
        const curRaw = urlObj.searchParams.get('current') || MOBILE_APP_VERSION;
        const pf = (urlObj.searchParams.get('platform') || 'android').toLowerCase();
        const normV = (s) => {
          const m = String(s || '').match(/(\d+)\.(\d+)\.(\d+)/);
          return m ? `${m[1]}.${m[2]}.${m[3]}` : '0.0.0';
        };
        const cmpV = (a, b) => {
          const pa = normV(a).split('.').map(Number);
          const pb = normV(b).split('.').map(Number);
          for (let i = 0; i < 3; i++) {
            if (pa[i] > pb[i]) return 1;
            if (pa[i] < pb[i]) return -1;
          }
          return 0;
        };
        const parseNotes = (raw) => {
          if (Array.isArray(raw)) return raw.map((x) => String(x || '').trim()).filter(Boolean).slice(0, 6);
          return String(raw || '')
            .split(/\r?\n/)
            .map((l) => l.trim())
            .filter((l) => /^[-*•]\s+/.test(l))
            .map((l) => l.replace(/^[-*•]\s+/, '').replace(/\*\*(.*?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').trim())
            .filter((l) => l.length > 4 && !/下载\s+Aether-Pulse/i.test(l))
            .slice(0, 6);
        };
        const mapGh = (gh) => {
          if (!gh?.tag_name) return null;
          const assets = {};
          for (const a of gh.assets || []) {
            const n = String(a.name || '');
            const l = n.toLowerCase();
            const item = { name: n, url: a.browser_download_url || '', size: Number(a.size || 0) };
            if (!item.url) continue;
            if (l.endsWith('.apk')) assets['android-apk'] = item;
            else if (l.endsWith('.ipa')) assets['ios-ipa'] = item;
            else if (l.includes('harmonyos-next') && l.endsWith('.zip')) assets['harmony-zip'] = item;
          }
          return {
            source: 'github-api',
            version: normV(gh.tag_name),
            tag: gh.tag_name,
            name: gh.name || `Aether Pulse ${gh.tag_name}`,
            publishedAt: gh.published_at || '',
            releaseUrl: gh.html_url || `https://github.com/xianmo1/aether-pulse-player/releases/tag/${gh.tag_name}`,
            notes: parseNotes(gh.body),
            assets,
          };
        };
        const mapMf = (mf, src) =>
          mf?.version
            ? {
                source: src,
                version: normV(mf.version),
                tag: mf.tag || `v${normV(mf.version)}`,
                name: mf.name || `Aether Pulse v${normV(mf.version)}`,
                publishedAt: mf.publishedAt || '',
                releaseUrl: mf.releaseUrl || `https://github.com/xianmo1/aether-pulse-player/releases/tag/v${normV(mf.version)}`,
                notes: parseNotes(mf.notes),
                assets: mf.assets || {},
              }
            : null;
        const results = (
          await Promise.all([
            nativeJson({ url: `https://xianmo1.github.io/aether-pulse-player/version.json?t=${Date.now()}`, headers: { 'User-Agent': DEFAULT_UA }, timeoutMs: 6500 })
              .then(({ data }) => mapMf(data, 'pages-manifest'))
              .catch(() => null),
            nativeJson({ url: `https://gh-proxy.org/https://raw.githubusercontent.com/xianmo1/aether-pulse-player/main/website/version.json?t=${Date.now()}`, headers: { 'User-Agent': DEFAULT_UA }, timeoutMs: 7000 })
              .then(({ data }) => mapMf(data, 'china-mirror-org-manifest'))
              .catch(() => null),
            nativeJson({ url: `https://gh-proxy.com/https://raw.githubusercontent.com/xianmo1/aether-pulse-player/main/website/version.json?t=${Date.now()}`, headers: { 'User-Agent': DEFAULT_UA }, timeoutMs: 7000 })
              .then(({ data }) => mapMf(data, 'china-mirror-manifest'))
              .catch(() => null),
            nativeJson({ url: 'https://api.github.com/repos/xianmo1/aether-pulse-player/releases/latest', headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' }, timeoutMs: 6500 })
              .then(({ data }) => mapGh(data))
              .catch(() => null),
          ])
        ).filter(Boolean);
        if (!results.length) throw new Error('暂时无法连接更新服务器，请检查手机网络后重试');
        results.sort((a, b) => cmpV(b.version, a.version));
        const best = results[0];
        const mergedAssets = deepClone(best.assets || {});
        for (const r of results) {
          if (r.version !== best.version || !r.assets) continue;
          for (const [k, item] of Object.entries(r.assets)) {
            if (mergedAssets[k] && !mergedAssets[k].sha256 && /^[a-f0-9]{64}$/i.test(String(item?.sha256 || ''))) {
              mergedAssets[k].sha256 = String(item.sha256).toLowerCase();
            }
          }
        }
        const curNorm = normV(curRaw);
        const assetKey = pf === 'ios' ? 'ios-ipa' : pf === 'harmony' || pf === 'harmonyos' ? 'harmony-zip' : 'android-apk';
        const recommendedAsset = mergedAssets?.[assetKey] ? { key: assetKey, ...mergedAssets[assetKey] } : null;
        return jsonResponse({
          ok: true,
          checkedAt: new Date().toISOString(),
          source: best.source,
          currentVersion: curNorm,
          latestVersion: best.version,
          tag: best.tag,
          hasUpdate: cmpV(best.version, curNorm) > 0,
          releaseName: best.name,
          publishedAt: best.publishedAt,
          releaseUrl: best.releaseUrl,
          notes: best.notes.length ? best.notes : ['性能优化与体验提升'],
          assets: mergedAssets,
          recommendedAsset,
          mirrors: MOBILE_UPDATE_MIRRORS,
        });
      }
      if (pathname === '/api/state' && method === 'GET') {
        return jsonResponse(safeStateView(loadStore()));
      }
      if (pathname === '/api/session/reset' && method === 'POST') {
        const fresh = deepClone(DEFAULT_STORE);
        saveStore(fresh);
        return jsonResponse({ ok: true, state: safeStateView(fresh) });
      }
      if (pathname === '/api/auth/clear-all' && method === 'POST') {
        const next = updateStore((s) => {
          s.netease = { ...DEFAULT_STORE.netease, apiBase: s.netease?.apiBase || '' };
          s.qq = { ...DEFAULT_STORE.qq, apiBase: s.qq?.apiBase || '' };
          s.kugou = { ...DEFAULT_STORE.kugou, apiBase: s.kugou?.apiBase || '' };
          return s;
        });
        return jsonResponse({ ok: true, state: safeStateView(next) });
      }
      if (pathname === '/api/favorites' && method === 'GET') {
        return jsonResponse({ ok: true, favorites: loadStore().favorites || [] });
      }
      if (pathname === '/api/favorites/toggle' && method === 'POST') {
        const body = await parseBody(init);
        const track = sanitizeTrackForStorage(body?.track, { allowLocal: true });
        if (!track) return jsonResponse({ error: 'Missing track' }, 400);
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
        });
        return jsonResponse({ ok: true, liked, favorites: next.favorites });
      }
      if (pathname === '/api/history' && method === 'GET') {
        return jsonResponse({ ok: true, history: loadStore().history || [] });
      }
      if (pathname === '/api/history/add' && method === 'POST') {
        const body = await parseBody(init);
        const track = sanitizeTrackForStorage(body?.track, { allowLocal: true });
        if (!track) return jsonResponse({ error: 'Missing track' }, 400);
        const key = `${track.platform || 'local'}:${track.id || track.title}`;
        const next = updateStore((s) => {
          const list = Array.isArray(s.history) ? s.history : [];
          const idx = list.findIndex((t) => `${t.platform || 'local'}:${t.id || t.title}` === key);
          const prevCount = idx >= 0 ? Number(list[idx].playCount || 1) : 0;
          if (idx >= 0) list.splice(idx, 1);
          list.unshift({ ...track, playedAt: Date.now(), playCount: prevCount + 1 });
          s.history = list.slice(0, 200);
          return s;
        });
        return jsonResponse({ ok: true, history: next.history });
      }
      if (pathname === '/api/history' && method === 'DELETE') {
        const next = updateStore((s) => { s.history = []; return s; });
        return jsonResponse({ ok: true, history: next.history });
      }
      if (pathname === '/api/backup/export' && method === 'GET') {
        const s = loadStore();
        return jsonResponse({
          schema: 'aether-pulse-backup-v1',
          exportedAt: new Date().toISOString(),
          credentialsIncluded: false,
          customPlaylists: s.customPlaylists || [],
          favorites: s.favorites || [],
          history: (s.history || []).slice(0, 200),
          preferences: { ...DEFAULT_STORE.preferences, ...(s.preferences || {}) },
        });
      }
      const mergeMobileBackup = (backup) => {
        if (!backup || typeof backup !== 'object') throw new Error('备份数据格式无效');
        let addedPlaylists = 0;
        let addedFavorites = 0;
        let addedHistory = 0;
        const next = updateStore((s) => {
          const byId = new Map((s.customPlaylists || []).map((p) => [p.id, p]));
          for (const pl of Array.isArray(backup.customPlaylists) ? backup.customPlaylists : []) {
            if (!pl || !pl.name) continue;
            const pid = String(pl.id || `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
            const tracks = Array.isArray(pl.tracks) ? pl.tracks.filter((t) => t && t.title) : [];
            if (byId.has(pid)) {
              const ex = byId.get(pid);
              const seen = new Set((ex.tracks || []).map((t) => `${t.platform}:${t.id}`));
              for (const t of tracks) {
                const k = `${t.platform}:${t.id}`;
                if (!seen.has(k)) { ex.tracks.push(t); seen.add(k); }
              }
            } else {
              byId.set(pid, { id: pid, name: String(pl.name).slice(0, 80), description: String(pl.description || ''), cover: String(pl.cover || tracks[0]?.cover || ''), createdAt: Number(pl.createdAt) || Date.now(), updatedAt: Date.now(), tracks });
              addedPlaylists += 1;
            }
          }
          s.customPlaylists = [...byId.values()].slice(0, 80);
          const favSeen = new Set((s.favorites || []).map((t) => `${t.platform}:${t.id}`));
          for (const t of Array.isArray(backup.favorites) ? backup.favorites : []) {
            if (!t || !t.title) continue;
            const k = `${t.platform}:${t.id}`;
            if (!favSeen.has(k)) { s.favorites.push(t); favSeen.add(k); addedFavorites += 1; }
          }
          s.favorites = s.favorites.slice(0, 1000);
          const histSeen = new Set((s.history || []).map((t) => `${t.platform}:${t.id}`));
          for (const t of Array.isArray(backup.history) ? backup.history : []) {
            if (!t || !t.title) continue;
            const k = `${t.platform}:${t.id}`;
            if (!histSeen.has(k)) { s.history.push(t); histSeen.add(k); addedHistory += 1; }
          }
          s.history = s.history.slice(0, 200);
          if (backup.preferences && typeof backup.preferences === 'object') {
            for (const k of Object.keys(DEFAULT_STORE.preferences)) {
              if (backup.preferences[k] !== undefined) s.preferences[k] = backup.preferences[k];
            }
          }
          return s;
        });
        return { ok: true, addedPlaylists, addedFavorites, addedHistory, state: safeStateView(next) };
      };
      const isValidLanSyncTarget = (raw) => {
        try {
          const u = new URL(String(raw || '').trim());
          if (u.protocol !== 'http:') return false;
          const h = u.hostname;
          const isLan =
            /^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) ||
            /^192\.168\.\d{1,3}\.\d{1,3}$/.test(h) ||
            /^172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}$/.test(h) ||
            h === '127.0.0.1';
          if (!isLan) return false;
          return /^\/sync\/[a-f0-9]{32}$/i.test(u.pathname);
        } catch {
          return false;
        }
      };
      if (pathname === '/api/backup/import' && method === 'POST') {
        const backup = await parseBody(init);
        if (!backup || typeof backup !== 'object') return jsonResponse({ error: '备份文件格式无效' }, 400);
        return jsonResponse(mergeMobileBackup(backup));
      }
      if (pathname === '/api/local/library' && method === 'GET') {
        return jsonResponse({ ok: true, supported: false, folders: [], totalTracks: 0, tracks: [], artists: [], albums: [] });
      }
      if (pathname === '/api/sync/lan/status' && method === 'GET') {
        return jsonResponse({ active: false, supportedAsHost: false });
      }
      if (pathname === '/api/sync/lan/start' && method === 'POST') {
        return jsonResponse({ error: '请在桌面端点击「生成局域网同步二维码」，然后在手机端输入同步地址进行拉取或推送' }, 400);
      }
      if (pathname === '/api/sync/lan/stop' && method === 'POST') {
        return jsonResponse({ ok: true, active: false });
      }
      if (pathname === '/api/sync/lan/pull' && method === 'POST') {
        const body = await parseBody(init);
        const targetUrl = String(body?.url || '').trim().replace(/\?.*$/, '');
        if (!isValidLanSyncTarget(targetUrl)) {
          return jsonResponse({ error: '同步地址格式无效，请确认是以 http://192.168.x.x:端口/sync/令牌 开头的局域网地址' }, 400);
        }
        const { data } = await nativeJson({
          url: `${targetUrl}?format=json`,
          headers: { Accept: 'application/json', 'X-Aether-Sync': '1' },
          timeoutMs: 12000,
        });
        if (!data || data.error) {
          return jsonResponse({ error: data?.error || '连接桌面端失败，请确认双方在同一 Wi-Fi 且二维码未过期' }, 502);
        }
        return jsonResponse(mergeMobileBackup(data));
      }
      if (pathname === '/api/sync/lan/push' && method === 'POST') {
        const body = await parseBody(init);
        const targetUrl = String(body?.url || '').trim().replace(/\?.*$/, '');
        if (!isValidLanSyncTarget(targetUrl)) {
          return jsonResponse({ error: '同步地址格式无效，请确认是以 http://192.168.x.x:端口/sync/32位令牌 开头的局域网地址' }, 400);
        }
        const s = loadStore();
        const backupPayload = {
          schema: 'aether-pulse-backup-v1',
          exportedAt: new Date().toISOString(),
          credentialsIncluded: false,
          customPlaylists: s.customPlaylists || [],
          favorites: s.favorites || [],
          history: (s.history || []).slice(0, 200),
          preferences: { ...DEFAULT_STORE.preferences, ...(s.preferences || {}) },
        };
        const { data } = await nativeJson({
          url: targetUrl,
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Aether-Sync': '1' },
          body: JSON.stringify(backupPayload),
          timeoutMs: 65000,
        });
        if (!data || data.error) {
          return jsonResponse({ error: data?.error || '推送到桌面端失败或被对方拒绝，请确认桌面端已点击确认' }, 502);
        }
        return jsonResponse({ ok: true, remoteSummary: data });
      }
      // Mobile IndexedDB Offline Audio Cache
      if (pathname === '/api/cache/status' && method === 'GET') {
        const s = loadStore();
        return jsonResponse(await getMobileOfflineCacheSummary({
          enabled: s.preferences?.offlineCacheEnabled !== false,
          maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
        }));
      }
      if (pathname === '/api/cache/config' && method === 'POST') {
        const body = await parseBody(init);
        const next = updateStore((s) => {
          if (body.enabled !== undefined) s.preferences.offlineCacheEnabled = Boolean(body.enabled);
          if (body.maxMb !== undefined) s.preferences.offlineCacheMaxMb = Math.max(64, Math.min(4096, Math.round(Number(body.maxMb) || 512)));
          return s;
        });
        await enforceMobileCacheLimit(next.preferences.offlineCacheMaxMb);
        return jsonResponse(await getMobileOfflineCacheSummary({
          enabled: next.preferences.offlineCacheEnabled !== false,
          maxMb: next.preferences.offlineCacheMaxMb,
        }));
      }
      if (pathname === '/api/cache/prefetch' && method === 'POST') {
        const s = loadStore();
        if (s.preferences?.offlineCacheEnabled === false) return jsonResponse({ ok: true, skipped: true });
        const body = await parseBody(init);
        const track = body?.track;
        const playUrl = String(body?.proxyUrl || body?.audioUrl || '').trim();
        if (!track?.platform || !track?.id || !playUrl) return jsonResponse({ ok: false, skipped: true });
        const existing = await getMobileCachedAudioUrl(track.platform, track.id);
        if (existing) return jsonResponse({ ok: true, alreadyCached: true });
        const maxMb = s.preferences?.offlineCacheMaxMb ?? 512;
        (async () => {
          try {
            const resp = await rawFetch(playUrl);
            if (!resp.ok) return;
            const blob = await resp.blob();
            await saveMobileCachedTrack({
              track,
              audioBlob: blob,
              lyric: body?.lyric || null,
              qualityLabel: String(body?.qualityLabel || ''),
              br: Number(body?.br || 0),
              maxMb,
            });
          } catch {
            // background prefetch non-fatal
          }
        })();
        return jsonResponse({ ok: true, queued: true });
      }
      if (pathname.startsWith('/api/cache/item/') && method === 'DELETE') {
        const key = decodeURIComponent(pathname.slice('/api/cache/item/'.length));
        const s = loadStore();
        return jsonResponse(await deleteMobileCachedTrack(key, {
          enabled: s.preferences?.offlineCacheEnabled !== false,
          maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
        }));
      }
      if (pathname === '/api/cache' && method === 'DELETE') {
        const s = loadStore();
        return jsonResponse(await clearMobileOfflineCache({
          enabled: s.preferences?.offlineCacheEnabled !== false,
          maxMb: s.preferences?.offlineCacheMaxMb ?? 512,
        }));
      }
      // Mobile Local-First Daily Recommendations & Private FM (Zero Account)
      if (pathname === '/api/recommend/daily' && method === 'GET') {
        const s = loadStore();
        const salt = String(urlObj.searchParams.get('salt') || '');
        const artistScores = new Map();
        const known = new Set();
        const bump = (t, w) => {
          if (!t || t.platform === 'demo') return;
          known.add(`${t.platform}:${t.id}`);
          String(t.artist || '').split(/[/,&、，]+/).map((x) => x.trim()).filter(Boolean).forEach((a) => {
            if (!['未知歌手', '本地歌手', 'Aether Pulse Studio'].includes(a)) {
              artistScores.set(a, (artistScores.get(a) || 0) + w);
            }
          });
        };
        (s.favorites || []).forEach((t) => bump(t, 3));
        (s.history || []).forEach((t) => bump(t, 2));
        (s.customPlaylists || []).forEach((pl) => (pl.tracks || []).forEach((t) => bump(t, 1.2)));
        const topArtists = [...artistScores.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a);
        const fallbacks = ['周杰伦', '陈奕迅', '林俊杰', '毛不易', '告五人', '赵雷', '邓紫棋'];
        const seedDay = (new Date().getDate() + salt.length) % fallbacks.length;
        const seeds = topArtists.slice(0, 3);
        for (let i = 0; seeds.length < 3 && i < fallbacks.length; i++) {
          const f = fallbacks[(seedDay + i) % fallbacks.length];
          if (!seeds.includes(f)) seeds.push(f);
        }
        const batches = await Promise.all(seeds.map((q) => searchKuwo(q, { limit: 8 }).then((items) => ({ q, items })).catch(() => ({ q, items: [] }))));
        const seenTitle = new Set();
        const tracks = [];
        for (const { q, items } of batches) {
          const fresh = items.filter((t) => !known.has(`${t.platform}:${t.id}`));
          for (const t of (fresh.length >= 2 ? fresh : items).slice(0, 6)) {
            const k = `${t.title}__${t.artist}`.toLowerCase();
            if (seenTitle.has(k)) continue;
            seenTitle.add(k);
            tracks.push({ ...t, recommendReason: topArtists.length ? `本地偏好 · ${q}` : `今日精选 · ${q}` });
          }
        }
        return jsonResponse({
          ok: true,
          dateKey: new Date().toISOString().slice(0, 10),
          basedOnLocalHistory: topArtists.length > 0,
          topArtists: topArtists.slice(0, 5),
          tracks: tracks.slice(0, 20),
        });
      }
      if (pathname === '/api/preferences' && method === 'POST') {
        const body = await parseBody(init);
        const next = updateStore((s) => { s.preferences = { ...s.preferences, ...body }; return s; });
        return jsonResponse({ ok: true, preferences: next.preferences });
      }

      // Unified Search (All + Free Libraries, with Mobile TTL Cache & Coalescing)
      if (pathname === '/api/search' && method === 'GET') {
        const q = (urlObj.searchParams.get('q') || '').trim();
        const platform = urlObj.searchParams.get('platform') || 'all';
        const limit = Math.min(40, Math.max(1, Number(urlObj.searchParams.get('limit') || 15)));
        if (!q) return jsonResponse({ tracks: [], errors: {} });
        const store = loadStore();
        const cacheKey = `${platform}:${limit}:${q.toLowerCase()}`;
        const { value: payload, hit } = await mobileSearchCache.getOrLoad(
          cacheKey,
          async () => {
            const errors = {};
            const wantFree = platform === 'all' || platform === 'free';
            const [kw, ncm, qq, kg, aud] = await Promise.all([
              wantFree || platform === 'kuwo'
                ? searchKuwo(q, { limit }).catch((e) => { errors.kuwo = e.message; return []; })
                : Promise.resolve([]),
              platform === 'all' || platform === 'netease'
                ? searchNetease(q, { limit, cookie: store.netease.cookie }).catch((e) => { errors.netease = e.message; return []; })
                : Promise.resolve([]),
              platform === 'all' || platform === 'qq'
                ? searchQQ(q, { limit, cookie: store.qq.cookie }).catch((e) => { errors.qq = e.message; return []; })
                : Promise.resolve([]),
              platform === 'all' || platform === 'kugou'
                ? searchKugou(q, { limit, cookie: store.kugou.cookie }).catch((e) => { errors.kugou = e.message; return []; })
                : Promise.resolve([]),
              wantFree || platform === 'audius'
                ? searchAudius(q, { limit: platform === 'all' ? Math.min(6, limit) : limit }).catch((e) => { errors.audius = e.message; return []; })
                : Promise.resolve([]),
            ]);
            return {
              tracks: platform === 'free' ? interleaveLists(kw, aud) : interleaveLists(kw, ncm, qq, kg, aud),
              counts: { netease: ncm.length, qq: qq.length, kugou: kg.length, kuwo: kw.length, audius: aud.length, free: kw.length + aud.length },
              errors,
            };
          },
          { shouldCache: (v) => Array.isArray(v?.tracks) && v.tracks.length > 0 }
        );
        return jsonResponse(payload, 200, { 'X-Aether-Cache': hit ? 'HIT' : 'MISS' });
      }

      // Charts (5-min Mobile TTL Cache)
      const chartMatch = pathname.match(/^\/api\/charts\/(netease|qq|kugou|kuwo|audius)\/([^/]+)$/);
      if (chartMatch && method === 'GET') {
        const [, platform, rawId] = chartMatch;
        const id = decodeURIComponent(rawId);
        const store = loadStore();
        const { value: tracks, hit } = await mobileChartCache.getOrLoad(
          `${platform}:${id}`,
          async () =>
            platform === 'netease'
              ? (await getNeteasePlaylistDetail(id, { cookie: store.netease.cookie, limit: 40 })).tracks
              : platform === 'qq'
                ? await getQQChartTracks(id, { cookie: store.qq.cookie, limit: 40 })
                : platform === 'kugou'
                  ? await getKugouChartTracks(id, { cookie: store.kugou.cookie, limit: 40 })
                  : platform === 'kuwo'
                    ? await getKuwoChartTracks(id, { limit: 40 })
                    : await getAudiusChartTracks(id, { limit: 40 }),
          { shouldCache: (arr) => Array.isArray(arr) && arr.length > 0 }
        );
        return jsonResponse({ platform, id, tracks }, 200, { 'X-Aether-Cache': hit ? 'HIT' : 'MISS' });
      }

      // User Playlists
      if (pathname === '/api/playlists' && method === 'GET') {
        const store = loadStore();
        const [ncm, qq] = await Promise.all([
          store.netease.profile?.uid
            ? ncmWeapiPost('/weapi/user/playlist', { uid: store.netease.profile.uid, limit: 50, offset: 0, includeVideo: false }, store.netease.cookie)
                .then(({ data }) => (data?.playlist || []).map(ncmNormalizePlaylist))
                .catch(() => [])
            : Promise.resolve([]),
          store.qq.profile?.uid || store.qq.uin
            ? getQQUserPlaylists(store.qq.profile?.uid || store.qq.uin, { cookie: store.qq.cookie }).catch(() => [])
            : Promise.resolve([]),
        ]);
        return jsonResponse({ netease: ncm, qq, kugou: [] });
      }

      // Playlist Detail
      const plMatch = pathname.match(/^\/api\/playlist\/(netease|qq|kugou|kuwo|audius)\/([^/]+)$/);
      if (plMatch && method === 'GET') {
        const [, platform, rawId] = plMatch;
        const id = decodeURIComponent(rawId);
        const store = loadStore();
        const detail =
          platform === 'netease'
            ? await getNeteasePlaylistDetail(id, { cookie: store.netease.cookie, limit: 80 })
            : platform === 'qq'
              ? await getQQPlaylistDetail(id, { cookie: store.qq.cookie, limit: 80 })
              : platform === 'kugou'
                ? await getKugouPlaylistDetail(id, { cookie: store.kugou.cookie, limit: 80 })
                : platform === 'kuwo'
                  ? await getKuwoPlaylistDetail(id, { limit: 80 })
                  : await getAudiusPlaylistDetail(id, { limit: 80 });
        return jsonResponse({ platform, id, playlist: detail.playlist, tracks: detail.tracks });
      }

      // Discover / Search Playlists
      if (pathname === '/api/playlists/discover' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform') || 'all';
        const q = (urlObj.searchParams.get('q') || '').trim();
        const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
        const store = loadStore();
        const errors = {};
        const wantFree = platform === 'all' || platform === 'free';
        const [kw, ncm, qq, kg, aud] = await Promise.all([
          wantFree || platform === 'kuwo'
            ? (q ? searchKuwoPlaylists(q, { limit }) : getKuwoFeaturedPlaylists({ limit })).catch((e) => { errors.kuwo = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'netease'
            ? (q ? searchNeteasePlaylists(q, { limit, cookie: store.netease.cookie }) : getNeteaseFeaturedPlaylists({ limit, cookie: store.netease.cookie }))
                .catch((e) => { errors.netease = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'qq'
            ? (q ? searchQQPlaylists(q, { limit, cookie: store.qq.cookie }) : getQQFeaturedPlaylists({ limit, cookie: store.qq.cookie }))
                .catch((e) => { errors.qq = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'kugou'
            ? (q ? searchKugouPlaylists(q, { limit, cookie: store.kugou.cookie }) : getKugouFeaturedPlaylists({ limit, cookie: store.kugou.cookie }))
                .catch((e) => { errors.kugou = e.message; return []; })
            : Promise.resolve([]),
          wantFree || platform === 'audius'
            ? (q ? searchAudiusPlaylists(q, { limit: Math.min(6, limit) }) : getAudiusFeaturedPlaylists({ limit: Math.min(6, limit) }))
                .catch((e) => { errors.audius = e.message; return []; })
            : Promise.resolve([]),
        ]);
        return jsonResponse({
          playlists: platform === 'free' ? interleaveLists(kw, aud) : interleaveLists(kw, ncm, qq, kg, aud),
          counts: { netease: ncm.length, qq: qq.length, kugou: kg.length, kuwo: kw.length, audius: aud.length },
          errors,
        });
      }

      // Search Albums
      if (pathname === '/api/albums/search' && method === 'GET') {
        const q = (urlObj.searchParams.get('q') || '').trim();
        const platform = urlObj.searchParams.get('platform') || 'all';
        const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
        if (!q) return jsonResponse({ albums: [], counts: { netease: 0, qq: 0, kugou: 0, kuwo: 0 }, errors: {} });
        const store = loadStore();
        const errors = {};
        const [kw, ncm, qq, kg] = await Promise.all([
          platform === 'all' || platform === 'free' || platform === 'kuwo'
            ? searchKuwoAlbums(q, { limit }).catch((e) => { errors.kuwo = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'netease'
            ? searchNeteaseAlbums(q, { limit, cookie: store.netease.cookie }).catch((e) => { errors.netease = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'qq'
            ? searchQQAlbums(q, { limit, cookie: store.qq.cookie }).catch((e) => { errors.qq = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'kugou'
            ? searchKugouAlbums(q, { limit, cookie: store.kugou.cookie }).catch((e) => { errors.kugou = e.message; return []; })
            : Promise.resolve([]),
        ]);
        return jsonResponse({ albums: interleaveLists(kw, ncm, qq, kg), counts: { netease: ncm.length, qq: qq.length, kugou: kg.length, kuwo: kw.length }, errors });
      }

      // Album Detail
      const albumMatch = pathname.match(/^\/api\/album\/(netease|qq|kugou|kuwo)\/([^/]+)$/);
      if (albumMatch && method === 'GET') {
        const [, platform, rawId] = albumMatch;
        const id = decodeURIComponent(rawId);
        const store = loadStore();
        const detail =
          platform === 'netease'
            ? await getNeteaseAlbumDetail(id, { cookie: store.netease.cookie })
            : platform === 'qq'
              ? await getQQAlbumDetail(id, { cookie: store.qq.cookie, limit: 80 })
              : platform === 'kugou'
                ? await getKugouAlbumDetail(id, { cookie: store.kugou.cookie, limit: 80 })
                : await getKuwoAlbumDetail(id, { limit: 80 });
        return jsonResponse({ platform, id, album: detail.album, tracks: detail.tracks });
      }

      // Custom Playlists CRUD (stored right on the phone!)
      if (pathname === '/api/custom-playlists' && method === 'GET') {
        return jsonResponse({ playlists: loadStore().customPlaylists });
      }
      if (pathname === '/api/custom-playlists' && method === 'POST') {
        const body = await parseBody(init);
        const name = String(body.name || '').trim().slice(0, 60);
        if (!name) return jsonResponse({ error: '请输入歌单名称' }, 400);
        const seen = new Set();
        const tracks = (Array.isArray(body.tracks) ? body.tracks : [])
          .map(sanitizeTrackForStorage)
          .filter((t) => t && !seen.has(t.uid) && seen.add(t.uid))
          .slice(0, 500);
        const nowIso = new Date().toISOString();
        const created = {
          id: `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          name,
          description: String(body.description || '').trim().slice(0, 200),
          cover: String(body.cover || tracks.find((t) => t.cover)?.cover || '').slice(0, 600),
          tracks,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        const next = updateStore((s) => { s.customPlaylists = [created, ...(s.customPlaylists || [])].slice(0, 50); return s; });
        return jsonResponse({ ok: true, playlist: created, playlists: next.customPlaylists }, 201);
      }
      const cplTrackDel = pathname.match(/^\/api\/custom-playlists\/([^/]+)\/tracks\/([^/]+)$/);
      if (cplTrackDel && method === 'DELETE') {
        const plId = decodeURIComponent(cplTrackDel[1]);
        const trackUid = decodeURIComponent(cplTrackDel[2]);
        let updatedPl = null;
        const next = updateStore((s) => {
          const target = (s.customPlaylists || []).find((p) => p.id === plId);
          if (!target) throw new Error('未找到该自定义播放列表');
          target.tracks = (target.tracks || []).filter((t) => t.uid !== trackUid);
          if (!target.cover || !target.tracks.some((t) => t.cover === target.cover)) target.cover = target.tracks.find((t) => t.cover)?.cover || '';
          target.updatedAt = new Date().toISOString();
          updatedPl = target;
          return s;
        });
        return jsonResponse({ ok: true, playlist: updatedPl, playlists: next.customPlaylists });
      }
      const cplTracksAdd = pathname.match(/^\/api\/custom-playlists\/([^/]+)\/tracks$/);
      if (cplTracksAdd && method === 'POST') {
        const plId = decodeURIComponent(cplTracksAdd[1]);
        const body = await parseBody(init);
        const incoming = Array.isArray(body.tracks) ? body.tracks : body.track ? [body.track] : [];
        let updatedPl = null;
        let addedCount = 0;
        const next = updateStore((s) => {
          const target = (s.customPlaylists || []).find((p) => p.id === plId);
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
          if (!target.cover) target.cover = target.tracks.find((t) => t.cover)?.cover || '';
          target.updatedAt = new Date().toISOString();
          updatedPl = target;
          return s;
        });
        return jsonResponse({ ok: true, addedCount, playlist: updatedPl, playlists: next.customPlaylists });
      }
      const cplSingle = pathname.match(/^\/api\/custom-playlists\/([^/]+)$/);
      if (cplSingle && method === 'PATCH') {
        const plId = decodeURIComponent(cplSingle[1]);
        const body = await parseBody(init);
        let updatedPl = null;
        const next = updateStore((s) => {
          const target = (s.customPlaylists || []).find((p) => p.id === plId);
          if (!target) throw new Error('未找到该自定义播放列表');
          if (body.name !== undefined) target.name = String(body.name).trim().slice(0, 60) || target.name;
          if (body.description !== undefined) target.description = String(body.description).trim().slice(0, 200);
          if (Array.isArray(body.tracks)) {
            const seen = new Set();
            target.tracks = body.tracks.map(sanitizeTrackForStorage).filter((t) => t && !seen.has(t.uid) && seen.add(t.uid)).slice(0, 500);
          }
          if (body.cover !== undefined) target.cover = String(body.cover || '').slice(0, 600);
          target.updatedAt = new Date().toISOString();
          updatedPl = target;
          return s;
        });
        return jsonResponse({ ok: true, playlist: updatedPl, playlists: next.customPlaylists });
      }
      if (cplSingle && method === 'DELETE') {
        const plId = decodeURIComponent(cplSingle[1]);
        const next = updateStore((s) => { s.customPlaylists = (s.customPlaylists || []).filter((p) => p.id !== plId); return s; });
        return jsonResponse({ ok: true, playlists: next.customPlaylists });
      }

      // Track URL (Offline-First IndexedDB Cache -> Live Online Stream)
      if (pathname === '/api/track/url' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform');
        const id = urlObj.searchParams.get('id') || '';
        const bypassCache = urlObj.searchParams.get('bypassCache') === '1';
        if (!bypassCache && ['netease', 'qq', 'kugou', 'kuwo', 'audius'].includes(platform)) {
          const cached = await getMobileCachedAudioUrl(platform, id);
          if (cached) return jsonResponse(cached);
        }
        const store = loadStore();
        const quality = urlObj.searchParams.get('quality') || store.preferences.audioQuality || 'exhigh';
        if (platform === 'netease') {
          const result = await getNeteaseSongUrl(id, { quality, cookie: store.netease.cookie });
          return jsonResponse({ ...result, proxyUrl: makeAudioPlayUrl('netease', result.url) });
        }
        if (platform === 'qq') {
          const result = await getQQSongUrl(id, {
            mediaMid: urlObj.searchParams.get('mediaMid') || '',
            quality,
            cookie: store.qq.cookie,
            uin: store.qq.uin,
          });
          return jsonResponse({ ...result, proxyUrl: makeAudioPlayUrl('qq', result.url) });
        }
        if (platform === 'kugou') {
          const result = await getKugouSongUrl(id, {
            albumId: urlObj.searchParams.get('albumId') || '',
            emixsongid: urlObj.searchParams.get('emixsongid') || '',
            hash320: urlObj.searchParams.get('hash320') || '',
            sqHash: urlObj.searchParams.get('sqHash') || '',
            hiresHash: urlObj.searchParams.get('hiresHash') || '',
            quality,
            cookie: store.kugou.cookie,
            userid: store.kugou.userid,
            token: store.kugou.token,
          });
          return jsonResponse({ ...result, proxyUrl: makeAudioPlayUrl('kugou', result.url) });
        }
        if (platform === 'kuwo') {
          const result = await getKuwoSongUrl(id, { quality, needCover: urlObj.searchParams.get('needCover') === '1' });
          return jsonResponse({ ...result, proxyUrl: makeAudioPlayUrl('kuwo', result.url) });
        }
        if (platform === 'audius') {
          const result = await getAudiusSongUrl(id);
          return jsonResponse({ ...result, proxyUrl: makeAudioPlayUrl('audius', result.url) });
        }
        return jsonResponse({ error: 'Unsupported platform' }, 400);
      }

      // Smart Cross-Platform + Open Lossless Library Match
      if (pathname === '/api/track/match' && method === 'POST') {
        const body = await parseBody(init);
        const { title = '', artist = '', excludePlatform = '', requireFull = false } = body;
        const targets = ['kuwo', 'netease', 'qq', 'kugou', 'audius'].filter((p) => p !== excludePlatform);
        const query = `${title} ${artist}`.trim();
        const store = loadStore();
        const quality = body.quality || store.preferences.audioQuality || 'exhigh';
        for (const tp of targets) {
          try {
            const cands =
              tp === 'kuwo'
                ? await searchKuwo(query, { limit: 6 })
                : tp === 'audius'
                  ? await searchAudius(query, { limit: 5 })
                  : tp === 'netease'
                    ? await searchNetease(query, { limit: 6, cookie: store.netease.cookie })
                    : tp === 'qq'
                      ? await searchQQ(query, { limit: 6, cookie: store.qq.cookie })
                      : await searchKugou(query, { limit: 6, cookie: store.kugou.cookie });
            const ranked = cands
              .map((c) => ({ track: c, score: similarityScore(title, artist, c) }))
              .filter((x) => x.score >= 30)
              .sort((a, b) => b.score - a.score);
            for (const item of ranked.slice(0, 3)) {
              const urlRes =
                tp === 'kuwo'
                  ? await getKuwoSongUrl(item.track.id, { quality })
                  : tp === 'audius'
                    ? await getAudiusSongUrl(item.track.id)
                    : tp === 'netease'
                      ? await getNeteaseSongUrl(item.track.id, { quality, cookie: store.netease.cookie })
                      : tp === 'qq'
                        ? await getQQSongUrl(item.track.id, { mediaMid: item.track.mediaMid, quality, cookie: store.qq.cookie, uin: store.qq.uin })
                        : await getKugouSongUrl(item.track.id, {
                            albumId: item.track.albumId,
                            emixsongid: item.track.emixsongid,
                            hash320: item.track.hash320,
                            sqHash: item.track.sqHash,
                            hiresHash: item.track.hiresHash,
                            quality,
                            cookie: store.kugou.cookie,
                            userid: store.kugou.userid,
                            token: store.kugou.token,
                          });
              if (urlRes.url && (!requireFull || !urlRes.isTrial)) {
                return jsonResponse({
                  matched: true,
                  sourcePlatform: tp,
                  freeSource: Boolean(urlRes.freeSource || tp === 'kuwo' || tp === 'audius'),
                  track: item.track,
                  stream: { ...urlRes, proxyUrl: makeAudioPlayUrl(tp, urlRes.url) },
                });
              }
            }
          } catch {
            // try next platform
          }
        }
        return jsonResponse({ matched: false, sourcePlatform: targets[0] });
      }

      // Lyrics (with Mobile TTL Cache + Offline IndexedDB Cache Fallback)
      if (pathname === '/api/lyric' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform');
        const id = urlObj.searchParams.get('id') || '';
        const store = loadStore();
        const cachedLrc = await getMobileCachedLyric(platform, id).catch(() => null);
        if (platform === 'audius') return jsonResponse({ lrc: '', tlyric: '', yrc: '' });
        if (!['netease', 'qq', 'kugou', 'kuwo'].includes(platform)) {
          return jsonResponse({ error: 'Unsupported platform' }, 400);
        }
        try {
          const { value: lrcPayload, hit } = await mobileLyricCache.getOrLoad(
            `${platform}:${id}`,
            async () => {
              if (platform === 'netease') return getNeteaseLyric(id, { cookie: store.netease.cookie });
              if (platform === 'qq') return getQQLyric(id, { cookie: store.qq.cookie });
              if (platform === 'kugou') {
                return getKugouLyric(id, {
                  keyword: urlObj.searchParams.get('keyword') || '',
                  duration: Number(urlObj.searchParams.get('duration') || 0),
                  albumId: urlObj.searchParams.get('albumId') || '',
                  cookie: store.kugou.cookie,
                });
              }
              return getKuwoLyric(id);
            },
            { shouldCache: (v) => Boolean(v && (v.lrc || v.yrc || v.qrc || v.krc)) }
          );
          return jsonResponse(lrcPayload, 200, { 'X-Aether-Cache': hit ? 'HIT' : 'MISS' });
        } catch (err) {
          if (cachedLrc) return jsonResponse({ ...cachedLrc, cached: true });
          throw err;
        }
      }

      // Auth: NetEase
      if (pathname === '/api/auth/netease/qr/create' && method === 'POST') {
        const { data } = await ncmWeapiPost('/weapi/login/qrcode/unikey', { type: 1 });
        if (!data?.unikey) throw new Error(data?.message || '无法获取网易云二维码 Key');
        return jsonResponse({ key: data.unikey, qrurl: `https://music.163.com/login?codekey=${data.unikey}`, qrimg: '' });
      }
      if (pathname === '/api/auth/netease/qr/check' && method === 'GET') {
        const key = urlObj.searchParams.get('key') || '';
        const { data, setCookies } = await ncmWeapiPost('/weapi/login/qrcode/client/login', { key, type: 1 });
        const cookie = data?.code === 803 ? mergeCookies('', setCookies) : '';
        if (data?.code === 803 && cookie) {
          const profile = await getNeteaseAccount({ cookie }).catch(() => null);
          const next = updateStore((s) => { s.netease = { ...s.netease, cookie, profile, updatedAt: new Date().toISOString() }; return s; });
          return jsonResponse({ code: 803, message: data.message || '', cookie, profile, state: safeStateView(next) });
        }
        return jsonResponse({ code: data?.code, message: data?.message || '' });
      }
      if (pathname === '/api/auth/netease/config' && method === 'POST') {
        const body = await parseBody(init);
        const cur = loadStore();
        const cookie = body.cookie !== undefined ? String(body.cookie).trim() : cur.netease.cookie;
        const apiBase = body.apiBase !== undefined ? String(body.apiBase).trim() : cur.netease.apiBase;
        const profile = cookie ? await getNeteaseAccount({ cookie }).catch(() => null) : null;
        const next = updateStore((s) => { s.netease = { cookie, apiBase, profile, updatedAt: new Date().toISOString() }; return s; });
        return jsonResponse({ ok: true, profile, state: safeStateView(next) });
      }
      if (pathname === '/api/auth/netease/logout' && method === 'POST') {
        const next = updateStore((s) => { s.netease.cookie = ''; s.netease.profile = null; return s; });
        return jsonResponse({ ok: true, state: safeStateView(next) });
      }

      // Auth: QQ
      if (pathname === '/api/auth/qq/qr/create' && method === 'POST') {
        return jsonResponse(await createQQQr());
      }
      if (pathname === '/api/auth/qq/qr/check' && method === 'GET') {
        const st = await checkQQQr(urlObj.searchParams.get('token') || '');
        if (st.code === 0 && st.cookie) {
          const profile = await getQQAccount({ cookie: st.cookie, uin: st.uin }).catch(() => ({
            uid: st.uin,
            nickname: st.nickname || `QQ用户 ${st.uin}`,
            avatar: st.uin ? `https://q1.qlogo.cn/g?b=qq&nk=${st.uin}&s=100` : '',
          }));
          const next = updateStore((s) => { s.qq = { ...s.qq, cookie: st.cookie, uin: st.uin || s.qq.uin, profile, updatedAt: new Date().toISOString() }; return s; });
          return jsonResponse({ ...st, profile, state: safeStateView(next) });
        }
        return jsonResponse(st);
      }
      if (pathname === '/api/auth/qq/config' && method === 'POST') {
        const body = await parseBody(init);
        const cur = loadStore();
        const cookie = body.cookie !== undefined ? String(body.cookie).trim() : cur.qq.cookie;
        const uin = body.uin !== undefined ? String(body.uin).trim() : cur.qq.uin;
        const apiBase = body.apiBase !== undefined ? String(body.apiBase).trim() : cur.qq.apiBase;
        const profile = cookie || uin ? await getQQAccount({ cookie, uin }).catch(() => null) : null;
        const next = updateStore((s) => { s.qq = { cookie, uin: uin || profile?.uid || '', apiBase, profile, updatedAt: new Date().toISOString() }; return s; });
        return jsonResponse({ ok: true, profile, state: safeStateView(next) });
      }
      if (pathname === '/api/auth/qq/logout' && method === 'POST') {
        const next = updateStore((s) => { s.qq.cookie = ''; s.qq.uin = ''; s.qq.profile = null; return s; });
        return jsonResponse({ ok: true, state: safeStateView(next) });
      }

      // Auth: KuGou
      if (pathname === '/api/auth/kugou/qr/create' && method === 'POST') {
        return jsonResponse({
          error: '酷狗扫码接口受设备风控签名限制：请直接在下方填入 UserID + Token/Cookie（搜索 / TOP500 榜单 / KRC 逐字歌词无需登录即可直接直连播放）',
        });
      }
      if (pathname === '/api/auth/kugou/config' && method === 'POST') {
        const body = await parseBody(init);
        const cur = loadStore().kugou || {};
        const cookie = body.cookie !== undefined ? String(body.cookie).trim() : cur.cookie || '';
        const userid = body.userid !== undefined ? String(body.userid).trim() : cur.userid || '';
        const token = body.token !== undefined ? String(body.token).trim() : cur.token || '';
        const apiBase = body.apiBase !== undefined ? String(body.apiBase).trim() : cur.apiBase || '';
        const auth = kgExtractAuth(cookie, userid, token);
        const profile = auth.userid || auth.token ? { uid: auth.userid || 'KuGou', nickname: `酷狗用户 (${auth.userid || '已绑定'})`, avatar: '' } : null;
        const next = updateStore((s) => { s.kugou = { cookie, userid, token, apiBase, profile, updatedAt: new Date().toISOString() }; return s; });
        return jsonResponse({ ok: true, profile, state: safeStateView(next) });
      }
      if (pathname === '/api/auth/kugou/logout' && method === 'POST') {
        const next = updateStore((s) => { s.kugou = { cookie: '', userid: '', token: '', apiBase: s.kugou?.apiBase || '', profile: null, updatedAt: null }; return s; });
        return jsonResponse({ ok: true, state: safeStateView(next) });
      }

      return jsonResponse({ error: `Route not found: ${pathname}` }, 404);
    } catch (err) {
      return jsonResponse({ error: err?.message || '直连请求异常' }, 500);
    }
  }

  return { handleApiRequest, loadStore };
}
