import { parseJsonResponseSafe } from './http-json.mjs';

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

// In-memory QR session cache (token -> { qrsig, ptqrtoken, createdAt }, bounded at 50 entries)
const qrSessions = new Map();
const MAX_QR_SESSIONS = 50;

export function isTrustedQQRedirectUrl(rawUrl) {
  try {
    const parsed = new URL(String(rawUrl || ''));
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    return host === 'qq.com' || host.endsWith('.qq.com') || host === 'gtimg.cn' || host.endsWith('.gtimg.cn');
  } catch {
    return false;
  }
}

function hash33(str) {
  let e = 0;
  for (let i = 0; i < str.length; i++) {
    e += (e << 5) + str.charCodeAt(i);
  }
  return 2147483647 & e;
}

function getGtk(skey = '') {
  let hash = 5381;
  for (let i = 0; i < skey.length; i++) {
    hash += (hash << 5) + skey.charCodeAt(i);
  }
  return hash & 0x7fffffff;
}

function parseCookieMap(cookie = '') {
  const map = new Map();
  for (const part of cookie.split(';')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const eq = trimmed.indexOf('=');
    if (eq > 0) {
      map.set(trimmed.slice(0, eq).trim(), trimmed.slice(eq + 1).trim());
    }
  }
  return map;
}

function extractUin(cookie = '', explicitUin = '') {
  if (explicitUin) return String(explicitUin).replace(/^[a-zA-Z]+0*/, '') || '0';
  const map = parseCookieMap(cookie);
  const raw = map.get('uin') || map.get('o_cookie') || map.get('wxuin') || map.get('p_uin') || '';
  return raw.replace(/^[a-zA-Z]+0*/, '') || '0';
}

function getSetCookies(res) {
  if (typeof res.headers.getSetCookie === 'function') {
    return res.headers.getSetCookie();
  }
  const single = res.headers.get('set-cookie');
  return single ? [single] : [];
}

function buildHeaders(cookie = '', extra = {}) {
  const headers = {
    'User-Agent': DEFAULT_UA,
    Referer: 'https://y.qq.com/',
    Origin: 'https://y.qq.com',
    ...extra,
  };
  if (cookie) headers.Cookie = cookie;
  return headers;
}

async function musicuRequest(payload, cookie = '') {
  const uin = extractUin(cookie);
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
  const res = await fetch('https://u.y.qq.com/cgi-bin/musicu.fcg', {
    method: 'POST',
    headers: buildHeaders(cookie, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12000),
  });
  return parseJsonResponseSafe(res, 'QQ Music');
}

