/* ==========================================================================
   Aether Pulse Website — UI Revolution Runtime (website/ui-revolution.js)
   1. Giant translucent italic serif "Aether" hero watermark + safe-zone scrim
   2. Device-aware glowing primary download CTA (preserves #heroBringHomeLabel)
   3. Scroll storytelling reveal & cool-to-warm section tagging
   4. Mobile 430/390/360 overflow & HIG self-audit hook
   ========================================================================== */

(function initAetherWebsiteRevolution() {
  'use strict';

  if (window.__AETHER_WEB_REVOLUTION_INIT__) return;
  window.__AETHER_WEB_REVOLUTION_INIT__ = true;

  function detectPlatform() {
    const ua = navigator.userAgent || '';
    const platform = (navigator.userAgentData && navigator.userAgentData.platform) || navigator.platform || '';
    if (/iPhone|iPad|iPod/i.test(ua)) return { id: 'ios', label: '获取 iOS 版' };
    if (/HarmonyOS|OpenHarmony/i.test(ua)) return { id: 'harmonyos', label: '获取鸿蒙版' };
    if (/Android/i.test(ua)) return { id: 'android', label: '下载 Android 版' };
    if (/Mac/i.test(platform) || /Macintosh/i.test(ua)) return { id: 'macos', label: '下载 macOS 版' };
    if (/Win/i.test(platform) || /Windows/i.test(ua)) return { id: 'windows', label: '下载 Windows 版' };
    return { id: 'desktop', label: '立即下载 Aether Pulse' };
  }

  function enhanceHero() {
    const hero = document.querySelector('#hero, .hero, section.hero-section, main > section:first-of-type');
    if (!hero || hero.dataset.apHeroEnhanced) return;
    hero.dataset.apHeroEnhanced = '1';

    // Inject subtle giant italic serif "Aether" watermark behind hero content
    if (!hero.querySelector('.ap-hero-serif-watermark')) {
      const watermark = document.createElement('div');
      watermark.className = 'ap-hero-serif-watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'Aether';
      hero.prepend(watermark);
    }

    // Upgrade primary download CTA with device detection while preserving child icon & #heroBringHomeLabel
    const platform = detectPlatform();
    const primaryCta = hero.querySelector('#heroBringHomeBtn, a[href*="download"], a[href*="release"], .cta-primary, .btn-primary');
    if (primaryCta) {
      primaryCta.classList.add('ap-hero-primary-cta');
      primaryCta.dataset.apDetectedPlatform = platform.id;
      const labelEl = primaryCta.querySelector('#heroBringHomeLabel');
      if (labelEl) {
        if (!labelEl.textContent?.trim()) {
          labelEl.textContent = platform.label;
        }
      } else if (!primaryCta.dataset.apKeepLabel) {
        primaryCta.textContent = platform.label;
      }
    }
  }

  function setupScrollStorytelling() {
    const sections = Array.from(document.querySelectorAll('main > section, body > section'));
    const temps = ['cool', 'cool', 'transition', 'warm', 'warm'];

    sections.forEach((sec, idx) => {
      if (!sec.dataset.apTemp) {
        sec.dataset.apTemp = temps[Math.min(idx, temps.length - 1)];
      }
      if (idx > 0) sec.classList.add('ap-reveal');
    });

    const reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion || typeof IntersectionObserver === 'undefined') {
      sections.forEach((sec) => sec.classList.add('is-visible'));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    );

    sections.slice(1).forEach((sec) => io.observe(sec));
  }

  function setupMobilePillsScrollFade() {
    const pills = document.getElementById('heroGlassPills');
    if (!pills || pills.dataset.apScrollFadeBound) return;
    pills.dataset.apScrollFadeBound = '1';

    const dockRight = pills.closest('.dock-right');
    const sync = () => {
      const maxScroll = Math.max(0, pills.scrollWidth - pills.clientWidth);
      let state = 'none';
      if (maxScroll > 2) {
        if (pills.scrollLeft <= 2) state = 'start';
        else if (pills.scrollLeft >= maxScroll - 2) state = 'end';
        else state = 'middle';
      }
      pills.dataset.scrollState = state;
      if (dockRight) {
        dockRight.classList.toggle('ap-pills-scroll-end', state === 'end' || state === 'none');
      }
    };

    pills.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync, { passive: true });
    sync();
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(sync);
    }
  }

  window.__AETHER_WEB_AUDIT__ = function runWebsiteAudit() {
    const isMobile = window.innerWidth <= 768;
    const minHit = isMobile ? 44 : 28;
    let undersizedHits = 0;

    document.querySelectorAll('button, a.btn, .ap-hero-primary-cta, .ap-nav-pill-btn').forEach((el) => {
      if (el.offsetParent === null) return;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && (r.width < minHit || r.height < minHit)) {
        undersizedHits += 1;
      }
    });

    const navBar = document.querySelector('.nav-bar');
    const heroTitle = document.getElementById('heroMainTitle');
    const heroCta = document.getElementById('heroBringHomeBtn');
    const heroLyrics = document.querySelector('.stage-lyrics');
    const heroDock = document.getElementById('heroPlayerDock');

    const toBox = (el) => {
      if (!el || el.offsetParent === null) return null;
      const r = el.getBoundingClientRect();
      return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(r.right), b: Math.round(r.bottom) };
    };

    const navBox = toBox(navBar);
    const titleBox = toBox(heroTitle);
    const ctaBox = toBox(heroCta);
    const lyricsBox = toBox(heroLyrics);
    const dockBox = toBox(heroDock);

    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      detectedPlatform: detectPlatform(),
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      undersizedTouchTargets: undersizedHits,
      hasHeroWatermark: Boolean(document.querySelector('.ap-hero-serif-watermark')),
      navBottom: navBox?.b ?? null,
      heroTitleBox: titleBox,
      heroCtaBox: ctaBox,
      heroCtaAboveFold: Boolean(ctaBox && ctaBox.b <= window.innerHeight + 1),
      navOverlapsHero: Boolean(navBox && titleBox && navBox.b > titleBox.y + 1),
      heroOverlapsDock: Boolean(lyricsBox && dockBox && lyricsBox.b > dockBox.y + 2),
      particleMetrics: window.__AETHER_WEB_PARTICLES__ || null,
    };
  };

  function boot() {
    document.body.classList.add('ap-web-rev');
    enhanceHero();
    setupScrollStorytelling();
    setupMobilePillsScrollFade();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
