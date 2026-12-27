// Aether Pulse (v1.8.3) — Algorithmic 3D Spatial Audio & Room Reverb Impulse Generator
// Zero external WAV/IR assets: synthesizes stereo-decorrelated early reflections + air-damped diffuse tails.

export const SPATIAL_PRESETS = {
  off: {
    id: 'off',
    label: '原声',
    dry: 1.0,
    wet: 0.0,
    stereoWidth: 1.0,
    preDelayMs: 0,
    durationSec: 0.35,
    decay: 3.8,
    airDamping: 0.32,
  },
  intimate: {
    id: 'intimate',
    label: '贴耳人声',
    dry: 0.95,
    wet: 0.14,
    stereoWidth: 0.9,
    preDelayMs: 11,
    durationSec: 0.72,
    decay: 3.6,
    airDamping: 0.42,
  },
  theater: {
    id: 'theater',
    label: '全景剧场',
    dry: 0.88,
    wet: 0.28,
    stereoWidth: 1.28,
    preDelayMs: 22,
    durationSec: 1.65,
    decay: 2.75,
    airDamping: 0.5,
  },
  nebula_hall: {
    id: 'nebula_hall',
    label: '星云大厅',
    dry: 0.8,
    wet: 0.42,
    stereoWidth: 1.48,
    preDelayMs: 36,
    durationSec: 2.85,
    decay: 2.15,
    airDamping: 0.58,
    orbitRateHz: 0,
  },
  orbit_8d: {
    id: 'orbit_8d',
    label: '8D 环绕',
    dry: 0.84,
    wet: 0.36,
    stereoWidth: 1.42,
    preDelayMs: 28,
    durationSec: 2.25,
    decay: 2.35,
    airDamping: 0.52,
    orbitRateHz: 0.14,
  },
};

export function resolveSpatialPreset(modeId) {
  return SPATIAL_PRESETS[modeId] || SPATIAL_PRESETS.off;
}

/**
 * Compute smooth 8D head-orbit stereo pan position in [-depth, +depth].
 */
export function computeOrbitPanAngle(timeSec = 0, rateHz = 0.14, depth = 0.76) {
  const r = Math.max(0, Math.min(1.5, Number(rateHz) || 0));
  if (r <= 0.0001) return 0;
  const rawDepth = Number(depth);
  const d = Math.max(0, Math.min(0.95, Number.isFinite(rawDepth) ? rawDepth : 0.76));
  if (d <= 0) return 0;
  const t = Number(timeSec);
  if (!Number.isFinite(t)) return 0;
  return Math.round(Math.sin(t * Math.PI * 2 * r) * d * 10000) / 10000;
}

/**
 * Compute energy-preserving Mid/Side matrix gains for stereo width (0.0 = mono, 1.0 = original, 1.5 = wide).
 */
export function computeMidSideGains(stereoWidth = 1.0) {
  const rawW = Number(stereoWidth);
  const w = Math.max(0, Math.min(1.8, Number.isFinite(rawW) ? rawW : 1.0));
  const norm = Math.sqrt(2 / (1 + w * w));
  return {
    midGain: Math.round(norm * 10000) / 10000,
    sideGain: Math.round(w * norm * 10000) / 10000,
  };
}

// Deterministic Mulberry32 PRNG so room impulse responses are reproducible and unit-testable
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generate a stereo room impulse response (Float32Array pair) with:
 * - Discrete asymmetric early reflections (stereo width & room depth cues)
 * - Exponentially decaying stereo-decorrelated diffuse reverb tail
 * - One-pole air-absorption damping so high frequencies decay naturally faster than lows
 */
export function generateRoomImpulseData(
  sampleRate = 48000,
  { durationSec = 1.65, decay = 2.75, airDamping = 0.5, seed = 1337 } = {}
) {
  const sr = Math.max(8000, Math.min(192000, Math.floor(sampleRate) || 48000));
  const dur = Math.max(0.15, Math.min(4.5, Number(durationSec) || 1.5));
  const length = Math.max(64, Math.floor(sr * dur));
  const left = new Float32Array(length);
  const right = new Float32Array(length);

  const randL = mulberry32(seed);
  const randR = mulberry32(seed ^ 0x9e3779b9);

  // Discrete early reflections (6ms .. 65ms) with slight L/R interaural timing offsets
  const earlyTaps = [
    { msL: 7.2, msR: 9.4, amp: 0.42 },
    { msL: 13.8, msR: 11.6, amp: 0.34 },
    { msL: 21.5, msR: 25.1, amp: 0.26 },
    { msL: 34.0, msR: 30.8, amp: 0.21 },
    { msL: 49.4, msR: 54.2, amp: 0.16 },
  ];
  for (const tap of earlyTaps) {
    const idxL = Math.floor((tap.msL / 1000) * sr);
    const idxR = Math.floor((tap.msR / 1000) * sr);
    if (idxL < length) left[idxL] += tap.amp;
    if (idxR < length) right[idxR] -= tap.amp * 0.94;
  }

  // Diffuse tail with smooth onset fade-in (first 18ms) and one-pole HF air damping
  const fadeSamples = Math.max(1, Math.floor(sr * 0.018));
  const rawDamp = Number(airDamping);
  const damp = Math.max(0.05, Math.min(0.92, Number.isFinite(rawDamp) ? rawDamp : 0.5));
  const rawDec = Number(decay);
  const dec = Math.max(0.8, Math.min(6.0, Number.isFinite(rawDec) ? rawDec : 2.5));
  let lpL = 0;
  let lpR = 0;
  let peak = 0.0001;

  for (let i = 0; i < length; i++) {
    const t = i / length;
    const attack = i < fadeSamples ? i / fadeSamples : 1.0;
    const env = attack * Math.pow(1 - t, dec);
    const nL = (randL() * 2 - 1) * env;
    const nR = (randR() * 2 - 1) * env;
    // Progressive high-frequency absorption as reverb tail ages
    const alpha = Math.min(0.94, damp * (0.35 + 0.65 * t));
    lpL = lpL * alpha + nL * (1 - alpha);
    lpR = lpR * alpha + nR * (1 - alpha);
    left[i] += lpL * 0.62;
    right[i] += lpR * 0.62;
    const aL = Math.abs(left[i]);
    const aR = Math.abs(right[i]);
    if (aL > peak) peak = aL;
    if (aR > peak) peak = aR;
  }

  // Normalize peak to -3 dBFS (0.707) to prevent ConvolverNode clipping
  const scale = 0.707 / peak;
  for (let i = 0; i < length; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }

  return { left, right, length, sampleRate: sr };
}

export function createRoomImpulseBuffer(audioCtx, preset) {
  if (!audioCtx || typeof audioCtx.createBuffer !== 'function') return null;
  const p = typeof preset === 'string' ? resolveSpatialPreset(preset) : preset || SPATIAL_PRESETS.theater;
  const data = generateRoomImpulseData(audioCtx.sampleRate || 48000, p);
  const buf = audioCtx.createBuffer(2, data.length, data.sampleRate);
  buf.getChannelData(0).set(data.left);
  buf.getChannelData(1).set(data.right);
  return buf;
}
