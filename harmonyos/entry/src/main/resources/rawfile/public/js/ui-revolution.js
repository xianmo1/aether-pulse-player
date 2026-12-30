/* ==========================================================================
   Aether Pulse Player — UI Revolution Runtime (public/js/ui-revolution.js)
   Non-destructive progressive enhancement for:
   1. Apple HIG typography / hit-target / glass audit
   2. Topbar overflow consolidation into detached "···" More popover + 8px update dot
   3. Morph panel compact mode (~1/3 height) + grouped thumbnail drawer (Batch 2)
   4. Particle lyrics readability preset (lower density, stroke gap, wrap)
   5. Mobile fullscreen player + 4-tab bottom nav + morph bottom sheet (Batch 4)
   ========================================================================== */

import {
  TOPBAR_ALWAYS_IN_MORE,
  TOPBAR_OVERFLOW_PRIORITY,
  computeTopbarLayoutPlan,
  pickNextOverflowCandidate,
} from './topbar-overflow.js';
import {
  LYRIC_CLARITY_DEFAULTS,
  resolveLyricClarityProfile,
  formatLyricDisplayLayout,
} from './particle-morph-sampler.js';
import {
  DEFAULT_RECENT_MORPHS,
  FAVORITE_MORPHS_KEY,
  MORPH_GROUPS,
  MORPH_ITEMS,
  RECENT_MORPHS_KEY,
  filterMorphItems,
  getMorphById,
  getMorphGridColumns,
  getMorphGroup,
  pushRecentMorph,
  toggleFavoriteMorph,
} from './morph-catalog.js';
import { classifyCoverAspect } from './cover-layout.js';
import { MOBILE_NAV_TABS } from './mobile-layout.js';
import { isElementVisibleForAudit, auditVisibleDomElements } from './ui-audit.js';

