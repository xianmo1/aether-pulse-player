// Aether Pulse Offline Audio Cache Engine (Desktop / Self-Hosted Single-User Filesystem LRU Cache)
// Automatically caches played online tracks (audio + cover + lyrics) with adjustable capacity cap & LRU eviction.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIN_AUDIO_BYTES = 4096;
const MAX_SINGLE_TRACK_BYTES = 120 * 1024 * 1024;
const MIN_LIMIT_MB = 64;
const MAX_LIMIT_MB = 8192;
const DEFAULT_LIMIT_MB = 512;

const inFlightPrefetches = new Set();

function getDataDir() {
  if (process.env.AETHER_DATA_DIR) {
    return path.resolve(process.env.AETHER_DATA_DIR);
  }
  return path.join(__dirname, '..', 'data');
}

export function getOfflineCacheDir() {
  return path.join(getDataDir(), 'offline-cache');
}

function getAudioDir() {
  return path.join(getOfflineCacheDir(), 'audio');
}

function getCoversDir() {
  return path.join(getOfflineCacheDir(), 'covers');
}

function getLyricsDir() {
  return path.join(getOfflineCacheDir(), 'lyrics');
}

function getIndexPath() {
  return path.join(getOfflineCacheDir(), 'index.json');
}

function ensureCacheDirs() {
  for (const dir of [getOfflineCacheDir(), getAudioDir(), getCoversDir(), getLyricsDir()]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    }
  }
}

export function normalizeCacheLimitMb(raw) {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_LIMIT_MB;
  return Math.max(MIN_LIMIT_MB, Math.min(MAX_LIMIT_MB, n));
}

export function makeCacheKey(platform, id) {
  const cleanPf = String(platform || '').trim().toLowerCase();
  const cleanId = String(id || '').trim();
  if (!cleanPf || !cleanId) return '';
  return crypto.createHash('sha1').update(`${cleanPf}:${cleanId}`).digest('hex').slice(0, 20);
}

function safeExtFromMime(mime = '', fallback = 'mp3') {
  const m = String(mime || '').toLowerCase();
  if (m.includes('flac')) return 'flac';
  if (m.includes('mp4') || m.includes('m4a') || m.includes('aac')) return 'm4a';
  if (m.includes('ogg')) return 'ogg';
  if (m.includes('wav')) return 'wav';
  if (m.includes('webm')) return 'webm';
  if (m.includes('png')) return 'png';
  if (m.includes('webp')) return 'webp';
  if (m.includes('jpeg') || m.includes('jpg')) return 'jpg';
  return fallback;
}

function loadIndex() {
  const p = getIndexPath();
  if (!fs.existsSync(p)) return { version: 1, entries: {} };
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8'));
    if (parsed && typeof parsed === 'object' && parsed.entries && typeof parsed.entries === 'object') {
      return parsed;
    }
  } catch {
    // rebuild clean index if corrupt
  }
  return { version: 1, entries: {} };
}

