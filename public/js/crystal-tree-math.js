// 21st GPU Particle Universe: Crystal Prism Tree / 琉璃生命树 (v2.5.0)
// Pure CPU reference math mirrored 1:1 in WebGL2 vertex shaders (player & website).
// Combines a spiraling fluted crystal trunk & root flare, 6 radial arching canopy branches,
// beat-blooming bioluminescent blossom crowns, and gently drifting starlight fireflies.

export const CRYSTAL_TREE_BRANCH_COUNT = 6;

export function evalCrystalTreePoint({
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

  // Layer 0: Fluted spiraling crystal trunk + flaring roots
  if (layer < 0.24) {
    const h = Math.max(0, Math.min(1, r0));
    const y = -1.9 + h * 2.25; // -1.9 -> +0.35
    const rootFlare = Math.pow(Math.max(0, 1 - h * 2.6), 2.0) * 0.65;
    const crownFlare = Math.pow(Math.max(0, (h - 0.72) / 0.28), 2.0) * 0.22;
    const flute = 1 + Math.sin(ang * 6 + h * 4.5) * 0.12;
    const radius = (0.14 + (1 - h) * 0.18 + rootFlare + crownFlare) * flute * (1 + safeBass * 0.12);
    const twist = ang + h * 1.4 + t * 0.18;
    return [Math.cos(twist) * radius, y, Math.sin(twist) * radius];
  }

  // Layer 1: 6 radial arching Fibonacci branches
  if (layer < 0.56) {
    const bIdx = Math.floor(Math.max(0, Math.min(CRYSTAL_TREE_BRANCH_COUNT - 1, elev * CRYSTAL_TREE_BRANCH_COUNT)));
    const bFrac = Math.max(0, Math.min(1, r0));
    const baseAngle = (bIdx * Math.PI * 2) / CRYSTAL_TREE_BRANCH_COUNT + t * 0.18 + Math.sin(t * 0.7 + bIdx) * 0.05;
    const sway = Math.sin(t * 1.4 + bIdx * 1.7 + bFrac * 3.0) * 0.08 * bFrac;
    const reach = (0.16 + bFrac * 1.72) * (1 + safeSpec * 0.14);
    const archY = 0.25 + Math.sin(bFrac * Math.PI * 0.68) * 1.38 + (bIdx % 2 === 0 ? 0.12 : -0.06) * bFrac;
    const spread = (1 - bFrac * 0.65) * 0.11;
    const x = Math.cos(baseAngle) * reach + Math.cos(ang) * spread + sway;
    const z = Math.sin(baseAngle) * reach + Math.sin(ang) * spread;
    return [x, archY, z];
  }

  // Layer 2: Bioluminescent canopy blossom crowns (6 branch tips + apex)
  if (layer < 0.88) {
    const cIdx = Math.floor(Math.max(0, Math.min(CRYSTAL_TREE_BRANCH_COUNT, elev * (CRYSTAL_TREE_BRANCH_COUNT + 1))));
    const bloom = 1 + safeBass * 0.30 + safeBeat * 0.26 + safeSpec * 0.18;
    let cx = 0;
    let cy = 1.92;
    let cz = 0;
    if (cIdx < CRYSTAL_TREE_BRANCH_COUNT) {
      const baseAngle = (cIdx * Math.PI * 2) / CRYSTAL_TREE_BRANCH_COUNT + t * 0.18;
      cx = Math.cos(baseAngle) * 1.62;
      cy = 1.48 + (cIdx % 2 === 0 ? 0.14 : -0.08);
      cz = Math.sin(baseAngle) * 1.62;
    }
    const shellR = (0.28 + Math.pow(r0, 0.55) * 0.66) * bloom;
    const phi = Math.acos(Math.max(-1, Math.min(1, ((elev * 7.31) % 1) * 2 - 1)));
    const theta = ang + t * 0.25;
    return [
      cx + shellR * Math.sin(phi) * Math.cos(theta),
      cy + shellR * Math.cos(phi) * 0.72,
      cz + shellR * Math.sin(phi) * Math.sin(theta),
    ];
  }

  // Layer 3: Drifting starlight leaves & fireflies orbiting the crystal tree
  const orbitA = ang + t * (0.28 + r0 * 0.22);
  const orbitR = 1.15 + r0 * 1.65;
  const yCycle = ((elev - t * 0.08) % 1 + 1) % 1;
  const y = -1.75 + yCycle * 3.85 + Math.sin(t * 2.1 + ang * 3.0) * 0.12;
  return [Math.cos(orbitA) * orbitR, y, Math.sin(orbitA) * orbitR];
}
