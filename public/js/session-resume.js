// Zero-cloud Playback Queue & Resume Position Persistence (v2.9.3)
// Keeps curated queues, active track, timestamp, loop mode, and volume across restarts.

export const PLAYBACK_SESSION_KEY = 'aether_playback_session_v1';
export const MAX_SAVED_QUEUE_TRACKS = 120;

const ALLOWED_PLATFORMS = new Set(['netease', 'qq', 'kugou', 'kuwo', 'audius', 'local_lib', 'demo']);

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
    cover:
      typeof raw.cover === 'string' && !raw.cover.startsWith('data:') && !raw.cover.toLowerCase().startsWith('blob:')
        ? raw.cover.slice(0, 1200)
        : '',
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
  const safeQueue = [];
  let remappedIndex = 0;
  const list = Array.isArray(queue) ? queue : [];
  for (let i = 0; i < list.length && safeQueue.length < MAX_SAVED_QUEUE_TRACKS; i++) {
    const clean = sanitizeTrackForSession(list[i]);
    if (!clean) continue;
    if (i === currentIndex) remappedIndex = safeQueue.length;
    safeQueue.push(clean);
  }
  const hasRealTrack = safeQueue.some((t) => t.platform !== 'demo');
  if (!safeQueue.length || !hasRealTrack) return null;

  const safeLoop = ['list', 'single', 'shuffle'].includes(loopMode) ? loopMode : 'list';
  const safeVol = Number.isFinite(Number(volume)) ? Math.max(0, Math.min(1, Number(volume))) : 0.82;
  const safeTime = Number.isFinite(Number(currentTime)) && Number(currentTime) > 0 ? Math.floor(Number(currentTime)) : 0;

  return {
    v: 1,
    savedAt: Number(savedAt) || Date.now(),
    currentIndex: Math.max(0, Math.min(remappedIndex, safeQueue.length - 1)),
    currentTime: safeTime,
    loopMode: safeLoop,
    volume: Number(safeVol.toFixed(3)),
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
  const restoredQueue = [];
  for (const item of obj.queue.slice(0, MAX_SAVED_QUEUE_TRACKS)) {
    const clean = sanitizeTrackForSession(item);
    if (!clean) continue;
    if (clean.platform === 'demo' && demoById.has(clean.id)) {
      restoredQueue.push(demoById.get(clean.id));
    } else if (clean.platform !== 'demo') {
      restoredQueue.push(clean);
    }
  }
  if (!restoredQueue.length) return null;

  const idx = Math.max(0, Math.min(Math.floor(Number(obj.currentIndex) || 0), restoredQueue.length - 1));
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
