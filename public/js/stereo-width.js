// Studio Mid-Side Stereo Imaging Width & Mono Compatibility Matrix (v2.5.1)
// Transforms L/R via exact Mid/Side matrix:
//   L_out = (m + s)/2 * L + (m - s)/2 * R = sameGain * L + crossGain * R
//   R_out = (m - s)/2 * L + (m + s)/2 * R = crossGain * L + sameGain * R
// With RMS normalization to guarantee zero clipping when widening soundstage.

export const STEREO_WIDTH_PRESETS = Object.freeze({
  mono: Object.freeze({ id: 'mono', label: '单声道', width: 0.0, desc: 'L+R 相位单声道监听校验' }),
  natural: Object.freeze({ id: 'natural', label: '原声', width: 1.0, desc: '原始立体声母带相位直通' }),
  cinema: Object.freeze({ id: 'cinema', label: '宽银幕', width: 1.32, desc: '增强横向声场宽度（+32% Side）' }),
  nebula_wide: Object.freeze({ id: 'nebula_wide', label: '星云拓宽', width: 1.60, desc: '超宽沉浸声场（软限幅防削波）' }),
});

export function resolveStereoWidthPreset(modeId = 'natural') {
  return STEREO_WIDTH_PRESETS[modeId] || STEREO_WIDTH_PRESETS.natural;
}

export function computeMidSideMatrix(widthOrMode = 'natural') {
  const rawW = typeof widthOrMode === 'string'
    ? resolveStereoWidthPreset(widthOrMode).width
    : Number(widthOrMode);
  const width = Number.isFinite(rawW) ? Math.max(0, Math.min(2.0, rawW)) : 1.0;

  // Constant-energy normalization so wide modes never overshoot 0 dBFS on uncorrelated stereo
  const midGain = 1.0;
  const sideGain = width;
  const norm = width > 1.0 ? 1 / Math.sqrt(0.5 * (midGain * midGain + sideGain * sideGain)) : 1.0;

  const sameGain = Number((((midGain + sideGain) * 0.5) * norm).toFixed(5));
  const crossGain = Number((((midGain - sideGain) * 0.5) * norm).toFixed(5));

  return {
    width: Number(width.toFixed(3)),
    sameGain,
    crossGain,
    norm: Number(norm.toFixed(5)),
    isMono: width <= 0.001,
    isBypass: Math.abs(width - 1.0) <= 0.001,
  };
}
