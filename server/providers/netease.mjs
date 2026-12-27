import crypto from 'node:crypto';
import { parseJsonResponseSafe } from './http-json.mjs';

const IV = Buffer.from('0102030405060708', 'utf8');
const PRESET_KEY = Buffer.from('0CoJUm6Qyw8W8jud', 'utf8');
const EAPI_KEY = Buffer.from('e82ckenh8dichen8', 'utf8');
const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

// NetEase 1024-bit RSA Public Key modulus (hex) & exponent (65537)
const RSA_MODULUS_HEX =
  '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725' +
  '152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312' +
  'ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424' +
  'd813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const RSA_MODULUS = BigInt('0x' + RSA_MODULUS_HEX);
const RSA_EXPONENT = 0x10001n;

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

function modPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

function rsaNoPaddingEncrypt(buffer) {
  if (buffer.length > 128) {
    throw new RangeError('RSA input exceeds 128-byte modulus block');
  }
  const padded = Buffer.concat([Buffer.alloc(128 - buffer.length), buffer]);
  const num = BigInt('0x' + padded.toString('hex'));
  const encrypted = modPow(num, RSA_EXPONENT, RSA_MODULUS);
  return encrypted.toString(16).padStart(256, '0');
}

function aesEncrypt(plainText, mode, key, iv, outputFormat = 'base64') {
  const cipher = crypto.createCipheriv(mode, key, iv);
  let encrypted = cipher.update(plainText, 'utf8', outputFormat);
  encrypted += cipher.final(outputFormat);
  return encrypted;
}

function weapiEncrypt(obj) {
  const text = JSON.stringify(obj);
  const randBytes = crypto.randomBytes(16);
  let secretKey = '';
  for (let i = 0; i < 16; i++) {
    secretKey += BASE62[randBytes[i] % 62];
  }
  const firstPass = aesEncrypt(text, 'aes-128-cbc', PRESET_KEY, IV, 'base64');
  const params = aesEncrypt(firstPass, 'aes-128-cbc', Buffer.from(secretKey, 'utf8'), IV, 'base64');
  const reversedKey = Buffer.from(secretKey.split('').reverse().join(''), 'utf8');
  const encSecKey = rsaNoPaddingEncrypt(reversedKey);
  return { params, encSecKey };
}

function eapiEncrypt(urlPath, obj) {
  const text = typeof obj === 'string' ? obj : JSON.stringify(obj);
  const message = `nobody${urlPath}use${text}md5forencrypt`;
  const digest = crypto.createHash('md5').update(message).digest('hex');
  const data = `${urlPath}-36cd479b6b5-${text}-36cd479b6b5-${digest}`;
  const params = aesEncrypt(data, 'aes-128-ecb', EAPI_KEY, null, 'hex').toUpperCase();
  return { params };
}

function extractCsrf(cookie = '') {
  const m = cookie.match(/__csrf=([^;]+)/);
  return m ? m[1] : '';
}

