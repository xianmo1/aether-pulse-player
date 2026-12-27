// Aether Pulse Standard Playlist I/O (M3U / M3U8 & Portable JSON)
// Pure zero-dependency converter usable in both browser UI and Node.js tests.

export const PLAYLIST_JSON_SCHEMA = 'aether-pulse-playlist-v1';

const ALLOWED_IMPORT_PLATFORMS = new Set([
  'netease',
  'qq',
  'kugou',
  'kuwo',
  'audius',
  'local_lib',
  'local',
  'demo',
]);
const MAX_IMPORT_TRACKS = 2000;

function safeExportCover(cover = '') {
  const s = String(cover || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s) || /^data:image\/(?:png|jpe?g|webp|gif|svg\+xml);/i.test(s) || (s.startsWith('/') && !s.startsWith('//'))) {
    return s.slice(0, 600);
  }
  return '';
}

function splitArtistTitle(rawLabel = '') {
  const label = String(rawLabel || '').trim();
  // Prefer spaced hyphen separator first so hyphenated artists like "Jay-Z - Empire State" stay intact
  const spaced = label.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (spaced) return { artist: spaced[1].trim(), title: spaced[2].trim() };
  const tight = label.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (tight) return { artist: tight[1].trim(), title: tight[2].trim() };
  return { artist: '未知歌手', title: label || '未知曲目' };
}

function pickHiResMeta(t = {}) {
  const out = {};
  const keys = ['songId', 'mediaMid', 'albumId', 'emixsongid', 'hash', 'hash320', 'sqHash', 'hiresHash'];
  for (const k of keys) {
    if (t[k]) out[k] = String(t[k]).slice(0, 128);
  }
  return out;
}

function normalizeImportedTrack(t, idx = 0) {
  if (!t || typeof t !== 'object' || !t.title) return null;
  const rawPf = String(t.platform || 'kuwo').replace(/[^a-z0-9_]/gi, '').toLowerCase();
  const platform = ALLOWED_IMPORT_PLATFORMS.has(rawPf) ? rawPf : 'kuwo';
  const id = String(t.id || `imp_${idx + 1}_${String(t.title).slice(0, 20)}`).slice(0, 128);
  return {
    uid: String(t.uid || `${platform}:${id}`).slice(0, 160),
    platform,
    id,
    ...pickHiResMeta(t),
    title: String(t.title).slice(0, 200),
    artist: String(t.artist || '未知歌手').slice(0, 200),
    album: String(t.album || '').slice(0, 200),
    cover: safeExportCover(t.cover),
    duration: Number.isFinite(Number(t.duration)) ? Math.max(0, Number(t.duration)) : 0,
  };
}

export function exportPlaylistToM3u(playlist) {
  const name = String(playlist?.name || 'Aether Pulse Playlist').replace(/[\r\n]+/g, ' ').trim();
  const tracks = Array.isArray(playlist?.tracks) ? playlist.tracks : [];
  const lines = ['#EXTM3U', `#PLAYLIST:${name}`];
  for (const t of tracks) {
    if (!t || !t.title) continue;
    const dur = Math.max(-1, Math.round(Number(t.duration || 0))) || -1;
    const artist = String(t.artist || '未知歌手').replace(/[\r\n]+/g, ' ').trim();
    const title = String(t.title || '未知曲目').replace(/[\r\n]+/g, ' ').trim();
    const platform = String(t.platform || 'kuwo').replace(/[^a-z0-9_]/gi, '');
    const id = String(t.id || '').replace(/[\r\n]+/g, '').trim();
    const album = String(t.album || '').replace(/[\r\n]+/g, ' ').trim();
    lines.push(`#EXTINF:${dur},${artist} - ${title}`);
    lines.push(
      `#EXTAETHER:${JSON.stringify({
        platform,
        id,
        album,
        cover: safeExportCover(t.cover),
        ...pickHiResMeta(t),
      })}`
    );
    lines.push(`aether://${platform}/${encodeURIComponent(id || title)}`);
  }
  return lines.join('\n') + '\n';
}

