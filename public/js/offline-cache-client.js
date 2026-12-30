// Aether Pulse Browser / Mobile IndexedDB Offline Audio Cache (Android / iOS / HarmonyOS Direct Mode)
// Stores played online tracks as Blobs + lyrics + metadata in IndexedDB with configurable MB cap & LRU eviction.

const DB_NAME = 'aether_offline_cache_v1';
const DB_VERSION = 1;
const STORE_NAME = 'tracks';
const MIN_AUDIO_BYTES = 4096;
const MAX_SINGLE_TRACK_BYTES = 80 * 1024 * 1024;
const MAX_ACTIVE_BLOB_URLS = 12;

let dbPromise = null;

// Bounded LRU cache for Blob Object URLs so long mobile listening sessions never leak Blob memory.
export function createBlobUrlLru({
  maxEntries = MAX_ACTIVE_BLOB_URLS,
  createObjectURL = (blob) => URL.createObjectURL(blob),
  revokeObjectURL = (url) => URL.revokeObjectURL(url),
} = {}) {
  const cap = Math.max(1, Math.round(Number(maxEntries) || MAX_ACTIVE_BLOB_URLS));
  const cache = new Map();

  function safeRevoke(url) {
    if (!url) return;
    try {
      revokeObjectURL(url);
    } catch {
      // ignore
    }
  }

  return {
    getOrCreate(key, blob) {
      if (!key) return '';
      if (cache.has(key)) {
        const existing = cache.get(key);
        cache.delete(key);
        cache.set(key, existing);
        return existing;
      }
      if (!blob) return '';
      const url = createObjectURL(blob);
      cache.set(key, url);
      while (cache.size > cap) {
        const oldestKey = cache.keys().next().value;
        if (oldestKey === undefined || oldestKey === key) break;
        const oldestUrl = cache.get(oldestKey);
        cache.delete(oldestKey);
        safeRevoke(oldestUrl);
      }
      return url;
    },
    delete(key) {
      const oldUrl = cache.get(key);
      if (oldUrl) {
        cache.delete(key);
        safeRevoke(oldUrl);
        return true;
      }
      return false;
    },
    clear() {
      const count = cache.size;
      for (const url of cache.values()) {
        safeRevoke(url);
      }
      cache.clear();
      return count;
    },
    size() {
      return cache.size;
    },
    keys() {
      return Array.from(cache.keys());
    },
  };
}

const blobUrlCache = createBlobUrlLru({ maxEntries: MAX_ACTIVE_BLOB_URLS });

export function revokeAllMobileBlobUrls() {
  return blobUrlCache.clear();
}

export function getMobileBlobUrlCacheSize() {
  return blobUrlCache.size();
}

function isIdbAvailable() {
  try {
    return typeof indexedDB !== 'undefined' && Boolean(indexedDB);
  } catch {
    return false;
  }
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
  }).catch(() => {
    // Allow future calls to retry IndexedDB open instead of permanently caching null
    dbPromise = null;
    return null;
  });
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
  blobUrlCache.delete(key);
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
    hasLyric: Boolean(r.lyric && (r.lyric.lrc || r.lyric.yrc || r.lyric.ytlrc || r.lyric.qrc || r.lyric.krc)),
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
  const url = blobUrlCache.getOrCreate(key, rec.audioBlob);
  const mime = String(rec.audioMime || '').toLowerCase();
  const type = mime.includes('flac')
    ? 'flac'
    : mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac')
      ? 'm4a'
      : mime.includes('ogg')
        ? 'ogg'
        : mime.includes('wav')
          ? 'wav'
          : 'mp3';
  return {
    url,
    proxyUrl: url,
    cached: true,
    br: Number(rec.br || 0),
    type,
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
  // Invalidate any cached Blob URL for this track so quality upgrades serve the newly saved Blob
  blobUrlCache.delete(key);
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
