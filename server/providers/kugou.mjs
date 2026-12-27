import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { parseJsonResponseSafe } from './http-json.mjs';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const KUGOU_WEB_SIGN_KEY = 'NVPh5oo715z5DIWAeQlhMDsWXXf4hgot';
const KRC_XOR_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];

function md5(str) {
  return crypto.createHash('md5').update(String(str)).digest('hex');
}

function defaultMid() {
  return md5('aether-pulse-kugou-desktop-v1');
}

function defaultDfid() {
  return '1sAetherPulse000000000001';
}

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

function extractAuth(cookie = '', userid = '', token = '') {
  const jar = parseCookieMap(cookie);
  const uid = String(userid || jar.get('KugooID') || jar.get('userid') || jar.get('ku_userid') || '').trim();
  const tok = String(token || jar.get('t') || jar.get('token') || jar.get('ku_token') || '').trim();
  const mid = jar.get('kg_mid') || defaultMid();
  const dfid = jar.get('kg_dfid') || defaultDfid();
  return { userid: uid, token: tok, mid, dfid };
}

function signWebParams(params) {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join('');
  return md5(`${KUGOU_WEB_SIGN_KEY}${sorted}${KUGOU_WEB_SIGN_KEY}`).toUpperCase();
}

function buildHeaders(cookie = '', extra = {}) {
  const { mid, dfid } = extractAuth(cookie);
  const baseCookie = cookie
    ? `${cookie}; kg_mid=${mid}; kg_dfid=${dfid}`
    : `kg_mid=${mid}; kg_dfid=${dfid}`;
  return {
    'User-Agent': DEFAULT_UA,
    Referer: 'https://www.kugou.com/',
    Origin: 'https://www.kugou.com',
    Cookie: baseCookie,
    ...extra,
  };
}

