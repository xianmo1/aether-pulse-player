import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_MEM_SESSIONS = 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const ENC_PREFIX = 'enc:v1:';
const memSessions = new Map();
let writeCount = 0;

// Optional OS-keychain / DPAPI cipher registered by Electron main process (safeStorage)
let secretCipher = null;

export function registerSecretCipher(cipher) {
  if (cipher && typeof cipher.encrypt === 'function' && typeof cipher.decrypt === 'function') {
    secretCipher = {
      encrypt: cipher.encrypt,
      decrypt: cipher.decrypt,
      label: String(cipher.label || 'os-keychain'),
    };
  } else {
    secretCipher = null;
  }
}

export function getSecretStorageMode() {
  return secretCipher ? secretCipher.label : 'file-0600';
}

function encryptSecret(plain) {
  const str = String(plain || '');
  if (!str) return '';
  if (str.startsWith(ENC_PREFIX)) return str;
  if (!secretCipher) return str;
  try {
    const out = secretCipher.encrypt(str);
    return out ? `${ENC_PREFIX}${out}` : str;
  } catch {
    return str;
  }
}

function decryptSecret(stored) {
  const str = String(stored || '');
  if (!str) return '';
  if (!str.startsWith(ENC_PREFIX)) return str;
  if (!secretCipher) return '';
  try {
    const payload = str.slice(ENC_PREFIX.length);
    return String(secretCipher.decrypt(payload) || '');
  } catch {
    // Keychain/machine mismatch — fail safe to empty token rather than crashing
    return '';
  }
}

function sealStateForDisk(state) {
  const copy = structuredClone(state);
  if (copy.netease) copy.netease.cookie = encryptSecret(copy.netease.cookie);
  if (copy.qq) copy.qq.cookie = encryptSecret(copy.qq.cookie);
  if (copy.kugou) {
    copy.kugou.cookie = encryptSecret(copy.kugou.cookie);
    copy.kugou.token = encryptSecret(copy.kugou.token);
  }
  return copy;
}

function unsealStateFromDisk(parsed) {
  const state = mergeDefaults(parsed);
  let hadPlaintextSecrets = false;
  const checkAndDecrypt = (val) => {
    const str = String(val || '');
    if (str && !str.startsWith(ENC_PREFIX)) hadPlaintextSecrets = true;
    return decryptSecret(str);
  };
  state.netease.cookie = checkAndDecrypt(state.netease.cookie);
  state.qq.cookie = checkAndDecrypt(state.qq.cookie);
  state.kugou.cookie = checkAndDecrypt(state.kugou.cookie);
  state.kugou.token = checkAndDecrypt(state.kugou.token);
  return { state, hadPlaintextSecrets };
}

