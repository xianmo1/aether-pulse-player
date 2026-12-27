// 24th GPU Particle Universe: Prismatic Glass Fountain / 琉璃光瀑 (v2.8.0)
// Pure CPU reference math mirrored 1:1 in WebGL2 vertex shaders (player & website).
// Combines a pressurized central crystal spire jet, 8 ballistic parabolic liquid-light arcs,
// concentric reflective splash ripple rings, and floating refractive rainbow mist.

export const FOUNTAIN_ARC_COUNT = 8;
export const FOUNTAIN_BASIN_Y = -1.68;

export function evalGlassFountainPoint({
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

  // Layer 0: Pressurized central crystal spire jet surging skyward with bass/beat
  if (layer < 0.24) {
    const flow = ((elev + t * 0.42) % 1 + 1) % 1;
    const peakY = 1.48 + safeBass * 0.55 + safeBeat * 0.45;
    const y = FOUNTAIN_BASIN_Y + flow * (peakY - FOUNTAIN_BASIN_Y);
    const rad = (0.09 + Math.pow(flow, 1.8) * 0.18 + r0 * 0.07) * (1.0 + safeBass * 0.18);
    const spin = ang + flow * 3.5 + t * 0.9;
    return [Math.cos(spin) * rad, y, Math.sin(spin) * rad];
  }

  // Layer 1: 8 symmetric ballistic parabolic liquid-light fountain arcs
  if (layer < 0.64) {
    const arcIdx = Math.floor(Math.max(0, Math.min(FOUNTAIN_ARC_COUNT - 1, elev * FOUNTAIN_ARC_COUNT)));
    const s = ((r0 + t * (0.36 + (arcIdx % 2) * 0.06)) % 1 + 1) % 1; // flight time 0..1
    const arcAngle = (arcIdx * Math.PI * 2) / FOUNTAIN_ARC_COUNT + t * 0.16;
    const spreadAng = arcAngle + Math.sin(ang * 2.0) * 0.07 * s;
    const vOut = (1.58 + (arcIdx % 2 === 0 ? 0.34 : -0.14)) * (1.0 + safeSpec * 0.22 + safeBass * 0.14);
    const vUp = (2.15 + safeBass * 0.45 + safeBeat * 0.38);
    const gravity = 5.35;
    const startY = 1.38 + safeBass * 0.35;
    const radial = 0.14 + vOut * s;
    const y = Math.max(FOUNTAIN_BASIN_Y, startY + vUp * s - 0.5 * gravity * s * s);
    return [Math.cos(spreadAng) * radial, y, Math.sin(spreadAng) * radial];
  }

  // Layer 2: Concentric reflective splash ripple rings + beat impact crown
  if (layer < 0.86) {
    const ripplePhase = ((r0 + t * 0.26) % 1 + 1) % 1;
    const rad = 0.35 + ripplePhase * 2.35;
    const ringWave = Math.sin(rad * 7.5 - t * 4.2) * (0.08 + safeBass * 0.14);
    const splashCrown =
      Math.exp(-Math.pow((rad - 1.55) / 0.32, 2)) * (0.22 + safeBeat * 0.42 + safeSpec * 0.22) * elev;
    const y = FOUNTAIN_BASIN_Y + ringWave + splashCrown;
    const theta = ang + t * 0.12;
    return [Math.cos(theta) * rad, y, Math.sin(theta) * rad];
  }

  // Layer 3: Floating refractive rainbow mist droplets surrounding the fountain
  const mistCycle = ((elev + t * 0.10) % 1 + 1) % 1;
  const rad = (0.75 + r0 * 2.05) * (1.0 + safeSpec * 0.12);
  const theta = ang + t * (0.24 - r0 * 0.08);
  const y = FOUNTAIN_BASIN_Y + 0.25 + mistCycle * 3.55 + Math.sin(t * 1.9 + ang * 2.0) * 0.14;
  return [Math.cos(theta) * rad, y, Math.sin(theta) * rad];
}
