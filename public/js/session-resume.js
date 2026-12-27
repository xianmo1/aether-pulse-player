// Zero-cloud Playback Queue & Resume Position Persistence (v2.9.3)
// Keeps curated queues, active track, timestamp, loop mode, and volume across restarts.

export const PLAYBACK_SESSION_KEY = 'aether_playback_session_v1';
export const MAX_SAVED_QUEUE_TRACKS = 120;

const ALLOWED_PLATFORMS = new Set(['netease', 'qq', 'kugou', 'kuwo', 'audius', 'local_lib', 'demo']);

function safeSessionCover(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed.slice(0, 1200);
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed.slice(0, 1200);
  return '';
}

export function sanitizeTrackForSession(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const platform = String(raw.platform || '').trim();
  // Never persist transient dragged blob: URLs (they become invalid after reload)
  if (!ALLOWED_PLATFORMS.has(platform)) return null;
  if (typeof raw.objectUrl === 'string' && raw.objectUrl.startsWith('blob:')) return null;
  const id = String(raw.id || '').trim();
  const title = String(raw.title || '').trim();
  if (!id || !title) return null;
  return {
    uid: String(raw.uid || `${platform}:${id}`).slice(0, 160),
    platform,
    id: id.slice(0, 128),
    title: title.slice(0, 200),
    artist: String(raw.artist || '').slice(0, 180),
    album: String(raw.album || '').slice(0, 180),
    albumId: raw.albumId ? String(raw.albumId).slice(0, 128) : '',
    mediaMid: raw.mediaMid ? String(raw.mediaMid).slice(0, 128) : '',
    emixsongid: raw.emixsongid ? String(raw.emixsongid).slice(0, 128) : '',
    hash: raw.hash ? String(raw.hash).slice(0, 128) : '',
    hash320: raw.hash320 ? String(raw.hash320).slice(0, 128) : '',
    sqHash: raw.sqHash ? String(raw.sqHash).slice(0, 128) : '',
    hiresHash: raw.hiresHash ? String(raw.hiresHash).slice(0, 128) : '',
    cover: safeSessionCover(raw.cover),
    duration: Number.isFinite(Number(raw.duration)) && Number(raw.duration) >= 0 ? Number(raw.duration) : 0,
    vip: Boolean(raw.vip),
    freeSource: Boolean(raw.freeSource),
  };
}

export function serializePlaybackSession({
  queue = [],
  currentIndex = 0,
  currentTime = 0,
  loopMode = 'list',
  volume = 0.82,
  savedAt = Date.now(),
} = {}) {
  const list = Array.isArray(queue) ? queue : [];
  const rawIndex = Math.max(0, Math.min(Math.floor(Number(currentIndex) || 0), Math.max(0, list.length - 1)));

  // Sanitize first so transient blob tracks are excluded, while tracking exact/nearest surviving active index
  const allClean = [];
  let mappedIdx = -1;
  for (let i = 0; i < list.length; i++) {
    const clean = sanitizeTrackForSession(list[i]);
    if (!clean) continue;
    if (mappedIdx < 0 && i >= rawIndex) mappedIdx = allClean.length;
    allClean.push(clean);
  }
  const hasRealTrack = allClean.some((t) => t.platform !== 'demo');
  if (!allClean.length || !hasRealTrack) return null;
  if (mappedIdx < 0) mappedIdx = allClean.length - 1;

  // Center the MAX_SAVED_QUEUE_TRACKS persistence window around the active track when queue exceeds cap
  let safeQueue = allClean;
  let remappedIndex = mappedIdx;
  if (allClean.length > MAX_SAVED_QUEUE_TRACKS) {
    const winStart = Math.max(
      0,
      Math.min(allClean.length - MAX_SAVED_QUEUE_TRACKS, mappedIdx - Math.floor(MAX_SAVED_QUEUE_TRACKS / 2))
    );
    safeQueue = allClean.slice(winStart, winStart + MAX_SAVED_QUEUE_TRACKS);
    remappedIndex = mappedIdx - winStart;
  }

  const safeLoop = ['list', 'single', 'shuffle'].includes(loopMode) ? loopMode : 'list';
  const safeVol = Number.isFinite(Number(volume)) ? Math.max(0, Math.min(1, Number(volume))) : 0.82;
  const safeTime = Number.isFinite(Number(currentTime)) && Number(currentTime) > 0 ? Math.floor(Number(currentTime)) : 0;

  return {
    v: 1,
    savedAt: Number(savedAt) || Date.now(),
    currentIndex: Math.max(0, Math.min(remappedIndex, safeQueue.length - 1)),
    currentTime: safeTime,
    loopMode: safeLoop,
    volume: Math.round(safeVol * 1000) / 1000,
    queue: safeQueue,
  };
}

export function deserializePlaybackSession(raw, demoTracks = []) {
  if (!raw) return null;
  let obj = raw;
  if (typeof raw === 'string') {
    try {
      obj = JSON.parse(raw);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== 'object' || !Array.isArray(obj.queue) || !obj.queue.length) {
    return null;
  }
  const demoById = new Map((demoTracks || []).map((d) => [d.id, d]));
  const sliced = obj.queue.slice(0, MAX_SAVED_QUEUE_TRACKS);
  const rawIdx = Math.max(0, Math.min(Math.floor(Number(obj.currentIndex) || 0), sliced.length - 1));
  const restoredQueue = [];
  let remappedIdx = -1;
  for (let i = 0; i < sliced.length; i++) {
    const clean = sanitizeTrackForSession(sliced[i]);
    if (!clean) continue;
    let resolved = null;
    if (clean.platform === 'demo' && demoById.has(clean.id)) {
      resolved = demoById.get(clean.id);
    } else if (clean.platform !== 'demo') {
      resolved = clean;
    }
    if (!resolved) continue;
    if (remappedIdx < 0 && i >= rawIdx) remappedIdx = restoredQueue.length;
    restoredQueue.push(resolved);
  }
  if (!restoredQueue.length) return null;

  const idx = remappedIdx >= 0 ? Math.min(remappedIdx, restoredQueue.length - 1) : restoredQueue.length - 1;
  const active = restoredQueue[idx];
  const maxSeek = active?.duration > 10 ? Math.max(0, active.duration - 4) : 36000;
  const time = Number.isFinite(Number(obj.currentTime)) && Number(obj.currentTime) > 1
    ? Math.min(maxSeek, Math.floor(Number(obj.currentTime)))
    : 0;
  const loopMode = ['list', 'single', 'shuffle'].includes(obj.loopMode) ? obj.loopMode : 'list';
  const volume = Number.isFinite(Number(obj.volume)) ? Math.max(0.05, Math.min(1, Number(obj.volume))) : 0.82;

  return {
    queue: restoredQueue,
    currentIndex: idx,
    currentTime: time,
    loopMode,
    volume,
    savedAt: Number(obj.savedAt) || 0,
  };
}
