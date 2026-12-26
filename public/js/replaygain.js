// Aether Pulse (v2.2.5) — Audiophile ReplayGain Tag Parser & Peak-Protected Linear Gain Computer
// Safely normalizes local FLAC/MP3/M4A loudness from REPLAYGAIN_TRACK_GAIN / REPLAYGAIN_TRACK_PEAK tags without clipping.

export function parseReplayGainDb(raw) {
  if (raw === null || raw === undefined) return null;
  const m = String(raw).trim().match(/^([+-]?\d+(?:\.\d+)?)\s*(?:dB)?$/i);
  if (!m) return null;
  const val = Number(m[1]);
  if (!Number.isFinite(val)) return null;
  return Math.max(-24, Math.min(24, Number(val.toFixed(2))));
}

export function parseReplayGainPeak(raw) {
  if (raw === null || raw === undefined) return null;
  const val = Number(String(raw).trim());
  if (!Number.isFinite(val) || val <= 0) return null;
  return Math.min(4.0, Number(val.toFixed(6)));
}

/**
 * Compute clipping-safe linear gain multiplier from ReplayGain metadata.
 * When preventClipping is enabled and peak is known, caps gain so linearGain * peak <= ceiling (0.99).
 */
export function computeReplayGainLinear({
  trackGainDb = null,
  albumGainDb = null,
  trackPeak = null,
  albumPeak = null,
  mode = 'track',
  preampDb = 0,
  preventClipping = true,
  ceiling = 0.99,
} = {}) {
  const chosenDb = mode === 'album'
    ? (albumGainDb ?? trackGainDb)
    : (trackGainDb ?? albumGainDb);
  const chosenPeak = mode === 'album'
    ? (albumPeak ?? trackPeak)
    : (trackPeak ?? albumPeak);

  if (chosenDb === null || chosenDb === undefined || !Number.isFinite(Number(chosenDb))) {
    return { applied: false, gainDb: 0, linearGain: 1.0, peakLimited: false };
  }

  const totalDb = Math.max(-24, Math.min(18, Number(chosenDb) + (Number(preampDb) || 0)));
  let linear = Math.pow(10, totalDb / 20);
  let peakLimited = false;

  if (preventClipping && chosenPeak && Number(chosenPeak) > 0) {
    const maxSafe = Math.max(0.1, Number(ceiling) || 0.99) / Number(chosenPeak);
    if (linear > maxSafe) {
      linear = maxSafe;
      peakLimited = true;
    }
  }

  return {
    applied: true,
    gainDb: Number((20 * Math.log10(Math.max(1e-6, linear))).toFixed(2)),
    linearGain: Number(Math.max(0.05, Math.min(4.0, linear)).toFixed(4)),
    peakLimited,
  };
}