function atomicWriteFile(filePath, data, options) {
  const unique = `${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
  const tmp = `${filePath}.${unique}.tmp`;
  try {
    if (options !== undefined) fs.writeFileSync(tmp, data, options);
    else fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, filePath);
  } catch (err) {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function saveIndex(idx) {
  ensureCacheDirs();
  const p = getIndexPath();
  atomicWriteFile(p, JSON.stringify(idx, null, 2), { encoding: 'utf8', mode: 0o600 });
}

function removeEntryFiles(entry) {
  if (!entry) return;
  const targets = [
    entry.audioFile ? path.join(getAudioDir(), path.basename(entry.audioFile)) : '',
    entry.coverFile ? path.join(getCoversDir(), path.basename(entry.coverFile)) : '',
    entry.lyricFile ? path.join(getLyricsDir(), path.basename(entry.lyricFile)) : '',
  ];
  for (const f of targets) {
    if (f) {
      try {
        if (fs.existsSync(f)) fs.unlinkSync(f);
      } catch {
        // ignore missing/locked file
      }
    }
  }
}

function pruneMissingEntries(idx) {
  let dirty = false;
  for (const [key, entry] of Object.entries(idx.entries)) {
    const audioPath = entry?.audioFile ? path.join(getAudioDir(), path.basename(entry.audioFile)) : '';
    if (!audioPath || !fs.existsSync(audioPath)) {
      removeEntryFiles(entry);
      delete idx.entries[key];
      dirty = true;
    }
  }
  if (dirty) saveIndex(idx);
  return idx;
}

export function pruneOrphanCacheFiles(idx = null, { staleTmpAgeMs = 5 * 60 * 1000 } = {}) {
  const liveIdx = idx || loadIndex();
  const liveAudio = new Set();
  const liveCovers = new Set();
  const liveLyrics = new Set();
  for (const entry of Object.values(liveIdx.entries || {})) {
    if (entry?.audioFile) liveAudio.add(path.basename(entry.audioFile));
    if (entry?.coverFile) liveCovers.add(path.basename(entry.coverFile));
    if (entry?.lyricFile) liveLyrics.add(path.basename(entry.lyricFile));
  }
  const now = Date.now();
  let removedFiles = 0;
  const dirs = [
    [getAudioDir(), liveAudio],
    [getCoversDir(), liveCovers],
    [getLyricsDir(), liveLyrics],
  ];
  for (const [dir, liveSet] of dirs) {
    if (!fs.existsSync(dir)) continue;
    let names = [];
    try {
      names = fs.readdirSync(dir);
    } catch {
      continue;
    }
    for (const name of names) {
      if (liveSet.has(name)) continue;
      const full = path.join(dir, name);
      try {
        const st = fs.statSync(full);
        if (!st.isFile()) continue;
        if ((name.endsWith('.tmp') || name.endsWith('.part')) && now - st.mtimeMs < staleTmpAgeMs) continue;
        fs.unlinkSync(full);
        removedFiles += 1;
      } catch {
        // ignore locked or concurrently removed file
      }
    }
  }
  return removedFiles;
}

export function enforceOfflineCacheLimit(maxMb = DEFAULT_LIMIT_MB, maxBytesOverride = null) {
  const idx = pruneMissingEntries(loadIndex());
  const limitMb = normalizeCacheLimitMb(maxMb);
  const maxBytes =
    Number.isFinite(Number(maxBytesOverride)) && Number(maxBytesOverride) > 0
      ? Math.floor(Number(maxBytesOverride))
      : limitMb * 1024 * 1024;

  const list = Object.values(idx.entries);
  let usedBytes = list.reduce((sum, e) => sum + Number(e.totalSize || e.audioSize || 0), 0);
  const evictedKeys = [];

  if (usedBytes > maxBytes) {
    // LRU eviction: oldest lastPlayedAt / cachedAt first
    list.sort((a, b) => (a.lastPlayedAt || a.cachedAt || 0) - (b.lastPlayedAt || b.cachedAt || 0));
    for (const entry of list) {
      if (usedBytes <= maxBytes) break;
      removeEntryFiles(entry);
      delete idx.entries[entry.key];
      usedBytes -= Number(entry.totalSize || entry.audioSize || 0);
      evictedKeys.push(entry.key);
    }
    saveIndex(idx);
  }
  const orphansRemoved = pruneOrphanCacheFiles(idx);

  return { usedBytes: Math.max(0, usedBytes), maxBytes, maxMb: limitMb, evictedKeys, orphansRemoved };
}

export function getOfflineCacheSummary({ enabled = true, maxMb = DEFAULT_LIMIT_MB } = {}) {
  const idx = pruneMissingEntries(loadIndex());
  const limitMb = normalizeCacheLimitMb(maxMb);
  const maxBytes = limitMb * 1024 * 1024;
  const entries = Object.values(idx.entries).sort(
    (a, b) => (b.lastPlayedAt || b.cachedAt || 0) - (a.lastPlayedAt || a.cachedAt || 0)
  );
  const usedBytes = entries.reduce((sum, e) => sum + Number(e.totalSize || e.audioSize || 0), 0);
  const tracks = entries.map((e) => ({
    uid: e.uid || `${e.platform}:${e.id}`,
    platform: e.platform,
    id: e.id,
    title: e.title,
    artist: e.artist,
    album: e.album || '',
    albumId: e.albumId || '',
    duration: Number(e.duration || 0),
    cover: e.coverFile ? `/api/cache/cover/${encodeURIComponent(e.key)}` : e.originalCover || '',
    cached: true,
    cacheKey: e.key,
    cacheSize: Number(e.totalSize || e.audioSize || 0),
    qualityLabel: e.qualityLabel || '',
    br: Number(e.br || 0),
    format: e.audioExt || 'mp3',
    hasLyric: Boolean(e.lyricFile),
    cachedAt: e.cachedAt,
    lastPlayedAt: e.lastPlayedAt,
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

export function getCachedTrackEntry(platform, id, { touch = true } = {}) {
  const key = makeCacheKey(platform, id);
  if (!key) return null;
  const idx = loadIndex();
  const entry = idx.entries[key];
  if (!entry?.audioFile) return null;
  const audioPath = path.join(getAudioDir(), path.basename(entry.audioFile));
  if (!fs.existsSync(audioPath)) {
    delete idx.entries[key];
    saveIndex(idx);
    return null;
  }
  if (touch) {
    entry.lastPlayedAt = Date.now();
    try {
      saveIndex(idx);
    } catch {
      // non-fatal
    }
  }
  return {
    ...entry,
    audioPath,
    coverPath: entry.coverFile ? path.join(getCoversDir(), path.basename(entry.coverFile)) : '',
    lyricPath: entry.lyricFile ? path.join(getLyricsDir(), path.basename(entry.lyricFile)) : '',
  };
}

export function getCachedAudioByKey(key) {
  const clean = String(key || '').trim();
  if (!/^[a-f0-9]{20}$/i.test(clean)) return null;
  const idx = loadIndex();
  const entry = idx.entries[clean];
  if (!entry?.audioFile) return null;
  const audioPath = path.join(getAudioDir(), path.basename(entry.audioFile));
  if (!fs.existsSync(audioPath)) return null;
  return { filePath: audioPath, mime: entry.audioMime || 'audio/mpeg', entry };
}

export function getCachedCoverByKey(key) {
  const clean = String(key || '').trim();
  if (!/^[a-f0-9]{20}$/i.test(clean)) return null;
  const idx = loadIndex();
  const entry = idx.entries[clean];
  if (!entry?.coverFile) return null;
  const coverPath = path.join(getCoversDir(), path.basename(entry.coverFile));
  if (!fs.existsSync(coverPath)) return null;
  return { filePath: coverPath, mime: entry.coverMime || 'image/jpeg' };
}

export function getCachedLyric(platform, id) {
  const entry = getCachedTrackEntry(platform, id, { touch: false });
  if (!entry?.lyricPath || !fs.existsSync(entry.lyricPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(entry.lyricPath, 'utf8'));
  } catch {
    return null;
  }
}

export function saveTrackToOfflineCache({
  track,
  audioBuffer,
  audioMime = 'audio/mpeg',
  audioExt = '',
  coverBuffer = null,
  coverMime = 'image/jpeg',
  lyric = null,
  qualityLabel = '',
  br = 0,
  maxMb = DEFAULT_LIMIT_MB,
  maxBytesOverride = null,
} = {}) {
  if (!track?.platform || !track?.id) throw new Error('Invalid track metadata for offline cache');
  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length < MIN_AUDIO_BYTES) {
    throw new Error('Audio payload too small to cache');
  }
  if (audioBuffer.length > MAX_SINGLE_TRACK_BYTES) {
    throw new Error('Audio payload exceeds single-track cache limit');
  }
  const headText = audioBuffer.subarray(0, 32).toString('utf8').trim().toLowerCase();
  if (headText.startsWith('<!doctype') || headText.startsWith('<html')) {
    throw new Error('Rejected HTML response from offline audio cache');
  }

  ensureCacheDirs();
  const key = makeCacheKey(track.platform, track.id);
  const ext = (audioExt || safeExtFromMime(audioMime, 'mp3')).replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp3';
  const audioFile = `${key}.${ext}`;
  const audioPath = path.join(getAudioDir(), audioFile);
  atomicWriteFile(audioPath, audioBuffer);

  let coverFile = '';
  let coverSize = 0;
  if (Buffer.isBuffer(coverBuffer) && coverBuffer.length >= 64 && coverBuffer.length <= 5 * 1024 * 1024) {
    const cExt = safeExtFromMime(coverMime, 'jpg');
    coverFile = `${key}.${cExt}`;
    const coverPath = path.join(getCoversDir(), coverFile);
    atomicWriteFile(coverPath, coverBuffer);
    coverSize = coverBuffer.length;
  }

  let lyricFile = '';
  let lyricSize = 0;
  if (lyric && typeof lyric === 'object' && (lyric.lrc || lyric.yrc || lyric.qrc || lyric.krc)) {
    lyricFile = `${key}.json`;
    const lyricPath = path.join(getLyricsDir(), lyricFile);
    const lrcJson = JSON.stringify({
      lrc: String(lyric.lrc || ''),
      tlyric: String(lyric.tlyric || ''),
      yrc: String(lyric.yrc || ''),
      ytlrc: String(lyric.ytlrc || ''),
      qrc: String(lyric.qrc || ''),
      krc: String(lyric.krc || ''),
    });
    atomicWriteFile(lyricPath, lrcJson, 'utf8');
    lyricSize = Buffer.byteLength(lrcJson, 'utf8');
  }

  const now = Date.now();
  const idx = loadIndex();
  const prev = idx.entries[key];
  if (prev && prev.audioFile && prev.audioFile !== audioFile) {
    try { fs.unlinkSync(path.join(getAudioDir(), path.basename(prev.audioFile))); } catch { /* ignore */ }
  }
  if (prev && prev.coverFile && prev.coverFile !== coverFile) {
    try { fs.unlinkSync(path.join(getCoversDir(), path.basename(prev.coverFile))); } catch { /* ignore */ }
  }
  idx.entries[key] = {
    key,
    uid: String(track.uid || `${track.platform}:${track.id}`).slice(0, 160),
    platform: String(track.platform).slice(0, 24),
    id: String(track.id).slice(0, 128),
    title: String(track.title || '未知曲目').slice(0, 200),
    artist: String(track.artist || '未知歌手').slice(0, 200),
    album: String(track.album || '').slice(0, 200),
    albumId: String(track.albumId || '').slice(0, 128),
    originalCover: String(track.cover || '').slice(0, 600),
    duration: Number(track.duration || 0),
    audioFile,
    audioExt: ext,
    audioMime: String(audioMime || 'audio/mpeg').split(';')[0].trim(),
    audioSize: audioBuffer.length,
    coverFile,
    coverMime: coverFile ? String(coverMime || 'image/jpeg').split(';')[0].trim() : '',
    coverSize,
    lyricFile,
    totalSize: audioBuffer.length + coverSize + lyricSize,
    qualityLabel: String(qualityLabel || '').slice(0, 48),
    br: Number(br || 0),
    cachedAt: prev?.cachedAt || now,
    lastPlayedAt: now,
  };
  saveIndex(idx);
  const enforcement = enforceOfflineCacheLimit(maxMb, maxBytesOverride);
  return { ok: true, key, entry: idx.entries[key] || null, ...enforcement };
}

export async function cacheTrackFromUpstream({
  track,
  audioUrl,
  coverUrl = '',
  lyric = null,
  qualityLabel = '',
  br = 0,
  maxMb = DEFAULT_LIMIT_MB,
  fetchFn = fetch,
  audioTimeoutMs = 90000,
} = {}) {
  const key = makeCacheKey(track?.platform, track?.id);
  if (!key || !audioUrl) return { ok: false, skipped: true };
  if (inFlightPrefetches.has(key)) return { ok: true, inFlight: true, key };
  inFlightPrefetches.add(key);

  try {
    const pf = String(track.platform || '').toLowerCase();
    const headers = {
      'User-Agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    };
    if (pf === 'qq') headers.Referer = 'https://y.qq.com/';
    else if (pf === 'kugou') headers.Referer = 'https://www.kugou.com/';
    else if (pf === 'kuwo') headers.Referer = 'https://www.kuwo.cn/';
    else if (pf === 'netease') headers.Referer = 'https://music.163.com/';

    const MAX_COVER_BYTES = 5 * 1024 * 1024;
    const ctrl = new AbortController();
    const safeTimeout = Math.max(50, Number(audioTimeoutMs) || 90000);
    let activeReader = null;
    let abortReject = null;
    const abortPromise = new Promise((_, reject) => {
      abortReject = reject;
    });
    abortPromise.catch(() => {});
    const timer = setTimeout(() => {
      const err = new Error('Offline cache audio download timed out');
      try { ctrl.abort(err); } catch {}
      try { activeReader?.cancel?.(err)?.catch?.(() => {}); } catch {}
      abortReject?.(err);
    }, safeTimeout);
    if (typeof timer.unref === 'function') timer.unref();

    let ct = 'audio/mpeg';
    let audioBuffer;
    try {
      const audioRes = await fetchFn(audioUrl, { headers, redirect: 'follow', signal: ctrl.signal });
      if (!audioRes?.ok) return { ok: false, error: `HTTP ${audioRes?.status || 0}` };
      ct = String(audioRes.headers?.get?.('content-type') || 'audio/mpeg').toLowerCase();
      if (ct.includes('text/html')) return { ok: false, error: 'Upstream returned HTML' };
      const cl = Number(audioRes.headers?.get?.('content-length') || 0);
      if (cl > MAX_SINGLE_TRACK_BYTES) return { ok: false, error: 'Track exceeds max single-track cache size' };

      if (audioRes.body && typeof audioRes.body.getReader === 'function') {
        const reader = audioRes.body.getReader();
        activeReader = reader;
        const chunks = [];
        let total = 0;
        while (true) {
          if (ctrl.signal.aborted) {
            throw ctrl.signal.reason || new Error('Offline cache audio download timed out');
          }
          const readPromise = reader.read();
          readPromise.catch(() => {});
          const { done, value } = await Promise.race([readPromise, abortPromise]);
          if (done) break;
          total += value.byteLength;
          if (total > MAX_SINGLE_TRACK_BYTES) {
            try { await reader.cancel(); } catch {}
            return { ok: false, error: 'Track exceeds max single-track cache size' };
          }
          chunks.push(Buffer.from(value));
        }
        audioBuffer = Buffer.concat(chunks, total);
      } else {
        const abPromise = audioRes.arrayBuffer();
        abPromise.catch(() => {});
        audioBuffer = Buffer.from(await Promise.race([abPromise, abortPromise]));
        if (audioBuffer.length > MAX_SINGLE_TRACK_BYTES) {
          return { ok: false, error: 'Track exceeds max single-track cache size' };
        }
      }
    } finally {
      activeReader = null;
      clearTimeout(timer);
    }

    let coverBuffer = null;
    let coverMime = 'image/jpeg';
    const rawCover = String(coverUrl || track.cover || '').trim();
    if (rawCover.startsWith('http://') || rawCover.startsWith('https://')) {
      const cCtrl = new AbortController();
      let activeCoverReader = null;
      let cAbortReject = null;
      const cAbortPromise = new Promise((_, reject) => {
        cAbortReject = reject;
      });
      cAbortPromise.catch(() => {});
      const cTimer = setTimeout(() => {
        const err = new Error('Offline cache cover download timed out');
        try { cCtrl.abort(err); } catch {}
        try { activeCoverReader?.cancel?.(err)?.catch?.(() => {}); } catch {}
        cAbortReject?.(err);
      }, 12000);
      if (typeof cTimer.unref === 'function') cTimer.unref();
      try {
        const cRes = await fetchFn(rawCover, { headers, redirect: 'follow', signal: cCtrl.signal });
        if (cRes?.ok) {
          coverMime = String(cRes.headers?.get?.('content-type') || 'image/jpeg').toLowerCase();
          const cLen = Number(cRes.headers?.get?.('content-length') || 0);
          if (coverMime.startsWith('image/') && cLen <= MAX_COVER_BYTES) {
            if (cRes.body && typeof cRes.body.getReader === 'function') {
              const cReader = cRes.body.getReader();
              activeCoverReader = cReader;
              const cChunks = [];
              let cTotal = 0;
              let oversized = false;
              while (true) {
                if (cCtrl.signal.aborted) {
                  throw cCtrl.signal.reason || new Error('Offline cache cover download timed out');
                }
                const cReadPromise = cReader.read();
                cReadPromise.catch(() => {});
                const { done, value } = await Promise.race([cReadPromise, cAbortPromise]);
                if (done) break;
                cTotal += value.byteLength;
                if (cTotal > MAX_COVER_BYTES) {
                  oversized = true;
                  try { await cReader.cancel(); } catch {}
                  break;
                }
                cChunks.push(Buffer.from(value));
              }
              if (!oversized) coverBuffer = Buffer.concat(cChunks, cTotal);
            } else {
              const cAbPromise = cRes.arrayBuffer();
              cAbPromise.catch(() => {});
              const buf = Buffer.from(await Promise.race([cAbPromise, cAbortPromise]));
              if (buf.length <= MAX_COVER_BYTES) coverBuffer = buf;
            }
          }
        }
      } catch {
        // non-fatal; cache audio even if cover fetch fails or times out
      } finally {
        activeCoverReader = null;
        clearTimeout(cTimer);
      }
    }

    return saveTrackToOfflineCache({
      track,
      audioBuffer,
      audioMime: ct,
      coverBuffer,
      coverMime,
      lyric,
      qualityLabel,
      br,
      maxMb,
    });
  } catch (err) {
    return { ok: false, error: err?.message || 'Prefetch failed' };
  } finally {
    inFlightPrefetches.delete(key);
  }
}

export function deleteCachedTrack(key, { enabled = true, maxMb = DEFAULT_LIMIT_MB } = {}) {
  const clean = String(key || '').trim();
  const idx = loadIndex();
  if (idx.entries[clean]) {
    removeEntryFiles(idx.entries[clean]);
    delete idx.entries[clean];
    saveIndex(idx);
  }
  return getOfflineCacheSummary({ enabled, maxMb });
}

export function clearOfflineCache({ enabled = true, maxMb = DEFAULT_LIMIT_MB } = {}) {
  const idx = loadIndex();
  for (const entry of Object.values(idx.entries)) {
    removeEntryFiles(entry);
  }
  idx.entries = {};
  saveIndex(idx);
  pruneOrphanCacheFiles(idx, { staleTmpAgeMs: 0 });
  return getOfflineCacheSummary({ enabled, maxMb });
}
