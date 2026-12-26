// Aether Pulse (v2.0.4) — 13th GPU Particle Universe: Blooming Celestial Lotus Mandala (星海莲台)
// 3 concentric glass petal tiers (8 / 12 / 16) that physically bloom outward on bass & kick beats.

export const LOTUS_TIERS = [
  { tier: 0, petals: 8, radius: 1.05, tiltBase: 0.35 },
  { tier: 1, petals: 12, radius: 1.72, tiltBase: 0.62 },
  { tier: 2, petals: 16, radius: 2.35, tiltBase: 0.92 },
];

export function sampleLotusPetalPoint({
  tierIndex = 0,
  petalIndex = 0,
  u = 0.5, // radial distance along petal [0..1]
  v = 0.5, // lateral width across petal [0..1]
  bass = 0,
  timeSec = 0,
} = {}) {
  const tier = LOTUS_TIERS[Math.max(0, Math.min(LOTUS_TIERS.length - 1, Math.floor(tierIndex)))];
  const su = Math.max(0, Math.min(1, Number(u) || 0));
  const sv = Math.max(0, Math.min(1, Number(v) || 0));
  const safeBass = Math.max(0, Math.min(1.5, Number(bass) || 0));

  const baseAngle =
    ((Math.floor(petalIndex) % tier.petals) / tier.petals) * Math.PI * 2 +
    tier.tier * 0.28 +
    timeSec * (0.14 - tier.tier * 0.03);
  // Pointed teardrop petal width profile: widest at u=0.45, tapered to tip at u=1
  const widthProfile = Math.sin(Math.pow(su, 0.72) * Math.PI) * (0.36 - tier.tier * 0.04);
  const lateral = (sv - 0.5) * 2.0 * widthProfile;

  // Bass & breath bloom tilt angle: petals open radially outward on bass peaks
  const bloomOpen = tier.tiltBase + safeBass * 0.38 + Math.sin(timeSec * 1.4 - tier.tier) * 0.06;
  const r = su * tier.radius * Math.sin(Math.min(1.48, bloomOpen));
  const cupCurve = Math.sin(su * Math.PI) * 0.24;
  const y = su * tier.radius * Math.cos(Math.min(1.48, bloomOpen)) + cupCurve - 0.52;

  const cosA = Math.cos(baseAngle);
  const sinA = Math.sin(baseAngle);
  const x = cosA * r - sinA * lateral;
  const z = sinA * r + cosA * lateral;
  return [x, y, z];
}