async function externalApiGet(apiBase, route, params = {}, cookie = '') {
  const base = apiBase.replace(/\/+$/, '');
  const u = new URL(`${base}${route}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') u.searchParams.set(k, String(v));
  }
  const headers = cookie ? { Cookie: cookie } : {};
  const res = await fetch(u.toString(), { headers, signal: AbortSignal.timeout(12000) });
  return parseJsonResponseSafe(res, 'KuGou API');
}

function fixCoverUrl(raw = '') {
  if (!raw) return '';
  return String(raw)
    .replace(/\{size\}/gi, '400')
    .replace(/^http:/, 'https:');
}

function normalizeSearchItem(item) {
  const hash = String(item.FileHash || item.hash || '').toUpperCase();
  const hash320 = String(item.HQFileHash || item['320hash'] || item.hash_320 || '').toUpperCase();
  const sqHash = String(item.SQFileHash || item.sqhash || item.hash_flac || '').toUpperCase();
  const hiresHash = String(item.ResFileHash || item.hash_high || '').toUpperCase();
  const albumId = String(item.AlbumID || item.album_id || '');
  const emixsongid = String(item.EMixSongID || item.e_mix_song_id || '');

  let title = item.SongName || item.songname || item.FileName || item.filename || '未知曲目';
  let artist = item.SingerName || item.singername || '';
  if (!artist && typeof title === 'string' && title.includes(' - ')) {
    const parts = title.split(' - ');
    artist = parts[0].trim();
    title = parts.slice(1).join(' - ').trim();
  }
  title = String(title).replace(/<\/?em>/gi, '').trim();
  artist = String(artist || '未知歌手').replace(/<\/?em>/gi, '').trim();

  const cover = fixCoverUrl(item.Image || item.album_sizable_cover || item.img || item.trans_param?.union_cover || '');
  const payType = Number(item.PayType ?? item.pay_type ?? item.privilege ?? 0);

  return {
    uid: `kugou:${hash}`,
    platform: 'kugou',
    id: hash,
    hash,
    hash320,
    sqHash,
    hiresHash,
    albumId,
    emixsongid,
    title,
    artist,
    album: String(item.AlbumName || item.album_name || item.remark || '').replace(/<\/?em>/gi, ''),
    cover,
    duration: Number(item.Duration || item.duration || 0),
    vip: payType === 3 || Number(item.Privilege || item.privilege || 0) >= 8,
    fee: payType,
  };
}

const MAX_KRC_INPUT_BYTES = 2 * 1024 * 1024;
const MAX_KRC_INFLATED_BYTES = 2 * 1024 * 1024;

export function decryptKrcBuffer(buf) {
  // KRC starts with 4-byte magic 'krc1' (0x6b 0x72 0x63 0x31)
  if (!buf || typeof buf.length !== 'number' || buf.length < 8 || buf.length > MAX_KRC_INPUT_BYTES) return '';
  if (buf[0] !== 0x6b || buf[1] !== 0x72 || buf[2] !== 0x63 || buf[3] !== 0x31) return '';
  const body = buf.subarray(4);
  const decoded = Buffer.alloc(body.length);
  for (let i = 0; i < body.length; i++) {
    decoded[i] = body[i] ^ KRC_XOR_KEY[i % KRC_XOR_KEY.length];
  }
  try {
    return zlib.inflateSync(decoded, { maxOutputLength: MAX_KRC_INFLATED_BYTES }).toString('utf8');
  } catch {
    return '';
  }
}

export async function searchKugou(keyword, { limit = 20, page = 1, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/search', { keywords: keyword, pagesize: limit, page }, cookie);
    const lists = json?.data?.lists || json?.data?.info || [];
    return lists.map(normalizeSearchItem);
  }

  // Primary: song_search_v2 (rich metadata including HQ/SQ hashes & union_cover)
  try {
    const u = new URL('https://songsearch.kugou.com/song_search_v2');
    u.searchParams.set('keyword', keyword);
    u.searchParams.set('page', String(page));
    u.searchParams.set('pagesize', String(limit));
    u.searchParams.set('platform', 'WebFilter');
    u.searchParams.set('filter', '2');
    u.searchParams.set('iscorrection', '1');
    const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
    const json = await parseJsonResponseSafe(res, 'KuGou');
    const lists = json?.data?.lists || [];
    if (lists.length > 0) return lists.map(normalizeSearchItem);
  } catch {
    // fallback to mobilecdn v3 search
  }

  const u2 = new URL('http://mobilecdn.kugou.com/api/v3/search/song');
  u2.searchParams.set('format', 'json');
  u2.searchParams.set('keyword', keyword);
  u2.searchParams.set('page', String(page));
  u2.searchParams.set('pagesize', String(limit));
  u2.searchParams.set('showtype', '1');
  const res = await fetch(u2.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const list = json?.data?.info || [];
  return list.map(normalizeSearchItem);
}

export async function getKugouSongUrl(
  hash,
  { albumId = '', emixsongid = '', hash320 = '', sqHash = '', hiresHash = '', quality = 'exhigh', cookie = '', userid = '', token = '', apiBase = '' } = {}
) {
  const auth = extractAuth(cookie, userid, token);

  if (apiBase) {
    const qMap = { jymaster: 'flac', hires: 'flac', lossless: 'flac', exhigh: '320', standard: '128' };
    const json = await externalApiGet(
      apiBase,
      '/song/url',
      { hash, quality: qMap[quality] || '320', userid: auth.userid, token: auth.token },
      cookie
    );
    const url = String((Array.isArray(json?.url) ? json.url[0] : json?.url || json?.data?.play_url) || '');
    return {
      url: url ? url.replace(/^http:/, 'https:') : '',
      br: json?.bitRate || (quality === 'lossless' ? 960000 : 320000),
      type: url.includes('.flac') ? 'flac' : 'mp3',
      level: quality,
      isTrial: Boolean(json?.data?.is_free_part),
    };
  }

  // Build hash priority ladder based on requested quality
  const candidates = [];
  if (['jymaster', 'hires'].includes(quality) && hiresHash) candidates.push({ h: hiresHash, level: 'hires', br: 1411000, ext: 'flac' });
  if (['jymaster', 'hires', 'lossless'].includes(quality) && sqHash) candidates.push({ h: sqHash, level: 'lossless', br: 960000, ext: 'flac' });
  if (['jymaster', 'hires', 'lossless', 'exhigh'].includes(quality) && hash320) candidates.push({ h: hash320, level: 'exhigh', br: 320000, ext: 'mp3' });
  candidates.push({ h: hash, level: 'standard', br: 128000, ext: 'mp3' });

  // Deduplicate hashes
  const seen = new Set();
  const uniqueCandidates = candidates.filter((c) => {
    const key = String(c.h || '').toUpperCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // 1. Try signed KuGou Web songinfo API (most reliable modern endpoint)
  for (const cand of uniqueCandidates) {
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
      // Remove empty optional keys before signing
      for (const k of Object.keys(params)) {
        if (!params[k]) delete params[k];
      }
      params.signature = signWebParams(params);

      const u = new URL('https://wwwapi.kugou.com/play/songinfo');
      for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
      const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
      const json = await parseJsonResponseSafe(res, 'KuGou');
      const d = json?.data;
      const playUrl = d?.play_url || d?.play_backup_url || '';
      if (playUrl) {
        return {
          url: playUrl.replace(/^http:/, 'https:'),
          br: d?.bitrate ? Number(d.bitrate) * 1000 : cand.br,
          type: playUrl.includes('.flac') ? 'flac' : cand.ext,
          level: cand.level,
          cover: fixCoverUrl(d?.img || ''),
          lyricInline: d?.lyrics || '',
          isTrial: Boolean(d?.is_free_part),
        };
      }
    } catch {
      // try next candidate
    }
  }

  // 2. Fallback: legacy yy/index.php?r=play/getdata
  try {
    const u = new URL('https://wwwapi.kugou.com/yy/index.php');
    u.searchParams.set('r', 'play/getdata');
    u.searchParams.set('hash', hash);
    if (albumId) u.searchParams.set('album_id', albumId);
    u.searchParams.set('dfid', auth.dfid);
    u.searchParams.set('mid', auth.mid);
    u.searchParams.set('platid', '4');
    const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
    const json = await parseJsonResponseSafe(res, 'KuGou');
    const d = json?.data;
    const playUrl = d?.play_url || d?.play_backup_url || '';
    if (playUrl) {
      return {
        url: playUrl.replace(/^http:/, 'https:'),
        br: d?.bitrate ? Number(d.bitrate) * 1000 : 128000,
        type: playUrl.includes('.flac') ? 'flac' : 'mp3',
        level: 'standard',
        cover: fixCoverUrl(d?.img || ''),
        lyricInline: d?.lyrics || '',
        isTrial: Boolean(d?.is_free_part),
      };
    }
  } catch {
    // ignore
  }

  return { url: '', br: 0, type: '', level: quality, isTrial: false };
}

export async function getKugouLyric(hash, { keyword = '', duration = 0, albumId = '', cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    try {
      const s = await externalApiGet(apiBase, '/search/lyric', { hash, keywords: keyword }, cookie);
      const cand = s?.candidates?.[0];
      if (cand) {
        const dl = await externalApiGet(apiBase, '/lyric', { id: cand.id, accesskey: cand.accesskey, fmt: 'lrc', decode: true }, cookie);
        return { lrc: dl?.decodeContent || '', tlyric: '', yrc: '', qrc: '', krc: '' };
      }
    } catch {
      // fall through to native
    }
  }

  // 1. Search KRC/LRC candidate by song hash
  try {
    const searchUrl = new URL('https://krcs.kugou.com/search');
    searchUrl.searchParams.set('ver', '1');
    searchUrl.searchParams.set('man', 'yes');
    searchUrl.searchParams.set('client', 'mobi');
    searchUrl.searchParams.set('hash', hash);
    if (keyword) searchUrl.searchParams.set('keyword', keyword);
    if (duration) searchUrl.searchParams.set('duration', String(Number(duration) * 1000));

    const res = await fetch(searchUrl.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
    const json = await parseJsonResponseSafe(res, 'KuGou');
    const cand = json?.candidates?.[0];
    if (cand?.id && cand?.accesskey) {
      // Request KRC (word-by-word karaoke!) first, then LRC fallback
      let krcText = '';
      let lrcText = '';
      try {
        const krcUrl = new URL('https://lyrics.kugou.com/download');
        krcUrl.searchParams.set('ver', '1');
        krcUrl.searchParams.set('client', 'pc');
        krcUrl.searchParams.set('id', String(cand.id));
        krcUrl.searchParams.set('accesskey', String(cand.accesskey));
        krcUrl.searchParams.set('fmt', 'krc');
        krcUrl.searchParams.set('charset', 'utf8');
        const kr = await fetch(krcUrl.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
        const kj = await parseJsonResponseSafe(kr, 'KuGou');
        if (kj?.content) {
          krcText = decryptKrcBuffer(Buffer.from(kj.content, 'base64'));
        }
      } catch {
        // fallback to plain LRC
      }

      if (!krcText) {
        const lrcUrl = new URL('https://lyrics.kugou.com/download');
        lrcUrl.searchParams.set('ver', '1');
        lrcUrl.searchParams.set('client', 'pc');
        lrcUrl.searchParams.set('id', String(cand.id));
        lrcUrl.searchParams.set('accesskey', String(cand.accesskey));
        lrcUrl.searchParams.set('fmt', 'lrc');
        lrcUrl.searchParams.set('charset', 'utf8');
        const lr = await fetch(lrcUrl.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
        const lj = await parseJsonResponseSafe(lr, 'KuGou');
        if (lj?.content) {
          lrcText = Buffer.from(lj.content, 'base64').toString('utf8');
        }
      }

      if (krcText || lrcText) {
        return { lrc: lrcText, tlyric: '', yrc: '', qrc: '', krc: krcText };
      }
    }
  } catch {
    // fallback to play/getdata inline lyrics
  }

  const info = await getKugouSongUrl(hash, { albumId, cookie });
  return { lrc: info.lyricInline || '', tlyric: '', yrc: '', qrc: '', krc: '' };
}

export async function getKugouChartTracks(rankId = '8888', { limit = 40, cookie = '' } = {}) {
  const u = new URL('http://mobilecdnbj.kugou.com/api/v3/rank/song');
  u.searchParams.set('rankid', String(rankId));
  u.searchParams.set('page', '1');
  u.searchParams.set('pagesize', String(limit));
  u.searchParams.set('json', 'true');
  const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const list = json?.data?.info || [];
  return list.map(normalizeSearchItem);
}

export async function getKugouPlaylistDetail(specialId, { limit = 80, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/playlist/track/all', { id: specialId, pagesize: limit, page: 1 }, cookie);
    const list = json?.data?.info || json?.data?.songs || [];
    return {
      playlist: {
        uid: `kugou:pl:${specialId}`,
        platform: 'kugou',
        id: String(specialId),
        name: json?.data?.name || `酷狗歌单 #${specialId}`,
        cover: fixCoverUrl(json?.data?.pic || ''),
        creator: json?.data?.nickname || '',
        description: json?.data?.intro || '',
        trackCount: list.length,
      },
      tracks: list.map(normalizeSearchItem),
    };
  }
  const [infoRes, songRes] = await Promise.all([
    fetch(`http://mobilecdnbj.kugou.com/api/v3/special/info?specialid=${encodeURIComponent(specialId)}&json=true`, {
      headers: buildHeaders(cookie),
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => parseJsonResponseSafe(r, 'KuGou'))
      .catch(() => ({})),
    fetch(
      `http://mobilecdnbj.kugou.com/api/v3/special/song?specialid=${encodeURIComponent(specialId)}&page=1&pagesize=${limit}&json=true`,
      { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) }
    ).then((r) => parseJsonResponseSafe(r, 'KuGou')),
  ]);
  const info = infoRes?.data || {};
  const list = songRes?.data?.info || [];
  const tracks = list.map(normalizeSearchItem);
  return {
    playlist: {
      uid: `kugou:pl:${specialId}`,
      platform: 'kugou',
      id: String(specialId),
      name: info.specialname || `酷狗歌单 #${specialId}`,
      cover: fixCoverUrl(info.imgurl || tracks[0]?.cover || ''),
      creator: info.nickname || '酷狗精选',
      description: info.intro || '',
      trackCount: Number(info.songcount || songRes?.data?.total || tracks.length),
    },
    tracks,
  };
}

