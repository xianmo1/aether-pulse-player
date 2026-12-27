// Kuwo Free Direct Provider (Open Library full-length FLAC & 320k MP3)
// Supports: Track search, full lossless/HQ stream URL, synced LRC lyrics, charts, albums, playlists.
import { parseJsonResponseSafe } from './http-json.mjs';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const KUWO_CHARTS = [
  { id: '16', name: '免费热歌榜', platform: 'kuwo' },
  { id: '93', name: '免费飙升榜', platform: 'kuwo' },
  { id: '17', name: '免费新歌榜', platform: 'kuwo' },
  { id: '158', name: '短视频热歌榜', platform: 'kuwo' },
];

async function fetchWithTimeout(url, options = {}, timeoutMs = 11000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Kuwo upstream timeout')), timeoutMs);
  try {
    const res = await fetch(url, {
      ...options,
      headers: {
        'User-Agent': DEFAULT_UA,
        Referer: 'https://www.kuwo.cn/',
        ...(options.headers || {}),
      },
      signal: controller.signal,
    });
    clearTimeout(timer);
    return res;
  } catch (err) {
    clearTimeout(timer);
    throw err;
  }
}

function decodeHtmlEntities(str = '') {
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

export function decodeArtist(str = '') {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\\u0026/gi, ' / ')
    .replace(/&amp;/gi, ' / ')
    .replace(/&/g, ' / ')
    .replace(/\s*\/\s*/g, ' / ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Safely parses Kuwo's occasional single-quoted JSON responses (e.g. album/playlist search)
// without breaking on embedded apostrophes like "It's My Life".
function parseKuwoLooseJson(rawText = '') {
  const text = String(rawText || '').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    // Convert single-quoted JS-style object literals into valid JSON
    let out = '';
    let inSingle = false;
    let inDouble = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      const prev = i > 0 ? text[i - 1] : '';
      if (inSingle) {
        if (ch === "'" && prev !== '\\') {
          // Check if next non-space token looks like a JSON delimiter (: , } ])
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
      } else {
        if (ch === "'") {
          inSingle = true;
          out += '"';
        } else {
          if (ch === '"') inDouble = true;
          out += ch;
        }
      }
    }
    try {
      return JSON.parse(out);
    } catch {
      return {};
    }
  }
}

function normalizeKuwoImageHost(urlStr = '') {
  return String(urlStr || '')
    .trim()
    .replace(/^http:/, 'https:')
    .replace(/^https:\/\/img\d*\.(?:kwcdn|sycdn)\.kuwo\.cn\//i, 'https://img4.kuwo.cn/')
    .replace(/\/star\/albumcover\/(?:120|240|300)\//, '/star/albumcover/500/');
}

function buildKuwoCover(raw = '', artistFallback = '') {
  const s = String(raw || '').trim();
  if (s) {
    if (s.startsWith('http://') || s.startsWith('https://')) {
      return normalizeKuwoImageHost(s);
    }
    const clean = s.replace(/^\/+/, '');
    if (clean.startsWith('120/') || clean.startsWith('240/') || clean.startsWith('300/')) {
      return `https://img4.kuwo.cn/star/albumcover/500/${clean.slice(4)}`;
    }
    if (clean.includes('/')) {
      return `https://img4.kuwo.cn/star/albumcover/500/${clean}`;
    }
  }
  const af = String(artistFallback || '').trim();
  if (af) {
    if (af.startsWith('http://') || af.startsWith('https://')) return normalizeKuwoImageHost(af);
    return `https://img4.kuwo.cn/star/starheads/500/${af.replace(/^(?:120|240|300)\//, '')}`;
  }
  return '';
}

function normalizeKuwoSearchTrack(song) {
  const rawRid = String(song.MUSICRID || song.DC_TARGETID || song.rid || song.id || '');
  const id = rawRid.replace(/^MUSIC_/i, '');
  if (!id) return null;
  const cover = buildKuwoCover(
    song.web_albumpic_short || song.hts_MVPIC || song.pic || song.albumpic,
    song.web_artistpic_short
  );
  return {
    uid: `kuwo:${id}`,
    platform: 'kuwo',
    id,
    albumId: String(song.ALBUMID || song.albumid || ''),
    title: decodeHtmlEntities(song.SONGNAME || song.NAME || song.name || '未知曲目'),
    artist: decodeArtist(song.ARTIST || song.artist || '未知歌手'),
    album: decodeHtmlEntities(song.ALBUM || song.album || ''),
    cover,
    duration: Number(song.DURATION || song.duration || 0),
    vip: false,
    freeSource: true,
    fee: 0,
  };
}

export async function searchKuwo(keyword, { limit = 15 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return [];
  const url =
    `http://search.kuwo.cn/r.s?client=kt&all=${encodeURIComponent(q)}&pn=0&rn=${Math.min(40, limit)}` +
    '&uid=794762570&ver=kwplayer_ar_9.2.2.1&vipver=1&show_copyright_off=1&newver=1&ft=music' +
    '&cluster=0&strategy=2012&encoding=utf8&rformat=json&vermerge=1&mobi=1&issubtitle=1';
  const res = await fetchWithTimeout(url);
  const text = await res.text();
  const data = parseKuwoLooseJson(text);
  const list = data?.abslist || [];
  return list.map(normalizeKuwoSearchTrack).filter(Boolean);
}

const KUWO_QUALITY_LADDER = {
  jymaster: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
  sky: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
  hires: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
  lossless: ['2000kflac', '320kmp3', '192kmp3', '128kmp3'],
  exhigh: ['320kmp3', '2000kflac', '192kmp3', '128kmp3'],
  higher: ['192kmp3', '320kmp3', '128kmp3'],
  standard: ['128kmp3', '320kmp3'],
};

function kuwoBrToLevel(br = 0, format = '') {
  const f = String(format || '').toLowerCase();
  if (f === 'flac' || br >= 900) return 'lossless';
  if (br >= 300) return 'exhigh';
  if (br >= 180) return 'higher';
  return 'standard';
}

export async function getKuwoCoverByRid(rid) {
  const cleanId = String(rid || '').replace(/^MUSIC_/i, '').trim();
  if (!cleanId) return '';
  try {
    const res = await fetchWithTimeout(
      `http://artistpicserver.kuwo.cn/pic.web?corp=kuwo&type=rid_pic&pictype=500&size=500&rid=${encodeURIComponent(cleanId)}`,
      {},
      3000
    );
    const txt = (await res.text()).trim();
    if (txt.startsWith('http://') || txt.startsWith('https://')) {
      return normalizeKuwoImageHost(txt);
    }
  } catch {
    // ignore
  }
  return '';
}

export async function getKuwoSongUrl(id, { quality = 'exhigh', needCover = false } = {}) {
  const rid = String(id || '').replace(/^MUSIC_/i, '').trim();
  if (!rid) return { url: '', br: 0, type: '', level: quality, isTrial: false };

  const coverPromise = needCover ? getKuwoCoverByRid(rid) : Promise.resolve('');
  const ladder = KUWO_QUALITY_LADDER[quality] || KUWO_QUALITY_LADDER.exhigh;
  for (const br of ladder) {
    try {
      const endpoint =
        `https://nmobi.kuwo.cn/mobi.s?f=web&user=0&source=kwplayer_ar_5.1.0.0_B_jiakong_vh.apk` +
        `&type=convert_url_with_sign&rid=${encodeURIComponent(rid)}&br=${encodeURIComponent(br)}`;
      const res = await fetchWithTimeout(endpoint, {}, 9000);
      const data = await parseJsonResponseSafe(res, 'Kuwo');
      const d = data?.data;
      // Reject tiny 11s audio-notice stubs (bitrate=1 or duration<=15)
      if (d?.url && Number(d.bitrate || 0) >= 64 && Number(d.duration || 0) > 15) {
        const safeUrl = String(d.url).replace(/^http:/, 'https:');
        const kbps = Number(d.bitrate || 128);
        const fmt = String(d.format || 'mp3').toLowerCase();
        return {
          url: safeUrl,
          br: kbps * 1000,
          type: fmt,
          level: kuwoBrToLevel(kbps, fmt),
          isTrial: false,
          freeSource: true,
          cover: await coverPromise,
        };
      }
    } catch {
      // try next bitrate
    }
  }

  // Fallback legacy antiserver endpoint
  try {
    const antiUrl = `http://antiserver.kuwo.cn/anti.s?type=convert_url&rid=MUSIC_${encodeURIComponent(rid)}&format=mp3&response=url`;
    const res = await fetchWithTimeout(antiUrl, {}, 8000);
    const playUrl = (await res.text()).trim();
    if (playUrl.startsWith('http://') || playUrl.startsWith('https://')) {
      return {
        url: playUrl.replace(/^http:/, 'https:'),
        br: 128000,
        type: 'mp3',
        level: 'standard',
        isTrial: false,
        freeSource: true,
        cover: await coverPromise,
      };
    }
  } catch {
    // ignore
  }

  return { url: '', br: 0, type: '', level: quality, isTrial: false, cover: await coverPromise };
}

export function formatLrcTimestamp(secStr) {
  const raw = Number(secStr);
  const safeSec = Number.isFinite(raw) && raw > 0 ? raw : 0;
  // Convert to integer centiseconds so 59.996 rolls over cleanly to [01:00.00] instead of invalid [00:60.00]
  const totalCs = Math.round(safeSec * 100);
  const m = Math.floor(totalCs / 6000);
  const remCs = totalCs % 6000;
  const s = String(Math.floor(remCs / 100)).padStart(2, '0');
  const cs = String(remCs % 100).padStart(2, '0');
  return `[${String(m).padStart(2, '0')}:${s}.${cs}]`;
}

export async function getKuwoLyric(id) {
  const rid = String(id || '').replace(/^MUSIC_/i, '').trim();
  if (!rid) return { lrc: '', tlyric: '', yrc: '' };

  const endpoints = [
    `https://kuwo.cn/openapi/v1/www/lyric/getlyric?musicId=${encodeURIComponent(rid)}`,
    `http://m.kuwo.cn/newh5/singles/songinfoandlrc?musicId=${encodeURIComponent(rid)}`,
  ];

  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, { headers: { Referer: 'https://m.kuwo.cn/' } }, 8000);
      const data = await parseJsonResponseSafe(res, 'Kuwo');
      const list = data?.data?.lrclist;
      if (Array.isArray(list) && list.length > 0) {
        const lrc = list
          .map((row) => `${formatLrcTimestamp(row.time)}${String(row.lineLyric || '').trim()}`)
          .join('\n');
        return { lrc, tlyric: '', yrc: '' };
      }
    } catch {
      // try next
    }
  }
  return { lrc: '', tlyric: '', yrc: '' };
}

export async function getKuwoChartTracks(bangId = '16', { limit = 40 } = {}) {
  const url = `http://kbangserver.kuwo.cn/ksong.s?from=pc&fmt=json&pn=0&rn=${Math.min(60, limit)}&type=bang&data=content&id=${encodeURIComponent(bangId)}`;
  const res = await fetchWithTimeout(url);
  const data = await parseJsonResponseSafe(res, 'Kuwo');
  const list = data?.musiclist || [];
  const tracks = list
    .map((s) => {
      const id = String(s.id || s.musicrid || '').replace(/^MUSIC_/i, '');
      if (!id) return null;
      return {
        uid: `kuwo:${id}`,
        platform: 'kuwo',
        id,
        albumId: String(s.albumid || ''),
        title: decodeHtmlEntities(s.name || '未知曲目'),
        artist: decodeArtist(s.artist || '未知歌手'),
        album: decodeHtmlEntities(s.album || ''),
        cover: buildKuwoCover(s.pic || s.albumpic || ''),
        duration: Number(s.duration || 0),
        vip: false,
        freeSource: true,
        fee: 0,
      };
    })
    .filter(Boolean);

  // Hydrate covers for top 16 chart entries in parallel so the chart list looks rich immediately
  const missing = tracks.filter((t) => !t.cover).slice(0, 16);
  if (missing.length) {
    await Promise.all(
      missing.map(async (t) => {
        const cov = await getKuwoCoverByRid(t.id);
        if (cov) t.cover = cov;
      })
    );
  }
  return tracks;
}

export async function searchKuwoAlbums(keyword, { limit = 10 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return [];
  const url = `http://search.kuwo.cn/r.s?all=${encodeURIComponent(q)}&ft=album&itemset=web_2013&client=kt&pn=0&rn=${Math.min(24, limit)}&rformat=json&encoding=utf8`;
  const res = await fetchWithTimeout(url);
  const data = parseKuwoLooseJson(await res.text());
  const list = data?.albumlist || [];
  return list
    .map((alb) => {
      const id = String(alb.albumid || alb.DC_TARGETID || '');
      if (!id) return null;
      return {
        uid: `kuwo:alb:${id}`,
        platform: 'kuwo',
        id,
        name: decodeHtmlEntities(alb.name || '未知专辑'),
        artist: decodeArtist(alb.artist || alb.aartist || '未知歌手'),
        cover: buildKuwoCover(alb.pic || ''),
        trackCount: Number(alb.songnum || alb.musiccnt || 0),
        publishTime: String(alb.pub || ''),
        description: decodeHtmlEntities(alb.info || ''),
      };
    })
    .filter(Boolean);
}

export async function getKuwoAlbumDetail(albumId, { limit = 80 } = {}) {
  const id = String(albumId || '').trim();
  if (!id) return { album: null, tracks: [] };
  const url = `http://search.kuwo.cn/r.s?stype=albuminfo&albumid=${encodeURIComponent(id)}&show_copyright_off=1&alflac=1&pcmp4=1&encoding=utf8&plat=pc&vipver=MUSIC_9.1.1.2_BCS2`;
  const res = await fetchWithTimeout(url);
  const data = parseKuwoLooseJson(await res.text());
  const albumCover = buildKuwoCover(data?.img || data?.pic || '');
  const album = {
    uid: `kuwo:alb:${id}`,
    platform: 'kuwo',
    id,
    name: decodeHtmlEntities(data?.name || '免费专辑'),
    artist: decodeArtist(data?.artist || ''),
    cover: albumCover,
    trackCount: Number(data?.songnum || data?.musiclist?.length || 0),
    publishTime: String(data?.pub || ''),
    description: decodeHtmlEntities(data?.info || ''),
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
        albumId: id,
        title: decodeHtmlEntities(s.name || '未知曲目'),
        artist: decodeArtist(s.artist || album.artist || '未知歌手'),
        album: album.name,
        cover: buildKuwoCover(s.pic || '') || albumCover,
        duration: Number(s.duration || 0),
        vip: false,
        freeSource: true,
        fee: 0,
      };
    })
    .filter(Boolean);
  return { album, tracks };
}

