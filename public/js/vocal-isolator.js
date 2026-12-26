// Aether Pulse (v2.0.2) — Real-Time Bass-Preserving Karaoke Vocal Remover & Vocal Focus DSP Math
// Zero latency: exploits stereo Mid/Side separation with sub-165Hz lowpass bass retention.

export const VOCAL_MODES = {
  off: {
    id: 'off',
    label: '原唱',
    midFullGain: 1.0,
    midBassKeepGain: 0.0,
    sideGain: 1.0,
    vocalPresenceDb: 0,
  },
  karaoke: {
    id: 'karaoke',
    label: '伴奏 K 歌',
    // Attenuate center vocals above 165Hz while retaining full sub-bass & wide stereo accompaniment
    midFullGain: 0.14,
    midBassKeepGain: 0.92,
    sideGain: 1.48,
    vocalPresenceDb: -3.5,
  },
  vocal_focus: {
    id: 'vocal_focus',
    label: '纯人声凸显',
    // Boost center vocal clarity while softly recessing wide stereo instruments
    midFullGain: 1.32,
    midBassKeepGain: 0.0,
    sideGain: 0.42,
    vocalPresenceDb: 4.5,
  },
};

export function resolveVocalMode(modeId) {
  return VOCAL_MODES[modeId] || VOCAL_MODES.off;
}

/**
 * Compute effective Mid/Side channel gains for combined Spatial Width + Vocal Processing.
 */
export function computeCombinedMsGains({ spatialMid = 1.0, spatialSide = 1.0, vocalMode = 'off' } = {}) {
  const vm = resolveVocalMode(vocalMode);
  return {
    midFullGain: Number((Math.max(0, Number(spatialMid) || 1) * vm.midFullGain).toFixed(4)),
    midBassKeepGain: vm.midBassKeepGain,
    sideGain: Number((Math.max(0, Number(spatialSide) || 1) * vm.sideGain).toFixed(4)),
    vocalPresenceDb: vm.vocalPresenceDb,
  };
}