export function isMultiUserMode() {
  const raw = String(process.env.AETHER_MULTI_USER || '').trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

export function normalizeSessionId(raw) {
  const s = String(raw || '').trim();
  if (!/^[a-f0-9_-]{24,96}$/i.test(s)) return null;
  return s.toLowerCase();
}

function getDataDir() {
  if (process.env.AETHER_DATA_DIR) {
    return path.resolve(process.env.AETHER_DATA_DIR);
  }
  return path.join(__dirname, '..', 'data');
}

function getStorePath() {
  return path.join(getDataDir(), 'session.json');
}

function getSessionsDir() {
  return path.join(getDataDir(), 'sessions');
}

function getSessionFilePath(sessionId) {
  const hash = crypto.createHash('sha256').update(sessionId).digest('hex');
  return path.join(getSessionsDir(), `${hash}.json`);
}

export const DEFAULT_STATE = {
  netease: {
    cookie: '',
    apiBase: '',
    profile: null,
    updatedAt: null,
  },
  qq: {
    cookie: '',
    uin: '',
    apiBase: '',
    profile: null,
    updatedAt: null,
  },
  kugou: {
    cookie: '',
    userid: '',
    token: '',
    apiBase: '',
    profile: null,
    updatedAt: null,
  },
  customPlaylists: [],
  favorites: [],
  history: [],
  localFolders: [],
  preferences: {
    particlePreset: 'supernova',
    lyricMode: 'spatial',
    particleDensity: 0.85,
    audioQuality: 'exhigh',
    autoCrossMatch: true,
    performanceTier: 'auto',
    eqPreset: 'flat',
    eqGains: [0, 0, 0, 0, 0],
    playbackRate: 1.0,
    crossfadeSec: 0,
    loudnessNorm: false,
    spatialMode: 'off',
    offlineCacheEnabled: true,
    offlineCacheMaxMb: 512,
    crashReportEnabled: false,
  },
};

function mergeDefaults(parsed) {
  if (!parsed || typeof parsed !== 'object') return structuredClone(DEFAULT_STATE);
  return {
    ...structuredClone(DEFAULT_STATE),
    ...parsed,
    netease: { ...DEFAULT_STATE.netease, ...(parsed.netease || {}) },
    qq: { ...DEFAULT_STATE.qq, ...(parsed.qq || {}) },
    kugou: { ...DEFAULT_STATE.kugou, ...(parsed.kugou || {}) },
    customPlaylists: Array.isArray(parsed.customPlaylists) ? parsed.customPlaylists : [],
    favorites: Array.isArray(parsed.favorites) ? parsed.favorites : [],
    history: Array.isArray(parsed.history) ? parsed.history : [],
    localFolders: Array.isArray(parsed.localFolders) ? parsed.localFolders : [],
    preferences: { ...DEFAULT_STATE.preferences, ...(parsed.preferences || {}) },
  };
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  }
}

