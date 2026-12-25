// Aether Pulse Browser / Mobile IndexedDB Offline Audio Cache (Android / iOS / HarmonyOS Direct Mode)
// Stores played online tracks as Blobs + lyrics + metadata in IndexedDB with configurable MB cap & LRU eviction.

const DB_NAME = 'aether_offline_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const MIN_AUDIO_BYTES = 4096;
const MAX_SINGLE_TRACK_BYTES = 80 * 1024 * 1024;

let dbPromise = null;
const blobUrlCache = new Map();

function isIdbAvailable() {
  return typeof indexedDB !== 'undefined';
}

function openDb() {
  if (!isIdbAvailable()) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
    } catch (err) {
      reject(err);
    }
  }).catch(() => null);
  return dbPromise;
}

export function makeMobileCacheKey(platform, id) {
  return `${String(platform || '').toLowerCase()}:${String(id || '').trim()}`;
}

async function getAllRecords() {
  const db = await openDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
      req.onerror = () => resolve([]);
    } catch {
      resolve([]);
    }
  });
}

async function getRecord(key) {
  const db = await openDb();
  if (!db || !key) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function putRecord(rec) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(rec);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function deleteRecord(key) {
  const oldUrl = blobUrlCache.get(key);
  if (oldUrl) {
    try { URL.revokeObjectURL(oldUrl); } catch { /* ignore */ }
    blobUrlCache.delete(key);
  }
  const db = await openDb();
  if (!db || !key) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function enforceMobileCacheLimit(maxMb = 512) {
  const limitMb = Math.max(64, Math.min(4096, Math.round(Number(maxMb) || 512)));
  const maxBytes = limitMb * 1024 * 1024;
  const all = await getAllRecords();
  let usedBytes = all.reduce((sum, r) => sum + Number(r.audioSize || r.audioBlob?.size || 0), 0);
  if (usedBytes > maxBytes) {
    all.sort((a, b) => (a.lastPlayedAt || a.cachedAt || 0) - (b.lastPlayedAt || b.cachedAt || 0));
    for (const r of all) {
      if (usedBytes <= maxBytes) break;
      await deleteRecord(r.key);
      usedBytes -= Number(r.audioSize || r.audioBlob?.size || 0);
    }
  }
  return { usedBytes: Math.max(0, usedBytes), maxBytes, maxMb: limitMb };
}

export async function getMobileOfflineCacheSummary({ enabled = true, maxMb = 512 } = {}) {
  if (!isIdbAvailable()) {
    return { ok: true, supported: false, enabled: false, maxMb: 512, maxBytes: 512 * 1024 * 1024, usedBytes: 0, totalTracks: 0, tracks: [] };
  }
  const limitMb = Math.max(64, Math.min(4096, Math.round(Number(maxMb) || 512)));
  const maxBytes = limitMb * 1024 * 1024;
  const all = await getAllRecords();
  all.sort((a, b) => (b.lastPlayedAt || b.cachedAt || 0) - (a.lastPlayedAt || a.cachedAt || 0));
  const usedBytes = all.reduce((sum, r) => sum + Number(r.audioSize || r.audioBlob?.size || 0), 0);
  const tracks = all.map((r) => ({
    uid: r.uid || r.key,
    platform: r.platform,
    id: r.id,
    title: r.title,
    artist: r.artist,
    album: r.album || '',
    albumId: r.albumId || '',
    duration: Number(r.duration || 0),
    cover: r.cover || '',
    cached: true,
    cacheKey: r.key,
    cacheSize: Number(r.audioSize || r.audioBlob?.size || 0),
    qualityLabel: r.qualityLabel || '',
    br: Number(r.br || 0),
    hasLyric: Boolean(r.lyric && (r.lyric.lrc || r.lyric.yrc || r.lyric.qrc || r.lyric.krc)),
    cachedAt: r.cachedAt,
    lastPlayedAt: r.lastPlayedAt,
  }));
  return {
    ok: true,
    supported: true,
    enabled: Boolean(enabled),
    maxMb: limitMb,
    maxBytes,
    usedBytes,
    totalTracks: tracks.length,
    tracks,
  };
}

export async function getMobileCachedAudioUrl(platform, id) {
  const key = makeMobileCacheKey(platform, id);
  const rec = await getRecord(key);
  if (!rec?.audioBlob) return null;
  rec.lastPlayedAt = Date.now();
  putRecord(rec).catch(() => {});
  let url = blobUrlCache.get(key);
  if (!url) {
    url = URL.createObjectURL(rec.audioBlob);
    blobUrlCache.set(key, url);
  }
  return {
    url,
    proxyUrl: url,
    cached: true,
    br: Number(rec.br || 0),
    type: rec.audioMime?.includes('flac') ? 'flac' : 'mp3',
    qualityLabel: rec.qualityLabel || '离线缓存',
    isTrial: false,
  };
}

export async function getMobileCachedLyric(platform, id) {
  const rec = await getRecord(makeMobileCacheKey(platform, id));
  return rec?.lyric || null;
}

export async function saveMobileCachedTrack({ track, audioBlob, lyric = null, qualityLabel = '', br = 0, maxMb = 512 } = {}) {
  if (!isIdbAvailable() || !track?.platform || !track?.id || !audioBlob) return { ok: false };
  if (audioBlob.size < MIN_AUDIO_BYTES || audioBlob.size > MAX_SINGLE_TRACK_BYTES) return { ok: false };
  const key = makeMobileCacheKey(track.platform, track.id);
  const now = Date.now();
  const ok = await putRecord({
    key,
    uid: String(track.uid || key),
    platform: String(track.platform),
    id: String(track.id),
    title: String(track.title || '未知曲目'),
    artist: String(track.artist || '未知歌手'),
    album: String(track.album || ''),
    albumId: String(track.albumId || ''),
    cover: String(track.cover || ''),
    duration: Number(track.duration || 0),
    audioBlob,
    audioMime: audioBlob.type || 'audio/mpeg',
    audioSize: audioBlob.size,
    lyric: lyric || null,
    qualityLabel: String(qualityLabel || ''),
    br: Number(br || 0),
    cachedAt: now,
    lastPlayedAt: now,
  });
  if (ok) {
    await enforceMobileCacheLimit(maxMb);
  }
  return { ok, key };
}

export async function deleteMobileCachedTrack(key, opts) {
  await deleteRecord(key);
  return getMobileOfflineCacheSummary(opts);
}

export async function clearMobileOfflineCache(opts) {
  for (const url of blobUrlCache.values()) {
    try { URL.revokeObjectURL(url); } catch { /* ignore */ }
  }
  blobUrlCache.clear();
  const db = await openDb();
  if (db) {
    await new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).clear();
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }
  return getMobileOfflineCacheSummary(opts);
}
