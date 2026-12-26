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

/**
 * Project linear FFT magnitude bins into a 12-semitone chromatic pitch-class energy vector (C=0..B=11).
 */
export function spectrumBinsToChroma12(bins = [], sampleRate = 48000, fftSize = 1024) {
  const chroma = new Float32Array(12);
  if (!bins || !bins.length) return chroma;
  const binHz = sampleRate / Math.max(128, fftSize);
  for (let i = 1; i < bins.length; i++) {
    const mag = Math.max(0, Number(bins[i]) || 0);
    if (mag <= 1e-4) continue;
    const freq = i * binHz;
    if (freq < 65 || freq > 2600) continue; // focus on musical harmonic range C2..E7
    const midi = Math.round(69 + 12 * Math.log2(freq / 440));
    const pc = ((midi % 12) + 12) % 12;
    chroma[pc] += mag;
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
  for (let i = 0; i < 12; i++) energy += Math.max(0, Number(chroma12[i]) || 0);
  if (energy < 0.05) {
    return { key: '--', mode: 'unknown', camelot: '--', confidence: 0 };
  }

  let bestScore = -2;
  let bestRoot = 0;
  let bestMode = 'major';
  const rotated = new Float32Array(12);

  for (let root = 0; root < 12; root++) {
    for (let i = 0; i < 12; i++) rotated[i] = chroma12[(i + root) % 12];
    const maj = pearsonCorrelation(rotated, MAJOR_PROFILE);
    if (maj > bestScore) {
      bestScore = maj;
      bestRoot = root;
      bestMode = 'major';
    }
    const min = pearsonCorrelation(rotated, MINOR_PROFILE);
    if (min > bestScore) {
      bestScore = min;
      bestRoot = root;
      bestMode = 'minor';
    }
  }

  const rootName = NOTE_NAMES[bestRoot];
  const camelot = bestMode === 'major' ? CAMELOT_MAJOR[bestRoot] : CAMELOT_MINOR[bestRoot];
  return {
    key: `${rootName}${bestMode === 'minor' ? 'm' : ''}`,
    mode: bestMode,
    camelot,
    confidence: Number(Math.max(0, Math.min(1, bestScore)).toFixed(3)),
  };
}
