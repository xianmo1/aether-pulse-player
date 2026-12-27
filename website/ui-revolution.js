/* ==========================================================================
   Aether Pulse Website — UI Revolution Runtime (website/ui-revolution.js)
   1. Giant translucent italic serif "Aether" hero watermark + safe-zone scrim
   2. Device-aware single glowing primary download CTA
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

    // Inject giant italic serif "Aether" watermark behind hero content
    if (!hero.querySelector('.ap-hero-serif-watermark')) {
      const watermark = document.createElement('div');
      watermark.className = 'ap-hero-serif-watermark';
      watermark.setAttribute('aria-hidden', 'true');
      watermark.textContent = 'Aether';
      hero.prepend(watermark);
    }

    // Upgrade primary download CTA with device detection
    const platform = detectPlatform();
    const primaryCta = hero.querySelector('a[href*="download"], a[href*="release"], .cta-primary, .btn-primary');
    if (primaryCta) {
      primaryCta.classList.add('ap-hero-primary-cta');
      primaryCta.dataset.apDetectedPlatform = platform.id;
      if (!primaryCta.dataset.apKeepLabel) {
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

    return {
      viewport: `${window.innerWidth}x${window.innerHeight}`,
      detectedPlatform: detectPlatform(),
      horizontalOverflowPx: Math.max(0, document.documentElement.scrollWidth - window.innerWidth),
      undersizedTouchTargets: undersizedHits,
      hasHeroWatermark: Boolean(document.querySelector('.ap-hero-serif-watermark')),
    };
  };

  function boot() {
    document.body.classList.add('ap-web-rev');
    enhanceHero();
    setupScrollStorytelling();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