(function initAetherUIRevolution() {
  'use strict';

  if (window.__AETHER_UI_REVOLUTION_INIT__) return;
  window.__AETHER_UI_REVOLUTION_INIT__ = true;

  const HIG_SCALE = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  const HIG_RADII = [0, 10, 14, 22, 999];

  /**
   * Particle Lyrics Readability Tuning Preset (backed by particle-morph-sampler.js)
   * Consumers (particle-engine.js / lyrics-engine.js) can read window.AetherLyricsRevolution
   */
  window.AetherLyricsRevolution = {
    defaults: LYRIC_CLARITY_DEFAULTS,
    densityScale: LYRIC_CLARITY_DEFAULTS.desktop.density,
    strokeGapPx: 2.2,
    coreAlpha: LYRIC_CLARITY_DEFAULTS.desktop.coreAlpha,
    edgeAlpha: LYRIC_CLARITY_DEFAULTS.desktop.edgeAlpha,
    glowRadiusScale: 0.72,
    maxCharsPerLine: LYRIC_CLARITY_DEFAULTS.desktop.maxCharsPerLine,
    bgDimFactor: LYRIC_CLARITY_DEFAULTS.desktop.bgDimFactor,
    getProfile() {
      return resolveLyricClarityProfile({
        viewportWidth: window.innerWidth,
        isFullscreen: Boolean(
          document.fullscreenElement ||
            document.body?.classList?.contains('zen-mode') ||
            document.body?.classList?.contains('landscape-immersive')
        ),
        isMobile: window.innerWidth <= 768,
      });
    },
    formatLine(text) {
      return formatLyricDisplayLayout(text, this.getProfile()).lines;
    },
  };

  window.__AETHER_LYRIC_CLARITY__ = function getLyricClarityState() {
    const profile = window.AetherLyricsRevolution.getProfile();
    const active = document.querySelector('.float-lyric-line.is-active');
    const r = active ? active.getBoundingClientRect() : null;
    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      profile,
      densityValText: document.getElementById('densityVal')?.textContent?.trim() || '',
      lyricSculptChecked: Boolean(document.getElementById('chkLyricSculpt')?.checked),
      activeLyric: active
        ? {
            text: active.textContent?.trim() || '',
            lenBucket: active.dataset.lyricLen || '',
            lineCount: Number(active.dataset.lyricLines || 1),
            rect: r
              ? {
                  x: Math.round(r.left * 10) / 10,
                  y: Math.round(r.top * 10) / 10,
                  w: Math.round(r.width * 10) / 10,
                  h: Math.round(r.height * 10) / 10,
                  b: Math.round(r.bottom * 10) / 10,
                }
              : null,
          }
        : null,
      particleMetrics:
        typeof window.__AETHER_PARTICLE_METRICS__ === 'function'
          ? window.__AETHER_PARTICLE_METRICS__()
          : null,
    };
  };

  function getFocusablePopoverItems(popover) {
    return Array.from(popover.querySelectorAll('button:not([disabled]):not([hidden])'));
  }

  /**
   * Topbar Overflow Consolidation:
   * - Always routes #btnUpdateCenter into the detached "···" popover top row (8px dot on trigger when .has-update)
   * - Applies width-tier collapse plan from topbar-overflow.js + real-pixel ResizeObserver spillover guard
   * - Supports collapsible search icon on narrow desktop windows with full keyboard navigation
   */
  function setupTopbarConsolidation() {
    const topBar = document.getElementById('topBar');
    const actionsEl = topBar?.querySelector('.header-actions');
    const searchForm = document.getElementById('searchForm');
    const searchInput = document.getElementById('searchInput');
    const btnSearchToggle = document.getElementById('btnTopbarSearchToggle');
    const btnSearchClose = document.getElementById('btnTopbarSearchClose');
    const btnMore = document.getElementById('btnTopbarMore');
    const versionDot = document.getElementById('topbarVersionDot');
    const popover = document.getElementById('topbarMorePopover');
    const btnUpdate = document.getElementById('btnUpdateCenter');
    const updateLabel = document.getElementById('updateBtnLabel');

    if (!topBar || !actionsEl || !btnMore || !popover || topBar.dataset.apTopbarBound) return;
    topBar.dataset.apTopbarBound = '1';

    let collapsedIdSet = new Set(TOPBAR_ALWAYS_IN_MORE);
    let searchExpanded = false;
    let rafId = 0;

    function syncVersionDot() {
      const hasUpdate = Boolean(btnUpdate?.classList.contains('has-update'));
      if (versionDot) versionDot.hidden = !hasUpdate;
      btnMore.setAttribute(
        'aria-label',
        hasUpdate ? '更多功能（有新版本可用）' : '更多功能'
      );
      btnMore.title = hasUpdate ? '有新版本可用 · 点击查看更新与更多功能' : '更多功能与版本更新';
    }

    function positionPopover() {
      const rect = topBar.getBoundingClientRect();
      popover.style.top = `${Math.round(rect.bottom + 8)}px`;
      popover.style.right = `${Math.max(12, Math.round(window.innerWidth - rect.right))}px`;
    }

    function setCollapsedState(el, collapsed) {
      if (!el) return;
      const want = Boolean(collapsed);
      if (want === el.classList.contains('ap-topbar-collapsed')) {
        if (want && el.getAttribute('aria-hidden') === 'true' && el.getAttribute('tabindex') === '-1') return;
        if (!want && !el.hasAttribute('aria-hidden') && !el.hasAttribute('tabindex')) return;
      }
      if (want) {
        el.classList.add('ap-topbar-collapsed');
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('tabindex', '-1');
      } else {
        el.classList.remove('ap-topbar-collapsed');
        el.removeAttribute('aria-hidden');
        el.removeAttribute('tabindex');
      }
    }

    function isTopbarOverflowing() {
      if (topBar.scrollWidth > topBar.clientWidth + 1) return true;
      const barRect = topBar.getBoundingClientRect();
      const actRect = actionsEl.getBoundingClientRect();
      if (actRect.right > barRect.right - 2) return true;
      if (searchForm && window.getComputedStyle(searchForm).display !== 'none') {
        const sRect = searchForm.getBoundingClientRect();
        if (sRect.width > 0 && sRect.width < 180) return true;
        if (sRect.right > actRect.left - 4) return true;
      }
      return false;
    }

    function buildMorePopover() {
      popover.innerHTML = '';

      // 1. Always show version / update entry cleanly at top of More menu
      if (btnUpdate) {
        const hasUpdate = btnUpdate.classList.contains('has-update');
        const labelText = (updateLabel?.textContent || btnUpdate.textContent || '检查更新').trim();
        const row = document.createElement('button');
        row.type = 'button';
        row.className = `ap-more-update-row${hasUpdate ? ' has-update' : ''}`;
        row.setAttribute('role', 'menuitem');

        const left = document.createElement('span');
        left.className = 'ap-more-update-left';
        if (hasUpdate) {
          const dot = document.createElement('span');
          dot.className = 'ap-version-dot';
          dot.setAttribute('aria-hidden', 'true');
          left.appendChild(dot);
        }
        const text = document.createElement('span');
        text.className = 'ap-more-update-text';
        text.textContent = hasUpdate ? `发现新版本 · ${labelText}` : `版本与更新 · ${labelText}`;
        left.appendChild(text);

        const arrow = document.createElement('span');
        arrow.className = 'ap-more-update-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '→';

        row.append(left, arrow);
        row.addEventListener('click', () => {
          closePopover(false);
          btnUpdate.click();
        });
        popover.appendChild(row);
      }

      // 1b. Ultra-narrow 200% mobile zoom: expose hidden mobile FX trigger inside More menu
      if (window.innerWidth <= 280) {
        const fxBtn = document.getElementById('btnMobileFx');
        if (fxBtn) {
          const fxRow = document.createElement('button');
          fxRow.type = 'button';
          fxRow.className = 'ap-more-item';
          fxRow.setAttribute('role', 'menuitem');
          fxRow.dataset.apSourceId = 'btnMobileFx';
          const fxLeft = document.createElement('span');
          fxLeft.className = 'ap-more-item-left';
          const fxIcon = document.createElement('span');
          fxIcon.className = 'ap-more-item-icon';
          fxIcon.setAttribute('aria-hidden', 'true');
          fxIcon.textContent = '✦';
          const fxLabel = document.createElement('span');
          fxLabel.className = 'ap-more-item-label';
          fxLabel.textContent = '视觉与形态';
          fxLeft.append(fxIcon, fxLabel);
          fxRow.appendChild(fxLeft);
          fxRow.addEventListener('click', () => {
            closePopover(false);
            fxBtn.click();
          });
          popover.appendChild(fxRow);
        }
      }

      // 2. Gather collapsed priority items (highest frequency near top after update row)
      const collapsedItems = TOPBAR_OVERFLOW_PRIORITY.filter((spec) => {
        if (!collapsedIdSet.has(spec.id)) return false;
        const el = document.getElementById(spec.id);
        return Boolean(el);
      }).reverse();

      if (collapsedItems.length > 0) {
        const divider = document.createElement('div');
        divider.className = 'ap-more-divider';
        divider.setAttribute('role', 'separator');
        popover.appendChild(divider);

        collapsedItems.forEach((spec) => {
          const srcBtn = document.getElementById(spec.id);
          if (!srcBtn) return;

          const item = document.createElement('button');
          item.type = 'button';
          item.className = 'ap-more-item';
          item.setAttribute('role', 'menuitem');
          item.dataset.apSourceId = spec.id;

          const left = document.createElement('span');
          left.className = 'ap-more-item-left';

          const icon = document.createElement('span');
          icon.className = 'ap-more-item-icon';
          icon.setAttribute('aria-hidden', 'true');
          icon.textContent = spec.icon;
          left.appendChild(icon);

          if (spec.id === 'btnAccounts') {
            const dotsWrap = document.createElement('span');
            dotsWrap.className = 'ap-more-item-dots';
            dotsWrap.setAttribute('aria-hidden', 'true');
            srcBtn.querySelectorAll('.pf-dot').forEach((dot) => {
              const clone = dot.cloneNode(false);
              clone.removeAttribute('id');
              dotsWrap.appendChild(clone);
            });
            left.appendChild(dotsWrap);
          }

          const labelSpan = document.createElement('span');
          labelSpan.className = 'ap-more-item-label';
          const rawLive =
            spec.id === 'btnAccounts'
              ? document.getElementById('accountBtnLabel')?.textContent?.trim()
              : srcBtn.textContent?.trim();
          let cleanLabel = rawLive || spec.fallbackLabel;
          if (spec.id === 'btnOpenStudio') cleanLabel = cleanLabel.replace(/^✦\s*/, '');
          else if (spec.id === 'btnInsightsModal') cleanLabel = cleanLabel.replace(/^\?\s*/, '');
          else if (spec.id === 'btnCommandPalette' && cleanLabel === '⌘K') cleanLabel = spec.fallbackLabel;
          labelSpan.textContent = cleanLabel || spec.fallbackLabel;
          left.appendChild(labelSpan);

          const right = document.createElement('span');
          right.className = 'ap-more-item-right';

          if (srcBtn.classList.contains('active')) {
            const activePill = document.createElement('span');
            activePill.className = 'ap-more-active-pill';
            activePill.textContent = '已开启';
            right.appendChild(activePill);
          }

          if (spec.shortcut) {
            const kbd = document.createElement('kbd');
            kbd.className = 'ap-more-kbd';
            kbd.textContent = spec.shortcut;
            right.appendChild(kbd);
          }

          item.append(left, right);
          item.addEventListener('click', () => {
            closePopover(false);
            srcBtn.click();
          });
          popover.appendChild(item);
        });
      }
    }

    function rebuildPopoverPreservingFocus() {
      const prevActive = popover.contains(document.activeElement) ? document.activeElement : null;
      const prevItems = prevActive ? getFocusablePopoverItems(popover) : [];
      const prevIdx = prevActive ? prevItems.indexOf(prevActive) : -1;
      const prevLabel = prevActive ? (prevActive.textContent || '').trim() : '';
      buildMorePopover();
      positionPopover();
      if (prevActive) {
        const nextItems = getFocusablePopoverItems(popover);
        const match =
          nextItems.find((el) => (el.textContent || '').trim() === prevLabel) ||
          nextItems[Math.min(prevIdx, nextItems.length - 1)] ||
          nextItems[0];
        match?.focus?.();
      }
    }

    function openPopover(focusFirst = false) {
      buildMorePopover();
      positionPopover();
      popover.hidden = false;
      btnMore.setAttribute('aria-expanded', 'true');
      btnMore.classList.add('active');
      if (focusFirst) {
        const first = getFocusablePopoverItems(popover)[0];
        first?.focus();
      }
    }

    function closePopover(restoreFocus = false) {
      if (popover.hidden) return;
      popover.hidden = true;
      btnMore.setAttribute('aria-expanded', 'false');
      btnMore.classList.remove('active');
      if (restoreFocus) btnMore.focus();
    }

    function expandSearch() {
      if (!searchForm || !topBar.classList.contains('ap-search-collapsed')) return;
      searchExpanded = true;
      topBar.classList.add('ap-search-expanded');
      searchForm.classList.add('is-expanded');
      if (btnSearchClose) btnSearchClose.hidden = false;
      if (btnSearchToggle) btnSearchToggle.setAttribute('aria-expanded', 'true');
      closePopover(false);
      requestAnimationFrame(() => searchInput?.focus());
    }

    function collapseExpandedSearch(restoreFocus = false) {
      if (!searchExpanded) return;
      searchExpanded = false;
      topBar.classList.remove('ap-search-expanded');
      searchForm?.classList.remove('is-expanded');
      if (btnSearchClose) btnSearchClose.hidden = true;
      if (btnSearchToggle) btnSearchToggle.setAttribute('aria-expanded', 'false');
      if (restoreFocus && btnSearchToggle && !btnSearchToggle.hidden) {
        btnSearchToggle.focus();
      }
    }

    function reflowTopbar() {
      rafId = 0;
      const plan = computeTopbarLayoutPlan(window.innerWidth, {
        isDesktop: document.body.classList.contains('is-desktop'),
        isMacos: document.body.classList.contains('is-macos'),
      });

      syncVersionDot();

      // Always keep version update text bar consolidated inside "···" More menu
      setCollapsedState(btnUpdate, true);

      if (plan.isMobile) {
        topBar.classList.remove(
          'ap-hide-brand-sub',
          'ap-hide-brand-title',
          'ap-compact-platforms'
        );
        topBar.classList.toggle('ap-search-collapsed', !searchExpanded);
        if (btnSearchToggle) btnSearchToggle.hidden = false;
        if (btnSearchClose) btnSearchClose.hidden = !searchExpanded;

        // Defer mobile button visibility to existing mobile CSS rules
        TOPBAR_OVERFLOW_PRIORITY.forEach((spec) => {
          setCollapsedState(document.getElementById(spec.id), false);
        });
        const prevKey = Array.from(collapsedIdSet).sort().join('|');
        collapsedIdSet = new Set(TOPBAR_ALWAYS_IN_MORE);
        // Include mobile-hidden controls inside More popover when user taps "···"
        if (window.innerWidth <= 768) {
          TOPBAR_OVERFLOW_PRIORITY.forEach((spec) => {
            if (spec.id !== 'btnAccounts' || window.innerWidth <= 280) {
              collapsedIdSet.add(spec.id);
            }
          });
        }
        const nextKey = Array.from(collapsedIdSet).sort().join('|');
        if (!popover.hidden && prevKey !== nextKey) {
          rebuildPopoverPreservingFocus();
        }
        return;
      }

      // Desktop layout pass
      const nextCollapsed = new Set(plan.collapsedIds);
      const visibleIds = [...plan.visibleIds];

      topBar.classList.toggle('ap-hide-brand-sub', plan.hideBrandSub);
      topBar.classList.toggle('ap-hide-brand-title', plan.hideBrandTitle);
      topBar.classList.toggle('ap-compact-platforms', plan.compactPlatformSwitch);

      if (!plan.collapseSearch && searchExpanded) {
        collapseExpandedSearch(false);
      }
      topBar.classList.toggle('ap-search-collapsed', plan.collapseSearch);
      if (btnSearchToggle) btnSearchToggle.hidden = !plan.collapseSearch;
      if (btnSearchClose && !searchExpanded) btnSearchClose.hidden = true;

      TOPBAR_OVERFLOW_PRIORITY.forEach((spec) => {
        setCollapsedState(document.getElementById(spec.id), nextCollapsed.has(spec.id));
      });

      // Real-pixel spillover guard: collapse lowest-priority visible items until zero truncation
      if (!searchExpanded) {
        let guard = 0;
        while (guard < TOPBAR_OVERFLOW_PRIORITY.length + 1 && isTopbarOverflowing()) {
          guard += 1;
          const victimId = pickNextOverflowCandidate(visibleIds);
          if (!victimId) {
            if (!topBar.classList.contains('ap-search-collapsed')) {
              topBar.classList.add('ap-search-collapsed');
              if (btnSearchToggle) btnSearchToggle.hidden = false;
            }
            break;
          }
          const idx = visibleIds.indexOf(victimId);
          if (idx >= 0) visibleIds.splice(idx, 1);
          nextCollapsed.add(victimId);
          setCollapsedState(document.getElementById(victimId), true);
        }
      }

      const prevCollapsedKey = Array.from(collapsedIdSet).sort().join('|');
      const nextCollapsedKey = Array.from(nextCollapsed).sort().join('|');
      collapsedIdSet = nextCollapsed;
      if (!popover.hidden && prevCollapsedKey !== nextCollapsedKey) {
        rebuildPopoverPreservingFocus();
      }
    }

    function scheduleReflow() {
      if (rafId) return;
      rafId = requestAnimationFrame(reflowTopbar);
    }

    // Event wiring
    btnMore.addEventListener('click', (e) => {
      e.stopPropagation();
      if (popover.hidden) openPopover(true);
      else closePopover(true);
    });

    btnMore.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openPopover(true);
      }
    });

    popover.addEventListener('keydown', (e) => {
      const items = getFocusablePopoverItems(popover);
      if (!items.length) return;
      const idx = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        items[(idx + 1 + items.length) % items.length].focus();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        items[(idx - 1 + items.length) % items.length].focus();
      } else if (e.key === 'Home') {
        e.preventDefault();
        items[0].focus();
      } else if (e.key === 'End') {
        e.preventDefault();
        items[items.length - 1].focus();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closePopover(true);
      }
    });

    btnSearchToggle?.addEventListener('click', (e) => {
      e.stopPropagation();
      expandSearch();
    });

    btnSearchClose?.addEventListener('click', (e) => {
      e.stopPropagation();
      collapseExpandedSearch(true);
    });

    searchInput?.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || e.which === 229 || document.activeElement?.dataset?.imeComposing === 'true') return;
      if (e.key === 'Escape' && searchExpanded) {
        e.preventDefault();
        collapseExpandedSearch(true);
      }
    });

    document.addEventListener('click', (e) => {
      if (!popover.hidden && !popover.contains(e.target) && !btnMore.contains(e.target)) {
        closePopover(false);
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.isComposing || e.keyCode === 229 || e.which === 229 || document.activeElement?.dataset?.imeComposing === 'true') return;
      if (e.key === 'Escape') {
        if (!popover.hidden) {
          e.preventDefault();
          e.stopPropagation();
          closePopover(true);
        } else if (searchExpanded) {
          e.preventDefault();
          e.stopPropagation();
          collapseExpandedSearch(true);
        }
        return;
      }
      if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        if (tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable) {
          return;
        }
        if (topBar.classList.contains('ap-search-collapsed') && !searchExpanded) {
          e.preventDefault();
          expandSearch();
        }
      }
    });

    // Observe resize + update badge + locale text changes
    if (typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(scheduleReflow);
      ro.observe(topBar);
    }
    window.addEventListener('resize', scheduleReflow, { passive: true });

    if (typeof MutationObserver === 'function') {
      let lastHasUpdate = Boolean(btnUpdate?.classList.contains('has-update'));
      const mo = new MutationObserver((records) => {
        const hasUpdateNow = Boolean(btnUpdate?.classList.contains('has-update'));
        const contentChanged = records.some((r) => r.type !== 'attributes');
        if (!contentChanged && hasUpdateNow === lastHasUpdate) return;
        lastHasUpdate = hasUpdateNow;
        syncVersionDot();
        scheduleReflow();
      });
      if (btnUpdate) mo.observe(btnUpdate, { attributes: true, attributeFilter: ['class'] });
      if (updateLabel) mo.observe(updateLabel, { childList: true, characterData: true, subtree: true });
      const btnLocale = document.getElementById('btnLocaleToggle');
      if (btnLocale) mo.observe(btnLocale, { childList: true, characterData: true, subtree: true });
    }

    // Initial synchronous pass + post-font/layout settle pass
    reflowTopbar();
    if (document.fonts?.ready) {
      document.fonts.ready.then(scheduleReflow).catch(() => {});
    }

    // Debug/audit helper for verification scripts
    window.__AETHER_TOPBAR_STATE__ = () => {
      const barRect = topBar.getBoundingClientRect();
      const visibleTopbarIds = [];
      const collapsedTopbarIds = [...collapsedIdSet];
      const clippedTopbarButtons = [];

      topBar.querySelectorAll('button').forEach((btn) => {
        if (btn.offsetParent === null) return;
        const r = btn.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;
        if (btn.id) visibleTopbarIds.push(btn.id);
        if (r.right > barRect.right + 1 || r.left < barRect.left - 1 || btn.scrollWidth > btn.clientWidth + 1) {
          clippedTopbarButtons.push(btn.id || btn.textContent?.trim() || 'button');
        }
      });

      return {
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        topBarScrollW: topBar.scrollWidth,
        topBarClientW: topBar.clientWidth,
        topbarOverflowPx: Math.max(0, topBar.scrollWidth - topBar.clientWidth),
        docOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        searchCollapsed: topBar.classList.contains('ap-search-collapsed'),
        searchExpanded,
        moreOpen: !popover.hidden,
        moreMenuCount: popover.hidden ? collapsedIdSet.size : getFocusablePopoverItems(popover).length,
        versionDotVisible: versionDot ? !versionDot.hidden : false,
        visibleTopbarIds,
        collapsedTopbarIds,
        clippedTopbarButtons,
      };
    };
  }

  function buildMorphSvg(glyph, accent) {
    const stroke = accent || '#7c6cff';
    const shapes = {
      ring: `<circle cx="18" cy="18" r="11" fill="none" stroke="${stroke}" stroke-width="2"/><circle cx="18" cy="18" r="5" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.4"/><circle cx="29" cy="18" r="2" fill="#fff"/>`,
      spiral: `<path d="M18 18m-2 0a2 2 0 1 0 4 0a5 5 0 1 0-10 0a9 9 0 1 0 18 0a13 13 0 0 0-22-9" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/><circle cx="18" cy="18" r="2.2" fill="#fff"/>`,
      portal: `<ellipse cx="18" cy="18" rx="12" ry="6" transform="rotate(-24 18 18)" fill="none" stroke="${stroke}" stroke-width="1.8"/><ellipse cx="18" cy="18" rx="8" ry="12" transform="rotate(18 18 18)" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.2"/>`,
      blackhole: `<circle cx="18" cy="18" r="6" fill="#050712" stroke="#fff" stroke-opacity=".9" stroke-width="1.4"/><ellipse cx="18" cy="18" rx="14" ry="4.5" fill="none" stroke="${stroke}" stroke-width="2"/><path d="M8 14c3-5 17-5 20 0" fill="none" stroke="${stroke}" stroke-opacity=".55" stroke-width="1.2"/>`,
      cube: `<polygon points="18,5 30,12 30,24 18,31 6,24 6,12" fill="none" stroke="${stroke}" stroke-width="1.6"/><polygon points="18,11 24,14.5 24,21.5 18,25 12,21.5 12,14.5" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.2"/><path d="M18 5v6M30 12l-6 2.5M6 12l6 2.5M18 31v-6" stroke="${stroke}" stroke-opacity=".6" stroke-width="1"/>`,
      butterfly: `<path d="M18 18C12 7 4 10 6 19c2 6 10 5 12-1zM18 18c6-11 14-8 12 1c-2 6-10 5-12-1z" fill="none" stroke="${stroke}" stroke-width="1.7"/><circle cx="18" cy="18" r="1.6" fill="#fff"/>`,
      saturn: `<circle cx="18" cy="18" r="7" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.5"/><ellipse cx="18" cy="18" rx="15" ry="4.5" transform="rotate(-18 18 18)" fill="none" stroke="${stroke}" stroke-width="2"/>`,
      astrolabe: `<circle cx="18" cy="18" r="12" fill="none" stroke="${stroke}" stroke-width="1.6"/><ellipse cx="18" cy="18" rx="12" ry="5" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.1"/><ellipse cx="18" cy="18" rx="5" ry="12" fill="none" stroke="${stroke}" stroke-opacity=".75" stroke-width="1.1"/><circle cx="18" cy="18" r="2" fill="#fff"/>`,
      mandala: `<circle cx="18" cy="18" r="12" fill="none" stroke="${stroke}" stroke-width="1.4" stroke-dasharray="3 2"/><polygon points="18,6 21,15 30,18 21,21 18,30 15,21 6,18 15,15" fill="none" stroke="#fff" stroke-opacity=".85" stroke-width="1.3"/><circle cx="18" cy="18" r="2.2" fill="${stroke}"/>`,
      matrix: `<g fill="${stroke}"><circle cx="10" cy="10" r="1.6"/><circle cx="18" cy="10" r="1.6" fill="#fff"/><circle cx="26" cy="10" r="1.6"/><circle cx="10" cy="18" r="1.6" fill="#fff"/><circle cx="18" cy="18" r="2.2"/><circle cx="26" cy="18" r="1.6" fill="#fff"/><circle cx="10" cy="26" r="1.6"/><circle cx="18" cy="26" r="1.6"/><circle cx="26" cy="26" r="1.6" fill="#fff"/></g>`,
      peaks: `<path d="M3 26L11 12l5 8 5-11 12 17" fill="none" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M5 29h26" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/>`,
      hourglass: `<path d="M10 7h16l-8 11 8 11H10l8-11z" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/><circle cx="18" cy="24" r="1.6" fill="#fff"/><circle cx="18" cy="14" r="1.2" fill="#fff" fill-opacity=".8"/>`,
      harp: `<path d="M9 28V9c6 0 11 5 18 12v7H9z" fill="none" stroke="${stroke}" stroke-width="1.6"/><path d="M13 11v17M17 14v14M21 17v11" stroke="#fff" stroke-opacity=".75" stroke-width="1.1"/>`,
      tree: `<path d="M18 30V14M18 20l-6-5M18 18l6-5M18 14l-4-6M18 14l4-6" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="14" r="1.8" fill="#fff"/><circle cx="24" cy="12" r="1.8" fill="#fff"/><circle cx="18" cy="6" r="2" fill="${stroke}"/>`,
      lotus: `<path d="M18 8c-4 5-4 12 0 18 4-6 4-13 0-18zM18 26c-6-2-10-7-10-12 5 1 8 5 10 12zm0 0c6-2 10-7 10-12-5 1-8 5-10 12z" fill="none" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>`,
      fountain: `<path d="M18 28V14M18 14c-4-7-11-5-11 6M18 14c4-7 11-5 11 6" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="18" cy="28" rx="11" ry="2.6" fill="none" stroke="#fff" stroke-opacity=".65" stroke-width="1.2"/>`,
      helix: `<path d="M11 6c14 5 14 19 0 24M25 6c-14 5-14 19 0 24" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round"/><path d="M13 12h10M11 18h14M13 24h10" stroke="#fff" stroke-opacity=".6" stroke-width="1.1"/>`,
      wave: `<path d="M4 20c4-8 8-8 12 0s8 8 16 0" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/><path d="M4 13c5-5 9-5 14 0s9 5 14 0" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="1.2" stroke-linecap="round"/>`,
      wings: `<path d="M18 25C13 14 7 10 3 12c3 5 6 10 15 13zm0 0c5-11 11-15 15-13-3 5-6 10-15 13z" fill="none" stroke="${stroke}" stroke-width="1.7" stroke-linejoin="round"/>`,
      petals: `<g fill="${stroke}"><circle cx="11" cy="11" r="2.2"/><circle cx="24" cy="9" r="1.8" fill="#fff"/><circle cx="18" cy="18" r="2.4"/><circle cx="9" cy="24" r="1.9" fill="#fff"/><circle cx="27" cy="22" r="2.1"/><circle cx="19" cy="28" r="1.6" fill="#fff"/></g>`,
      jellyfish: `<path d="M8 16c0-7 20-7 20 0H8z" fill="none" stroke="${stroke}" stroke-width="1.8"/><path d="M12 16c-1 5 2 8 0 13M18 16v14M24 16c1 5-2 8 0 13" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="1.3" stroke-linecap="round"/>`,
      knot: `<path d="M18 6c8 0 12 9 6 15s-15 6-15-2 9-12 15-6 8 15 0 15-12-9-6-15" fill="none" stroke="${stroke}" stroke-width="1.7"/>`,
      curtain: `<path d="M6 27c2-11 4-15 7-17s3 12 6 11 4-12 7-13 4 9 4 19" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/><path d="M8 24c3-7 5-10 8-11" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.2"/>`,
      coral: `<path d="M18 30V16M18 22l-7-4v-5M18 20l7-3v-6M11 18l-4-3M25 17l4-3" fill="none" stroke="${stroke}" stroke-width="1.9" stroke-linecap="round"/><circle cx="7" cy="11" r="1.4" fill="#fff"/><circle cx="29" cy="10" r="1.4" fill="#fff"/>`,
      torus: `<ellipse cx="18" cy="18" rx="12" ry="8" fill="none" stroke="${stroke}" stroke-width="2.2"/><ellipse cx="18" cy="18" rx="5.5" ry="3" fill="none" stroke="#fff" stroke-opacity=".8" stroke-width="1.3"/><path d="M18 10v16" stroke="${stroke}" stroke-opacity=".5" stroke-width="1.1"/>`,
    };
    return `<svg viewBox="0 0 36 36" aria-hidden="true">${shapes[glyph] || shapes.ring}</svg>`;
  }

  /**
   * Lower #fxRail collapsible accordion groups (keeps scene presets & morph dock expanded at top)
   */
  function setupFxRailAccordions(fxRail) {
    const sections = Array.from(fxRail.querySelectorAll(':scope > .rail-section'));
    // First 2 sections are "一键场景预设" and "星云形态"; collapse sections after index 1
    let collapsedCount = 0;
    sections.forEach((sec, idx) => {
      if (idx < 2 || sec.dataset.apAccBound) return;
      sec.dataset.apAccBound = '1';

      const labelEl = sec.querySelector(':scope > .rail-label');
      const headingText = labelEl?.querySelector('span')?.textContent?.trim()
        || labelEl?.textContent?.trim()
        || `参数组 ${idx + 1}`;

      const trigger = document.createElement('button');
      trigger.type = 'button';
      trigger.className = 'ap-rail-acc-trigger';
      trigger.setAttribute('aria-expanded', 'false');

      const titleSpan = document.createElement('span');
      titleSpan.textContent = headingText;

      const chev = document.createElement('span');
      chev.className = 'ap-rail-acc-chevron';
      chev.setAttribute('aria-hidden', 'true');
      chev.textContent = '▸';

      trigger.append(titleSpan, chev);

      const body = document.createElement('div');
      body.className = 'ap-rail-acc-body';
      while (sec.firstChild) {
        body.appendChild(sec.firstChild);
      }
      sec.append(trigger, body);
      sec.classList.add('ap-rail-collapsible', 'is-collapsed');
      collapsedCount += 1;

      trigger.addEventListener('click', () => {
        const nextCollapsed = !sec.classList.contains('is-collapsed');
        sec.classList.toggle('is-collapsed', nextCollapsed);
        trigger.setAttribute('aria-expanded', nextCollapsed ? 'false' : 'true');
      });
    });
    return collapsedCount;
  }

  /**
   * Morph Drawer & Compact #fxRail Controller (Batch 2)
   * Keeps all 25 original #presetPills buttons & app.js listeners intact.
   */
  function setupMorphDrawer() {
    const fxRail = document.getElementById('fxRail');
    const presetPills = document.getElementById('presetPills');
    const scenePresetPills = document.getElementById('scenePresetPills');
    const currentPill = document.getElementById('morphCurrentPill');
    const currentName = document.getElementById('morphCurrentName');
    const btnOpenDrawer = document.getElementById('btnOpenMorphDrawer');
    const recentStrip = document.getElementById('morphRecentStrip');
    const backdrop = document.getElementById('morphDrawerBackdrop');
    const drawer = document.getElementById('morphDrawer');
    const drawerCount = document.getElementById('morphDrawerCount');
    const searchInput = document.getElementById('morphSearchInput');
    const btnClearSearch = document.getElementById('btnClearMorphSearch');
    const btnFavFilter = document.getElementById('btnMorphFavFilter');
    const btnDrawerMenu = document.getElementById('btnMorphDrawerMenu');
    const subMenu = document.getElementById('morphDrawerSubMenu');
    const btnCopyCode = document.getElementById('btnMorphCopyCode');
    const btnImportCode = document.getElementById('btnMorphImportCode');
    const btnResetDefault = document.getElementById('btnMorphResetDefault');
    const btnCloseDrawer = document.getElementById('btnCloseMorphDrawer');
    const drawerScenesWrap = document.getElementById('morphDrawerScenesWrap');
    const drawerScenes = document.getElementById('morphDrawerScenes');
    const drawerBody = document.getElementById('morphDrawerBody');
    const liveRegion = document.getElementById('morphLiveRegion');

    if (
      !fxRail ||
      !presetPills ||
      !btnOpenDrawer ||
      !backdrop ||
      !drawer ||
      !drawerBody ||
      drawer.dataset.apMorphBound
    ) {
      return;
    }
    drawer.dataset.apMorphBound = '1';
    document.body.classList.add('ap-morph-ready');

    setupFxRailAccordions(fxRail);

    let recentIds = (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem(RECENT_MORPHS_KEY) || 'null');
        if (Array.isArray(parsed) && parsed.length > 0) {
          let next = [...DEFAULT_RECENT_MORPHS];
          for (const id of [...parsed].reverse()) {
            next = pushRecentMorph(next, id, 5);
          }
          return next;
        }
      } catch {
        // ignore storage errors
      }
      return [...DEFAULT_RECENT_MORPHS];
    })();

    let favoriteIds = (() => {
      try {
        const parsed = JSON.parse(localStorage.getItem(FAVORITE_MORPHS_KEY) || '[]');
        return Array.isArray(parsed) ? parsed.filter((id) => getMorphById(id).id === id) : [];
      } catch {
        return [];
      }
    })();

    const collapsedGroups = new Set();
    let searchQuery = '';
    let searchTimer = 0;
    let favoritesOnly = false;
    let drawerOpen = false;
    let morphReturnFocusEl = null;

    function announce(msg) {
      if (liveRegion) liveRegion.textContent = msg;
    }

    function persistRecent() {
      try {
        localStorage.setItem(RECENT_MORPHS_KEY, JSON.stringify(recentIds));
      } catch {
        // ignore quota errors
      }
    }

    function persistFavorites() {
      try {
        localStorage.setItem(FAVORITE_MORPHS_KEY, JSON.stringify(favoriteIds));
      } catch {
        // ignore quota errors
      }
    }

    function getActivePresetId() {
      const activeBtn = presetPills.querySelector('.fx-pill.active[data-preset]');
      return activeBtn?.dataset?.preset || 'supernova';
    }

    function selectPreset(presetId) {
      const srcBtn = presetPills.querySelector(`.fx-pill[data-preset="${presetId}"]`);
      if (srcBtn) srcBtn.click();
      recentIds = pushRecentMorph(recentIds, presetId, 5);
      persistRecent();
      const item = getMorphById(presetId);
      announce(`已切换形态：${item.name}`);
      renderCompactBar();
      if (drawerOpen) renderDrawerBody();
    }

    function handleToggleFavorite(presetId) {
      favoriteIds = toggleFavoriteMorph(favoriteIds, presetId);
      persistFavorites();
      const item = getMorphById(presetId);
      const isFav = favoriteIds.includes(presetId);
      announce(isFav ? `已收藏 ${item.name}` : `已取消收藏 ${item.name}`);
      if (drawerOpen) renderDrawerBody();
    }

    function renderCompactBar() {
      const activeId = getActivePresetId();
      const activeMeta = getMorphById(activeId);
      const activeGroup = getMorphGroup(activeMeta.group);
      if (currentName) currentName.textContent = activeMeta.name;
      if (currentPill) {
        currentPill.style.setProperty('--ap-current-accent', activeGroup.accent);
        currentPill.title = `当前形态：${activeMeta.name}（点击展开全部 ${MORPH_ITEMS.length} 种）`;
      }
      if (!recentStrip) return;
      recentStrip.innerHTML = '';
      recentIds.forEach((id) => {
        const meta = getMorphById(id);
        const grp = getMorphGroup(meta.group);
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `ap-morph-chip${id === activeId ? ' is-active' : ''}`;
        chip.dataset.morphQuick = id;
        chip.style.setProperty('--chip-accent', grp.accent);
        chip.title = `${meta.name} (${grp.label} · 快捷键 ${meta.hotkey})`;

        const dot = document.createElement('span');
        dot.className = 'ap-morph-chip-dot';
        dot.setAttribute('aria-hidden', 'true');

        const label = document.createElement('span');
        label.textContent = meta.name;

        chip.append(dot, label);
        chip.addEventListener('click', () => selectPreset(id));
        recentStrip.appendChild(chip);
      });
    }

    function syncSceneBarScrollFade() {
      if (!drawerScenes || drawer.hidden) return;
      const maxScroll = Math.max(0, drawerScenes.scrollWidth - drawerScenes.clientWidth);
      const state =
        maxScroll <= 2
          ? 'none'
          : drawerScenes.scrollLeft <= 2
            ? 'start'
            : drawerScenes.scrollLeft >= maxScroll - 2
              ? 'end'
              : 'middle';
      drawerScenes.dataset.scrollState = state;
      drawerScenesWrap?.classList.toggle('ap-scenes-scroll-end', state === 'end' || state === 'none');
    }

    if (drawerScenes && !drawerScenes.dataset.apScrollFadeBound) {
      drawerScenes.dataset.apScrollFadeBound = '1';
      drawerScenes.addEventListener('scroll', syncSceneBarScrollFade, { passive: true });
      window.addEventListener('resize', syncSceneBarScrollFade, { passive: true });
    }

    function renderDrawerScenes() {
      if (!drawerScenes || !scenePresetPills) return;
      drawerScenes.innerHTML = '';
      const label = document.createElement('span');
      label.className = 'ap-morph-scene-label';
      label.textContent = '场景预设';
      drawerScenes.appendChild(label);

      scenePresetPills.querySelectorAll('[data-scene]').forEach((srcBtn) => {
        const sceneId = srcBtn.dataset.scene;
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = `ap-morph-chip${srcBtn.classList.contains('active') ? ' is-active' : ''}`;
        chip.dataset.sceneMirror = sceneId;
        chip.textContent = srcBtn.textContent?.trim() || sceneId;
        chip.addEventListener('click', () => {
          srcBtn.click();
          renderDrawerScenes();
        });
        drawerScenes.appendChild(chip);
      });
      syncSceneBarScrollFade();
    }

    function createTileNode(item, activeId) {
      const grp = getMorphGroup(item.group);
      const wrap = document.createElement('div');
      wrap.className = 'ap-morph-tile-wrap';

      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = `ap-morph-tile${item.id === activeId ? ' is-active' : ''}`;
      tile.dataset.morphId = item.id;
      tile.style.setProperty('--morph-accent', grp.accent);
      tile.setAttribute('aria-pressed', item.id === activeId ? 'true' : 'false');
      tile.title = `${item.name}（${grp.label} · 快捷键 ${item.hotkey} · 按 F 收藏）`;

      const thumb = document.createElement('div');
      thumb.className = 'ap-morph-thumb';
      thumb.innerHTML = buildMorphSvg(item.glyph, grp.accent);

      const meta = document.createElement('div');
      meta.className = 'ap-morph-tile-meta';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'ap-morph-tile-label';
      nameSpan.textContent = item.name;

      const kbd = document.createElement('span');
      kbd.className = 'ap-morph-hotkey';
      kbd.textContent = item.hotkey;

      meta.append(nameSpan, kbd);
      tile.append(thumb, meta);
      tile.addEventListener('click', () => selectPreset(item.id));

      const star = document.createElement('button');
      const isFav = favoriteIds.includes(item.id);
      star.type = 'button';
      star.className = `ap-morph-star${isFav ? ' is-fav' : ''}`;
      star.setAttribute('aria-label', isFav ? `取消收藏 ${item.name}` : `收藏 ${item.name}`);
      star.setAttribute('aria-pressed', isFav ? 'true' : 'false');
      star.textContent = isFav ? '★' : '☆';
      star.addEventListener('click', (e) => {
        e.stopPropagation();
        handleToggleFavorite(item.id);
      });

      wrap.append(tile, star);
      return wrap;
    }

    function renderGroupSection(key, title, accent, items, activeId) {
      const section = document.createElement('section');
      section.className = 'ap-morph-group';
      section.dataset.groupKey = key;

      const isCollapsed = !searchQuery.trim() && collapsedGroups.has(key);
      const head = document.createElement('button');
      head.type = 'button';
      head.className = 'ap-morph-group-head';
      head.setAttribute('aria-expanded', isCollapsed ? 'false' : 'true');
      head.style.setProperty('--group-accent', accent);

      const dot = document.createElement('span');
      dot.className = 'ap-morph-group-dot';
      dot.setAttribute('aria-hidden', 'true');

      const txt = document.createElement('span');
      txt.textContent = `${title} (${items.length})`;

      const chev = document.createElement('span');
      chev.className = 'ap-morph-group-chevron';
      chev.setAttribute('aria-hidden', 'true');
      chev.textContent = isCollapsed ? '▸' : '▾';

      head.append(dot, txt, chev);
      head.addEventListener('click', () => {
        if (collapsedGroups.has(key)) collapsedGroups.delete(key);
        else collapsedGroups.add(key);
        renderDrawerBody();
      });

      section.appendChild(head);

      if (!isCollapsed) {
        const grid = document.createElement('div');
        grid.className = 'ap-morph-grid';
        items.forEach((item) => grid.appendChild(createTileNode(item, activeId)));
        section.appendChild(grid);
      }

      return section;
    }

    function renderDrawerBody() {
      const activeId = getActivePresetId();
      const filtered = filterMorphItems(searchQuery, { favoritesOnly, favoriteIds });
      if (drawerCount) {
        drawerCount.textContent = searchQuery.trim() || favoritesOnly
          ? `${filtered.length} / ${MORPH_ITEMS.length} 种`
          : `${MORPH_ITEMS.length} 种`;
      }
      drawerBody.innerHTML = '';

      if (filtered.length === 0) {
        const empty = document.createElement('div');
        empty.className = 'ap-morph-empty';
        empty.textContent = favoritesOnly
          ? '尚未收藏匹配形态，点击卡片右上角 ☆ 即可置顶收藏'
          : `未找到与「${searchQuery.trim()}」匹配的星云形态`;
        drawerBody.appendChild(empty);
        return;
      }

      // Favorites pinned group at top when non-empty and not in favorites-only flat view
      const favItems = filtered.filter((item) => favoriteIds.includes(item.id));
      if (favItems.length > 0 && !favoritesOnly) {
        drawerBody.appendChild(
          renderGroupSection('favorites', '★ 收藏置顶', '#ffb35c', favItems, activeId)
        );
      }

      MORPH_GROUPS.forEach((grp) => {
        const grpItems = filtered.filter((item) => item.group === grp.id);
        if (grpItems.length === 0) return;
        drawerBody.appendChild(
          renderGroupSection(grp.id, grp.label, grp.accent, grpItems, activeId)
        );
      });
    }

    function closeSubMenu() {
      if (!subMenu || subMenu.hidden) return;
      subMenu.hidden = true;
      btnDrawerMenu?.setAttribute('aria-expanded', 'false');
    }

    function openDrawer() {
      if (drawerOpen) return;
      morphReturnFocusEl =
        document.activeElement instanceof HTMLElement && document.activeElement !== document.body
          ? document.activeElement
          : btnOpenDrawer;
      // On mobile, close #fxRail sheet so sheets never stack over each other
      if (window.innerWidth <= 768 && fxRail.classList.contains('sheet-open')) {
        fxRail.classList.remove('sheet-open');
        document.getElementById('btnMobileFx')?.classList.remove('active');
      }
      drawerOpen = true;
      renderDrawerScenes();
      renderDrawerBody();
      backdrop.hidden = false;
      drawer.hidden = false;
      syncSceneBarScrollFade();
      btnOpenDrawer.setAttribute('aria-expanded', 'true');
      btnOpenDrawer.textContent = `全部 ${MORPH_ITEMS.length} ▴`;
      requestAnimationFrame(() => {
        syncSceneBarScrollFade();
        const activeTile = drawerBody.querySelector('.ap-morph-tile.is-active');
        (activeTile || searchInput)?.focus?.();
      });
    }

    function closeDrawer(restoreFocus = false) {
      if (!drawerOpen) return;
      closeSubMenu();
      drawerOpen = false;
      backdrop.hidden = true;
      drawer.hidden = true;
      btnOpenDrawer.setAttribute('aria-expanded', 'false');
      btnOpenDrawer.textContent = `全部 ${MORPH_ITEMS.length} ▾`;
      const target =
        morphReturnFocusEl && morphReturnFocusEl.isConnected && morphReturnFocusEl.offsetParent !== null
          ? morphReturnFocusEl
          : btnOpenDrawer;
      morphReturnFocusEl = null;
      if (restoreFocus) target?.focus?.();
    }

    function toggleDrawer() {
      if (drawerOpen) closeDrawer(true);
      else openDrawer();
    }

    // Event bindings
    btnOpenDrawer.addEventListener('click', toggleDrawer);
    currentPill?.addEventListener('click', toggleDrawer);
    btnCloseDrawer?.addEventListener('click', () => closeDrawer(true));
    backdrop.addEventListener('click', () => closeDrawer(false));

    searchInput?.addEventListener('input', () => {
      const val = searchInput.value || '';
      if (btnClearSearch) btnClearSearch.hidden = !val;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        searchQuery = val;
        renderDrawerBody();
      }, 120);
    });

    btnClearSearch?.addEventListener('click', () => {
      if (searchInput) searchInput.value = '';
      btnClearSearch.hidden = true;
      searchQuery = '';
      renderDrawerBody();
      searchInput?.focus();
    });

    btnFavFilter?.addEventListener('click', () => {
      favoritesOnly = !favoritesOnly;
      btnFavFilter.setAttribute('aria-pressed', favoritesOnly ? 'true' : 'false');
      renderDrawerBody();
    });

    btnDrawerMenu?.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!subMenu) return;
      const nextHidden = !subMenu.hidden;
      subMenu.hidden = nextHidden;
      btnDrawerMenu.setAttribute('aria-expanded', nextHidden ? 'false' : 'true');
    });

    btnCopyCode?.addEventListener('click', () => {
      closeSubMenu();
      document.getElementById('btnCopySceneCode')?.click();
    });

    btnImportCode?.addEventListener('click', () => {
      closeSubMenu();
      document.getElementById('btnImportSceneCode')?.click();
    });

    btnResetDefault?.addEventListener('click', () => {
      closeSubMenu();
      selectPreset('supernova');
    });

    document.addEventListener('click', (e) => {
      if (subMenu && !subMenu.hidden && !subMenu.contains(e.target) && !btnDrawerMenu?.contains(e.target)) {
        closeSubMenu();
      }
    });

    // Capture-phase keyboard handler so drawer navigation never collides with app.js hotkeys
    window.addEventListener(
      'keydown',
      (e) => {
        if (e.isComposing || e.keyCode === 229 || e.which === 229 || document.activeElement?.dataset?.imeComposing === 'true') return;
        const tag = (document.activeElement?.tagName || '').toLowerCase();
        const isEditing = tag === 'input' || tag === 'textarea' || tag === 'select' || document.activeElement?.isContentEditable;

        if (e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'm' && !isEditing) {
          e.preventDefault();
          e.stopPropagation();
          toggleDrawer();
          return;
        }

        if (!drawerOpen) return;

        if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          if (subMenu && !subMenu.hidden) {
            closeSubMenu();
            btnDrawerMenu?.focus();
          } else {
            closeDrawer(true);
          }
          return;
        }

        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !isEditing) {
          e.preventDefault();
          e.stopPropagation();
          searchInput?.focus();
          return;
        }

        const focusedTile = document.activeElement?.closest?.('.ap-morph-tile');
        if (!focusedTile || !drawer.contains(focusedTile)) return;

        const tiles = Array.from(drawerBody.querySelectorAll('.ap-morph-tile'));
        const idx = tiles.indexOf(focusedTile);
        if (idx < 0) return;

        const cols = getMorphGridColumns(window.innerWidth);
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          e.stopPropagation();
          tiles[(idx + 1) % tiles.length]?.focus();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          e.stopPropagation();
          tiles[(idx - 1 + tiles.length) % tiles.length]?.focus();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          e.stopPropagation();
          tiles[Math.min(tiles.length - 1, idx + cols)]?.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          e.stopPropagation();
          tiles[Math.max(0, idx - cols)]?.focus();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          const morphId = focusedTile.dataset.morphId;
          if (morphId) selectPreset(morphId);
        } else if (e.key.toLowerCase() === 'f' && !e.ctrlKey && !e.metaKey && !e.altKey) {
          e.preventDefault();
          e.stopPropagation();
          const morphId = focusedTile.dataset.morphId;
          if (morphId) {
            handleToggleFavorite(morphId);
            const nextTile = drawerBody.querySelector(`.ap-morph-tile[data-morph-id="${morphId}"]`);
            nextTile?.focus();
          }
        }
      },
      true
    );

    // Keep compact strip & drawer live-synced when app.js changes active preset (hotkeys / auto-cruise / scene presets)
    if (typeof MutationObserver === 'function') {
      const presetMo = new MutationObserver(() => {
        const activeId = getActivePresetId();
        recentIds = pushRecentMorph(recentIds, activeId, 5);
        persistRecent();
        renderCompactBar();
        if (drawerOpen) renderDrawerBody();
      });
      presetMo.observe(presetPills, { attributes: true, subtree: true, attributeFilter: ['class'] });

      if (scenePresetPills) {
        const sceneMo = new MutationObserver(() => {
          if (drawerOpen) renderDrawerScenes();
        });
        sceneMo.observe(scenePresetPills, { attributes: true, subtree: true, attributeFilter: ['class'] });
      }
    }

    renderCompactBar();

    window.__AETHER_OPEN_MORPH_DRAWER__ = openDrawer;
    window.__AETHER_CLOSE_MORPH_DRAWER__ = () => closeDrawer(false);
    window.__AETHER_MORPH_STATE__ = () => {
      const drawerRect = drawer.hidden ? { height: 0 } : drawer.getBoundingClientRect();
      const railRect = fxRail.getBoundingClientRect();
      let nestedGlassInDrawer = 0;
      if (!drawer.hidden) {
        drawer.querySelectorAll('*').forEach((el) => {
          const cs = window.getComputedStyle(el);
          if (cs.backdropFilter && cs.backdropFilter !== 'none') nestedGlassInDrawer += 1;
        });
      }
      return {
        open: drawerOpen,
        activePresetId: getActivePresetId(),
        recentIds: [...recentIds],
        favoriteIds: [...favoriteIds],
        totalMorphs: MORPH_ITEMS.length,
        visibleTileCount: drawer.hidden ? 0 : drawerBody.querySelectorAll('.ap-morph-tile').length,
        fxRailHeight: Math.round(railRect.height),
        drawerHeight: Math.round(drawerRect.height),
        drawerHeightRatio: window.innerHeight > 0 ? Number((drawerRect.height / window.innerHeight).toFixed(3)) : 0,
        gridColumns: getMorphGridColumns(window.innerWidth),
        collapsedAccordionCount: fxRail.querySelectorAll('.rail-section.ap-rail-collapsible.is-collapsed').length,
        nestedGlassInDrawer,
      };
    };
  }

  /**
   * Cover Showcase Sync (Batch 3):
   * Keeps ambient blurred background synced with #stageCoverImg and tags data-cover-aspect
   * (square / portrait / landscape) so non-square artwork displays fully without face clipping.
   */
  function setupCoverShowcase() {
    const showcase = document.getElementById('coverShowcase');
    const well = document.getElementById('coverWell');
    const img = document.getElementById('stageCoverImg');
    const ambient = document.getElementById('stageCoverAmbient');
    const topPill = document.getElementById('coverTopPill');
    const meta = document.getElementById('coverMeta');
    const fxRail = document.getElementById('fxRail');

    if (!showcase || !well || !img || showcase.dataset.apCoverBound) return;
    showcase.dataset.apCoverBound = '1';

    function syncCoverDisplay() {
      const src = img.currentSrc || img.getAttribute('src') || '';
      if (ambient && src && ambient.getAttribute('src') !== src) {
        ambient.setAttribute('src', src);
      }
      const mode = classifyCoverAspect(img.naturalWidth, img.naturalHeight);
      well.dataset.coverAspect = mode;
    }

    img.addEventListener('load', syncCoverDisplay);
    if (typeof MutationObserver === 'function') {
      const mo = new MutationObserver(syncCoverDisplay);
      mo.observe(img, { attributes: true, attributeFilter: ['src'] });
    }
    syncCoverDisplay();

    window.__AETHER_COVER_STATE__ = () => {
      const sRect = showcase.getBoundingClientRect();
      const wRect = well.getBoundingClientRect();
      const rRect = fxRail ? fxRail.getBoundingClientRect() : null;
      const pRect = topPill ? topPill.getBoundingClientRect() : null;
      const mRect = meta ? meta.getBoundingClientRect() : null;
      const visibleActionButtons = [];
      const clippedActionButtons = [];

      showcase.querySelectorAll('.cover-meta-actions .cover-ghost-btn').forEach((btn) => {
        if (btn.hidden || btn.offsetParent === null) return;
        const bRect = btn.getBoundingClientRect();
        const truncated = btn.scrollWidth > btn.clientWidth + 1 || bRect.right > sRect.right + 1;
        visibleActionButtons.push({
          id: btn.id || '',
          text: (btn.textContent || '').trim(),
          width: Math.round(bRect.width),
          height: Math.round(bRect.height),
          truncated,
        });
        if (truncated) clippedActionButtons.push(btn.id || (btn.textContent || '').trim());
      });

      const fxRailVisible =
        fxRail && !(window.innerWidth <= 768 && !fxRail.classList.contains('sheet-open'));
      const fxRailGapPx = fxRailVisible ? Math.round(sRect.left - rRect.right) : null;

      return {
        wellWidth: Math.round(wRect.width),
        wellHeight: Math.round(wRect.height),
        wellAspectRatio: wRect.height > 0 ? Number((wRect.width / wRect.height).toFixed(3)) : 0,
        imgNaturalWidth: img.naturalWidth || 0,
        imgNaturalHeight: img.naturalHeight || 0,
        coverAspectMode: well.dataset.coverAspect || 'square',
        fxRailRight: fxRailVisible ? Math.round(rRect.right) : null,
        coverLeft: Math.round(sRect.left),
        fxRailGapPx,
        overlapsFxRail: fxRailGapPx !== null ? fxRailGapPx < 0 : false,
        badgeOverlapsWell: pRect ? pRect.bottom > wRect.top + 1 : false,
        metaOverlapsWell: mRect ? mRect.top < wRect.bottom - 1 : false,
        visibleActionButtons,
        clippedActionButtons,
      };
    };
  }

  /**
   * Mobile Bottom Navigation (Batch 4):
   * Connects the 4 fixed bottom tabs (首页/曲库/搜索/我的) to existing drawers & mobile search.
   */
  function setupMobileBottomNav() {
    if (document.querySelector('.ap-mobile-bottom-nav')) return;

    const nav = document.createElement('nav');
    nav.className = 'ap-mobile-bottom-nav';
    nav.setAttribute('aria-label', '移动端主导航');

    document.body.dataset.apMobileTab = 'home';

    function setActiveTab(tabId) {
      nav.querySelectorAll('.ap-mobile-nav-btn').forEach((b) => {
        b.classList.toggle('is-active', b.dataset.tab === tabId);
      });
      document.body.dataset.apMobileTab = tabId;
    }

    function closeFloatingSheets() {
      const fxRail = document.getElementById('fxRail');
      fxRail?.classList.remove('sheet-open');
      document.getElementById('btnMobileFx')?.classList.remove('active');
      window.__AETHER_CLOSE_MORPH_DRAWER__?.();
    }

    function openLibraryTab(drawerTab) {
      const drawer = document.getElementById('libraryDrawer');
      if (drawer && !drawer.classList.contains('open')) {
        document.getElementById('btnDrawerToggle')?.click();
      }
      const tabBtn = document.querySelector(`#drawerTabs [data-tab="${drawerTab}"]`);
      tabBtn?.click();
    }

    MOBILE_NAV_TABS.forEach((tab, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ap-mobile-nav-btn${index === 0 ? ' is-active' : ''}`;
      btn.dataset.tab = tab.id;
      btn.innerHTML = `<span aria-hidden="true">${tab.icon}</span><span>${tab.label}</span>`;
      btn.addEventListener('click', () => {
        setActiveTab(tab.id);
        closeFloatingSheets();

        if (tab.id === 'home') {
          const drawer = document.getElementById('libraryDrawer');
          if (drawer?.classList.contains('open')) {
            document.getElementById('btnCloseDrawer')?.click();
          }
          const searchClose = document.getElementById('btnTopbarSearchClose');
          if (document.getElementById('topBar')?.classList.contains('ap-search-expanded')) {
            searchClose?.click();
          }
        } else if (tab.id === 'library') {
          openLibraryTab('playlists');
        } else if (tab.id === 'search') {
          openLibraryTab('search');
          if (window.innerWidth <= 768) {
            const topBar = document.getElementById('topBar');
            if (topBar && !topBar.classList.contains('ap-search-expanded')) {
              document.getElementById('btnTopbarSearchToggle')?.click();
            }
          }
        } else if (tab.id === 'me') {
          openLibraryTab('custom');
        }

        window.dispatchEvent(new CustomEvent('aether:mobile-tab', { detail: { tab: tab.id } }));
      });
      nav.appendChild(btn);
    });

    document.getElementById('btnCloseDrawer')?.addEventListener('click', () => {
      if (window.innerWidth <= 768) setActiveTab('home');
    });

    document.body.appendChild(nav);

    window.__AETHER_MOBILE_STATE__ = () => {
      const box = (idOrSel) => {
        const el = idOrSel.startsWith('.')
          ? document.querySelector(idOrSel)
          : document.getElementById(idOrSel);
        if (!el || el.offsetParent === null) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) };
      };
      const topBar = box('topBar');
      const cover = box('coverShowcase');
      const well = box('coverWell');
      const lyrics = box('lyricsStage');
      const dock = box('playerDock');
      const bnav = box('.ap-mobile-bottom-nav');
      const undersizedButtons = [];
      ['#topBar button', '#coverShowcase .cover-ghost-btn', '#playerDock button', '.ap-mobile-bottom-nav button'].forEach((sel) => {
        document.querySelectorAll(sel).forEach((b) => {
          if (b.hidden || b.offsetParent === null) return;
          const br = b.getBoundingClientRect();
          if (br.width > 0 && br.height > 0 && (br.width < 43.5 || br.height < 43.5)) {
            undersizedButtons.push({ id: b.id || b.textContent?.trim(), w: Math.round(br.width), h: Math.round(br.height) });
          }
        });
      });
      return {
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        activeTab: document.body.dataset.apMobileTab || 'home',
        docOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
        topBar,
        cover,
        well,
        lyrics,
        dock,
        bottomNav: bnav,
        overlaps: {
          topBarCover: Boolean(topBar && cover && topBar.b > cover.y + 1),
          coverLyrics: Boolean(cover && lyrics && cover.b > lyrics.y + 2),
          lyricsDock: Boolean(lyrics && dock && lyrics.b > dock.y + 2),
          dockNav: Boolean(dock && bnav && dock.b > bnav.y + 1),
        },
        undersizedButtons,
      };
    };
  }

  /**
   * Quantified Apple HIG Self-Audit Hook for PR Verification
   */
  window.__AETHER_UI_AUDIT__ = function runAppleHigAudit() {
    const isMobile = window.innerWidth <= 768;
    const minHit = isMobile ? 44 : 28;
    const getStyle = (node) => window.getComputedStyle(node);
    const {
      fontSizes,
      sub11Count,
      undersizedHitCount,
      nestedGlassCount,
    } = auditVisibleDomElements(document.querySelectorAll('body *'), {
      minHit,
      getStyle,
      documentBody: document.body,
    });

    const topBar = document.getElementById('topBar');
    const barRect = topBar ? topBar.getBoundingClientRect() : null;
    let topbarClippedButtons = 0;
    if (topBar && barRect) {
      topBar.querySelectorAll('button').forEach((btn) => {
        if (!isElementVisibleForAudit(btn, getStyle)) return;
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          if (r.right > barRect.right + 1 || r.left < barRect.left - 1 || btn.scrollWidth > btn.clientWidth + 1) {
            topbarClippedButtons += 1;
          }
        }
      });
    }

    const fxRail = document.getElementById('fxRail');
    const morphDrawer = document.getElementById('morphDrawer');
    const coverState = typeof window.__AETHER_COVER_STATE__ === 'function'
      ? window.__AETHER_COVER_STATE__()
      : null;

    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      distinctFontSizes: Array.from(fontSizes).sort((a, b) => b - a),
      sub11pxElements: sub11Count,
      undersizedTouchTargets: undersizedHitCount,
      nestedGlassLayers: nestedGlassCount,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      topbarOverflowPx: topBar ? Math.max(0, topBar.scrollWidth - topBar.clientWidth) : 0,
      topbarClippedButtons,
      fxRailHeight: fxRail ? Math.round(fxRail.getBoundingClientRect().height) : 0,
      morphDrawerOpen: Boolean(morphDrawer && !morphDrawer.hidden),
      coverWellAspectRatio: coverState?.wellAspectRatio ?? null,
      coverFxRailGapPx: coverState?.fxRailGapPx ?? null,
      coverClippedButtons: coverState?.clippedActionButtons?.length ?? 0,
      higFontTarget: HIG_SCALE,
      higRadiusTarget: HIG_RADII,
    };
  };

  function setupZenTouchControls() {
    let zenTimer = null;
    document.addEventListener('pointerdown', (e) => {
      if (!document.body.classList.contains('zen-mode')) return;
      if (e.target.closest?.('#playerDock, #zenExitBtn')) return;
      document.body.classList.add('zen-controls-visible');
      clearTimeout(zenTimer);
      zenTimer = setTimeout(() => {
        document.body.classList.remove('zen-controls-visible');
      }, 4000);
    });
  }

  function boot() {
    document.body.classList.add('ap-ui-rev');
    setupTopbarConsolidation();
    setupMorphDrawer();
    setupCoverShowcase();
    setupZenTouchControls();
    setupMobileBottomNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