function mergeCookies(existing = '', setCookieHeaders = []) {
  const jar = new Map();
  for (const part of existing.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      jar.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  for (const header of setCookieHeaders) {
    const first = header.split(';')[0]?.trim();
    if (!first) continue;
    const eq = first.indexOf('=');
    if (eq > 0) {
      jar.set(first.slice(0, eq).trim(), first.slice(eq + 1).trim());
    }
  }
  return Array.from(jar.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');
}

function buildHeaders(cookie = '', extra = {}) {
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

function getSetCookies(res) {
  if (typeof res.headers.getSetCookie === 'function') {
    return res.headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

async function weapiPost(endpoint, payload = {}, cookie = '') {
  const csrf = extractCsrf(cookie);
  const body = weapiEncrypt({ ...payload, csrf_token: csrf });
  const form = new URLSearchParams(body).toString();
  const url = `https://music.163.com${endpoint}${endpoint.includes('?') ? '&' : '?'}csrf_token=${encodeURIComponent(csrf)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(cookie),
    body: form,
    signal: AbortSignal.timeout(12000),
  });
  const setCookies = getSetCookies(res);
  const json = await parseJsonResponseSafe(res, 'NetEase');
  return { data: json, setCookies };
}

async function eapiPost(apiPath, payload = {}, cookie = '') {
  const eapiPath = apiPath.replace(/^\/api/, '/eapi');
  const headerObj = {
    osver: '10.0.22631',
    deviceId: 'aether-pulse-pc',
    appver: '8.10.90',
    versioncode: '140',
    mobilename: 'Windows',
    buildver: String(Math.floor(Date.now() / 1000)),
    resolution: '1920x1080',
    __csrf: extractCsrf(cookie),
    os: 'pc',
    channel: '',
    requestId: `${Date.now()}_${Math.floor(Math.random() * 10000)}`,
  };
  const body = eapiEncrypt(apiPath, { ...payload, header: JSON.stringify(headerObj) });
  const form = new URLSearchParams(body).toString();
  const url = `https://interface3.music.163.com${eapiPath}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: buildHeaders(cookie, { 'User-Agent': 'NeteaseMusic/8.10.90 (Windows NT 10.0)' }),
    body: form,
    signal: AbortSignal.timeout(12000),
  });
  const setCookies = getSetCookies(res);
  const json = await parseJsonResponseSafe(res, 'NetEase EAPI');
  return { data: json, setCookies };
}

async function externalApiGet(apiBase, route, params = {}, cookie = '') {
  const base = apiBase.replace(/\/+$/, '');
  const u = new URL(`${base}${route}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
  }
  if (cookie) u.searchParams.set('cookie', cookie);
  u.searchParams.set('timestamp', String(Date.now()));
  const res = await fetch(u.toString(), { signal: AbortSignal.timeout(12000) });
  return parseJsonResponseSafe(res, 'NetEase API');
}

function normalizeTrack(song) {
  const artists = (song.ar || song.artists || []).map((a) => a.name).filter(Boolean);
  const album = song.al || song.album || {};
  const coverRaw = album.picUrl || '';
  const coverHttps = coverRaw ? coverRaw.replace(/^http:/, 'https:') : '';
  const cover = coverHttps && !coverHttps.includes('param=') ? `${coverHttps}?param=500y500` : coverHttps;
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

export async function searchNetease(keyword, { limit = 20, offset = 0, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/cloudsearch', { keywords: keyword, limit, offset, type: 1 }, cookie);
    const songs = json?.result?.songs || [];
    return songs.map(normalizeTrack);
  }
  try {
    const { data } = await weapiPost(
      '/weapi/cloudsearch/get/web',
      { s: keyword, type: 1, limit, offset, total: true },
      cookie
    );
    const songs = data?.result?.songs || [];
    if (songs.length > 0) return songs.map(normalizeTrack);
  } catch {
    // Fallback to standard search
  }
  const { data } = await weapiPost(
    '/weapi/search/get',
    { s: keyword, type: 1, limit, offset, total: true },
    cookie
  );
  const songs = data?.result?.songs || [];
  return songs.map(normalizeTrack);
}

export function getNeteaseSongUrl(id, { quality = 'exhigh', cookie = '', apiBase = '' } = {}) {
  const ladder = ['jymaster', 'sky', 'hires', 'lossless', 'exhigh', 'higher', 'standard'];
  const normQuality = ladder.includes(quality) ? quality : 'exhigh';
  const startIdx = ladder.indexOf(normQuality);
  const levels = ladder.slice(startIdx);
  return _resolveNeteaseSongUrl(id, { quality: normQuality, levels, cookie, apiBase });
}

async function _resolveNeteaseSongUrl(id, { quality, levels, cookie = '', apiBase = '' } = {}) {

  if (apiBase) {
    for (const level of levels) {
      try {
        const json = await externalApiGet(apiBase, '/song/url/v1', { id, level }, cookie);
        const item = json?.data?.[0];
        if (item?.url) {
          return {
            url: item.url.replace(/^http:/, 'https:'),
            br: item.br || 0,
            type: item.type || 'mp3',
            level: item.level || level,
            isTrial: Boolean(item.freeTrialInfo),
            trialInfo: item.freeTrialInfo || null,
          };
        }
      } catch {
        // degrade cleanly to next quality tier
      }
    }
    return { url: '', br: 0, type: '', level: quality, isTrial: false, trialInfo: null };
  }

  for (const level of levels) {
    try {
      const encodeType = ['lossless', 'hires', 'jymaster', 'sky'].includes(level) ? 'flac' : 'mp3';
      const { data } = await eapiPost(
        '/api/song/enhance/player/url/v1',
        { ids: `[${id}]`, level, encodeType },
        cookie
      );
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
      // try next quality / weapi fallback
    }
  }
  const { data } = await weapiPost(
    '/weapi/song/enhance/player/url/v1',
    { ids: `[${id}]`, level: 'standard', encodeType: 'mp3' },
    cookie
  );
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

export async function getNeteaseLyric(id, { cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/lyric/new', { id }, cookie);
    return {
      lrc: json?.lrc?.lyric || '',
      tlyric: json?.tlyric?.lyric || '',
      yrc: json?.yrc?.lyric || '',
      ytlrc: json?.ytlrc?.lyric || '',
      romalrc: json?.romalrc?.lyric || '',
    };
  }
  try {
    const { data } = await eapiPost(
      '/api/song/lyric/v1',
      { id: Number(id), cp: false, tv: 0, lv: 0, rv: 0, kv: 0, yv: 0, ytv: 0, yrv: 0 },
      cookie
    );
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
    // Fallback to weapi
  }
  const { data } = await weapiPost(
    '/weapi/song/lyric',
    { id: Number(id), lv: -1, tv: -1, kv: -1, rv: -1 },
    cookie
  );
  return {
    lrc: data?.lrc?.lyric || '',
    tlyric: data?.tlyric?.lyric || '',
    yrc: data?.yrc?.lyric || '',
    ytlrc: data?.ytlrc?.lyric || '',
    romalrc: data?.romalrc?.lyric || '',
  };
}

export async function getNeteaseAccount({ cookie = '', apiBase = '' } = {}) {
  if (!cookie) return null;
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/login/status', {}, cookie);
    const p = json?.data?.profile;
    if (!p) return null;
    return {
      uid: String(p.userId),
      nickname: p.nickname,
      avatar: (p.avatarUrl || '').replace(/^http:/, 'https:'),
      vipType: p.vipType || 0,
    };
  }
  const { data } = await weapiPost('/weapi/w/nuser/account/get', {}, cookie);
  const p = data?.profile;
  if (!p) return null;
  return {
    uid: String(p.userId),
    nickname: p.nickname,
    avatar: (p.avatarUrl || '').replace(/^http:/, 'https:'),
    vipType: p.vipType || 0,
  };
}

export async function createNeteaseQr({ apiBase = '' } = {}) {
  if (apiBase) {
    const keyRes = await externalApiGet(apiBase, '/login/qr/key');
    const key = keyRes?.data?.unikey;
    if (!key) throw new Error('Failed to get NetEase QR key');
    const createRes = await externalApiGet(apiBase, '/login/qr/create', { key, qrimg: true });
    return {
      key,
      qrurl: createRes?.data?.qrurl || `https://music.163.com/login?codekey=${key}`,
      qrimg: createRes?.data?.qrimg || '',
    };
  }
  const { data } = await weapiPost('/weapi/login/qrcode/unikey', { type: 1 });
  const key = data?.unikey;
  if (!key) throw new Error(data?.message || '无法获取网易云登录二维码 Key');
  return {
    key,
    qrurl: `https://music.163.com/login?codekey=${key}`,
    qrimg: '',
  };
}

export async function checkNeteaseQr(key, { apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/login/qr/check', { key });
    return {
      code: json?.code,
      message: json?.message || '',
      cookie: json?.cookie || '',
    };
  }
  const { data, setCookies } = await weapiPost('/weapi/login/qrcode/client/login', {
    key,
    type: 1,
  });
  const cookie = data?.code === 803 ? mergeCookies('', setCookies) : '';
  return {
    code: data?.code,
    message: data?.message || '',
    cookie,
  };
}

export async function getNeteaseUserPlaylists(uid, { cookie = '', apiBase = '' } = {}) {
  if (!uid) return [];
  let raw = [];
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/user/playlist', { uid, limit: 50 }, cookie);
    raw = json?.playlist || [];
  } else {
    const { data } = await weapiPost('/weapi/user/playlist', { uid, limit: 50, offset: 0, includeVideo: false }, cookie);
    raw = data?.playlist || [];
  }
  return raw.map((pl) => ({
    uid: `netease:pl:${pl.id}`,
    platform: 'netease',
    id: String(pl.id),
    name: pl.name,
    cover: (pl.coverImgUrl || '').replace(/^http:/, 'https:'),
    trackCount: pl.trackCount || 0,
    creator: pl.creator?.nickname || '',
  }));
}

export async function getNeteasePlaylistDetail(playlistId, { cookie = '', apiBase = '', limit = 80 } = {}) {
  if (apiBase) {
    const [detailRes, tracksRes] = await Promise.all([
      externalApiGet(apiBase, '/playlist/detail', { id: playlistId }, cookie).catch(() => ({})),
      externalApiGet(apiBase, '/playlist/track/all', { id: playlistId, limit, offset: 0 }, cookie).catch(() => ({})),
    ]);
    const pl = detailRes?.playlist || {};
    const songs = tracksRes?.songs || pl.tracks || [];
    if (songs.length) {
      return {
        playlist: {
          uid: `netease:pl:${playlistId}`,
          platform: 'netease',
          id: String(playlistId),
          name: pl.name || `网易云歌单 #${playlistId}`,
          cover: (pl.coverImgUrl || '').replace(/^http:/, 'https:'),
          creator: pl.creator?.nickname || '',
          description: pl.description || '',
          trackCount: pl.trackCount || songs.length,
        },
        tracks: songs.slice(0, limit).map(normalizeTrack),
      };
    }
  }
  const { data } = await weapiPost('/weapi/v6/playlist/detail', { id: playlistId, n: limit, s: 8 }, cookie);
  const playlist = data?.playlist;
  if (!playlist) return { playlist: null, tracks: [] };
  const directTracks = playlist.tracks || [];
  let tracks = directTracks.slice(0, limit).map(normalizeTrack);
  if (directTracks.length < Math.min(limit, playlist.trackCount || 0) && playlist.trackIds?.length) {
    const ids = playlist.trackIds.slice(0, limit).map((t) => ({ id: t.id }));
    const { data: detail } = await weapiPost('/weapi/v3/song/detail', { c: JSON.stringify(ids) }, cookie);
    if (detail?.songs?.length) tracks = detail.songs.map(normalizeTrack);
  }
  return {
    playlist: {
      uid: `netease:pl:${playlist.id || playlistId}`,
      platform: 'netease',
      id: String(playlist.id || playlistId),
      name: playlist.name || `网易云歌单 #${playlistId}`,
      cover: (playlist.coverImgUrl || '').replace(/^http:/, 'https:'),
      creator: playlist.creator?.nickname || '',
      description: playlist.description || '',
      trackCount: playlist.trackCount || tracks.length,
    },
    tracks,
  };
}

export async function getNeteasePlaylistTracks(playlistId, opts = {}) {
  const { tracks } = await getNeteasePlaylistDetail(playlistId, opts);
  return tracks;
}

export function formatNeteasePublishDate(rawPublishTime) {
  const num = Number(rawPublishTime);
  if (!Number.isFinite(num) || num <= 0) return '';
  const d = new Date(num);
  if (!Number.isFinite(d.getTime())) return '';
  try {
    return d.toISOString().slice(0, 10);
  } catch {
    return '';
  }
}

export function normalizeNeteaseAlbum(alb = {}) {
  const coverRaw = (alb.picUrl || alb.blurPicUrl || '').replace(/^http:/, 'https:');
  const cover = coverRaw && !coverRaw.includes('param=') ? `${coverRaw}?param=500y500` : coverRaw;
  const artists = (alb.artists || (alb.artist ? [alb.artist] : [])).map((a) => a.name).filter(Boolean);
  const pub = formatNeteasePublishDate(alb.publishTime);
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

export async function searchNeteaseAlbums(keyword, { limit = 12, offset = 0, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/cloudsearch', { keywords: keyword, limit, offset, type: 10 }, cookie);
    return (json?.result?.albums || []).map(normalizeNeteaseAlbum);
  }
  try {
    const { data } = await eapiPost(
      '/api/cloudsearch/pc',
      { s: keyword, type: 10, limit, offset, total: true },
      cookie
    );
    const list = data?.result?.albums || [];
    if (list.length) return list.map(normalizeNeteaseAlbum);
  } catch {
    // fallback to weapi/search/get
  }
  const { data } = await weapiPost('/weapi/search/get', { s: keyword, type: 10, limit, offset, total: true }, cookie);
  return (data?.result?.albums || []).map(normalizeNeteaseAlbum);
}

export async function getNeteaseAlbumDetail(albumId, { cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/album', { id: albumId }, cookie);
    if (json?.album) {
      const album = normalizeNeteaseAlbum(json.album);
      const tracks = (json.songs || []).map((s) => {
        const t = normalizeTrack(s);
        if (!t.cover) t.cover = album.cover;
        if (!t.albumId) t.albumId = album.id;
        return t;
      });
      return { album: { ...album, trackCount: album.trackCount || tracks.length }, tracks };
    }
  }
  const { data } = await weapiPost(`/weapi/v1/album/${encodeURIComponent(albumId)}`, {}, cookie);
  const rawAlbum = data?.album;
  if (!rawAlbum) return { album: null, tracks: [] };
  const album = normalizeNeteaseAlbum(rawAlbum);
  const tracks = (data?.songs || []).map((s) => {
    const t = normalizeTrack(s);
    if (!t.cover) t.cover = album.cover;
    if (!t.album) t.album = album.name;
    if (!t.albumId) t.albumId = album.id;
    return t;
  });
  return { album: { ...album, trackCount: album.trackCount || tracks.length }, tracks };
}

function normalizeNeteasePlaylistItem(pl) {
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

export async function searchNeteasePlaylists(keyword, { limit = 12, offset = 0, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/cloudsearch', { keywords: keyword, limit, offset, type: 1000 }, cookie);
    return (json?.result?.playlists || []).map(normalizeNeteasePlaylistItem);
  }
  try {
    const { data } = await eapiPost(
      '/api/cloudsearch/pc',
      { s: keyword, type: 1000, limit, offset, total: true },
      cookie
    );
    const list = data?.result?.playlists || [];
    if (list.length) return list.map(normalizeNeteasePlaylistItem);
  } catch {
    // fallback
  }
  const { data } = await weapiPost('/weapi/search/get', { s: keyword, type: 1000, limit, offset, total: true }, cookie);
  return (data?.result?.playlists || []).map(normalizeNeteasePlaylistItem);
}

export async function getNeteaseFeaturedPlaylists({ limit = 12, cat = '全部', cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/top/playlist', { limit, cat, order: 'hot' }, cookie);
    return (json?.playlists || []).map(normalizeNeteasePlaylistItem);
  }
  const { data } = await weapiPost('/weapi/playlist/list', { cat, order: 'hot', limit, offset: 0, total: true }, cookie);
  return (data?.playlists || []).map(normalizeNeteasePlaylistItem);
}

export const NETEASE_CHARTS = [
  { id: '3778678', name: '网易云热歌榜', platform: 'netease' },
  { id: '19723756', name: '网易云飙升榜', platform: 'netease' },
  { id: '3779629', name: '网易云新歌榜', platform: 'netease' },
  { id: '2884035', name: '网易云原创榜', platform: 'netease' },
];
