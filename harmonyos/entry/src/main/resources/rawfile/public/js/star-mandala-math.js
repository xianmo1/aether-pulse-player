// 25th GPU Particle Universe: Celestial Star Mandala / 九曜星曼陀罗 (v2.9.0 — 100 Test Suites Milestone!)
// Pure CPU reference math mirrored 1:1 in WebGL2 vertex shaders (player & website).
// Combines a 9-fold sacred rose-curve crystal core, 9 orbiting celestial planetary jewels ("九曜"),
// an 18-fold counter-rotating stained-glass rosette halo, and ascending stardust filaments.

export const MANDALA_PETAL_FOLD = 9;
export const MANDALA_ORB_COUNT = 9;

export function evalStarMandalaPoint({
  r0 = 0.5,
  ang = 0,
  elev = 0.5,
  layer = 0.1,
  time = 0,
  bass = 0,
  beat = 0,
  specVal = 0,
} = {}) {
  const safeBass = Math.max(0, Number(bass) || 0);
  const safeBeat = Math.max(0, Number(beat) || 0);
  const safeSpec = Math.max(0, Number(specVal) || 0);
  const t = Number(time) || 0;

  // Layer 0: 9-fold sacred rose-curve crystal mandala core
  if (layer < 0.28) {
    const theta = ang + t * 0.22;
    const petal = 0.52 + 0.48 * Math.cos(theta * MANDALA_PETAL_FOLD);
    const rad = (0.35 + r0 * 1.15) * petal * (1.0 + safeBass * 0.24 + safeBeat * 0.20);
    const z = Math.sin(theta * MANDALA_PETAL_FOLD + t * 1.4) * 0.24 * r0 + (elev - 0.5) * 0.18;
    return [Math.cos(theta) * rad, Math.sin(theta) * rad, z];
  }

  // Layer 1: 9 radiant planetary orb jewels ("九曜星") orbiting around the mandala
  if (layer < 0.62) {
    const oIdx = Math.floor(Math.max(0, Math.min(MANDALA_ORB_COUNT - 1, elev * MANDALA_ORB_COUNT)));
    const orbAngle = (oIdx * Math.PI * 2) / MANDALA_ORB_COUNT - t * 0.18;
    const ringR = (1.58 + (oIdx % 2 === 0 ? 0.18 : -0.10)) * (1.0 + safeSpec * 0.16 + safeBass * 0.10);
    const cx = Math.cos(orbAngle) * ringR;
    const cy = Math.sin(orbAngle) * ringR;
    const cz = Math.sin(orbAngle * 2.0 + t * 0.9) * 0.34;
    const jewelR = (0.14 + Math.pow(r0, 0.55) * 0.20) * (1.0 + safeBeat * 0.32 + safeSpec * 0.15);
    const phi = Math.acos(Math.max(-1, Math.min(1, ((elev * 13.7) % 1) * 2 - 1)));
    const az = ang + t * 0.6;
    return [
      cx + jewelR * Math.sin(phi) * Math.cos(az),
      cy + jewelR * Math.cos(phi),
      cz + jewelR * Math.sin(phi) * Math.sin(az),
    ];
  }

  // Layer 2: 18-fold counter-rotating outer stained-glass rosette halo
  if (layer < 0.86) {
    const theta = ang - t * 0.14;
    const lace = Math.abs(Math.sin(theta * MANDALA_PETAL_FOLD));
    const rad = (1.92 + lace * 0.42 + (r0 - 0.5) * 0.14) * (1.0 + safeSpec * 0.18 + safeBass * 0.12);
    const z = Math.cos(theta * 18.0 - t * 1.2) * 0.22 + (elev - 0.5) * 0.28;
    return [Math.cos(theta) * rad, Math.sin(theta) * rad, z];
  }

  // Layer 3: Ascending spiraling golden stardust filaments behind the mandala
  const rise = ((elev + t * 0.09) % 1 + 1) % 1;
  const swirl = ang + t * 0.26 + rise * 2.1;
  const rad = 0.85 + r0 * 1.95;
  const y = -1.95 + rise * 3.9;
  return [Math.cos(swirl) * rad, y, Math.sin(swirl) * rad - 0.55];
}