async function externalApiGet(apiBase, route, params = {}, cookie = '') {
  const base = apiBase.replace(/\/+$/, '');
  const u = new URL(`${base}${route}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null) u.searchParams.set(k, String(v));
  }
  const headers = cookie ? { Cookie: cookie } : {};
  const res = await fetch(u.toString(), { headers, signal: AbortSignal.timeout(12000) });
  return parseJsonResponseSafe(res, 'QQ Music API');
}

function getCoverUrl(albumMid) {
  if (!albumMid) return '';
  return `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumMid}.jpg`;
}

function normalizeSearchSong(item) {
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
    cover: getCoverUrl(albumMid),
    duration: Number(item.interval || 0),
    vip: payPlay === 1,
    fee: payPlay,
  };
}

export async function searchQQ(keyword, { limit = 20, page = 1, cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/search', { key: keyword, pageSize: limit, pageNo: page }, cookie);
    const list = json?.data?.list || [];
    return list.map(normalizeSearchSong);
  }
  try {
    const data = await musicuRequest(
      {
        req_0: {
          method: 'DoSearchForQQMusicDesktop',
          module: 'music.search.SearchCgiService',
          param: {
            num_per_page: limit,
            page_num: page,
            query: keyword,
            search_type: 0,
          },
        },
      },
      cookie
    );
    const list = data?.req_0?.data?.body?.song?.list || [];
    if (list.length > 0) return list.map(normalizeSearchSong);
  } catch {
    // Fallback to legacy search endpoint
  }
  const u = new URL('https://c.y.qq.com/soso/fcgi-bin/client_search_cp');
  u.searchParams.set('w', keyword);
  u.searchParams.set('p', String(page));
  u.searchParams.set('n', String(limit));
  u.searchParams.set('format', 'json');
  u.searchParams.set('cr', '1');
  u.searchParams.set('aggr', '1');
  const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(12000) });
  const json = await parseJsonResponseSafe(res, 'QQ Music');
  const list = json?.data?.song?.list || [];
  return list.map(normalizeSearchSong);
}

export async function getQQSongUrl(songmid, { mediaMid = '', quality = 'exhigh', cookie = '', uin = '', apiBase = '' } = {}) {
  const qualityMap = {
    jymaster: 'flac',
    sky: 'flac',
    hires: 'flac',
    lossless: 'flac',
    exhigh: '320',
    higher: '320',
    standard: '128',
  };
  if (apiBase) {
    const type = qualityMap[quality] || '320';
    const json = await externalApiGet(apiBase, '/song/urls', { id: songmid, type }, cookie);
    const url = json?.data?.[songmid] || '';
    return { url, br: type === 'flac' ? 960000 : type === '320' ? 320000 : 128000, type, level: quality, isTrial: false };
  }
  const activeUin = extractUin(cookie, uin);
  const guid = String(Math.floor(1000000000 + Math.random() * 8999999999));
  const targetMedia = mediaMid || songmid;

  // Ordered format ladder according to requested quality
  const allFormats = [
    { level: 'jymaster', prefix: 'AI00', ext: 'flac', br: 1411000 },
    { level: 'hires', prefix: 'RS01', ext: 'flac', br: 1411000 },
    { level: 'lossless', prefix: 'F000', ext: 'flac', br: 960000 },
    { level: 'exhigh', prefix: 'M800', ext: 'mp3', br: 320000 },
    { level: 'standard', prefix: 'M500', ext: 'mp3', br: 128000 },
    { level: 'standard', prefix: 'C400', ext: 'm4a', br: 128000 },
  ];
  const startIdx = Math.max(0, allFormats.findIndex((f) => f.level === quality));
  const formats = allFormats.slice(startIdx);

  // Try explicit requested quality formats first when cookie is provided or high quality requested
  for (const fmt of formats) {
    try {
      const data = await musicuRequest(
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
        return {
          url: `${sip.replace(/^http:/, 'https:')}${info.purl}`,
          br: fmt.br,
          type: fmt.ext,
          level: fmt.level,
          isTrial: false,
        };
      }
    } catch {
      // continue down quality ladder
    }
  }

  // Fallback to default server-selected filename
  try {
    const data = await musicuRequest(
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
          },
        },
      },
      cookie
    );
    const info = data?.req_0?.data?.midurlinfo?.[0];
    const sip = data?.req_0?.data?.sip?.find((s) => s.startsWith('http')) || 'https://ws.stream.qqmusic.qq.com/';
    if (info?.purl) {
      return {
        url: `${sip.replace(/^http:/, 'https:')}${info.purl}`,
        br: 128000,
        type: 'm4a',
        level: 'standard',
        isTrial: false,
      };
    }
  } catch {
    // ignore
  }

  return { url: '', br: 0, type: '', level: quality, isTrial: false };
}

export async function getQQLyric(songmid, { cookie = '', apiBase = '' } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/lyric', { songmid }, cookie);
    return {
      lrc: json?.data?.lyric || '',
      tlyric: json?.data?.trans || '',
      yrc: '',
      qrc: '',
    };
  }
  const u = new URL('https://c.y.qq.com/lyric/fcgi-bin/fcg_query_lyric_new.fcg');
  u.searchParams.set('songmid', songmid);
  u.searchParams.set('format', 'json');
  u.searchParams.set('nobase64', '0');
  u.searchParams.set('g_tk', '5381');
  const res = await fetch(u.toString(), {
    headers: buildHeaders(cookie, { Referer: 'https://y.qq.com/portal/player.html' }),
    signal: AbortSignal.timeout(12000),
  });
  const json = await parseJsonResponseSafe(res, 'QQ Music');
  const decode = (b64) => (b64 ? Buffer.from(b64, 'base64').toString('utf8') : '');
  return {
    lrc: decode(json?.lyric),
    tlyric: decode(json?.trans),
    yrc: '',
    qrc: '',
  };
}

export async function getQQAccount({ cookie = '', uin = '', apiBase = '' } = {}) {
  const activeUin = extractUin(cookie, uin);
  if (!cookie && (!activeUin || activeUin === '0')) return null;

  if (apiBase && activeUin !== '0') {
    const json = await externalApiGet(apiBase, '/user/detail', { id: activeUin }, cookie);
    const creator = json?.data?.creator;
    if (creator) {
      return {
        uid: activeUin,
        nickname: creator.nick || `QQ用户 ${activeUin}`,
        avatar: (creator.headpic || '').replace(/^http:/, 'https:'),
      };
    }
  }

  try {
    const u = new URL('https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg');
    u.searchParams.set('cid', '205360838');
    u.searchParams.set('userid', activeUin);
    u.searchParams.set('reqfrom', '1');
    u.searchParams.set('format', 'json');
    const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(10000) });
    const json = await parseJsonResponseSafe(res, 'QQ Music');
    const creator = json?.data?.creator;
    if (creator?.nick) {
      return {
        uid: activeUin,
        nickname: creator.nick,
        avatar: (creator.headpic || `https://q1.qlogo.cn/g?b=qq&nk=${activeUin}&s=100`).replace(/^http:/, 'https:'),
      };
    }
  } catch {
    // fallback profile from uin
  }

  if (activeUin && activeUin !== '0') {
    return {
      uid: activeUin,
      nickname: `QQ音乐用户 (${activeUin})`,
      avatar: `https://q1.qlogo.cn/g?b=qq&nk=${activeUin}&s=100`,
    };
  }
  return null;
}

