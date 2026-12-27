// Aether Pulse (v1.8.4) — Audio-Reactive Chromatic Prism Dispersion & Optical Bloom Post-FX + Telemetry HUD

/**
 * Compute smooth, strobe-free optical glass chromatic prism dispersion & bloom lift
 * for the WebGL2 FBO final screen composite pass.
 */
export function computePrismPostFxParams({
  beatPulse = 0,
  snarePulse = 0,
  energy = 0,
  enabled = true,
} = {}) {
  if (!enabled) {
    return { chromaticShift: 0, bloomLift: 0 };
  }
  const b = Math.max(0, Math.min(2.0, Number(beatPulse) || 0));
  const s = Math.max(0, Math.min(2.0, Number(snarePulse) || 0));
  const e = Math.max(0, Math.min(1.5, Number(energy) || 0));

  // Soft-knee saturation prevents harsh flicker on loud tracks
  const beatSmooth = Math.tanh(b * 0.85);
  const snareSmooth = Math.tanh(s * 0.7);
  const energySmooth = Math.tanh(e * 0.9);

  // Max radial RGB prism split stays strictly subtle (<= 0.0072 UV units) — zero per-frame string allocation
  const rawShift = Math.min(0.0072, 0.0008 + beatSmooth * 0.0044 + snareSmooth * 0.0018);
  const chromaticShift = Math.round(rawShift * 1_000_000) / 1_000_000;
  // Subtle 4-tap silky bloom glow lift (<= 0.42)
  const rawBloom = Math.min(0.42, 0.12 + energySmooth * 0.14 + beatSmooth * 0.16);
  const bloomLift = Math.round(rawBloom * 10_000) / 10_000;

  return { chromaticShift, bloomLift };
}

/**
 * Format compact single-line / structured telemetry metrics for the toggleable HUD (Hotkey I).
 */
export function formatTelemetryHud({
  fps = 60,
  activeParticles = 89000,
  bpm = 0,
  moodLabel = '',
  presetName = '星云',
  cameraMode = 'drift',
  spatialMode = 'off',
  prismOn = true,
  sectionLabel = '',
} = {}) {
  const safeFps = Math.max(0, Math.round(Number(fps) || 0));
  const pCount = Math.max(0, Math.round(Number(activeParticles) || 0));
  const pLabel = pCount >= 1000 ? `${(pCount / 1000).toFixed(1)}K` : String(pCount);
  const bpmStr = Number(bpm) > 0 ? `${Math.round(Number(bpm))} BPM` : '-- BPM';
  const parts = [
    `${safeFps} FPS`,
    `${pLabel} GPU 粒子`,
    moodLabel ? `${bpmStr} · ${moodLabel}` : bpmStr,
    `形态:${presetName}`,
    `运镜:${cameraMode}`,
  ];
  if (sectionLabel) parts.push(`导播:${sectionLabel}`);
  if (spatialMode && spatialMode !== 'off') parts.push(`声场:${spatialMode}`);
  if (prismOn) parts.push('棱镜辉光');
  return parts.join('  |  ');
}