export async function getKugouPlaylistTracks(specialId, opts = {}) {
  const { tracks } = await getKugouPlaylistDetail(specialId, opts);
  return tracks;
}

export async function searchKugouAlbums(keyword, { limit = 12, page = 1, cookie = '' } = {}) {
  const u = new URL('http://mobilecdn.kugou.com/api/v3/search/album');
  u.searchParams.set('format', 'json');
  u.searchParams.set('keyword', keyword);
  u.searchParams.set('page', String(page));
  u.searchParams.set('pagesize', String(limit));
  const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const list = json?.data?.info || [];
  return list.map((a) => ({
    uid: `kugou:alb:${a.albumid}`,
    platform: 'kugou',
    id: String(a.albumid),
    name: String(a.albumname || '未知专辑').replace(/<\/?em>/gi, ''),
    artist: String(a.singername || '未知歌手').replace(/<\/?em>/gi, ''),
    cover: fixCoverUrl(a.imgurl || ''),
    trackCount: Number(a.songcount || 0),
    publishTime: String(a.publishtime || '').slice(0, 10),
    description: a.intro || '',
  }));
}

export async function getKugouAlbumDetail(albumId, { limit = 80, cookie = '' } = {}) {
  const [infoRes, songRes] = await Promise.all([
    fetch(`http://mobilecdnbj.kugou.com/api/v3/album/info?albumid=${encodeURIComponent(albumId)}&json=true`, {
      headers: buildHeaders(cookie),
      signal: AbortSignal.timeout(10000),
    })
      .then((r) => parseJsonResponseSafe(r, 'KuGou'))
      .catch(() => ({})),
    fetch(
      `http://mobilecdnbj.kugou.com/api/v3/album/song?albumid=${encodeURIComponent(albumId)}&page=1&pagesize=${limit}&json=true`,
      { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) }
    ).then((r) => parseJsonResponseSafe(r, 'KuGou')),
  ]);
  const info = infoRes?.data || {};
  const cover = fixCoverUrl(info.imgurl || '');
  const list = songRes?.data?.info || [];
  const tracks = list.map((item) => {
    const t = normalizeSearchItem(item);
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
      trackCount: Number(info.songcount || songRes?.data?.total || tracks.length),
      publishTime: String(info.publishtime || '').slice(0, 10),
      description: info.intro || '',
    },
    tracks,
  };
}

