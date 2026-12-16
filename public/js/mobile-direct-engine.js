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

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const PRESET_KEY = '0CoJUm6Qyw8W8jud';
const WEAPI_IV = '0102030405060708';
const EAPI_KEY = 'e82ckenh8dichen8';
const KUGOU_WEB_SIGN_KEY = 'NVPh5oo715z5DIWAeQlhMDsWXXf4hgot';
const STORE_KEY = 'aether_mobile_direct_store_v1';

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

const DEFAULT_STORE = {
  netease: { cookie: '', apiBase: '', profile: null, updatedAt: null },
  qq: { cookie: '', uin: '', apiBase: '', profile: null, updatedAt: null },
  kugou: { cookie: '', userid: '', token: '', apiBase: '', profile: null, updatedAt: null },
  customPlaylists: [],
  preferences: {
    particlePreset: 'supernova',
    lyricMode: 'spatial',
    particleDensity: 0.45,
    audioQuality: 'exhigh',
    autoCrossMatch: true,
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

  function loadStore() {
    try {
      const raw = kv.getItem(STORE_KEY);
      if (!raw) return structuredClone(DEFAULT_STORE);
      const parsed = JSON.parse(raw);
      return {
        ...structuredClone(DEFAULT_STORE),
        ...parsed,
        netease: { ...DEFAULT_STORE.netease, ...(parsed.netease || {}) },
        qq: { ...DEFAULT_STORE.qq, ...(parsed.qq || {}) },
        kugou: { ...DEFAULT_STORE.kugou, ...(parsed.kugou || {}) },
        preferences: { ...DEFAULT_STORE.preferences, ...(parsed.preferences || {}) },
        customPlaylists: Array.isArray(parsed.customPlaylists) ? parsed.customPlaylists : [],
      };
    } catch {
      return structuredClone(DEFAULT_STORE);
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
      preferences: store.preferences,
      charts: {
        netease: NETEASE_CHARTS,
        qq: QQ_CHARTS,
        kugou: KUGOU_CHARTS,
      },
    };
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
    if (customTransport) {
      return customTransport({ url, method, headers, body, binary, followRedirects, timeoutMs });
    }

    // 1. HarmonyOS NEXT ArkTS native HTTP bridge
    if (typeof window !== 'undefined' && window.__AetherHarmonyHttp?.request) {
      const rawResp = await window.__AetherHarmonyHttp.request(
        JSON.stringify({ url, method, headers, body, binary, followRedirects, timeoutMs })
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

    // 2. Android / iOS built-in native localhost loopback proxy (127.0.0.1:3921+)
    const proxyBase = getLocalProxyBase();
    if (proxyBase) {
      const r = await rawFetch(`${proxyBase}/native/http`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url, method, headers, body, binary, followRedirects, timeoutMs }),
      });
      const json = await r.json();
      if (json?.error) throw new Error(json.error);
      return {
        status: Number(json?.status || r.status),
        headers: json?.headers || {},
        setCookies: Array.isArray(json?.setCookies) ? json.setCookies : [],
        text: json?.text || '',
        base64: json?.base64 || '',
      };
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

  function sanitizeTrackForStorage(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const platform = String(raw.platform || '').trim();
    const id = String(raw.id || '').trim();
    if (!['netease', 'qq', 'kugou'].includes(platform) || !id || !raw.title) return null;
    const uid = String(raw.uid || `${platform}:${id}`).slice(0, 160);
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
      cover: String(raw.cover || '').slice(0, 600),
      duration: Number(raw.duration || 0),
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

  // ==================== FULL /api/* LOCAL ROUTER ====================
  function jsonResponse(payload, status = 200) {
    return new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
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
        return jsonResponse({ ok: true, name: 'Aether Pulse Direct Mobile Engine', version: '1.1.0', directMobile: true });
      }
      if (pathname === '/api/state' && method === 'GET') {
        return jsonResponse(safeStateView(loadStore()));
      }
      if (pathname === '/api/session/reset' && method === 'POST') {
        const fresh = structuredClone(DEFAULT_STORE);
        saveStore(fresh);
        return jsonResponse({ ok: true, state: safeStateView(fresh) });
      }
      if (pathname === '/api/preferences' && method === 'POST') {
        const body = await parseBody(init);
        const next = updateStore((s) => { s.preferences = { ...s.preferences, ...body }; return s; });
        return jsonResponse({ ok: true, preferences: next.preferences });
      }

      // Unified Search
      if (pathname === '/api/search' && method === 'GET') {
        const q = (urlObj.searchParams.get('q') || '').trim();
        const platform = urlObj.searchParams.get('platform') || 'all';
        const limit = Math.min(40, Math.max(1, Number(urlObj.searchParams.get('limit') || 15)));
        if (!q) return jsonResponse({ tracks: [], errors: {} });
        const store = loadStore();
        const errors = {};
        const [ncm, qq, kg] = await Promise.all([
          platform === 'all' || platform === 'netease'
            ? searchNetease(q, { limit, cookie: store.netease.cookie }).catch((e) => { errors.netease = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'qq'
            ? searchQQ(q, { limit, cookie: store.qq.cookie }).catch((e) => { errors.qq = e.message; return []; })
            : Promise.resolve([]),
          platform === 'all' || platform === 'kugou'
            ? searchKugou(q, { limit, cookie: store.kugou.cookie }).catch((e) => { errors.kugou = e.message; return []; })
            : Promise.resolve([]),
        ]);
        return jsonResponse({
          tracks: interleaveLists(ncm, qq, kg),
          counts: { netease: ncm.length, qq: qq.length, kugou: kg.length },
          errors,
        });
      }

      // Charts
      const chartMatch = pathname.match(/^\/api\/charts\/(netease|qq|kugou)\/([^/]+)$/);
      if (chartMatch && method === 'GET') {
        const [, platform, id] = chartMatch;
        const store = loadStore();
        const tracks =
          platform === 'netease'
            ? (await getNeteasePlaylistDetail(id, { cookie: store.netease.cookie, limit: 40 })).tracks
            : platform === 'qq'
              ? await getQQChartTracks(id, { cookie: store.qq.cookie, limit: 40 })
              : await getKugouChartTracks(id, { cookie: store.kugou.cookie, limit: 40 });
        return jsonResponse({ platform, id, tracks });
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
      const plMatch = pathname.match(/^\/api\/playlist\/(netease|qq|kugou)\/([^/]+)$/);
      if (plMatch && method === 'GET') {
        const [, platform, rawId] = plMatch;
        const id = decodeURIComponent(rawId);
        const store = loadStore();
        const detail =
          platform === 'netease'
            ? await getNeteasePlaylistDetail(id, { cookie: store.netease.cookie, limit: 80 })
            : platform === 'qq'
              ? await getQQPlaylistDetail(id, { cookie: store.qq.cookie, limit: 80 })
              : await getKugouPlaylistDetail(id, { cookie: store.kugou.cookie, limit: 80 });
        return jsonResponse({ platform, id, playlist: detail.playlist, tracks: detail.tracks });
      }

      // Discover / Search Playlists
      if (pathname === '/api/playlists/discover' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform') || 'all';
        const q = (urlObj.searchParams.get('q') || '').trim();
        const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
        const store = loadStore();
        const errors = {};
        const [ncm, qq, kg] = await Promise.all([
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
        ]);
        return jsonResponse({ playlists: interleaveLists(ncm, qq, kg), counts: { netease: ncm.length, qq: qq.length, kugou: kg.length }, errors });
      }

      // Search Albums
      if (pathname === '/api/albums/search' && method === 'GET') {
        const q = (urlObj.searchParams.get('q') || '').trim();
        const platform = urlObj.searchParams.get('platform') || 'all';
        const limit = Math.min(24, Math.max(4, Number(urlObj.searchParams.get('limit') || 10)));
        if (!q) return jsonResponse({ albums: [], counts: { netease: 0, qq: 0, kugou: 0 }, errors: {} });
        const store = loadStore();
        const errors = {};
        const [ncm, qq, kg] = await Promise.all([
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
        return jsonResponse({ albums: interleaveLists(ncm, qq, kg), counts: { netease: ncm.length, qq: qq.length, kugou: kg.length }, errors });
      }

      // Album Detail
      const albumMatch = pathname.match(/^\/api\/album\/(netease|qq|kugou)\/([^/]+)$/);
      if (albumMatch && method === 'GET') {
        const [, platform, rawId] = albumMatch;
        const id = decodeURIComponent(rawId);
        const store = loadStore();
        const detail =
          platform === 'netease'
            ? await getNeteaseAlbumDetail(id, { cookie: store.netease.cookie })
            : platform === 'qq'
              ? await getQQAlbumDetail(id, { cookie: store.qq.cookie, limit: 80 })
              : await getKugouAlbumDetail(id, { cookie: store.kugou.cookie, limit: 80 });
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

      // Track URL
      if (pathname === '/api/track/url' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform');
        const id = urlObj.searchParams.get('id') || '';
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
        return jsonResponse({ error: 'Unsupported platform' }, 400);
      }

      // 3-Platform Cross-Match
      if (pathname === '/api/track/match' && method === 'POST') {
        const body = await parseBody(init);
        const { title = '', artist = '', excludePlatform = '' } = body;
        const targets = ['netease', 'qq', 'kugou'].filter((p) => p !== excludePlatform);
        const query = `${title} ${artist}`.trim();
        const store = loadStore();
        const quality = store.preferences.audioQuality || 'exhigh';
        for (const tp of targets) {
          try {
            const cands =
              tp === 'netease'
                ? await searchNetease(query, { limit: 6, cookie: store.netease.cookie })
                : tp === 'qq'
                  ? await searchQQ(query, { limit: 6, cookie: store.qq.cookie })
                  : await searchKugou(query, { limit: 6, cookie: store.kugou.cookie });
            const ranked = cands.map((c) => ({ track: c, score: similarityScore(title, artist, c) })).sort((a, b) => b.score - a.score);
            for (const item of ranked.slice(0, 2)) {
              const urlRes =
                tp === 'netease'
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
              if (urlRes.url) {
                return jsonResponse({
                  matched: true,
                  sourcePlatform: tp,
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

      // Lyrics
      if (pathname === '/api/lyric' && method === 'GET') {
        const platform = urlObj.searchParams.get('platform');
        const id = urlObj.searchParams.get('id') || '';
        const store = loadStore();
        if (platform === 'netease') return jsonResponse(await getNeteaseLyric(id, { cookie: store.netease.cookie }));
        if (platform === 'qq') return jsonResponse(await getQQLyric(id, { cookie: store.qq.cookie }));
        if (platform === 'kugou') {
          return jsonResponse(
            await getKugouLyric(id, {
              keyword: urlObj.searchParams.get('keyword') || '',
              duration: Number(urlObj.searchParams.get('duration') || 0),
              albumId: urlObj.searchParams.get('albumId') || '',
              cookie: store.kugou.cookie,
            })
          );
        }
        return jsonResponse({ error: 'Unsupported platform' }, 400);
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
