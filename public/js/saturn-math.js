// Aether Pulse (v2.1.1) — 16th GPU Particle Universe: Celestial Double-Ring Saturn (星环土星)
// Banded planetary sphere + Keplerian differential double ring with authentic Cassini Division gap + shepherd moonlets.

export const SATURN_GEOMETRY = {
  planetRadius: 0.92,
  innerRingMin: 1.24,
  innerRingMax: 1.72,
  cassiniInner: 1.72,
  cassiniOuter: 1.92,
  outerRingMin: 1.92,
  outerRingMax: 2.58,
  axialTiltRad: 0.466, // ~26.7 degrees real Saturn obliquity
};

/**
 * Sample a point on Saturn's equatorial ring plane (respecting the Cassini Division gap).
 * ringSlot in [0, 1): < 0.52 maps to Inner B-Ring, >= 0.52 maps to Outer A-Ring.
 */
export function sampleSaturnRingPoint(ringSlot, angle, {
  time = 0,
  bass = 0,
  thickness = 0.04,
  elevRand = 0.5,
} = {}) {
  const s = Math.max(0, Math.min(0.999999, Number(ringSlot) || 0));
  const isOuter = s >= 0.52;
  const localT = isOuter ? (s - 0.52) / 0.48 : s / 0.52;
  const baseR = isOuter
    ? SATURN_GEOMETRY.outerRingMin + localT * (SATURN_GEOMETRY.outerRingMax - SATURN_GEOMETRY.outerRingMin)
    : SATURN_GEOMETRY.innerRingMin + localT * (SATURN_GEOMETRY.innerRingMax - SATURN_GEOMETRY.innerRingMin);

  // Keplerian angular speed omega ~ r^(-1.5)
  const omega = 0.55 / Math.pow(baseR, 1.5);
  const theta = (Number(angle) || 0) + time * omega;
  const r = baseR * (1 + Math.max(0, Number(bass) || 0) * 0.08);
  const y = (elevRand - 0.5) * thickness;

  // Apply 26.7-degree axial obliquity tilt
  const ct = Math.cos(SATURN_GEOMETRY.axialTiltRad);
  const st = Math.sin(SATURN_GEOMETRY.axialTiltRad);
  const x0 = Math.cos(theta) * r;
  const z0 = Math.sin(theta) * r;
  return {
    radius: r,
    inCassiniGap: r > SATURN_GEOMETRY.cassiniInner && r < SATURN_GEOMETRY.cassiniOuter,
    isOuter,
    pos: [x0, y * ct - z0 * st, y * st + z0 * ct],
  };
}

/**
 * Sample a point on Saturn's oblate banded gas-giant sphere (equatorial bulge ~10%).
 */
export function sampleSaturnCorePoint(u, v, { time = 0, bass = 0 } = {}) {
  const theta = (Number(u) || 0) * Math.PI * 2 + time * 0.25;
  const cosPhi = Math.max(-1, Math.min(1, (Number(v) || 0.5) * 2 - 1));
  const sinPhi = Math.sqrt(Math.max(0, 1 - cosPhi * cosPhi));
  const rEq = SATURN_GEOMETRY.planetRadius * (1 + Math.max(0, Number(bass) || 0) * 0.14);
  const rPol = rEq * 0.90;
  return [
    rEq * sinPhi * Math.cos(theta),
    rPol * cosPhi,
    rEq * sinPhi * Math.sin(theta),
  ];
}
