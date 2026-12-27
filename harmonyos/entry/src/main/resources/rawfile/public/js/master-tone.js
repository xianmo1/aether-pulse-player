// Aether Pulse (v2.8.2) — Studio Baxandall Single-Knob Tone Tilt Equalizer
// Pivots broad low-shelf (340 Hz) and high-shelf (2100 Hz) symmetrically in opposite directions
// around 850 Hz so one gesture shifts seamlessly between Analog Warmth (-6 dB) and Crystal Air (+6 dB).

export const TILT_LOW_FREQ_HZ = 340;
export const TILT_HIGH_FREQ_HZ = 2100;
export const TILT_MAX_DB = 6.0;

export function clampTiltDb(tiltDb = 0) {
  const n = Number(tiltDb);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(-TILT_MAX_DB, Math.min(TILT_MAX_DB, n));
  return Math.abs(clamped) < 0.15 ? 0 : Number(clamped.toFixed(1));
}

export function computeBaxandallTiltParams(tiltDb = 0) {
  const t = clampTiltDb(tiltDb);
  // Positive tilt = brighter/airier (high +, low -); Negative tilt = warmer/analog (low +, high -)
  const lowGainDb = Number((-t).toFixed(2));
  const highGainDb = Number(t.toFixed(2));
  let label = '平直 0.0dB';
  if (t <= -0.15) label = `温暖 ${t.toFixed(1)}dB`;
  else if (t >= 0.15) label = `通透 +${t.toFixed(1)}dB`;

  return {
    tiltDb: t,
    lowFreqHz: TILT_LOW_FREQ_HZ,
    highFreqHz: TILT_HIGH_FREQ_HZ,
    lowGainDb,
    highGainDb,
    label,
  };
}