export async function searchKugouPlaylists(keyword, { limit = 12, page = 1, cookie = '' } = {}) {
  const u = new URL('http://mobilecdn.kugou.com/api/v3/search/special');
  u.searchParams.set('format', 'json');
  u.searchParams.set('keyword', keyword);
  u.searchParams.set('page', String(page));
  u.searchParams.set('pagesize', String(limit));
  const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const list = json?.data?.info || [];
  return list.map((pl) => ({
    uid: `kugou:pl:${pl.specialid}`,
    platform: 'kugou',
    id: String(pl.specialid),
    name: String(pl.specialname || '酷狗歌单').replace(/<\/?em>/gi, ''),
    cover: fixCoverUrl(pl.imgurl || ''),
    trackCount: Number(pl.songcount || 0),
    playCount: Number(pl.playcount || 0),
    creator: pl.nickname || '',
  }));
}

export async function getKugouFeaturedPlaylists({ limit = 12, cookie = '' } = {}) {
  const res = await fetch('http://m.kugou.com/plist/index&json=true', {
    headers: buildHeaders(cookie),
    signal: AbortSignal.timeout(10000),
  });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const list = json?.plist?.list?.info || [];
  return list.slice(0, limit).map((pl) => ({
    uid: `kugou:pl:${pl.specialid}`,
    platform: 'kugou',
    id: String(pl.specialid),
    name: pl.specialname || '酷狗精选歌单',
    cover: fixCoverUrl(pl.imgurl || ''),
    trackCount: Number(pl.songcount || 0),
    playCount: Number(pl.playcount || 0),
    creator: pl.username || '酷狗精选',
  }));
}