export async function getQQUserPlaylists(uin, { cookie = '', apiBase = '' } = {}) {
  const activeUin = extractUin(cookie, uin);
  if (!activeUin || activeUin === '0') return [];

  if (apiBase) {
    const json = await externalApiGet(apiBase, '/user/songlist', { id: activeUin }, cookie);
    const list = json?.data?.list || [];
    return list.map((pl) => ({
      uid: `qq:pl:${pl.tid || pl.dissid}`,
      platform: 'qq',
      id: String(pl.tid || pl.dissid),
      name: pl.diss_name || pl.name,
      cover: (pl.diss_cover || pl.picurl || '').replace(/^http:/, 'https:'),
      trackCount: pl.song_cnt || 0,
      creator: activeUin,
    }));
  }

  const playlists = [];
  try {
    const u = new URL('https://c.y.qq.com/rsc/fcgi-bin/fcg_get_profile_homepage.fcg');
    u.searchParams.set('cid', '205360838');
    u.searchParams.set('userid', activeUin);
    u.searchParams.set('reqfrom', '1');
    u.searchParams.set('format', 'json');
    const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(12000) });
    const json = await parseJsonResponseSafe(res, 'QQ Music');

    const mymusic = json?.data?.mymusic || [];
    for (const item of mymusic) {
      if (item.id) {
        playlists.push({
          uid: `qq:pl:${item.id}`,
          platform: 'qq',
          id: String(item.id),
          name: item.title || '我喜欢',
          cover: (item.laypic || item.picurl || '').replace(/^http:/, 'https:'),
          trackCount: Number(item.num0 || 0),
          creator: json?.data?.creator?.nick || activeUin,
        });
      }
    }

    const mydiss = json?.data?.mydiss?.list || [];
    for (const pl of mydiss) {
      playlists.push({
        uid: `qq:pl:${pl.dissid}`,
        platform: 'qq',
        id: String(pl.dissid),
        name: pl.title,
        cover: (pl.picurl || '').replace(/^http:/, 'https:'),
        trackCount: Number(String(pl.subtitle || '').match(/\d+/)?.[0] || 0),
        creator: json?.data?.creator?.nick || activeUin,
      });
    }
  } catch {
    // ignore and try created disslist
  }

  if (playlists.length === 0) {
    try {
      const u = new URL('https://c.y.qq.com/rsc/fcgi-bin/fcg_user_created_disslist');
      u.searchParams.set('hostuin', activeUin);
      u.searchParams.set('sin', '0');
      u.searchParams.set('size', '40');
      u.searchParams.set('format', 'json');
      const res = await fetch(u.toString(), { headers: buildHeaders(cookie), signal: AbortSignal.timeout(12000) });
      const json = await parseJsonResponseSafe(res, 'QQ Music');
      const list = json?.data?.disslist || [];
      for (const pl of list) {
        if (!pl.tid) continue;
        playlists.push({
          uid: `qq:pl:${pl.tid}`,
          platform: 'qq',
          id: String(pl.tid),
          name: pl.diss_name,
          cover: (pl.diss_cover || '').replace(/^http:/, 'https:'),
          trackCount: pl.song_cnt || 0,
          creator: activeUin,
        });
      }
    } catch {
      // ignore
    }
  }
  return playlists;
}

