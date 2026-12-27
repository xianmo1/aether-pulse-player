// 22nd GPU Particle Universe: Bioluminescent Coral Reef / 琉璃珊瑚海 (v2.6.0)
// Pure CPU reference math mirrored 1:1 in WebGL2 vertex shaders (player & website).
// Combines an undulating caustic reef bed, 7 swaying fluted sea-fan coral fronds,
// 5 beat-pulsing sea anemone crowns, and rising bioluminescent lagoon bubbles.

export const CORAL_FAN_COUNT = 7;
export const ANEMONE_CLUSTER_COUNT = 5;

export function evalCoralReefPoint({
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

  // Layer 0: Undulating caustic reef terrace bed
  if (layer < 0.28) {
    const rad = Math.sqrt(Math.max(0, Math.min(1, r0))) * 2.55;
    const theta = ang + t * 0.08;
    const x = Math.cos(theta) * rad;
    const z = Math.sin(theta) * rad;
    const ripple =
      Math.sin(x * 1.9 + t * 1.15) * 0.14 +
      Math.cos(z * 1.7 - t * 0.95) * 0.12 +
      safeBass * 0.14 * Math.cos(rad * 2.4 - t * 2.0);
    const y = -1.65 + ripple + (1.0 - Math.min(1, rad / 2.6)) * 0.26;
    return [x, y, z];
  }

  // Layer 1: 7 swaying fluted sea-fan coral fronds arranged around the lagoon basin
  if (layer < 0.64) {
    const fIdx = Math.floor(Math.max(0, Math.min(CORAL_FAN_COUNT - 1, elev * CORAL_FAN_COUNT)));
    const h = Math.max(0, Math.min(1, r0));
    const baseAngle = (fIdx * Math.PI * 2) / CORAL_FAN_COUNT + t * 0.08;
    const baseDist = 0.85 + (fIdx % 2 === 0 ? 0.45 : 0.08);
    const bx = Math.cos(baseAngle) * baseDist;
    const bz = Math.sin(baseAngle) * baseDist;
    const fanHeight = (1.65 + (fIdx % 3) * 0.28) * (1.0 + safeSpec * 0.18 + safeBass * 0.12);
    const fanSpread = (0.12 + Math.pow(h, 0.72) * 0.85) * (1.0 + safeSpec * 0.15);
    const ruffle = Math.sin(ang * 5.0 + h * 4.0 + fIdx) * 0.14 * h;
    const currentSway = Math.sin(t * 1.35 + fIdx * 1.2 + h * 2.6) * 0.18 * h;
    const tangentX = -Math.sin(baseAngle);
    const tangentZ = Math.cos(baseAngle);
    const bladeOffset = Math.cos(ang) * fanSpread;
    const depthCurl = Math.sin(ang) * 0.16 * h + ruffle;
    const x = bx + tangentX * bladeOffset + Math.cos(baseAngle) * depthCurl + currentSway;
    const y = -1.52 + h * fanHeight + Math.abs(Math.sin(ang * 3.0)) * 0.08 * h;
    const z = bz + tangentZ * bladeOffset + Math.sin(baseAngle) * depthCurl;
    return [x, y, z];
  }

  // Layer 2: 5 beat-pulsing bioluminescent sea anemone crown clusters
  if (layer < 0.86) {
    const aIdx = Math.floor(Math.max(0, Math.min(ANEMONE_CLUSTER_COUNT - 1, elev * ANEMONE_CLUSTER_COUNT)));
    const ringAngle = (aIdx * Math.PI * 2) / ANEMONE_CLUSTER_COUNT + 0.42 + t * 0.08;
    const ringDist = aIdx === 0 ? 0.0 : 1.08;
    const cx = Math.cos(ringAngle) * ringDist;
    const cz = Math.sin(ringAngle) * ringDist;
    const tentacleFrac = Math.max(0, Math.min(1, r0));
    const pulse = 1.0 + safeBass * 0.32 + safeBeat * 0.28 + safeSpec * 0.16;
    const openR = (0.14 + tentacleFrac * 0.52) * pulse;
    const sway = Math.sin(t * 2.1 + ang * 3.0 + aIdx) * 0.09 * tentacleFrac;
    const y = -1.36 + Math.sin(tentacleFrac * Math.PI * 0.78) * 0.74 * pulse + (aIdx === 0 ? 0.16 : 0.0);
    return [
      cx + Math.cos(ang) * openR + sway,
      y,
      cz + Math.sin(ang) * openR,
    ];
  }

  // Layer 3: Rising bioluminescent plankton & champagne bubbles
  const rise = ((elev + t * (0.11 + r0 * 0.08)) % 1 + 1) % 1;
  const y = -1.55 + rise * 3.65;
  const spiralA = ang + t * 0.32 + rise * 2.4;
  const rad = (0.45 + r0 * 1.95) * (1.0 + safeBeat * 0.08);
  return [
    Math.cos(spiralA) * rad + Math.sin(t * 1.8 + elev * 9.0) * 0.12,
    y,
    Math.sin(spiralA) * rad,
  ];
}