export async function getKugouUserPlaylists({ cookie = '', userid = '', token = '', apiBase = '' } = {}) {
  const auth = extractAuth(cookie, userid, token);
  if (!auth.userid && !apiBase) return [];
  if (apiBase) {
    try {
      const json = await externalApiGet(apiBase, '/user/playlist', { userid: auth.userid, token: auth.token }, cookie);
      const list = json?.data?.info || [];
      return list
        .filter((pl) => pl.listid || pl.global_collection_id)
        .map((pl) => ({
          uid: `kugou:pl:${pl.listid || pl.global_collection_id}`,
          platform: 'kugou',
          id: String(pl.listid || pl.global_collection_id),
          name: pl.name || '酷狗歌单',
          cover: fixCoverUrl(pl.pic || ''),
          trackCount: Number(pl.count || 0),
          creator: auth.userid,
        }));
    } catch {
      return [];
    }
  }
  return [];
}

export async function createKugouQr({ apiBase = '' } = {}) {
  if (apiBase) {
    const keyRes = await externalApiGet(apiBase, '/login/qr/key');
    const key = keyRes?.data?.qrcode;
    if (!key) throw new Error('无法从自定义 KuGouMusicApi 获取二维码 Key');
    const cr = await externalApiGet(apiBase, '/login/qr/create', { key, qrimg: true });
    return {
      key,
      qrurl: cr?.data?.url || `https://h5.kugou.com/apps/loginQRCode/html/index.html?qrcode=${key}`,
      qrimg: cr?.data?.base64 || '',
    };
  }
  return {
    error: '酷狗扫码接口受设备风控签名限制：请直接在下方填入 UserID + Token/Cookie，或配置自建 KuGouMusicApi 地址即可开启扫码（搜索/TOP500榜单/KRC逐字歌词无需登录即可直接使用）',
  };
}