export function parseM3uPlaylist(text = '', fallbackName = '导入的 M3U 歌单') {
  const rawLines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  let name = String(fallbackName || '导入的 M3U 歌单').trim();
  const tracks = [];
  let pendingInfo = null;
  let pendingMeta = null;

  for (const raw of rawLines) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith('#PLAYLIST:')) {
      const plName = line.slice('#PLAYLIST:'.length).trim();
      if (plName) name = plName.slice(0, 60);
      continue;
    }
    if (line.startsWith('#EXTINF:')) {
      const rest = line.slice('#EXTINF:'.length);
      const comma = rest.indexOf(',');
      const dur = comma >= 0 ? Math.max(0, parseInt(rest.slice(0, comma), 10) || 0) : 0;
      const label = (comma >= 0 ? rest.slice(comma + 1) : rest).trim();
      const { artist, title } = splitArtistTitle(label);
      pendingInfo = { duration: dur, artist, title };
      continue;
    }
    if (line.startsWith('#EXTAETHER:')) {
      try {
        pendingMeta = JSON.parse(line.slice('#EXTAETHER:'.length));
      } catch {
        pendingMeta = null;
      }
      continue;
    }
    if (line.startsWith('#')) continue;

    // Track URI or local file path line
    let platform = pendingMeta?.platform || '';
    let id = pendingMeta?.id || '';
    const uriMatch = line.match(/^aether:\/\/([a-z0-9_]+)\/(.+)$/i);
    if (uriMatch) {
      platform = platform || uriMatch[1].toLowerCase();
      try {
        id = id || decodeURIComponent(uriMatch[2]);
      } catch {
        id = id || uriMatch[2];
      }
    }

    let title = pendingInfo?.title || '';
    let artist = pendingInfo?.artist || '';
    if (!title) {
      const base = line.split(/[\\/]/).pop().replace(/\.[^.]+$/, '').trim();
      const split = splitArtistTitle(base);
      artist = split.artist;
      title = split.title;
    }

    const cleanPf = ALLOWED_IMPORT_PLATFORMS.has(platform) ? platform : 'kuwo';
    const cleanId = String(id || `m3u_${tracks.length + 1}_${title.slice(0, 20)}`).slice(0, 128);
    if (tracks.length < MAX_IMPORT_TRACKS) {
      tracks.push({
        uid: `${cleanPf}:${cleanId}`,
        platform: cleanPf,
        id: cleanId,
        ...pickHiResMeta(pendingMeta || {}),
        title: String(title).slice(0, 200),
        artist: String(artist || '未知歌手').slice(0, 200),
        album: String(pendingMeta?.album || '').slice(0, 200),
        cover: safeExportCover(pendingMeta?.cover),
        duration: Number(pendingInfo?.duration || 0),
      });
    }

    pendingInfo = null;
    pendingMeta = null;
  }

  return { name, tracks };
}

export function exportPlaylistToJson(playlist) {
  const tracks = (Array.isArray(playlist?.tracks) ? playlist.tracks : [])
    .filter((t) => t && t.title)
    .map((t) => ({
      uid: t.uid || `${t.platform || 'kuwo'}:${t.id || t.title}`,
      platform: String(t.platform || 'kuwo'),
      id: String(t.id || ''),
      ...pickHiResMeta(t),
      title: String(t.title),
      artist: String(t.artist || '未知歌手'),
      album: String(t.album || ''),
      albumId: String(t.albumId || ''),
      cover: safeExportCover(t.cover),
      duration: Number(t.duration || 0),
    }));
  return {
    schema: PLAYLIST_JSON_SCHEMA,
    exportedAt: new Date().toISOString(),
    credentialsIncluded: false,
    name: String(playlist?.name || '自定义歌单').slice(0, 60),
    description: String(playlist?.description || '').slice(0, 200),
    tracks,
  };
}

export function parsePortablePlaylistJson(raw, fallbackName = '导入的 JSON 歌单') {
  const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
  if (!data || typeof data !== 'object') throw new Error('JSON 歌单格式无效');

  if (Array.isArray(data)) {
    return {
      name: fallbackName,
      tracks: data.slice(0, MAX_IMPORT_TRACKS).map((t, i) => normalizeImportedTrack(t, i)).filter(Boolean),
    };
  }
  if (Array.isArray(data.tracks)) {
    return {
      name: String(data.name || fallbackName).trim().slice(0, 60),
      description: String(data.description || '').trim().slice(0, 200),
      tracks: data.tracks.slice(0, MAX_IMPORT_TRACKS).map((t, i) => normalizeImportedTrack(t, i)).filter(Boolean),
    };
  }
  // Also accept full Aether backup files by picking first customPlaylist cleanly
  if (Array.isArray(data.customPlaylists) && data.customPlaylists[0]?.tracks) {
    const first = data.customPlaylists[0];
    return {
      name: String(first.name || fallbackName).trim().slice(0, 60),
      tracks: first.tracks.slice(0, MAX_IMPORT_TRACKS).map((t, i) => normalizeImportedTrack(t, i)).filter(Boolean),
    };
  }
  throw new Error('未在 JSON 中找到有效的 tracks 曲目数组');
}
