// Aether Pulse (v2.2.1) — Smart DJ BPM-Aware Equal-Power Crossfade Transition Planner
// Computes tempo compatibility (including half/double-time harmonic matches) and equal-power cos/sin crossfade curves.

/**
 * Evaluate tempo compatibility between two tracks, recognizing half-time / double-time harmonic matches.
 */
export function computeBpmCompatibility(bpmA = 110, bpmB = 110) {
  const a = Math.max(40, Math.min(240, Number(bpmA) || 110));
  const b = Math.max(40, Math.min(240, Number(bpmB) || 110));
  const candidates = [b, b * 2, b * 0.5];
  let bestDeltaPct = Infinity;
  let matchType = 'direct';
  candidates.forEach((cand, idx) => {
    const pct = Math.abs(a - cand) / Math.max(1, a);
    if (pct < bestDeltaPct) {
      bestDeltaPct = pct;
      matchType = idx === 0 ? 'direct' : idx === 1 ? 'double_time' : 'half_time';
    }
  });
  const score = Math.max(0, Math.min(1, 1 - bestDeltaPct / 0.28));
  return {
    score: Number(score.toFixed(4)),
    deltaPct: Number((bestDeltaPct * 100).toFixed(2)),
    matchType,
  };
}

/**
 * Compute equal-power crossfade gain pair (outGain^2 + inGain^2 === 1) for progress t in [0, 1].
 */
export function equalPowerCrossfadeGains(progress = 0.5) {
  const t = Math.max(0, Math.min(1, Number(progress) || 0));
  const angle = t * Math.PI * 0.5;
  return {
    outGain: Number(Math.cos(angle).toFixed(6)),
    inGain: Number(Math.sin(angle).toFixed(6)),
  };
}

/**
 * Recommend an optimal crossfade duration (seconds) tailored to track BPM compatibility and track length.
 */
export function computeSmartCrossfadePlan({
  currentBpm = 115,
  nextBpm = 118,
  baseFadeSec = 3.0,
  trackDurationSec = 180,
} = {}) {
  const compat = computeBpmCompatibility(currentBpm, nextBpm);
  const base = Math.max(0.5, Math.min(8, Number(baseFadeSec) || 3.0));
  // Harmonious BPMs earn a lush extended blend; abrupt tempo jumps use a tight clean cut
  const mult = compat.score >= 0.78 ? 1.45 : compat.score >= 0.45 ? 1.0 : 0.65;
  const dur = Math.max(1, Number(trackDurationSec) || 180);
  const maxSafeFade = Math.max(0.3, dur * 0.22);
  const desired = Math.max(0.8, Math.min(7.5, base * mult));
  const fadeSec = Math.round(Math.min(maxSafeFade, desired) * 100) / 100;
  return {
    fadeSec,
    compatibility: compat,
    curve: 'equal_power',
    label: compat.score >= 0.78 ? '同拍无缝融合' : compat.score >= 0.45 ? '平滑过渡' : '干脆切歌',
  };
}
