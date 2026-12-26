// Aether Pulse (v2.1.4) — 17th GPU Particle Universe: Auroral Solar Curtain Ribbon (极光幕布)
// Multi-sheet magnetic field-line aurora ribbons shimmering vertically with real-time FFT harmonics.

export const AURORA_CURTAIN_CONFIG = {
  sheets: 3,
  spanX: 3.1,
  baseHeight: 1.85,
  sheetSpacingZ: 0.72,
};

/**
 * Sample a 3D point on one of the shimmering auroral solar curtain ribbons.
 * sheetIdx in {0, 1, 2}, u in [0, 1] along ribbon width, v in [0, 1] vertical altitude along magnetic filament.
 */
export function sampleAuroraCurtainPoint(sheetIdx = 0, u = 0.5, v = 0.5, {
  time = 0,
  bass = 0,
  specVal = 0,
} = {}) {
  const s = Math.max(0, Math.min(2, Math.floor(Number(sheetIdx) || 0)));
  const uu = Math.max(0, Math.min(1, Number(u) || 0));
  const vv = Math.max(0, Math.min(1, Number(v) || 0));

  const xBase = (uu * 2 - 1) * AURORA_CURTAIN_CONFIG.spanX;
  const wave1 = Math.sin(xBase * 1.45 + time * (0.72 + s * 0.14) + s * 2.1) * 0.52;
  const wave2 = Math.cos(xBase * 2.8 - time * 1.1 + s * 1.3) * (0.22 + bass * 0.16);
  const foldZ = (s - 1) * AURORA_CURTAIN_CONFIG.sheetSpacingZ + wave1 + wave2;

  const ribbonDrop = -0.78 + Math.sin(xBase * 1.15 - time * 0.8 + s) * 0.18;
  const height = AURORA_CURTAIN_CONFIG.baseHeight * (0.72 + specVal * 0.85 + bass * 0.25);
  const y = ribbonDrop + Math.pow(vv, 0.85) * height;
  const x = xBase + Math.sin(vv * 3.14159 + time * 1.2 + s) * 0.12;

  return {
    sheet: s,
    altitude: vv,
    pos: [x, y, foldZ],
  };
}
