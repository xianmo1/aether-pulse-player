import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MAX_MEM_SESSIONS = 1000;
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const memSessions = new Map();
let writeCount = 0;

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

const DEFAULT_STATE = {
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
  preferences: {
    particlePreset: 'supernova',
    lyricMode: 'spatial',
    particleDensity: 1.0,
    audioQuality: 'exhigh',
    autoCrossMatch: true,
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
    preferences: { ...DEFAULT_STATE.preferences, ...(parsed.preferences || {}) },
  };
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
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
        const merged = mergeDefaults(parsed);
        setMemCache(sid, merged);
        return structuredClone(merged);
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
    return mergeDefaults(JSON.parse(raw));
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveStore(state, sessionId = null) {
  if (isMultiUserMode()) {
    const sid = normalizeSessionId(sessionId);
    if (!sid) return;
    setMemCache(sid, state);
    try {
      const dir = getSessionsDir();
      ensureDir(dir);
      const filePath = getSessionFilePath(sid);
      const tmpPath = `${filePath}.${process.pid}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
      fs.renameSync(tmpPath, filePath);
      writeCount += 1;
      if (writeCount % 100 === 0) pruneExpiredSessionFiles();
    } catch {
      // keep working in memory even on ephemeral/read-only container filesystems
    }
    return;
  }

  ensureDir(getDataDir());
  const storePath = getStorePath();
  const tmpPath = `${storePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, storePath);
}

export function updateStore(mutator, sessionId = null) {
  const current = loadStore(sessionId);
  const next = mutator(current) || current;
  saveStore(next, sessionId);
  return next;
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
