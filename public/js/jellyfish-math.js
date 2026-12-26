// Aether Pulse (v1.9.8) — 12th GPU Particle Universe: Bioluminescent Space Jellyfish (深海星母)
// Reference parametric bell dome + systolic beat propulsion + 16 sinusoidal trailing tentacles.

export const JELLYFISH_TENTACLE_COUNT = 16;

export function sampleJellyfishBellPoint(u = 0.5, theta = 0, timeSec = 0, bass = 0) {
  const safeU = Math.max(0, Math.min(1, Number(u) || 0));
  const phi = safeU * Math.PI * 0.54;
  const pulse = Math.sin(timeSec * 1.9 - safeU * 1.8) * (0.12 + Math.min(1, bass) * 0.16);
  const rib = 1.0 + Math.sin(theta * 12.0) * 0.055 * safeU;
  const radius = Math.sin(phi) * (1.28 + pulse) * rib;
  const y = Math.cos(phi) * 0.92 + 0.42 + Math.sin(timeSec * 1.9) * 0.14;
  return [Math.cos(theta) * radius, y, Math.sin(theta) * radius];
}

export function sampleJellyfishTentaclePoint(tentacleIdx = 0, s = 0.5, timeSec = 0, specVal = 0) {
  const idx = ((Math.floor(tentacleIdx) % JELLYFISH_TENTACLE_COUNT) + JELLYFISH_TENTACLE_COUNT) % JELLYFISH_TENTACLE_COUNT;
  const u = Math.max(0, Math.min(1, Number(s) || 0));
  const baseAng = (idx / JELLYFISH_TENTACLE_COUNT) * Math.PI * 2;
  const ringR = idx % 2 === 0 ? 0.88 : 0.48;
  const sway = Math.sin(u * 5.2 - timeSec * 2.2 + idx * 0.7) * (0.28 + u * 0.34 + specVal * 0.22);
  const swirl = baseAng + Math.cos(u * 3.1 - timeSec * 1.3 + idx) * 0.26 * u;
  const r = Math.max(0.05, ringR * (1 - u * 0.24) + sway * 0.45);
  const y = 0.46 - u * (2.35 + specVal * 0.35) + Math.sin(timeSec * 1.9) * 0.14;
  return [Math.cos(swirl) * r, y, Math.sin(swirl) * r];
}