export async function getQQPlaylistDetail(dissid, { cookie = '', apiBase = '', limit = 80 } = {}) {
  if (apiBase) {
    const json = await externalApiGet(apiBase, '/songlist', { id: dissid }, cookie);
    const list = json?.data?.songlist || [];
    if (list.length) {
      return {
        playlist: {
          uid: `qq:pl:${dissid}`,
          platform: 'qq',
          id: String(dissid),
          name: json?.data?.dissname || `QQ歌单 #${dissid}`,
          cover: (json?.data?.logo || '').replace(/^http:/, 'https:'),
          creator: json?.data?.nickname || '',
          description: json?.data?.desc || '',
          trackCount: json?.data?.songnum || list.length,
        },
        tracks: list.slice(0, limit).map(normalizeSearchSong),
      };
    }
  }

  // Primary: modern musicu.fcg uniform_get_Dissinfo (highly reliable without legacy referer issues)
  try {
    const data = await musicuRequest(
      {
        diss: {
          module: 'music.srfDissInfo.aiDissInfo',
          method: 'uniform_get_Dissinfo',
          param: {
            disstid: Number(dissid),
            song_begin: 0,
            song_num: limit,
            onlysonglist: 0,
            ctx: 1,
          },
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
        tracks: list.slice(0, limit).map(normalizeSearchSong),
      };
    }
  } catch {
    // Fallback to legacy c.y.qq.com
  }

  const u = new URL('https://c.y.qq.com/qzone/fcg-bin/fcg_ucc_getcdinfo_byids_cp.fcg');
  u.searchParams.set('type', '1');
  u.searchParams.set('json', '1');
  u.searchParams.set('utf8', '1');
  u.searchParams.set('onlysong', '0');
  u.searchParams.set('disstid', String(dissid));
  u.searchParams.set('format', 'json');
  const res = await fetch(u.toString(), {
    headers: buildHeaders(cookie, { Referer: `https://y.qq.com/n/ryqq/playlist/${dissid}` }),
    signal: AbortSignal.timeout(12000),
  });
  const json = await parseJsonResponseSafe(res, 'QQ Music');
  const cd = json?.cdlist?.[0] || {};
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
    tracks: list.slice(0, limit).map(normalizeSearchSong),
  };
}

export async function getQQPlaylistTracks(dissid, opts = {}) {
  const { tracks } = await getQQPlaylistDetail(dissid, opts);
  return tracks;
}