export async function checkKugouQr(key, { apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/login/qr/check', { key });
    const d = json?.data || {};
    return {
      status: d.status,
      userid: String(d.userid || ''),
      token: d.token || '',
      nickname: d.nickname || '',
      avatar: fixCoverUrl(d.pic || ''),
    };
  }
  const u = new URL('https://login-user.kugou.com/v2/get_userinfo_qrcode');
  u.searchParams.set('appid', '1014');
  u.searchParams.set('plat', '4');
  u.searchParams.set('qrcode', key);
  u.searchParams.set('srcappid', '2919');
  const res = await fetch(u.toString(), { headers: buildHeaders(), signal: AbortSignal.timeout(10000) });
  const json = await parseJsonResponseSafe(res, 'KuGou');
  const d = json?.data || {};
  return {
    status: Number(d.status ?? -1), // 0 expired, 1 waiting, 2 scanned, 4 confirmed
    userid: String(d.userid || ''),
    token: d.token || '',
    nickname: d.nickname || '',
    avatar: fixCoverUrl(d.pic || ''),
  };
}

export async function getKugouAccount({ cookie = '', userid = '', token = '', apiBase = '' } = {}) {
  const auth = extractAuth(cookie, userid, token);
  if (!auth.userid && !auth.token) return null;
  if (apiBase) {
    try {
      const json = await externalApiGet(apiBase, '/user/detail', { userid: auth.userid, token: auth.token }, cookie);
      const d = json?.data;
      if (d?.nickname) {
        return {
          uid: auth.userid,
          nickname: d.nickname,
          avatar: fixCoverUrl(d.pic || ''),
        };
      }
    } catch {
      // fallback
    }
  }
  return {
    uid: auth.userid || 'KuGou',
    nickname: `酷狗用户 (${auth.userid || '已绑定'})`,
    avatar: '',
  };
}

export const KUGOU_CHARTS = [
  { id: '8888', name: '酷狗 TOP500', platform: 'kugou' },
  { id: '6666', name: '酷狗飙升榜', platform: 'kugou' },
  { id: '31308', name: '酷狗华语新歌榜', platform: 'kugou' },
];
