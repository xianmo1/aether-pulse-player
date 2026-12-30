// Pure, zero-DOM responsive topbar overflow planner for Aether Pulse (ui-revolution-test Batch 1)
// Used by public/js/ui-revolution.js and Node unit tests.

export const TOPBAR_ALWAYS_IN_MORE = Object.freeze(['btnUpdateCenter']);

/**
 * Low-to-high frequency overflow priority order.
 * Items listed first collapse into the "···" More popover earliest as the window narrows.
 */
export const TOPBAR_OVERFLOW_PRIORITY = Object.freeze([
  Object.freeze({ id: 'btnLocaleToggle', minWidth: 1680, icon: '🌐', shortcut: '', fallbackLabel: '语言切换' }),
  Object.freeze({ id: 'btnPipLyrics', minWidth: 1620, icon: '🗗', shortcut: '', fallbackLabel: '桌面悬浮词' }),
  Object.freeze({ id: 'btnOpenStageWindow', minWidth: 1540, icon: '🖥', shortcut: '', fallbackLabel: '副屏舞台' }),
  Object.freeze({ id: 'btnInsightsModal', minWidth: 1480, icon: '📊', shortcut: '?', fallbackLabel: '听歌统计' }),
  Object.freeze({ id: 'btnWallpaperMode', minWidth: 1340, icon: '🌌', shortcut: 'W', fallbackLabel: '壁纸模式' }),
  Object.freeze({ id: 'btnZenMode', minWidth: 1220, icon: '🫧', shortcut: 'Z', fallbackLabel: '沉浸模式' }),
  Object.freeze({ id: 'btnOpenStudio', minWidth: 1120, icon: '✦', shortcut: '', fallbackLabel: '创作分享' }),
  Object.freeze({ id: 'btnCommandPalette', minWidth: 1000, icon: '⌘', shortcut: '⌘K', fallbackLabel: '命令面板' }),
  Object.freeze({ id: 'btnAccounts', minWidth: 900, icon: '👤', shortcut: '', fallbackLabel: '三平台账号' }),
]);

/**
 * Compute which topbar controls remain visible vs collapse into the "···" More popover
 * for a given viewport width and window chrome environment.
 */
export function computeTopbarLayoutPlan(viewportWidth, { isDesktop = false, isMacos = false } = {}) {
  const width = Number.isFinite(Number(viewportWidth)) ? Math.max(0, Number(viewportWidth)) : 1280;
  const isMobile = width <= 768;

  if (isMobile) {
    return {
      viewportWidth: width,
      effectiveWidth: width,
      isMobile: true,
      collapsedIds: [...TOPBAR_ALWAYS_IN_MORE],
      visibleIds: TOPBAR_OVERFLOW_PRIORITY.map((item) => item.id),
      collapseSearch: false,
      compactPlatformSwitch: false,
      hideBrandSub: true,
      hideBrandTitle: width <= 480,
    };
  }

  const chromeOffset = isDesktop ? (isMacos ? 72 : 64) : 0;
  const effectiveWidth = Math.max(0, width - chromeOffset);

  const collapsedIds = [...TOPBAR_ALWAYS_IN_MORE];
  const visibleIds = [];

  for (const item of TOPBAR_OVERFLOW_PRIORITY) {
    if (effectiveWidth < item.minWidth) {
      collapsedIds.push(item.id);
    } else {
      visibleIds.push(item.id);
    }
  }

  return {
    viewportWidth: width,
    effectiveWidth,
    isMobile: false,
    collapsedIds,
    visibleIds,
    collapseSearch: effectiveWidth <= 880,
    compactPlatformSwitch: effectiveWidth <= 1160,
    hideBrandSub: effectiveWidth <= 1180,
    hideBrandTitle: effectiveWidth <= 840,
  };
}

/**
 * Given the currently visible priority button IDs, return the lowest-priority ID
 * to collapse next when real-pixel overflow is detected by ResizeObserver.
 */
export function pickNextOverflowCandidate(visibleIds = []) {
  const visibleSet = new Set(Array.isArray(visibleIds) ? visibleIds : []);
  for (const item of TOPBAR_OVERFLOW_PRIORITY) {
    if (visibleSet.has(item.id)) return item.id;
  }
  return null;
}
