import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function getDataDir() {
  if (process.env.AETHER_DATA_DIR) {
    return path.resolve(process.env.AETHER_DATA_DIR);
  }
  return path.join(__dirname, '..', 'data');
}

function getStorePath() {
  return path.join(getDataDir(), 'session.json');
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

function ensureDir() {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadStore() {
  ensureDir();
  const storePath = getStorePath();
  if (!fs.existsSync(storePath)) {
    return structuredClone(DEFAULT_STATE);
  }
  try {
    const raw = fs.readFileSync(storePath, 'utf8');
    const parsed = JSON.parse(raw);
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
      netease: { ...DEFAULT_STATE.netease, ...(parsed.netease || {}) },
      qq: { ...DEFAULT_STATE.qq, ...(parsed.qq || {}) },
      kugou: { ...DEFAULT_STATE.kugou, ...(parsed.kugou || {}) },
      preferences: { ...DEFAULT_STATE.preferences, ...(parsed.preferences || {}) },
    };
  } catch {
    return structuredClone(DEFAULT_STATE);
  }
}

export function saveStore(state) {
  ensureDir();
  const storePath = getStorePath();
  const tmpPath = `${storePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(state, null, 2), 'utf8');
  fs.renameSync(tmpPath, storePath);
}

export function updateStore(mutator) {
  const current = loadStore();
  const next = mutator(current) || current;
  saveStore(next);
  return next;
}
