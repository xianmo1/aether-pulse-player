// Aether Pulse (v2.2.0) — 20th GPU Particle Universe: Celestial Astrolabe Armillary Sphere (星象浑天仪)
// 4 nested 3D gimbaled astronomical rings (Equatorial, Ecliptic, Meridian, Horizon) + zodiac ticks + pulsing solar core.

export const ASTROLABE_RINGS = [
  { id: 'equatorial', radius: 1.25, speedX: 0.22, speedY: 0.42, speedZ: 0.12 },
  { id: 'ecliptic', radius: 1.62, speedX: -0.30, speedY: 0.18, speedZ: 0.36 },
  { id: 'meridian', radius: 1.98, speedX: 0.38, speedY: -0.26, speedZ: 0.14 },
  { id: 'horizon', radius: 2.34, speedX: -0.14, speedY: 0.32, speedZ: -0.28 },
];

function rot3(p, ax, ay, az) {
  let [x, y, z] = p;
  const cx = Math.cos(ax), sx = Math.sin(ax);
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  const cy = Math.cos(ay), sy = Math.sin(ay);
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  const cz = Math.cos(az), sz = Math.sin(az);
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

/**
 * Sample a point on one of the 4 concentric 3D gimbaled armillary sphere rings.
 */
export function sampleAstrolabeRingPoint(ringIndex = 0, angle = 0, {
  time = 0,
  bass = 0,
  bandThickness = 0.06,
  elevRand = 0.5,
} = {}) {
  const idx = Math.max(0, Math.min(ASTROLABE_RINGS.length - 1, Math.floor(Number(ringIndex) || 0)));
  const ring = ASTROLABE_RINGS[idx];
  const r = ring.radius * (1 + Math.max(0, Number(bass) || 0) * 0.10);
  const local = [
    Math.cos(angle) * r,
    (elevRand - 0.5) * bandThickness,
    Math.sin(angle) * r,
  ];
  const pos = rot3(local, time * ring.speedX + idx * 0.6, time * ring.speedY, time * ring.speedZ + idx * 0.4);
  return {
    ringId: ring.id,
    radius: r,
    pos,
  };
}
