// Pure, zero-DOM mobile layout budget & spatial lyric spacing helpers (ui-revolution-test Batch 4)

export const MOBILE_BREAKPOINT = 768;

export const MOBILE_NAV_TABS = Object.freeze([
  Object.freeze({ id: 'home', label: '首页', icon: '◎' }),
  Object.freeze({ id: 'library', label: '曲库', icon: '♫' }),
  Object.freeze({ id: 'search', label: '搜索', icon: '⌕' }),
  Object.freeze({ id: 'me', label: '我的', icon: '◉' }),
]);

export function computeMobileLayoutBudget(
  viewportWidth,
  viewportHeight,
  { safeTop = 0, safeBottom = 0 } = {}
) {
  const vw = Math.max(320, Number(viewportWidth) || 390);
  const vh = Math.max(568, Number(viewportHeight) || 844);
  const sTop = Math.max(0, Number(safeTop) || 0);
  const sBottom = Math.max(0, Number(safeBottom) || 0);

  const topBarHeight = 54;
  const topBarTop = 8 + sTop;
  const topBarBottom = topBarTop + topBarHeight;

  const navHeight = vw <= 360 ? 58 : 60;
  const navTop = vh - navHeight - sBottom;

  const dockHeight = 96;
  const dockBottom = navTop - 8;
  const dockTop = dockBottom - dockHeight;

  const stageTop = topBarBottom + 8;
  const stageBottom = dockTop - 8;
  const stageHeight = Math.max(0, stageBottom - stageTop);

  const coverWellSize = vw <= 360 ? 204 : vw <= 390 ? 236 : 264;
  const hasOverlap = topBarBottom >= stageTop || stageBottom > dockTop || dockBottom > navTop;

  return {
    viewportWidth: vw,
    viewportHeight: vh,
    topBarTop,
    topBarBottom,
    stageTop,
    stageBottom,
    stageHeight,
    coverWellSize,
    dockTop,
    dockBottom,
    dockHeight,
    navTop,
    navHeight,
    hasOverlap,
  };
}

/**
 * Computes vertical Y offset for spatial 3D lyric lines so wrapped 2-line active
 * lyrics + bilingual subtitles never collide with the next line below.
 */
export function computeSpatialLyricOffset(
  offset,
  { baseStep = 100, activeHeight = 56, baseLineHeight = 56 } = {}
) {
  const off = Number(offset) || 0;
  const step = Number(baseStep) || 100;
  if (off <= 0) return off * step;

  const extraDown = Math.max(0, (Number(activeHeight) || 0) - (Number(baseLineHeight) || 56));
  const margin = extraDown > 0 ? 10 : 0;
  return off * step + (extraDown + margin) * Math.min(1, off);
}
