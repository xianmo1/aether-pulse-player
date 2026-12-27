/* ==========================================================================
   Aether Pulse Player — UI Revolution Runtime (public/js/ui-revolution.js)
   Non-destructive progressive enhancement for:
   1. Apple HIG typography / hit-target / glass audit & clamping
   2. Topbar overflow consolidation into More menu + dot version indicator
   3. Morph panel compact mode (~1/3 height) + grouped thumbnail drawer
   4. Particle lyrics readability preset (lower density, stroke gap, wrap)
   5. Mobile fullscreen player + 4-tab bottom nav + morph bottom sheet
   ========================================================================== */

(function initAetherUIRevolution() {
  'use strict';

  if (window.__AETHER_UI_REVOLUTION_INIT__) return;
  window.__AETHER_UI_REVOLUTION_INIT__ = true;

  const HIG_SCALE = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  const HIG_RADII = [0, 12, 16, 24, 999];
  const RECENT_MORPHS_KEY = 'aether_ui_rev_recent_morphs_v1';

  /**
   * 5. Particle Lyrics Readability Tuning Preset
   * Consumers (particle-engine.js / lyrics-engine.js) can read window.AetherLyricsRevolution
   */
  window.AetherLyricsRevolution = {
    densityScale: 0.68,          // Lower default density to prevent clumping
    strokeGapPx: 2.2,            // Leave breathing gap between strokes
    coreAlpha: 0.96,             // Bright core
    edgeAlpha: 0.22,             // Soft fading edge
    glowRadiusScale: 0.85,
    maxCharsPerLine: 14,         // Auto-wrap or scale down long lines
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

  function snapToHigFontSize(px) {
    if (!Number.isFinite(px) || px <= 0) return 13;
    if (px < 10) return 10;
    if (px < 11) return 11;
    let best = HIG_SCALE[0];
    let minDiff = Math.abs(px - best);
    for (let i = 1; i < HIG_SCALE.length; i += 1) {
      const diff = Math.abs(px - HIG_SCALE[i]);
      if (diff < minDiff) {
        minDiff = diff;
        best = HIG_SCALE[i];
      }
    }
    return best;
  }

  /**
   * 1. Clamp inline or legacy sub-11px fonts on mount
   */
  function normalizeSmallFonts() {
    const nodes = document.querySelectorAll('body *');
    let clamped = 0;
    nodes.forEach((el) => {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'CANVAS') return;
      const cs = window.getComputedStyle(el);
      const size = parseFloat(cs.fontSize);
      if (Number.isFinite(size) && size > 0 && size < 11) {
        el.style.fontSize = `${size < 10 ? 11 : Math.round(size)}px`;
        clamped += 1;
      }
    });
    return clamped;
  }

  /**
   * 2. Topbar Consolidation: keep core controls visible, move overflow into More menu
   */
  function setupTopbarConsolidation() {
    const topbar = document.querySelector('#topbar, .topbar, header.app-header, header');
    if (!topbar || topbar.dataset.apTopbarBound) return;
    topbar.dataset.apTopbarBound = '1';

    // Convert verbose version badges to subtle dot
    topbar.querySelectorAll('[class*="version"], [id*="version"], [data-version]').forEach((badge) => {
      const text = (badge.textContent || '').trim();
      if (text && /v?\d+\.\d+/i.test(text)) {
        badge.setAttribute('title', text);
        badge.setAttribute('aria-label', text);
        badge.textContent = '';
        badge.classList.add('ap-version-dot');
      }
    });

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'ap-more-trigger';
    moreBtn.setAttribute('aria-haspopup', 'menu');
    moreBtn.setAttribute('aria-expanded', 'false');
    moreBtn.textContent = '更多';

    const popover = document.createElement('div');
    popover.className = 'ap-more-popover ap-glass-drawer';
    popover.setAttribute('role', 'menu');

    moreBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const open = popover.classList.toggle('is-open');
      moreBtn.setAttribute('aria-expanded', String(open));
    });

    document.addEventListener('click', (e) => {
      if (!popover.contains(e.target) && e.target !== moreBtn) {
        popover.classList.remove('is-open');
        moreBtn.setAttribute('aria-expanded', 'false');
      }
    });

    topbar.appendChild(moreBtn);
    document.body.appendChild(popover);

    function collectLowPriorityButtons() {
      popover.innerHTML = '';
      const candidates = Array.from(topbar.querySelectorAll('button, a.btn')).filter((btn) => {
        if (btn === moreBtn) return false;
        const label = (btn.textContent || btn.getAttribute('aria-label') || '').trim();
        // Keep Logo, Source switcher, Search visible
        if (/logo|aether|搜索|search|音源|来源|source/i.test(label)) return false;
        return btn.offsetLeft + btn.offsetWidth > topbar.clientWidth - 96;
      });

      candidates.forEach((btn) => {
        btn.classList.add('ap-topbar-collapsed-item');
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'ap-more-popover-item';
        item.textContent = (btn.textContent || btn.getAttribute('aria-label') || '功能').trim();
        item.addEventListener('click', () => {
          popover.classList.remove('is-open');
          moreBtn.setAttribute('aria-expanded', 'false');
          btn.click();
        });
        popover.appendChild(item);
      });

      moreBtn.style.display = candidates.length > 0 ? 'inline-flex' : 'none';
    }

    collectLowPriorityButtons();
    window.addEventListener('resize', collectLowPriorityButtons, { passive: true });
  }

  /**
   * 3. Morph Drawer Controller (compact ~1/3 height + grouped thumbnail grid)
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
   * 6. Mobile Bottom Navigation (Home / Library / Search / Me)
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

    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      distinctFontSizes: Array.from(fontSizes).sort((a, b) => b - a),
      sub11pxElements: sub11Count,
      undersizedTouchTargets: undersizedHitCount,
      nestedGlassLayers: nestedGlassCount,
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      higFontTarget: HIG_SCALE,
      higRadiusTarget: HIG_RADII,
    };
  };

  function boot() {
    document.body.classList.add('ap-ui-rev');
    normalizeSmallFonts();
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
