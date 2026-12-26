// Aether Pulse (v2.1.7) — 19th GPU Particle Universe: Celestial Standing-Wave Harp (星弦竖琴)
// 24 vertical FFT-driven luminous strings vibrating in realistic standing-wave modes inside a curved crystal harp arch.

export const HARP_CONFIG = {
  stringCount: 24,
  spanX: 2.55,
  baseY: -1.45,
};

/**
 * Evaluate the curved upper arch height for horizontal normalized position u in [0, 1].
 */
export function harpArchTopY(u = 0) {
  const uu = Math.max(0, Math.min(1, Number(u) || 0));
  // Classic graceful concert-harp S-curve neck: tall bass pillar on left tapering smoothly to treble on right
  return 1.65 - 1.38 * Math.pow(uu, 0.72) + Math.sin(uu * Math.PI * 1.4) * 0.28;
}

/**
 * Sample a particle on string index sIdx in [0, stringCount-1] at normalized height v in [0, 1],
 * vibrating transversely in fundamental + 2nd harmonic standing-wave modes anchored strictly at both endpoints (v=0 and v=1).
 */
export function sampleHarpStringPoint(sIdx = 0, v = 0.5, {
  time = 0,
  specVal = 0.5,
  bass = 0,
} = {}) {
  const idx = Math.max(0, Math.min(HARP_CONFIG.stringCount - 1, Math.floor(Number(sIdx) || 0)));
  const u = idx / (HARP_CONFIG.stringCount - 1);
  const vv = Math.max(0, Math.min(1, Number(v) || 0));

  const x0 = (u * 2 - 1) * HARP_CONFIG.spanX;
  const topY = harpArchTopY(u);
  const y = HARP_CONFIG.baseY + vv * (topY - HARP_CONFIG.baseY);

  // Standing-wave envelope vanishes strictly at endpoints v=0 and v=1!
  const freq = 5.5 + idx * 0.72;
  const amp = (0.04 + Math.max(0, Number(specVal) || 0) * 0.24 + bass * 0.06) * (1.15 - u * 0.45);
  const mode1 = Math.sin(vv * Math.PI) * Math.sin(time * freq + idx * 0.8);
  const mode2 = Math.sin(vv * Math.PI * 2) * Math.cos(time * freq * 1.9 + idx) * 0.28;
  const dispX = (mode1 + mode2) * amp;
  const dispZ = Math.sin(vv * Math.PI) * Math.cos(time * freq * 0.9 + idx * 1.1) * amp * 0.65;

  return {
    stringIndex: idx,
    displacement: Math.hypot(dispX, dispZ),
    pos: [x0 + dispX, y, dispZ],
  };
}
