// Pure, zero-DOM cover showcase layout & clearance helpers for Aether Pulse (ui-revolution-test Batch 3)
// Guarantees full square / portrait / landscape artwork visibility with zero face clipping.

export const COVER_SQUARE_TOLERANCE = 0.06;
export const DESKTOP_FX_RAIL_LEFT = 16;
export const DESKTOP_FX_RAIL_WIDTH = 214;
export const DESKTOP_STAGE_LEFT = 248;

export function classifyCoverAspect(naturalWidth, naturalHeight) {
  const w = Number(naturalWidth);
  const h = Number(naturalHeight);
  if (!Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return 'square';
  }
  const ratio = w / h;
  if (ratio < 1 - COVER_SQUARE_TOLERANCE) return 'portrait';
  if (ratio > 1 + COVER_SQUARE_TOLERANCE) return 'landscape';
  return 'square';
}

export function computeCoverDisplayBox(frameSize, naturalWidth, naturalHeight) {
  const size = Math.max(0, Number(frameSize) || 0);
  const w = Number(naturalWidth);
  const h = Number(naturalHeight);
  const mode = classifyCoverAspect(w, h);

  if (size === 0 || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
    return {
      mode,
      frameSize: size,
      width: size,
      height: size,
      offsetX: 0,
      offsetY: 0,
      croppedRatio: 0,
      needsAmbientFill: false,
    };
  }

  const scale = Math.min(size / w, size / h);
  const width = Math.round(w * scale * 100) / 100;
  const height = Math.round(h * scale * 100) / 100;
  const offsetX = Math.round(((size - width) / 2) * 100) / 100;
  const offsetY = Math.round(((size - height) / 2) * 100) / 100;

  return {
    mode,
    frameSize: size,
    width,
    height,
    offsetX,
    offsetY,
    croppedRatio: 0,
    needsAmbientFill: mode !== 'square',
  };
}

export function computeDesktopStageClearance(
  viewportWidth,
  {
    fxRailLeft = DESKTOP_FX_RAIL_LEFT,
    fxRailWidth = DESKTOP_FX_RAIL_WIDTH,
    stageLeft = DESKTOP_STAGE_LEFT,
  } = {}
) {
  const vw = Number(viewportWidth) || 0;
  const fxRailRight = fxRailLeft + fxRailWidth;
  const gapPx = stageLeft - fxRailRight;
  return {
    viewportWidth: vw,
    fxRailRight,
    stageLeft,
    gapPx,
    overlapping: gapPx < 0,
  };
}
