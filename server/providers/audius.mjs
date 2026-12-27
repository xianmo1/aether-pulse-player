// Audius Open Free Music Library Provider (100% Free, Zero Login, Zero API Key, Global Decentralized Audio!)
// Official public Discovery API: https://api.audius.co/v1

import { parseJsonResponseSafe } from './http-json.mjs';

const AUDIUS_API_BASE = 'https://api.audius.co/v1';
const APP_NAME = 'AetherPulse';
const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export const AUDIUS_CHARTS = [
  { id: 'all', name: 'Audius 全球免费热榜', platform: 'audius' },
  { id: 'Electronic', name: 'Audius 电音律动', platform: 'audius' },
  { id: 'Lo-Fi', name: 'Audius Lo-Fi 专注', platform: 'audius' },
  { id: 'Ambient', name: 'Audius 氛围纯音', platform: 'audius' },
];

async function audiusGet(path, params = {}, timeoutMs = 11000) {
  const qs = new URLSearchParams({ ...params, app_name: APP_NAME });
  const url = `${AUDIUS_API_BASE}${path}?${qs.toString()}`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error('Audius upstream timeout')), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': DEFAULT_UA, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Audius HTTP ${res.status}`);
    return await parseJsonResponseSafe(res, 'Audius');
  } finally {
    clearTimeout(timer);
  }
}

function pickArtwork(art) {
  if (!art || typeof art !== 'object') return '';
  return String(art['480x480'] || art['1000x1000'] || art['150x150'] || '').replace(/^http:/, 'https:');
}

function normalizeAudiusTrack(t) {
  if (!t?.id) return null;
  return {
    uid: `audius:${t.id}`,
    platform: 'audius',
    id: String(t.id),
    albumId: '',
    title: String(t.title || 'Untitled Track').trim(),
    artist: String(t.user?.name || t.user?.handle || 'Independent Artist').trim(),
    album: String(t.genre || 'Audius Free Library').trim(),
    cover: pickArtwork(t.artwork),
    duration: Number(t.duration || 0),
    vip: false,
    freeSource: true,
    fee: 0,
  };
}

function normalizeAudiusPlaylist(pl) {
  if (!pl?.id) return null;
  return {
    uid: `audius:pl:${pl.id}`,
    platform: 'audius',
    id: String(pl.id),
    name: String(pl.playlist_name || 'Audius Free Playlist').trim(),
    cover: pickArtwork(pl.artwork),
    trackCount: Number(pl.track_count || pl.playlist_contents?.length || 0),
    playCount: Number(pl.total_play_count || 0),
    creator: String(pl.user?.name || pl.user?.handle || 'Audius'),
  };
}

export async function searchAudius(keyword, { limit = 15 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return [];
  const data = await audiusGet('/tracks/search', { query: q, limit: String(Math.min(30, limit)) });
  return (data?.data || [])
    .filter((t) => t && !t.is_stream_gated)
    .map(normalizeAudiusTrack)
    .filter(Boolean);
}

export async function getAudiusSongUrl(id) {
  const trackId = String(id || '').trim();
  if (!trackId) return { url: '', br: 0, type: '', level: 'exhigh', isTrial: false };
  return {
    url: `${AUDIUS_API_BASE}/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`,
    br: 320000,
    type: 'mp3',
    level: 'exhigh',
    isTrial: false,
    freeSource: true,
  };
}

export async function getAudiusChartTracks(genre = 'all', { limit = 40 } = {}) {
  const params = { limit: String(Math.min(50, limit)) };
  if (genre && genre !== 'all') params.genre = genre;
  const data = await audiusGet('/tracks/trending', params);
  return (data?.data || [])
    .filter((t) => t && !t.is_stream_gated)
    .map(normalizeAudiusTrack)
    .filter(Boolean);
}

export async function getAudiusFeaturedPlaylists({ limit = 10 } = {}) {
  const data = await audiusGet('/playlists/trending', { limit: String(Math.min(20, limit)) });
  return (data?.data || []).map(normalizeAudiusPlaylist).filter(Boolean);
}

export async function searchAudiusPlaylists(keyword, { limit = 10 } = {}) {
  const q = String(keyword || '').trim();
  if (!q) return getAudiusFeaturedPlaylists({ limit });
  const data = await audiusGet('/playlists/search', { query: q, limit: String(Math.min(20, limit)) });
  return (data?.data || []).map(normalizeAudiusPlaylist).filter(Boolean);
}

export async function getAudiusPlaylistDetail(playlistId, { limit = 80 } = {}) {
  const id = String(playlistId || '').trim();
  if (!id) return { playlist: null, tracks: [] };
  const [metaRes, tracksRes] = await Promise.all([
    audiusGet(`/playlists/${encodeURIComponent(id)}`).catch(() => ({ data: [] })),
    audiusGet(`/playlists/${encodeURIComponent(id)}/tracks`).catch(() => ({ data: [] })),
  ]);
  const plRaw = Array.isArray(metaRes?.data) ? metaRes.data[0] : metaRes?.data;
  const tracks = (tracksRes?.data || [])
    .filter((t) => t && !t.is_stream_gated)
    .slice(0, limit)
    .map(normalizeAudiusTrack)
    .filter(Boolean);
  const playlist = plRaw
    ? normalizeAudiusPlaylist(plRaw)
    : {
        uid: `audius:pl:${id}`,
        platform: 'audius',
        id,
        name: 'Audius 免费精选歌单',
        cover: tracks[0]?.cover || '',
        trackCount: tracks.length,
        creator: 'Audius',
      };
  return { playlist, tracks };
}
