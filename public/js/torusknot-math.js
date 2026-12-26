// Aether Pulse (v2.1.0) — 15th GPU Particle Universe: Braided 3D Torus Knot Mobius (莫比乌斯环)
// Parametric (p=3, q=5) torus knot spine with twisted Mobius ribbon cross-section pulsing with audio harmonics.

export const TORUS_KNOT_DEFAULTS = {
  p: 3,
  q: 5,
  majorR: 1.45,
  minorR: 0.52,
  ribbonHalfWidth: 0.24,
};

/**
 * Evaluate a point on the (p, q) 3D torus knot spine at parameter theta in [0, 2*PI).
 */
export function evaluateTorusKnotSpine(theta, {
  p = TORUS_KNOT_DEFAULTS.p,
  q = TORUS_KNOT_DEFAULTS.q,
  majorR = TORUS_KNOT_DEFAULTS.majorR,
  minorR = TORUS_KNOT_DEFAULTS.minorR,
} = {}) {
  const pt = p * theta;
  const qt = q * theta;
  const r = majorR + minorR * Math.cos(qt);
  return [
    r * Math.cos(pt),
    minorR * Math.sin(qt) * 1.15,
    r * Math.sin(pt),
  ];
}

/**
 * Sample a twisted Mobius ribbon particle around the (p, q) torus knot spine.
 * u in [0, 1) traverses the closed knot; v in [-1, 1] spans across the half-twisted Mobius ribbon width.
 */
export function sampleTorusKnotRibbon(u, v = 0, {
  time = 0,
  bass = 0,
  p = TORUS_KNOT_DEFAULTS.p,
  q = TORUS_KNOT_DEFAULTS.q,
  majorR = TORUS_KNOT_DEFAULTS.majorR,
  minorR = TORUS_KNOT_DEFAULTS.minorR,
  ribbonHalfWidth = TORUS_KNOT_DEFAULTS.ribbonHalfWidth,
} = {}) {
  const theta = (Number(u) || 0) * Math.PI * 2;
  const eps = 0.002;
  const c = evaluateTorusKnotSpine(theta, { p, q, majorR, minorR });
  const cNext = evaluateTorusKnotSpine(theta + eps, { p, q, majorR, minorR });

  // Approximate unit tangent
  let tx = cNext[0] - c[0];
  let ty = cNext[1] - c[1];
  let tz = cNext[2] - c[2];
  const tLen = Math.hypot(tx, ty, tz) || 1;
  tx /= tLen; ty /= tLen; tz /= tLen;

  // Normal-like radial vector orthogonalized against tangent
  const cLen = Math.hypot(c[0], c[1], c[2]) || 1;
  let nx = c[0] / cLen;
  let ny = c[1] / cLen;
  let nz = c[2] / cLen;
  const dot = nx * tx + ny * ty + nz * tz;
  nx -= dot * tx; ny -= dot * ty; nz -= dot * tz;
  const nLen = Math.hypot(nx, ny, nz) || 1;
  nx /= nLen; ny /= nLen; nz /= nLen;

  // Binormal = tangent x normal
  const bx = ty * nz - tz * ny;
  const by = tz * nx - tx * nz;
  const bz = tx * ny - ty * nx;

  // Odd half-twist (1.5 * theta) gives genuine non-orientable Mobius ribbon sweep along the braid
  const twist = theta * 1.5 + time * 0.9;
  const w = Math.max(-1, Math.min(1, Number(v) || 0)) * ribbonHalfWidth * (1 + Math.max(0, Number(bass) || 0) * 0.5);
  const ct = Math.cos(twist);
  const st = Math.sin(twist);

  return [
    c[0] + (nx * ct + bx * st) * w,
    c[1] + (ny * ct + by * st) * w,
    c[2] + (nz * ct + bz * st) * w,
  ];
}
