// Aether Pulse (v2.0.7) — Sub-Harmonic Psychoacoustic Bass Exciter & Mastering Soft-Clipper
// Synthesizes warm 2nd & 3rd harmonics from <115 Hz sub-bass so laptop speakers & earbuds perceive rich punchy bass without digital clipping.

export const BASS_EXCITER_DEFAULTS = {
  crossoverHz: 115,
  dcBlockHz: 48,
  drive: 2.6,
  wetMix: 0.34,
};

/**
 * Generate an asymmetric warm tube-style saturation curve for WaveShaperNode.
 * Slight asymmetry introduces musical 2nd-order harmonics alongside 3rd-order odd harmonics,
 * and exact zero-crossing at x=0 guarantees zero DC offset on silence.
 */
export function buildSubHarmonicCurve(drive = BASS_EXCITER_DEFAULTS.drive, samples = 1025) {
  const n = Math.max(65, (Math.floor(samples) | 1));
  const curve = new Float32Array(n);
  const d = Math.max(0.2, Math.min(8.0, Number(drive) || BASS_EXCITER_DEFAULTS.drive));
  const norm = Math.tanh(d);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    // Asymmetric polynomial + tanh blend, strictly anchored to f(0) = 0
    const shaped = (Math.tanh(d * x) + 0.14 * d * x * x * Math.exp(-x * x * 2.5)) / (norm + 0.14 * d * Math.exp(-2.5));
    curve[i] = Math.max(-1, Math.min(1, shaped));
  }
  curve[(n - 1) >> 1] = 0;
  return curve;
}

/**
 * Generate a gentle transparent mastering soft-clipper curve that prevents harsh digital >0dBFS clipping.
 */
export function buildMasteringSoftClipCurve(knee = 1.15, samples = 1025) {
  const n = Math.max(65, (Math.floor(samples) | 1));
  const curve = new Float32Array(n);
  const k = Math.max(0.5, Math.min(3.0, Number(knee) || 1.15));
  const scale = Math.tanh(k);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * k) / scale;
  }
  curve[(n - 1) >> 1] = 0;
  return curve;
}

/**
 * Compute harmonic distortion energy metrics for a pure sine wave passed through a WaveShaper curve.
 */
export function measureExciterHarmonics(curve, inputAmp = 0.6) {
  const n = curve.length;
  const N = 256;
  let dc = 0;
  let fundSin = 0;
  let fundCos = 0;
  let h2Sin = 0;
  let h2Cos = 0;
  let h3Sin = 0;
  let h3Cos = 0;
  let peakOut = 0;
  for (let i = 0; i < N; i++) {
    const ph = (i / N) * Math.PI * 2;
    const x = Math.max(-1, Math.min(1, Math.sin(ph) * inputAmp));
    const idx = Math.min(n - 1, Math.max(0, Math.round(((x + 1) * 0.5) * (n - 1))));
    const y = curve[idx];
    peakOut = Math.max(peakOut, Math.abs(y));
    dc += y;
    fundSin += y * Math.sin(ph);
    fundCos += y * Math.cos(ph);
    h2Sin += y * Math.sin(2 * ph);
    h2Cos += y * Math.cos(2 * ph);
    h3Sin += y * Math.sin(3 * ph);
    h3Cos += y * Math.cos(3 * ph);
  }
  const fundamental = (2 / N) * Math.hypot(fundSin, fundCos);
  const secondHarmonic = (2 / N) * Math.hypot(h2Sin, h2Cos);
  const thirdHarmonic = (2 / N) * Math.hypot(h3Sin, h3Cos);
  return {
    dcOffset: dc / N,
    peakOut,
    fundamental,
    secondHarmonic,
    thirdHarmonic,
  };
}