function writeRestrictedJson(filePath, obj) {
  const unique = `${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 6)}`;
  const tmpPath = `${filePath}.${unique}.tmp`;
  try {
    fs.writeFileSync(tmpPath, JSON.stringify(obj, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmpPath, filePath);
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {
      // Windows NTFS ignores POSIX chmod bits; safeStorage protects values on Windows
    }
  } catch (err) {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function setMemCache(key, value) {
  if (memSessions.has(key)) memSessions.delete(key);
  memSessions.set(key, structuredClone(value));
  while (memSessions.size > MAX_MEM_SESSIONS) {
    const oldest = memSessions.keys().next().value;
    memSessions.delete(oldest);
  }
}

function pruneExpiredSessionFiles() {
  try {
    const dir = getSessionsDir();
    if (!fs.existsSync(dir)) return;
    const now = Date.now();
    for (const file of fs.readdirSync(dir)) {
      if (!file.endsWith('.json')) continue;
      const full = path.join(dir, file);
      try {
        const st = fs.statSync(full);
        if (now - st.mtimeMs > SESSION_TTL_MS) {
          fs.unlinkSync(full);
        }
      } catch {
        // ignore concurrent deletion
      }
    }
  } catch {
    // ignore read-only fs
  }
}

export function quarantineCorruptStoreFile(filePath, nowMs = Date.now()) {
  try {
    if (!filePath || !fs.existsSync(filePath)) return null;
    const dir = path.dirname(filePath);
    const base = path.basename(filePath);
    const backupName = `${base}.corrupt-${Number(nowMs) || Date.now()}.bak`;
    const backupPath = path.join(dir, backupName);
    fs.copyFileSync(filePath, backupPath);
    try {
      fs.chmodSync(backupPath, 0o600);
    } catch {
      // Windows NTFS ignores POSIX chmod
    }
    // Keep at most 3 recent corrupt recovery copies
    const prefix = `${base}.corrupt-`;
    const allBaks = fs
      .readdirSync(dir)
      .filter((n) => n.startsWith(prefix) && n.endsWith('.bak'))
      .sort();
    while (allBaks.length > 3) {
      const stale = allBaks.shift();
      try {
        fs.unlinkSync(path.join(dir, stale));
      } catch {
        // ignore concurrent unlink
      }
    }
    return backupPath;
  } catch {
    return null;
  }
}

export function loadStore(sessionId = null) {
  if (isMultiUserMode()) {
    const sid = normalizeSessionId(sessionId);
    if (!sid) {
      return structuredClone(DEFAULT_STATE);
    }
    if (memSessions.has(sid)) {
      return structuredClone(memSessions.get(sid));
    }
    try {
      const filePath = getSessionFilePath(sid);
      if (fs.existsSync(filePath)) {
        const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
        const { state } = unsealStateFromDisk(parsed);
        setMemCache(sid, state);
        return structuredClone(state);
      }
    } catch {
      // fall through to default state
    }
    return structuredClone(DEFAULT_STATE);
  }

  ensureDir(getDataDir());
  const storePath = getStorePath();
  if (!fs.existsSync(storePath)) {
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const { state, hadPlaintextSecrets } = unsealStateFromDisk(JSON.parse(raw));
    // Transparent one-time upgrade: migrate legacy plaintext cookies into OS-keychain encrypted format
    if (hadPlaintextSecrets && secretCipher) {
      try {
        saveStore(state);
      } catch {
        // non-fatal if disk is temporarily read-only
      }
    }
    return state;
  } catch {
    quarantineCorruptStoreFile(storePath);
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveStore(state, sessionId = null) {
  const sealed = sealStateForDisk(state);
  if (isMultiUserMode()) {
    const sid = normalizeSessionId(sessionId);
    if (!sid) return;
    setMemCache(sid, state);
    try {
      const dir = getSessionsDir();
      ensureDir(dir);
      const filePath = getSessionFilePath(sid);
      writeRestrictedJson(filePath, sealed);
      writeCount += 1;
      if (writeCount % 100 === 0) pruneExpiredSessionFiles();
    } catch {
      // keep working in memory even on ephemeral/read-only container filesystems
    }
    return;
  }

  ensureDir(getDataDir());
  const storePath = getStorePath();
  writeRestrictedJson(storePath, sealed);
}

export function updateStore(mutator, sessionId = null) {
  const current = loadStore(sessionId);
  const next = mutator(current) || current;
  saveStore(next, sessionId);
  return next;
}

/**
 * Clears ONLY platform credentials (cookies/tokens/profiles) while keeping playlists, favorites, history & preferences.
 */
export function clearAllAuthCredentials(sessionId = null) {
  return updateStore((s) => {
    s.netease = { ...DEFAULT_STATE.netease, apiBase: s.netease?.apiBase || '' };
    s.qq = { ...DEFAULT_STATE.qq, apiBase: s.qq?.apiBase || '' };
    s.kugou = { ...DEFAULT_STATE.kugou, apiBase: s.kugou?.apiBase || '' };
    return s;
  }, sessionId);
}

/**
 * Exports a strictly sanitized JSON backup (explicitly excludes all platform cookies, tokens, and session keys).
 */
export function exportSafeBackup(sessionId = null) {
  const s = loadStore(sessionId);
  return {
    schema: 'aether-pulse-backup-v1',
    exportedAt: new Date().toISOString(),
    credentialsIncluded: false,
    customPlaylists: Array.isArray(s.customPlaylists) ? s.customPlaylists : [],
    favorites: Array.isArray(s.favorites) ? s.favorites : [],
    history: Array.isArray(s.history) ? s.history.slice(0, 200) : [],
    preferences: { ...DEFAULT_STATE.preferences, ...(s.preferences || {}) },
  };
}

const SAFE_BACKUP_DATA_IMAGE_RE = /^data:image\/(png|jpe?g|webp|gif|avif|bmp);/i;

function sanitizeBackupCover(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s.slice(0, 600);
  if (s.startsWith('/') && !s.startsWith('//')) return s.slice(0, 600);
  if (SAFE_BACKUP_DATA_IMAGE_RE.test(s)) return s.slice(0, 600);
  return '';
}

function sanitizeBackupTrack(raw) {
  if (!raw || typeof raw !== 'object' || !raw.title) return null;
  const platform = String(raw.platform || 'local').slice(0, 16);
  const id = String(raw.id || '').slice(0, 128);
  const uid = String(raw.uid || `${platform}:${id || raw.title}`).slice(0, 160);
  const safeCover = sanitizeBackupCover(raw.cover);
  const clean = {
    uid,
    platform,
    id,
    songId: raw.songId ? String(raw.songId).slice(0, 64) : '',
    mediaMid: raw.mediaMid ? String(raw.mediaMid).slice(0, 128) : '',
    albumId: raw.albumId ? String(raw.albumId).slice(0, 128) : '',
    emixsongid: raw.emixsongid ? String(raw.emixsongid).slice(0, 128) : '',
    hash: raw.hash ? String(raw.hash).slice(0, 128) : '',
    hash320: raw.hash320 ? String(raw.hash320).slice(0, 128) : '',
    sqHash: raw.sqHash ? String(raw.sqHash).slice(0, 128) : '',
    hiresHash: raw.hiresHash ? String(raw.hiresHash).slice(0, 128) : '',
    title: String(raw.title).slice(0, 200),
    artist: String(raw.artist || '未知歌手').slice(0, 200),
    album: String(raw.album || '').slice(0, 200),
    cover: safeCover,
    duration: Number.isFinite(Number(raw.duration)) ? Math.max(0, Number(raw.duration)) : 0,
    vip: Boolean(raw.vip),
    fee: Number.isFinite(Number(raw.fee)) ? Number(raw.fee) : 0,
  };
  if (raw.likedAt && Number.isFinite(Number(raw.likedAt))) clean.likedAt = Number(raw.likedAt);
  if (raw.playedAt && Number.isFinite(Number(raw.playedAt))) clean.playedAt = Number(raw.playedAt);
  if (raw.playCount && Number.isFinite(Number(raw.playCount))) clean.playCount = Math.max(1, Number(raw.playCount));
  if (raw.isLocal || platform === 'local') {
    clean.isLocal = true;
    if (raw.localId) clean.localId = String(raw.localId).slice(0, 128);
    if (raw.fileName) clean.fileName = String(raw.fileName).slice(0, 260);
  }
  return clean;
}

function trackMergeKey(t) {
  return `${t.platform || 'local'}:${t.id || t.title || ''}`;
}

function sanitizeImportedPreferences(rawPrefs) {
  if (!rawPrefs || typeof rawPrefs !== 'object') return {};
  const out = {};
  const clampNum = (v, min, max) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : null;
  };
  const strKeys = ['particlePreset', 'lyricMode', 'audioQuality', 'performanceTier', 'eqPreset', 'spatialMode'];
  for (const k of strKeys) {
    if (typeof rawPrefs[k] === 'string' && rawPrefs[k].trim()) {
      out[k] = rawPrefs[k].trim().slice(0, 40);
    }
  }
  const density = clampNum(rawPrefs.particleDensity, 0.2, 1.5);
  if (density !== null) out.particleDensity = density;
  const rate = clampNum(rawPrefs.playbackRate, 0.5, 2.0);
  if (rate !== null) out.playbackRate = rate;
  const crossfade = clampNum(rawPrefs.crossfadeSec, 0, 12);
  if (crossfade !== null) out.crossfadeSec = crossfade;
  const cacheMb = clampNum(rawPrefs.offlineCacheMaxMb, 64, 8192);
  if (cacheMb !== null) out.offlineCacheMaxMb = Math.round(cacheMb);
  if (Array.isArray(rawPrefs.eqGains) && rawPrefs.eqGains.length === 5) {
    out.eqGains = rawPrefs.eqGains.map((g) => clampNum(g, -12, 12) ?? 0);
  }
  for (const bk of ['autoCrossMatch', 'loudnessNorm', 'offlineCacheEnabled']) {
    if (typeof rawPrefs[bk] === 'boolean') out[bk] = rawPrefs[bk];
  }
  // Security/Privacy: crashReportEnabled is strictly local opt-in and never overwritten by imported backups
  return out;
}

/**
 * Merges an imported backup cleanly without wiping existing playlists/favorites or accepting untrusted credentials.
 */
export function importSafeBackup(backup, sessionId = null) {
  if (!backup || typeof backup !== 'object' || Array.isArray(backup)) {
    throw new Error('备份文件格式无效');
  }
  const incomingPlaylists = Array.isArray(backup.customPlaylists) ? backup.customPlaylists : [];
  const incomingFavs = Array.isArray(backup.favorites) ? backup.favorites : [];
  const incomingHistory = Array.isArray(backup.history) ? backup.history : [];
  const incomingPrefs = backup.preferences && typeof backup.preferences === 'object' ? backup.preferences : null;

  let addedPlaylists = 0;
  let addedFavorites = 0;
  let addedHistory = 0;

  const updated = updateStore((s) => {
    // 1. Merge custom playlists by id (or name fallback)
    const byId = new Map((s.customPlaylists || []).map((p) => [p.id, p]));
    for (const pl of incomingPlaylists) {
      if (!pl || typeof pl !== 'object' || !pl.name) continue;
      const pid = String(pl.id || `cpl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`).slice(0, 80);
      const tracks = (Array.isArray(pl.tracks) ? pl.tracks : [])
        .map(sanitizeBackupTrack)
        .filter(Boolean)
        .slice(0, 2000);
      if (byId.has(pid)) {
        const existing = byId.get(pid);
        if (!Array.isArray(existing.tracks)) existing.tracks = [];
        const seen = new Set(existing.tracks.map(trackMergeKey));
        for (const t of tracks) {
          if (existing.tracks.length >= 2000) break;
          const k = trackMergeKey(t);
          if (!seen.has(k)) {
            existing.tracks.push(t);
            seen.add(k);
          }
        }
        existing.updatedAt = Date.now();
      } else {
        byId.set(pid, {
          id: pid,
          name: String(pl.name).slice(0, 80),
          description: String(pl.description || '').slice(0, 200),
          cover: sanitizeBackupCover(pl.cover) || tracks[0]?.cover || '',
          createdAt: Number(pl.createdAt) || Date.now(),
          updatedAt: Date.now(),
          tracks,
        });
        addedPlaylists += 1;
      }
    }
    s.customPlaylists = [...byId.values()].slice(0, 80);

    // 2. Merge favorites by platform:id||title
    const favSeen = new Set((s.favorites || []).map(trackMergeKey));
    for (const rawT of incomingFavs) {
      const t = sanitizeBackupTrack(rawT);
      if (!t) continue;
      const k = trackMergeKey(t);
      if (!favSeen.has(k)) {
        s.favorites.push(t);
        favSeen.add(k);
        addedFavorites += 1;
      }
    }
    s.favorites = s.favorites.slice(0, 1000);

    // 3. Merge history by platform:id||title
    const histSeen = new Set((s.history || []).map(trackMergeKey));
    for (const rawT of incomingHistory) {
      const t = sanitizeBackupTrack(rawT);
      if (!t) continue;
      const k = trackMergeKey(t);
      if (!histSeen.has(k)) {
        s.history.push(t);
        histSeen.add(k);
        addedHistory += 1;
      }
    }
    s.history = s.history.slice(0, 200);

    // 4. Merge strictly validated & clamped safe preferences (never enables opt-in telemetry)
    if (incomingPrefs) {
      Object.assign(s.preferences, sanitizeImportedPreferences(incomingPrefs));
    }
    return s;
  }, sessionId);

  return {
    ok: true,
    addedPlaylists,
    addedFavorites,
    addedHistory,
    totalPlaylists: updated.customPlaylists.length,
    totalFavorites: updated.favorites.length,
    totalHistory: updated.history.length,
  };
}

export function clearSession(sessionId = null) {
  if (isMultiUserMode()) {
    const sid = normalizeSessionId(sessionId);
    if (sid) {
      memSessions.delete(sid);
      try {
        const filePath = getSessionFilePath(sid);
        if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
      } catch {
        // ignore
      }
    }
    return structuredClone(DEFAULT_STATE);
  }
  const fresh = structuredClone(DEFAULT_STATE);
  saveStore(fresh);
  return fresh;
}
