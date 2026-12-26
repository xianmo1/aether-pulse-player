// Aether Pulse (v2.0.3) — Real-Time Slowed+Reverb / Nightcore / Vaporwave Tape Speed & Pitch FX

export const TAPE_MODES = {
  normal: {
    id: 'normal',
    label: '原速原调',
    rate: 1.0,
    preservesPitch: true,
    spatialMode: null,
    warmLowpassHz: 20000,
  },
  slowed_reverb: {
    id: 'slowed_reverb',
    label: 'Slowed+Reverb',
    rate: 0.85,
    preservesPitch: false,
    spatialMode: 'nebula_hall',
    warmLowpassHz: 11200,
  },
  vaporwave: {
    id: 'vaporwave',
    label: '蒸汽波 8D',
    rate: 0.78,
    preservesPitch: false,
    spatialMode: 'orbit_8d',
    warmLowpassHz: 8400,
  },
  nightcore: {
    id: 'nightcore',
    label: 'Nightcore',
    rate: 1.22,
    preservesPitch: false,
    spatialMode: 'theater',
    warmLowpassHz: 20000,
  },
};

export function resolveTapeMode(modeId) {
  return TAPE_MODES[modeId] || TAPE_MODES.normal;
}

/**
 * Compute exact musical semitone pitch shift resulting from varispeed playback (preservesPitch = false).
 */
export function computeSemitoneShiftFromRate(rate = 1.0) {
  const r = Math.max(0.25, Math.min(4.0, Number(rate) || 1.0));
  return Number((12 * Math.log2(r)).toFixed(2));
}
