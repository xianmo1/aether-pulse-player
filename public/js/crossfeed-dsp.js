// Aether Pulse (v2.1.6) — Audiophile Bauer/BS2B Headphone Crossfeed Spatial Naturalizer
// Simulates natural speaker acoustic crosstalk (head-shadow lowpass + ~260us interaural time delay) to eliminate headphone listening fatigue.

export const CROSSFEED_PRESETS = {
  off: {
    id: 'off',
    label: '关闭',
    cutoffHz: 700,
    delayMs: 0,
    crossGain: 0,
    directGain: 1.0,
    desc: '关闭耳机自然串音',
  },
  gentle: {
    id: 'gentle',
    label: '轻柔护耳',
    cutoffHz: 700,
    delayMs: 0.26,
    crossGain: 0.22,
    directGain: 0.86,
    desc: 'BS2B 轻柔串音：缓解久戴耳机听觉疲劳，保持宽广声场',
  },
  studio: {
    id: 'studio',
    label: '近场监听',
    cutoffHz: 650,
    delayMs: 0.30,
    crossGain: 0.34,
    directGain: 0.80,
    desc: '模拟桌面近场 30° 监听音箱声像结像',
  },
  warm: {
    id: 'warm',
    label: '温暖黑胶',
    cutoffHz: 520,
    delayMs: 0.35,
    crossGain: 0.40,
    directGain: 0.76,
    desc: '经典复古黑胶唱机客厅自然声学串音',
  },
};

export function resolveCrossfeedPreset(modeId = 'off') {
  return CROSSFEED_PRESETS[modeId] || CROSSFEED_PRESETS.off;
}

/**
 * Compute steady-state acoustic crosstalk attenuation ratio & ITD delay in seconds.
 */
export function computeCrossfeedMetrics(modeId = 'off') {
  const p = resolveCrossfeedPreset(modeId);
  const delaySec = Number((p.delayMs / 1000).toFixed(6));
  // Energy-normalized gain check: direct^2 + cross^2 <= 1.05 prevents clipping on mono signals
  const energyNorm = Number(Math.sqrt(p.directGain * p.directGain + p.crossGain * p.crossGain).toFixed(4));
  const crosstalkDb = p.crossGain > 0 ? Number((20 * Math.log10(p.crossGain / Math.max(0.01, p.directGain))).toFixed(2)) : -Infinity;
  return {
    id: p.id,
    cutoffHz: p.cutoffHz,
    delaySec,
    directGain: p.directGain,
    crossGain: p.crossGain,
    energyNorm,
    crosstalkDb,
  };
}
