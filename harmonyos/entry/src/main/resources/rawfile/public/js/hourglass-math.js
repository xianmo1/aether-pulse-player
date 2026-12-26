// Aether Pulse (v2.1.5) — 18th GPU Particle Universe: Celestial Starlight Hourglass (星沙漏斗)
// Hyperboloid glass bulbs + pinched waist + continuous falling starlight sand stream + impact cone ripples.

export const HOURGLASS_GEOMETRY = {
  halfHeight: 1.85,
  waistRadius: 0.13,
  bulbFlare: 1.28,
};

/**
 * Evaluate hourglass glass wall radius at vertical coordinate y in [-halfHeight, +halfHeight].
 */
export function hourglassGlassRadius(y = 0) {
  const yn = Math.max(-1, Math.min(1, (Number(y) || 0) / HOURGLASS_GEOMETRY.halfHeight));
  const shape = Math.pow(Math.abs(yn), 1.35);
  return HOURGLASS_GEOMETRY.waistRadius + HOURGLASS_GEOMETRY.bulbFlare * shape * (1 - 0.14 * shape * shape);
}

/**
 * Sample a particle belonging to the hourglass shell, falling sand filament, or lower accumulation cone.
 */
export function sampleHourglassParticle(zone = 'shell', u = 0.5, angle = 0, { time = 0, bass = 0 } = {}) {
  const uu = Math.max(0, Math.min(1, Number(u) || 0));
  const H = HOURGLASS_GEOMETRY.halfHeight;

  if (zone === 'stream') {
    // Continuous downward starlight stream pouring through the narrow waist y: +0.35 -> -1.45
    const fall = ((uu + time * 0.48) % 1 + 1) % 1;
    const y = 0.35 - fall * 1.8;
    const spread = 0.03 + Math.max(0, fall - 0.65) * 0.22 + bass * 0.05;
    return {
      zone: 'stream',
      pos: [Math.cos(angle) * spread, y, Math.sin(angle) * spread],
    };
  }

  if (zone === 'pile') {
    // Rising conical stardust mound at the bottom bulb
    const r = uu * (1.05 + bass * 0.12);
    const coneY = -H + 0.08 + (1 - uu) * 0.85;
    return {
      zone: 'pile',
      pos: [Math.cos(angle) * r, coneY, Math.sin(angle) * r],
    };
  }

  // Hyperboloid crystal glass shell
  const y = (uu * 2 - 1) * H;
  const r = hourglassGlassRadius(y) * (1 + bass * 0.06);
  return {
    zone: 'shell',
    pos: [Math.cos(angle) * r, y, Math.sin(angle) * r],
  };
}
