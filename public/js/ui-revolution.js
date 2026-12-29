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

(function initAetherUIRevolution() {
  'use strict';

  if (window.__AETHER_UI_REVOLUTION_INIT__) return;
  window.__AETHER_UI_REVOLUTION_INIT__ = true;

  const HIG_SCALE = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  const HIG_RADII = [0, 12, 16, 24, 999];
  const RECENT_MORPHS_KEY = 'aether_ui_rev_recent_morphs_v1';

  /**
   * Particle Lyrics Readability Tuning Preset
   * Consumers (particle-engine.js / lyrics-engine.js) can read window.AetherLyricsRevolution
   */
  window.AetherLyricsRevolution = {
    densityScale: 0.68,
    strokeGapPx: 2.2,
    coreAlpha: 0.96,
    edgeAlpha: 0.22,
    glowRadiusScale: 0.85,
    maxCharsPerLine: 14,
    autoScaleMin: 0.76,
    fullscreenBoost: 1.18,
    formatLine(text) {
      const clean = String(text || '').trim();
      if (clean.length <= this.maxCharsPerLine) return [clean];
      const mid = Math.ceil(clean.length / 2);
      const splitIdx = clean.lastIndexOf(' ', mid + 3);
      if (splitIdx > 4) {
        return [clean.slice(0, splitIdx).trim(), clean.slice(splitIdx + 1).trim()];
      }
      return [clean.slice(0, mid), clean.slice(mid)];
    },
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
      if (collapsed) {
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
          'ap-compact-platforms',
          'ap-search-collapsed',
          'ap-search-expanded'
        );
        searchForm?.classList.remove('is-expanded');
        if (btnSearchToggle) btnSearchToggle.hidden = true;
        if (btnSearchClose) btnSearchClose.hidden = true;
        searchExpanded = false;

        // Defer mobile button visibility to existing mobile CSS rules
        TOPBAR_OVERFLOW_PRIORITY.forEach((spec) => {
          setCollapsedState(document.getElementById(spec.id), false);
        });
        collapsedIdSet = new Set(TOPBAR_ALWAYS_IN_MORE);
        // Include mobile-hidden controls inside More popover when user taps "···"
        if (window.innerWidth <= 768) {
          TOPBAR_OVERFLOW_PRIORITY.forEach((spec) => {
            if (spec.id !== 'btnAccounts') collapsedIdSet.add(spec.id);
          });
        }
        if (!popover.hidden) {
          buildMorePopover();
          positionPopover();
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

      collapsedIdSet = nextCollapsed;
      if (!popover.hidden) {
        buildMorePopover();
        positionPopover();
      }
    }

    function scheduleReflow() {
      if (rafId) return;
      rafId = requestAnimationFrame(reflowTopbar);
    }

    // Event wiring
    btnMore.addEventListener('click', (e) => {
      e.stopPropagation();
      if (popover.hidden) openPopover(false);
      else closePopover(false);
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
      if (e.key === 'Escape') {
        if (!popover.hidden) {
          closePopover(true);
        } else if (searchExpanded) {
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
      const mo = new MutationObserver(() => {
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

  /**
   * Morph Drawer Controller (stub preserved until Batch 2)
   */
  function setupMorphDrawer() {
    const morphButtons = Array.from(
      document.querySelectorAll('[data-morph], [data-mode], .morph-btn, .shape-btn')
    );
    if (morphButtons.length < 4) return;

    const host = morphButtons[0].parentElement;
    if (!host || host.dataset.apMorphBound) return;
    host.dataset.apMorphBound = '1';
    host.classList.add('ap-morph-host');

    const recent = (() => {
      try {
        return JSON.parse(localStorage.getItem(RECENT_MORPHS_KEY) || '[]');
      } catch {
        return [];
      }
    })();

    const backdrop = document.createElement('div');
    backdrop.className = 'ap-morph-drawer-backdrop';
    const drawer = document.createElement('aside');
    drawer.className = 'ap-morph-drawer ap-glass-drawer';
    drawer.setAttribute('aria-label', '全部粒子形态');

    const drawerHeader = document.createElement('div');
    drawerHeader.className = 'ap-morph-compact-header';
    drawerHeader.innerHTML = '<strong>粒子形态库</strong>';
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'ap-morph-chip';
    closeBtn.textContent = '收起';
    closeBtn.addEventListener('click', () => backdrop.classList.remove('is-open'));
    drawerHeader.appendChild(closeBtn);
    drawer.appendChild(drawerHeader);

    const grid = document.createElement('div');
    grid.className = 'ap-morph-grid';

    morphButtons.forEach((btn, idx) => {
      const name = (btn.textContent || btn.dataset.morph || `形态 ${idx + 1}`).trim();
      const tile = document.createElement('button');
      tile.type = 'button';
      tile.className = 'ap-morph-tile';
      tile.innerHTML = `<div class="ap-morph-thumb" aria-hidden="true">✦</div><span class="ap-morph-tile-label">${name}</span>`;
      tile.addEventListener('click', () => {
        btn.click();
        const nextRecent = [name, ...recent.filter((n) => n !== name)].slice(0, 4);
        try {
          localStorage.setItem(RECENT_MORPHS_KEY, JSON.stringify(nextRecent));
        } catch {
          // ignore storage quota errors
        }
        backdrop.classList.remove('is-open');
      });
      grid.appendChild(tile);
    });

    drawer.appendChild(grid);
    backdrop.appendChild(drawer);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.classList.remove('is-open');
    });
    document.body.appendChild(backdrop);

    const openTrigger = document.createElement('button');
    openTrigger.type = 'button';
    openTrigger.className = 'ap-morph-current-pill';
    openTrigger.textContent = `全部形态 (${morphButtons.length})`;
    openTrigger.addEventListener('click', () => backdrop.classList.add('is-open'));
    host.prepend(openTrigger);

    window.__AETHER_OPEN_MORPH_DRAWER__ = () => backdrop.classList.add('is-open');
  }

  /**
   * Mobile Bottom Navigation (preserved until Batch 4)
   */
  function setupMobileBottomNav() {
    if (document.querySelector('.ap-mobile-bottom-nav')) return;

    const nav = document.createElement('nav');
    nav.className = 'ap-mobile-bottom-nav';
    nav.setAttribute('aria-label', '移动端主导航');

    const tabs = [
      { id: 'home', label: '首页', icon: '◎' },
      { id: 'library', label: '曲库', icon: '♫' },
      { id: 'search', label: '搜索', icon: '⌕' },
      { id: 'me', label: '我的', icon: '◉' },
    ];

    document.body.dataset.apMobileTab = 'home';

    tabs.forEach((tab, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ap-mobile-nav-btn${index === 0 ? ' is-active' : ''}`;
      btn.dataset.tab = tab.id;
      btn.innerHTML = `<span aria-hidden="true">${tab.icon}</span><span>${tab.label}</span>`;
      btn.addEventListener('click', () => {
        nav.querySelectorAll('.ap-mobile-nav-btn').forEach((b) => b.classList.remove('is-active'));
        btn.classList.add('is-active');
        document.body.dataset.apMobileTab = tab.id;
        window.dispatchEvent(new CustomEvent('aether:mobile-tab', { detail: { tab: tab.id } }));
      });
      nav.appendChild(btn);
    });

    document.body.appendChild(nav);
  }

  /**
   * Quantified Apple HIG Self-Audit Hook for PR Verification
   */
  window.__AETHER_UI_AUDIT__ = function runAppleHigAudit() {
    const isMobile = window.innerWidth <= 768;
    const minHit = isMobile ? 44 : 28;
    const fontSizes = new Set();
    let sub11Count = 0;
    let undersizedHitCount = 0;
    let nestedGlassCount = 0;

    document.querySelectorAll('body *').forEach((el) => {
      if (el.offsetParent === null) return;
      const cs = window.getComputedStyle(el);
      const fs = Math.round(parseFloat(cs.fontSize) * 10) / 10;
      if (Number.isFinite(fs) && fs > 0) {
        fontSizes.add(fs);
        if (fs < 11) sub11Count += 1;
      }
      if (el.matches('button, [role="button"], a.btn')) {
        const rect = el.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0 && (rect.width < minHit || rect.height < minHit)) {
          undersizedHitCount += 1;
        }
      }
      if (cs.backdropFilter && cs.backdropFilter !== 'none') {
        let parent = el.parentElement;
        while (parent && parent !== document.body) {
          const pcs = window.getComputedStyle(parent);
          if (pcs.backdropFilter && pcs.backdropFilter !== 'none') {
            nestedGlassCount += 1;
            break;
          }
          parent = parent.parentElement;
        }
      }
    });

    const topBar = document.getElementById('topBar');
    const barRect = topBar ? topBar.getBoundingClientRect() : null;
    let topbarClippedButtons = 0;
    if (topBar && barRect) {
      topBar.querySelectorAll('button').forEach((btn) => {
        if (btn.offsetParent === null) return;
        const r = btn.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) {
          if (r.right > barRect.right + 1 || r.left < barRect.left - 1 || btn.scrollWidth > btn.clientWidth + 1) {
            topbarClippedButtons += 1;
          }
        }
      });
    }

    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      distinctFontSizes: Array.from(fontSizes).sort((a, b) => b - a),
      sub11pxElements: sub11Count,
      undersizedTouchTargets: undersizedHitCount,
      nestedGlassLayers: nestedGlassCount,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      topbarOverflowPx: topBar ? Math.max(0, topBar.scrollWidth - topBar.clientWidth) : 0,
      topbarClippedButtons,
      higFontTarget: HIG_SCALE,
      higRadiusTarget: HIG_RADII,
    };
  };

  function boot() {
    document.body.classList.add('ap-ui-rev');
    setupTopbarConsolidation();
    setupMorphDrawer();
    setupMobileBottomNav();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
