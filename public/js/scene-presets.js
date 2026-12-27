// Aether Pulse (v1.8.6) — Curated Visual/Audio Scene Presets & Shareable Scene Codes

export const SCENE_PRESETS = {
  nebula_cinema: {
    id: 'nebula_cinema',
    label: '深空影院',
    preset: 'supernova',
    theme: 'auto',
    cameraMode: 'drift',
    spatialMode: 'theater',
    glassMode: 'balanced',
    lyricSculpt: true,
    fluidTrails: true,
    prismBloom: true,
  },
  cyber_terrain: {
    id: 'cyber_terrain',
    label: '赛博山脉',
    preset: 'terrain',
    theme: 'mood',
    cameraMode: 'beat_snap',
    spatialMode: 'nebula_hall',
    glassMode: 'clear',
    lyricSculpt: true,
    fluidTrails: true,
    prismBloom: true,
  },
  cover_gallery: {
    id: 'cover_gallery',
    label: '封面画廊',
    preset: 'covercloud',
    theme: 'auto',
    cameraMode: 'orbit',
    spatialMode: 'intimate',
    glassMode: 'tinted',
    lyricSculpt: false,
    fluidTrails: true,
    prismBloom: true,
  },
  zen_sakura: {
    id: 'zen_sakura',
    label: '琉璃花禅',
    preset: 'sakura',
    theme: 'aurora',
    cameraMode: 'dolly',
    spatialMode: 'nebula_hall',
    glassMode: 'clear',
    lyricSculpt: true,
    fluidTrails: true,
    prismBloom: true,
  },
  eco_focus: {
    id: 'eco_focus',
    label: '极简省电',
    preset: 'quantum',
    theme: 'cyber',
    cameraMode: 'drift',
    spatialMode: 'off',
    glassMode: 'balanced',
    lyricSculpt: false,
    fluidTrails: false,
    prismBloom: false,
  },
};

const VALID_PRESETS = new Set([
  'supernova', 'galaxy', 'dna', 'quantum', 'portal', 'blackhole', 'phoenix', 'sakura', 'covercloud', 'terrain', 'tesseract', 'jellyfish', 'lotus', 'lorenz', 'torusknot', 'saturn', 'aurora_curtain', 'hourglass', 'harp', 'astrolabe', 'crystal_tree', 'coral_reef', 'flux_torus', 'glass_fountain', 'star_mandala',
]);
const VALID_THEMES = new Set(['auto', 'mood', 'cyber', 'solaris', 'aurora', 'crimson']);
const VALID_CAMS = new Set(['drift', 'orbit', 'dolly', 'beat_snap']);
const VALID_SPATIAL = new Set(['off', 'intimate', 'theater', 'nebula_hall', 'orbit_8d']);
const VALID_GLASS = new Set(['clear', 'balanced', 'tinted']);

function toBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64) {
  const norm = String(b64 || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function sanitizeSceneConfig(raw = {}) {
  const rawDensity = Number(raw.density);
  return {
    preset: VALID_PRESETS.has(raw.preset) ? raw.preset : 'supernova',
    theme: VALID_THEMES.has(raw.theme) ? raw.theme : 'auto',
    cameraMode: VALID_CAMS.has(raw.cameraMode) ? raw.cameraMode : 'drift',
    spatialMode: VALID_SPATIAL.has(raw.spatialMode) ? raw.spatialMode : 'off',
    glassMode: VALID_GLASS.has(raw.glassMode) ? raw.glassMode : 'balanced',
    lyricSculpt: raw.lyricSculpt !== false,
    fluidTrails: raw.fluidTrails !== false,
    prismBloom: raw.prismBloom !== false,
    density: Math.max(0.3, Math.min(1.0, Number.isFinite(rawDensity) ? rawDensity : 0.85)),
  };
}

export function encodeSceneCode(cfg = {}) {
  const clean = sanitizeSceneConfig(cfg);
  return `AETHER1:${toBase64Url(JSON.stringify(clean))}`;
}

export function decodeSceneCode(code = '') {
  const s = String(code || '').trim();
  if (!s.startsWith('AETHER1:') || s.length > 1024) return null;
  try {
    const parsed = JSON.parse(fromBase64Url(s.slice(8)));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return sanitizeSceneConfig(parsed);
  } catch {
    return null;
  }
}
