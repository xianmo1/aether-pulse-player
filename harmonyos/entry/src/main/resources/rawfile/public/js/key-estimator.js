// Aether Pulse (v2.2.3) — Real-Time Musical Key Signature & Camelot DJ Wheel Estimator
// Uses Krumhansl-Schmuckler pitch-class profile correlation on a 12-semitone chromagram.

export const NOTE_NAMES = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

// Standard Camelot harmonic mixing codes for Major (B) and Minor (A) indexed by root 0=C..11=B
const CAMELOT_MAJOR = ['8B', '3B', '10B', '5B', '12B', '7B', '2B', '9B', '4B', '11B', '6B', '1B'];
const CAMELOT_MINOR = ['5A', '12A', '7A', '2A', '9A', '4A', '11A', '6A', '1A', '8A', '3A', '10A'];

// Empirical Krumhansl-Kessler tonal hierarchy weights (tonic = index 0)
const MAJOR_PROFILE = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const MINOR_PROFILE = [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];

function pearsonCorrelation(a, b) {
  let ma = 0;
  let mb = 0;
  for (let i = 0; i < 12; i++) {
    ma += a[i];
    mb += b[i];
  }
  ma /= 12;
  mb /= 12;
  let num = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < 12; i++) {
    const xa = a[i] - ma;
    const xb = b[i] - mb;
    num += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  const denom = Math.sqrt(da * db);
  return denom > 1e-9 ? num / denom : 0;
}

const _chromaLutCache = new Map();
const _rotated12 = new Float32Array(12);

function getChromaBinLut(length, sampleRate, fftSize) {
  const key = `${length}|${sampleRate}|${fftSize}`;
  const cached = _chromaLutCache.get(key);
  if (cached) return cached;
  const lut = new Int8Array(length);
  lut.fill(-1);
  const binHz = sampleRate / fftSize;
  for (let i = 1; i < length; i++) {
    const freq = i * binHz;
    if (freq < 65 || freq > 2600) continue; // focus on musical harmonic range C2..E7
    const midi = Math.round(69 + 12 * Math.log2(freq / 440));
    lut[i] = ((midi % 12) + 12) % 12;
  }
  if (_chromaLutCache.size >= 16) {
    const oldest = _chromaLutCache.keys().next().value;
    _chromaLutCache.delete(oldest);
  }
  _chromaLutCache.set(key, lut);
  return lut;
}

/**
 * Project linear FFT magnitude bins into a 12-semitone chromatic pitch-class energy vector (C=0..B=11).
 * Uses a cached bin-to-pitch-class LUT to avoid per-frame Math.log2() calls and supports optional outChroma buffer reuse.
 */
export function spectrumBinsToChroma12(bins = [], sampleRate = 48000, fftSize = 1024, outChroma = null) {
  const chroma = outChroma instanceof Float32Array && outChroma.length >= 12 ? outChroma : new Float32Array(12);
  chroma.fill(0, 0, 12);
  if (!bins || !bins.length) return chroma;
  const srRaw = Number(sampleRate);
  const sr = Number.isFinite(srRaw) && srRaw > 0 ? srRaw : 48000;
  const fftRaw = Number(fftSize);
  const fft = Math.max(128, Number.isFinite(fftRaw) && fftRaw > 0 ? fftRaw : 1024);
  const lut = getChromaBinLut(bins.length, sr, fft);
  for (let i = 1; i < bins.length; i++) {
    const pc = lut[i];
    if (pc < 0) continue;
    const raw = Number(bins[i]);
    if (!Number.isFinite(raw) || raw <= 1e-4) continue;
    chroma[pc] += raw;
  }
  return chroma;
}

/**
 * Estimate the musical key signature (Major/Minor) and Camelot harmonic DJ code from a 12-bin chromagram.
 */
export function estimateMusicalKey(chroma12) {
  if (!chroma12 || chroma12.length < 12) {
    return { key: '--', mode: 'unknown', camelot: '--', confidence: 0 };
  }
  let energy = 0;
  for (let i = 0; i < 12; i++) {
    const v = Number(chroma12[i]);
    if (Number.isFinite(v) && v > 0) energy += v;
  }
  if (energy < 0.05) {
    return { key: '--', mode: 'unknown', camelot: '--', confidence: 0 };
  }

  let bestScore = -2;
  let bestRoot = 0;
  let bestMode = 'major';

  for (let root = 0; root < 12; root++) {
    for (let i = 0; i < 12; i++) {
      const v = Number(chroma12[(i + root) % 12]);
      _rotated12[i] = Number.isFinite(v) && v > 0 ? v : 0;
    }
    const maj = pearsonCorrelation(_rotated12, MAJOR_PROFILE);
    if (maj > bestScore) {
      bestScore = maj;
      bestRoot = root;
      bestMode = 'major';
    }
    const min = pearsonCorrelation(_rotated12, MINOR_PROFILE);
    if (min > bestScore) {
      bestScore = min;
      bestRoot = root;
      bestMode = 'minor';
    }
  }

  const rootName = NOTE_NAMES[bestRoot];
  const camelot = bestMode === 'major' ? CAMELOT_MAJOR[bestRoot] : CAMELOT_MINOR[bestRoot];
  const clamped = Math.max(0, Math.min(1, bestScore));
  return {
    key: `${rootName}${bestMode === 'minor' ? 'm' : ''}`,
    mode: bestMode,
    camelot,
    confidence: Math.round(clamped * 1000) / 1000,
  };
}