export async function searchQQAlbums(keyword, { limit = 12, page = 1, cookie = '' } = {}) {
  const data = await musicuRequest(
    {
      req_0: {
        module: 'music.search.SearchCgiService',
        method: 'DoSearchForQQMusicDesktop',
        param: {
          query: keyword,
          search_type: 2,
          num_per_page: limit,
          page_num: page,
        },
      },
    },
    cookie
  );
  const list = data?.req_0?.data?.body?.album?.list || [];
  return list.map((a) => {
    const mid = a.albumMID || a.albumMid || '';
    const cover = (a.albumPic || getCoverUrl(mid)).replace(/^http:/, 'https:');
    const singers = Array.isArray(a.singer_list)
      ? a.singer_list.map((s) => s.name).filter(Boolean).join(' / ')
      : a.singerName || '未知歌手';
    return {
      uid: `qq:alb:${mid}`,
      platform: 'qq',
      id: mid,
      name: a.albumName || '未知专辑',
      artist: singers,
      cover,
      trackCount: Number(a.song_count || 0),
      publishTime: a.publicTime || '',
      description: '',
    };
  });
}

export async function getQQAlbumDetail(albumMid, { limit = 80, cookie = '' } = {}) {
  const data = await musicuRequest(
    {
      info: {
        module: 'music.musichallAlbum.AlbumInfoServer',
        method: 'GetAlbumDetail',
        param: { albumMid },
      },
      songs: {
        module: 'music.musichallAlbum.AlbumSongList',
        method: 'GetAlbumSongList',
        param: { albumMid, begin: 0, num: limit, order: 2 },
      },
    },
    cookie
  );
  const basic = data?.info?.data?.basicInfo || {};
  const singers = (data?.info?.data?.singer?.singerList || []).map((s) => s.name).filter(Boolean);
  const rawList = data?.songs?.data?.songList || [];
  const cover = getCoverUrl(basic.albumMid || albumMid);
  const tracks = rawList.map((entry) => {
    const t = normalizeSearchSong(entry.songInfo || entry);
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

export async function searchQQPlaylists(keyword, { limit = 12, page = 1, cookie = '' } = {}) {
  const data = await musicuRequest(
    {
      req_0: {
        module: 'music.search.SearchCgiService',
        method: 'DoSearchForQQMusicDesktop',
        param: {
          query: keyword,
          search_type: 3,
          num_per_page: limit,
          page_num: page,
        },
      },
    },
    cookie
  );
  const list = data?.req_0?.data?.body?.songlist?.list || [];
  return list.map((pl) => ({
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

export async function getQQFeaturedPlaylists({ limit = 12, cookie = '' } = {}) {
  const data = await musicuRequest(
    {
      recomPlaylist: {
        module: 'playlist.HotRecommendServer',
        method: 'get_hot_recommend',
        param: { async: 1, cmd: 2 },
      },
    },
    cookie
  );
  const list = data?.recomPlaylist?.data?.v_hot || [];
  return list.slice(0, limit).map((pl) => ({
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

export async function getQQChartTracks(topId = 26, { limit = 50, cookie = '' } = {}) {
  const data = await musicuRequest(
    {
      detail: {
        module: 'musicToplist.ToplistInfoServer',
        method: 'GetDetail',
        param: {
          topId: Number(topId),
          offset: 0,
          num: limit,
        },
      },
    },
    cookie
  );
  const songInfoList = data?.detail?.data?.songInfoList || [];
  return songInfoList.map(normalizeSearchSong);
}

export async function createQQQr() {
  const t = Math.random().toString();
  const url =
    `https://ssl.ptlogin2.qq.com/ptqrshow?appid=716027609&e=2&l=M&s=4&d=72&v=4&t=${t}&daid=383&pt_3rd_aid=100497308`;
  const res = await fetch(url, {
    headers: { 'User-Agent': DEFAULT_UA, Referer: 'https://xui.ptlogin2.qq.com/' },
    signal: AbortSignal.timeout(10000),
  });
  const setCookies = getSetCookies(res);
  let qrsig = '';
  for (const sc of setCookies) {
    const m = sc.match(/qrsig=([^;]+)/);
    if (m) {
      qrsig = m[1];
      break;
    }
  }
  if (!qrsig) throw new Error('无法获取 QQ 登录二维码签名');
  const buf = Buffer.from(await res.arrayBuffer());
  const token = `qqqr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  qrSessions.set(token, { qrsig, ptqrtoken: hash33(qrsig), createdAt: Date.now() });
  // Cleanup stale sessions & enforce upper capacity bound
  const now = Date.now();
  for (const [k, v] of qrSessions.entries()) {
    if (now - v.createdAt > 10 * 60 * 1000) qrSessions.delete(k);
  }
  while (qrSessions.size > MAX_QR_SESSIONS) {
    const oldestKey = qrSessions.keys().next().value;
    if (oldestKey === undefined) break;
    qrSessions.delete(oldestKey);
  }
  return {
    token,
    qrimg: `data:image/png;base64,${buf.toString('base64')}`,
  };
}

export async function checkQQQr(token) {
  const session = qrSessions.get(token);
  if (!session) return { code: 65, message: '二维码已过期，请刷新' };
  if (Date.now() - session.createdAt > 10 * 60 * 1000) {
    qrSessions.delete(token);
    return { code: 65, message: '二维码已过期，请刷新' };
  }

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

  const res = await fetch(u.toString(), {
    headers: {
      'User-Agent': DEFAULT_UA,
      Referer: 'https://xui.ptlogin2.qq.com/',
      Cookie: `qrsig=${session.qrsig}`,
    },
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  // ptuiCB('66','0','','0','二维码未失效。','')
  const matches = [...text.matchAll(/'([^']*)'/g)].map((m) => m[1]);
  const statusCode = Number(matches[0] || -1);
  const redirectUrl = matches[2] || '';
  const msg = matches[4] || '';
  const nickname = matches[5] || '';

  if (statusCode === 0 && redirectUrl) {
    const setCookies = getSetCookies(res);
    const jar = new Map();
    const absorb = (arr) => {
      for (const sc of arr) {
        const first = sc.split(';')[0]?.trim();
        const eq = first?.indexOf('=');
        if (eq > 0) jar.set(first.slice(0, eq), first.slice(eq + 1));
      }
    };
    absorb(setCookies);

    // Follow sigx redirect manually to collect p_skey / uin (strictly restricted to trusted QQ HTTPS origins)
    if (isTrustedQQRedirectUrl(redirectUrl)) {
      try {
        const r2 = await fetch(redirectUrl, {
          redirect: 'manual',
          headers: { 'User-Agent': DEFAULT_UA, Cookie: Array.from(jar.entries()).map(([k, v]) => `${k}=${v}`).join('; ') },
          signal: AbortSignal.timeout(10000),
        });
        absorb(getSetCookies(r2));
      } catch {
        // continue with collected cookies
      }
    }

    const cookieStr = Array.from(jar.entries())
      .map(([k, v]) => `${k}=${v}`)
      .join('; ');
    const uin = extractUin(cookieStr);
    qrSessions.delete(token);
    return {
      code: 0,
      message: 'QQ扫码登录成功',
      cookie: cookieStr,
      uin,
      nickname,
      g_tk: getGtk(jar.get('p_skey') || jar.get('skey') || ''),
    };
  }

  if (statusCode === 65) {
    qrSessions.delete(token);
  }
  return {
    code: statusCode,
    message: msg || (statusCode === 66 ? '等待扫码' : statusCode === 67 ? '已扫码，请在手机确认' : '二维码状态更新'),
  };
}

export const QQ_CHARTS = [
  { id: '26', name: 'QQ音乐热歌榜', platform: 'qq' },
  { id: '4', name: 'QQ音乐流行指数榜', platform: 'qq' },
  { id: '27', name: 'QQ音乐新歌榜', platform: 'qq' },
  { id: '62', name: 'QQ音乐飙升榜', platform: 'qq' },
];