export async function getKuwoFeaturedPlaylists({ limit = 10 } = {}) {
  const url = `http://wapi.kuwo.cn/api/pc/classify/playlist/getRcmPlayList?loginUid=0&loginSid=0&appUid=76039576&pn=1&rn=${Math.min(24, limit)}&order=hot`;
  const res = await fetchWithTimeout(url);
  const data = await parseJsonResponseSafe(res, 'Kuwo');
  const list = data?.data?.data || [];
  return list
    .map((pl) => ({
      uid: `kuwo:pl:${pl.id}`,
      platform: 'kuwo',
      id: String(pl.id),
      name: decodeHtmlEntities(pl.name || '免费精选歌单'),
      cover: String(pl.img || '').replace(/^http:/, 'https:'),
      trackCount: Number(pl.total || 0),
      playCount: Number(pl.listencnt || 0),
      creator: decodeHtmlEntities(pl.uname || '开放曲库'),
    }))
    .filter((p) => p.id);
}

export async function searchKuwoPlaylists(keyword, { limit = 10 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return getKuwoFeaturedPlaylists({ limit });
  const url = `http://search.kuwo.cn/r.s?all=${encodeURIComponent(q)}&ft=playlist&itemset=web_2013&client=kt&pn=0&rn=${Math.min(24, limit)}&rformat=json&encoding=utf8`;
  const res = await fetchWithTimeout(url);
  const data = parseKuwoLooseJson(await res.text());
  const list = data?.abslist || [];
  return list
    .map((pl) => {
      const id = String(pl.playlistid || pl.DC_TARGETID || '');
      if (!id) return null;
      return {
        uid: `kuwo:pl:${id}`,
        platform: 'kuwo',
        id,
        name: decodeHtmlEntities(pl.name || '免费歌单'),
        cover: String(pl.pic || '').replace(/^http:/, 'https:'),
        trackCount: Number(pl.songnum || 0),
        playCount: Number(pl.playcnt || 0),
        creator: decodeHtmlEntities(pl.nickname || '开放曲库'),
      };
    })
    .filter(Boolean);
}

export async function getKuwoPlaylistDetail(playlistId, { limit = 80 } = {}) {
  const id = String(playlistId || '').trim();
  if (!id) return { playlist: null, tracks: [] };
  const url = `http://nplserver.kuwo.cn/pl.svc?op=getlistinfo&pid=${encodeURIComponent(id)}&pn=0&rn=${Math.min(100, limit)}&encode=utf8&keyset=pl2012&identity=kuwo&pcmp4=1&vipver=MUSIC_9.0.5.0_W1&newver=1`;
  const res = await fetchWithTimeout(url);
  const data = await parseJsonResponseSafe(res, 'Kuwo');
  const cover = String(data?.pic || data?.pic200 || '').replace(/^http:/, 'https:');
  const playlist = {
    uid: `kuwo:pl:${id}`,
    platform: 'kuwo',
    id,
    name: decodeHtmlEntities(data?.title || '免费精选歌单'),
    cover,
    trackCount: Number(data?.total || data?.musiclist?.length || 0),
    creator: decodeHtmlEntities(data?.uname || '开放曲库'),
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
        title: decodeHtmlEntities(s.name || '未知曲目'),
        artist: decodeArtist(s.artist || '未知歌手'),
        album: decodeHtmlEntities(s.album || ''),
        cover: buildKuwoCover(s.pic || '') || cover,
        duration: Number(s.duration || 0),
        vip: false,
        freeSource: true,
        fee: 0,
      };
    })
    .filter(Boolean);
  return { playlist, tracks };
}
