// Aether Pulse Official Website — 4-Act Scroll-Scrubbed Cinema Choreography, Typewriter Cues,
// Apple Liquid Glass Playground, China Download Acceleration & Live GitHub Release Sync
import { CinemaEngine } from './cinema-engine.js?v=1.2.2';

const REPO = 'xianmo1/aether-pulse-player';
const FALLBACK_VERSION = 'v1.2.0';

const toastEl = document.getElementById('siteToast');
let toastTimer = null;
function showToast(msg) {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2600);
}

// ==================== 1. 4-ACT PINNED SCROLL-SCRUBBED CINEMA STAGE ====================
const canvas = document.getElementById('heroParticles');
const cinema = new CinemaEngine(canvas);

const stageEl = document.getElementById('cinemaStage');
const bgWordEl = document.getElementById('cinemaBgWord');
const act1El = document.getElementById('act1');
const act2El = document.getElementById('act2');
const act3El = document.getElementById('act3');
const act4El = document.getElementById('act4');
const tw2El = document.getElementById('typewriterAct2');
const tw3El = document.getElementById('typewriterAct3');
const tw4El = document.getElementById('typewriterAct4');
const hudEl = document.getElementById('cinemaHud');
const hudTimecode = document.getElementById('hudTimecode');
const hudActLabel = document.getElementById('hudActLabel');
const hudFill = document.getElementById('hudFill');
const hudKnob = document.getElementById('hudKnob');
const fpsEl = document.getElementById('fpsCounter');
const pgFpsEl = document.getElementById('pgFpsLabel');

cinema.onFps = (fps) => {
  if (fpsEl) fpsEl.textContent = `${fps} FPS`;
  if (pgFpsEl) pgFpsEl.textContent = `${fps} FPS · CINEMA ENGINE`;
};

function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}

function bandAlpha(p, inStart, inEnd, outStart, outEnd) {
  if (p < inStart || p > outEnd) return 0;
  if (p < inEnd) return clamp01((p - inStart) / (inEnd - inStart));
  if (p > outStart) return clamp01(1 - (p - outStart) / (outEnd - outStart));
  return 1;
}

function setTypewriterProgress(el, progress) {
  if (!el) return;
  const full = el.dataset.full || '';
  const count = Math.round(clamp01(progress) * full.length);
  const slice = full.slice(0, count);
  if (el.textContent !== slice) el.textContent = slice;
  el.classList.toggle('done', count >= full.length || count === 0);
}

function applyActChoreography(el, alpha, slideX = 0, slideY = 24) {
  if (!el) return;
  el.style.opacity = alpha.toFixed(3);
  const inv = 1 - alpha;
  el.style.transform = `translate3d(${(slideX * inv).toFixed(1)}px, ${(slideY * inv).toFixed(1)}px, 0) scale(${(0.965 + alpha * 0.035).toFixed(4)})`;
  el.classList.toggle('is-visible', alpha > 0.25);
}

function computeStageScrollProgress() {
  if (!stageEl) return 0;
  const rect = stageEl.getBoundingClientRect();
  const scrollable = Math.max(1, stageEl.offsetHeight - window.innerHeight);
  return clamp01(-rect.top / scrollable);
}

function scrollToCinemaProgress(p) {
  if (!stageEl) return;
  const scrollable = Math.max(1, stageEl.offsetHeight - window.innerHeight);
  const top = stageEl.offsetTop + clamp01(p) * scrollable;
  window.scrollTo({ top, behavior: 'smooth' });
}

let autoPlayRaf = null;
const autoPlayBtn = document.getElementById('btnAutoPlayCinema');
function stopAutoPlay() {
  if (autoPlayRaf) {
    cancelAnimationFrame(autoPlayRaf);
    autoPlayRaf = null;
    if (autoPlayBtn) autoPlayBtn.textContent = '▶ 自动播放四幕演示';
  }
}

autoPlayBtn?.addEventListener('click', () => {
  if (autoPlayRaf) {
    stopAutoPlay();
    return;
  }
  if (autoPlayBtn) autoPlayBtn.textContent = '⏸ 停止自动巡游';
  const scrollable = Math.max(1, stageEl.offsetHeight - window.innerHeight);
  let pStart = computeStageScrollProgress();
  if (pStart > 0.94) pStart = 0;
  const t0 = performance.now();
  const durationMs = 11500;
  const tick = (now) => {
    const dt = (now - t0) / durationMs;
    const p = Math.min(1, pStart + dt * (1 - pStart));
    window.scrollTo({ top: stageEl.offsetTop + p * scrollable, behavior: 'instant' });
    if (p < 1) {
      autoPlayRaf = requestAnimationFrame(tick);
    } else {
      stopAutoPlay();
    }
  };
  autoPlayRaf = requestAnimationFrame(tick);
});

window.addEventListener('wheel', stopAutoPlay, { passive: true });
window.addEventListener('touchstart', stopAutoPlay, { passive: true });

// Draggable Cinema Timeline Scrubber HUD
const hudScrubber = document.getElementById('hudScrubber');
let scrubbingHud = false;
function scrubFromPointer(e) {
  if (!hudScrubber || !stageEl) return;
  const bg = hudScrubber.querySelector('.hud-track-bg');
  const rect = bg.getBoundingClientRect();
  const ratio = clamp01((e.clientX - rect.left) / rect.width);
  const scrollable = Math.max(1, stageEl.offsetHeight - window.innerHeight);
  window.scrollTo({ top: stageEl.offsetTop + ratio * scrollable, behavior: 'instant' });
}
hudScrubber?.addEventListener('pointerdown', (e) => {
  if (e.target.closest('.hud-step')) return;
  stopAutoPlay();
  scrubbingHud = true;
  scrubFromPointer(e);
});
window.addEventListener('pointermove', (e) => {
  cinema.setPointer(e.clientX / Math.max(1, window.innerWidth), e.clientY / Math.max(1, window.innerHeight));
  if (scrubbingHud) scrubFromPointer(e);
});
window.addEventListener('pointerup', () => { scrubbingHud = false; });

document.querySelectorAll('.hud-step').forEach((btn) => {
  btn.addEventListener('click', () => {
    stopAutoPlay();
    scrollToCinemaProgress(Number(btn.dataset.jumpP || 0));
  });
});

window.addEventListener('resize', () => cinema.resize());
window.addEventListener('click', (e) => {
  if (e.target.closest('a, button, input, #hudScrubber')) return;
  cinema.triggerBeat(0.95, e.clientX, e.clientY);
});

// Master 60/120 FPS Render & Choreography Loop
function frame(now) {
  const rawP = computeStageScrollProgress();
  cinema.setScrollProgress(rawP);
  cinema.render(now);

  const p = cinema.progress;

  // Monumental Depth Watermark scales & fades cleanly through Act 1 -> Act 4
  if (bgWordEl) {
    const wordScale = 1 + p * 0.42;
    const wordAlpha = p < 0.24 ? 1 - p * 2.2 : p > 0.78 ? (p - 0.78) * 3.0 : 0.22;
    bgWordEl.style.transform = `translate(-50%, -50%) scale(${wordScale.toFixed(3)})`;
    bgWordEl.style.opacity = clamp01(wordAlpha).toFixed(3);
  }

  // Exact Timestamped 4-Act Choreography (inspired by "3.50 标题进场 - 4.20 打字机进场 - 6.00 共同离场")
  // Act 1: 0.00 -> 0.23
  const a1 = p < 0.16 ? 1 : clamp01(1 - (p - 0.16) / 0.08);
  applyActChoreography(act1El, a1, 0, -28 * (1 - a1));

  // Act 2: 0.22 -> 0.50 (Right split headline + typewriter)
  const a2 = bandAlpha(p, 0.21, 0.29, 0.44, 0.51);
  applyActChoreography(act2El, a2, 34, 18);
  setTypewriterProgress(tw2El, (p - 0.25) / 0.15);

  // Act 3: 0.49 -> 0.77 (Left split headline + typewriter)
  const a3 = bandAlpha(p, 0.49, 0.57, 0.72, 0.79);
  applyActChoreography(act3El, a3, -34, 18);
  setTypewriterProgress(tw3El, (p - 0.53) / 0.15);

  // Act 4: 0.77 -> 1.00 (Mechanical shutter wide open climax)
  const a4 = bandAlpha(p, 0.77, 0.85, 1.02, 1.05);
  applyActChoreography(act4El, a4, 0, 26);
  setTypewriterProgress(tw4El, (p - 0.81) / 0.12);

  // Cinema HUD Timecode (00:00.00 -> 00:12.00) & Scrubber Position
  const sec = p * 12;
  const whole = Math.floor(sec);
  const centi = Math.floor((sec - whole) * 100);
  if (hudTimecode) {
    hudTimecode.textContent = `00:${String(whole).padStart(2, '0')}.${String(centi).padStart(2, '0')} / 00:12.00`;
  }
  const pct = (p * 100).toFixed(2) + '%';
  if (hudFill) hudFill.style.width = pct;
  if (hudKnob) hudKnob.style.left = pct;

  const actIdx = p < 0.23 ? 0 : p < 0.50 ? 1 : p < 0.77 ? 2 : 3;
  const actNames = [
    'ACT 01 · 星海初醒',
    'ACT 02 · 液态成镜',
    'ACT 03 · 手机直连',
    'ACT 04 · 光圈绽放',
  ];
  if (hudActLabel) hudActLabel.textContent = actNames[actIdx];
  document.querySelectorAll('.hud-step').forEach((s, idx) => s.classList.toggle('active', idx === actIdx));

  // Fade out bottom Cinema HUD cleanly once scrolling past the 4-Act stage so it never peeks behind top navbar
  if (hudEl && stageEl) {
    const stageBottom = stageEl.getBoundingClientRect().bottom;
    const hudAlpha = clamp01((stageBottom - (window.innerHeight - 96)) / 96);
    hudEl.style.opacity = hudAlpha.toFixed(3);
    hudEl.style.pointerEvents = hudAlpha > 0.15 ? 'auto' : 'none';
  }

  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ==================== 2. SCROLL-TRIGGERED EDITORIAL REVEALS ====================
const revealObserver = new IntersectionObserver(
  (entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('revealed');
        revealObserver.unobserve(entry.target);
      }
    }
  },
  { threshold: 0.12 }
);
document.querySelectorAll('[data-reveal]').forEach((el) => revealObserver.observe(el));

// ==================== 3. LIVE PLAYGROUND (UNIVERSE + APPLE LIQUID GLASS) ====================
const LYRIC_LINES = [
  ['每一记鼓点都化作漫天通透星芒', 'Every beat blooms into 89,000 luminous starlight particles'],
  ['网易云 · QQ · 酷狗，三平台曲库合一', 'NetEase, QQ Music & KuGou unified in one zero-config engine'],
  ['清透、标准、雾面，液态玻璃随心折射', 'Clear, Standard & Tinted Apple Liquid Glass in real time'],
  ['整张专辑与自建歌单，手机直连即刻开听', 'Full-album playback & custom playlists directly on your phone'],
];
let lyricIdx = 0;
setInterval(() => {
  lyricIdx = (lyricIdx + 1) % LYRIC_LINES.length;
  const act = document.getElementById('lyricActive');
  const sub = document.getElementById('lyricSub');
  if (act) act.textContent = LYRIC_LINES[lyricIdx][0];
  if (sub) sub.textContent = LYRIC_LINES[lyricIdx][1];
}, 4200);

document.getElementById('universePills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.ctrl-pill');
  if (!btn) return;
  const u = btn.dataset.universe;
  cinema.setManualUniverse(u === 'auto' ? null : u);
  document.querySelectorAll('#universePills .ctrl-pill').forEach((b) => b.classList.toggle('active', b === btn));
  showToast(`粒子宇宙已切换：${btn.textContent.trim()}`);
});

document.getElementById('btnTriggerBeat')?.addEventListener('click', () => {
  cinema.triggerBeat(1.35);
});

const strengthRange = document.getElementById('strengthRange');
const opacityRange = document.getElementById('opacityRange');
const strengthOut = document.getElementById('strengthOut');
const opacityOut = document.getElementById('opacityOut');

function applyLiquidGlass(strength, opacity, mode) {
  const s = Math.max(15, Math.min(100, Number(strength)));
  const o = Math.max(10, Math.min(85, Number(opacity)));
  const blurPx = Math.round(10 + s * 0.34);
  const satPct = Math.round(125 + s * 1.1);
  const bgAlpha = (0.14 + (o / 100) * 0.72).toFixed(3);
  const hoverAlpha = Math.min(0.92, Number(bgAlpha) + 0.08).toFixed(3);
  const borderAlpha = (0.14 + (s / 100) * 0.24).toFixed(3);
  const hiAlpha = (0.16 + (s / 100) * 0.36).toFixed(3);

  const root = document.documentElement.style;
  root.setProperty('--glass-blur', `${blurPx}px`);
  root.setProperty('--glass-sat', `${satPct}%`);
  root.setProperty('--glass-bg', `rgba(14, 21, 44, ${bgAlpha})`);
  root.setProperty('--glass-bg-hover', `rgba(22, 32, 64, ${hoverAlpha})`);
  root.setProperty('--glass-border', `rgba(255, 255, 255, ${borderAlpha})`);
  root.setProperty('--glass-highlight', `rgba(255, 255, 255, ${hiAlpha})`);

  if (strengthRange) strengthRange.value = String(s);
  if (opacityRange) opacityRange.value = String(o);
  if (strengthOut) strengthOut.textContent = `${s}%`;
  if (opacityOut) opacityOut.textContent = `${o}%`;

  if (mode) {
    document.querySelectorAll('#glassPresets .ctrl-pill').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === mode);
    });
  }
}

document.getElementById('glassPresets')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.ctrl-pill');
  if (!btn) return;
  const map = {
    clear: { s: 42, o: 16, name: '清透 Clear' },
    balanced: { s: 58, o: 38, name: '标准 Standard' },
    tinted: { s: 88, o: 68, name: '雾面 Tinted' },
  };
  const cfg = map[btn.dataset.mode];
  if (cfg) {
    applyLiquidGlass(cfg.s, cfg.o, btn.dataset.mode);
    showToast(`液态玻璃风格已切换：${cfg.name}`);
  }
});
strengthRange?.addEventListener('input', () => applyLiquidGlass(strengthRange.value, opacityRange.value, 'custom'));
opacityRange?.addEventListener('input', () => applyLiquidGlass(strengthRange.value, opacityRange.value, 'custom'));

// ==================== 4. CHINA ACCELERATED DOWNLOAD MIRRORS & SMART OS DETECTION ====================
const DOWNLOAD_ROUTES = {
  ghproxy: { label: '🇨🇳 国内加速 1（gh-proxy）', prefix: 'https://gh-proxy.com/' },
  edgeone: { label: '🇨🇳 腾讯 EdgeOne 节点', prefix: 'https://edgeone.gh-proxy.com/' },
  hk: { label: '🇭🇰 香港高速节点', prefix: 'https://hk.gh-proxy.com/' },
  ghfast: { label: '⚡ 备用加速（ghfast）', prefix: 'https://ghfast.top/' },
  ddlc: { label: '⚡ 备用加速 2（ddlc）', prefix: 'https://gh.ddlc.top/' },
  direct: { label: '🌐 GitHub 官方原源', prefix: '' },
};

function isLikelyMainlandChina() {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const lang = (navigator.language || '').toLowerCase();
    return /shanghai|chongqing|harbin|urumqi|beijing/i.test(tz) || lang === 'zh-cn';
  } catch {
    return true;
  }
}

let activeRouteKey = (() => {
  try {
    const saved = localStorage.getItem('aether_site_dl_route');
    if (saved && DOWNLOAD_ROUTES[saved]) return saved;
  } catch {}
  return isLikelyMainlandChina() ? 'ghproxy' : 'direct';
})();
let currentVersionTag = FALLBACK_VERSION;

document.querySelectorAll('[data-asset]').forEach((el) => {
  if (!el.dataset.rawUrl) el.dataset.rawUrl = el.getAttribute('href') || '';
});

function buildRouteUrl(rawUrl, routeKey = activeRouteKey) {
  const cfg = DOWNLOAD_ROUTES[routeKey] || DOWNLOAD_ROUTES.direct;
  return cfg.prefix ? `${cfg.prefix}${rawUrl}` : rawUrl;
}

function detectOS() {
  const ua = navigator.userAgent || '';
  const plat = navigator.platform || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/HarmonyOS|HMSCore/i.test(ua)) return 'android';
  if (/Android/i.test(ua)) return 'android';
  if (/Mac/i.test(ua) || /Mac/i.test(plat)) return 'macos';
  if (/Win/i.test(ua) || /Win/i.test(plat)) return 'windows';
  return 'windows';
}

const userOS = detectOS();
const osRecCard = document.querySelector(`.dl-card[data-os="${userOS}"]`);
if (osRecCard) {
  osRecCard.classList.add('recommended');
  const badge = osRecCard.querySelector('.dl-rec-badge');
  if (badge) badge.hidden = false;
}

const smartBtn = document.getElementById('smartDownloadBtn');
const smartLabel = document.getElementById('smartDownloadLabel');
const osPrimaryAsset = {
  windows: { sel: '[data-asset="win-setup"]', label: '免费下载 Windows x64 安装版' },
  macos: { sel: '[data-asset="mac-arm64-dmg"]', label: '免费下载 macOS (M1–M4) DMG' },
  android: { sel: '[data-asset="android-apk"]', label: '下载 Android & 鸿蒙直装 APK' },
  ios: { sel: '[data-asset="ios-ipa"]', label: '下载 iOS 原生直连 IPA' },
};

function syncSmartCta(verTag = currentVersionTag) {
  currentVersionTag = verTag;
  const info = osPrimaryAsset[userOS] || osPrimaryAsset.windows;
  const linkEl = document.querySelector(info.sel);
  if (smartBtn && linkEl) smartBtn.href = linkEl.href;
  const suffix = activeRouteKey === 'direct' ? verTag : `${verTag} · 国内加速`;
  if (smartLabel) smartLabel.textContent = `${info.label} (${suffix})`;
}

function applyDownloadRoute(routeKey, { announce = false } = {}) {
  if (!DOWNLOAD_ROUTES[routeKey]) return;
  activeRouteKey = routeKey;
  try { localStorage.setItem('aether_site_dl_route', routeKey); } catch {}
  document.querySelectorAll('[data-asset]').forEach((el) => {
    if (el.dataset.rawUrl) el.href = buildRouteUrl(el.dataset.rawUrl, routeKey);
  });
  document.querySelectorAll('#routePills .ctrl-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.route === routeKey);
  });
  const stEl = document.getElementById('routeStatusText');
  if (stEl) stEl.textContent = `当前下载线路：${DOWNLOAD_ROUTES[routeKey].label}`;
  syncSmartCta(currentVersionTag);
  if (announce) showToast(`已切换至：${DOWNLOAD_ROUTES[routeKey].label}`);
}

document.getElementById('routePills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('.ctrl-pill');
  if (btn?.dataset.route) applyDownloadRoute(btn.dataset.route, { announce: true });
});

document.getElementById('btnPingRoutes')?.addEventListener('click', async () => {
  const btn = document.getElementById('btnPingRoutes');
  if (btn) btn.textContent = '测速中...';
  const probeTarget = 'https://raw.githubusercontent.com/xianmo1/aether-pulse-player/main/package.json';
  const results = [];
  await Promise.all(
    Object.entries(DOWNLOAD_ROUTES).map(async ([key, cfg]) => {
      const pill = document.querySelector(`#routePills .ctrl-pill[data-route="${key}"]`);
      const t0 = performance.now();
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 5000);
      try {
        await fetch(`${cfg.prefix}${probeTarget}?_t=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
        clearTimeout(timer);
        const ms = Math.round(performance.now() - t0);
        results.push({ key, ms });
        if (pill) {
          pill.querySelector('.ms-tag')?.remove();
          const sp = document.createElement('span');
          sp.className = 'ms-tag';
          sp.textContent = `${ms}ms`;
          pill.appendChild(sp);
        }
      } catch {
        clearTimeout(timer);
        if (pill) {
          pill.querySelector('.ms-tag')?.remove();
          const sp = document.createElement('span');
          sp.className = 'ms-tag';
          sp.style.color = '#fda4af';
          sp.textContent = '超时';
          pill.appendChild(sp);
        }
      }
    })
  );
  if (btn) btn.textContent = '重新测速';
  results.sort((a, b) => a.ms - b.ms);
  if (results.length > 0) {
    applyDownloadRoute(results[0].key);
    showToast(`✅ 已自动切换至最快节点：${DOWNLOAD_ROUTES[results[0].key].label} (${results[0].ms}ms)`);
  } else {
    showToast('测速未收到响应，请手动切换线路或检查网络');
  }
});

applyDownloadRoute(activeRouteKey);

function switchGuide(key) {
  document.querySelectorAll('#guideTabs .guide-tab').forEach((t) => t.classList.toggle('active', t.dataset.guide === key));
  document.querySelectorAll('.guide-pane').forEach((p) => p.classList.toggle('active', p.dataset.pane === key));
}
switchGuide(userOS);

document.getElementById('guideTabs')?.addEventListener('click', (e) => {
  const tab = e.target.closest('.guide-tab');
  if (tab) switchGuide(tab.dataset.guide);
});
document.querySelectorAll('[data-jump-guide]').forEach((a) => {
  a.addEventListener('click', () => switchGuide(a.dataset.jumpGuide));
});

document.querySelectorAll('.copy-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    const text = btn.dataset.copy || '';
    try {
      await navigator.clipboard.writeText(text);
      showToast('✅ 命令已复制到剪贴板');
    } catch {
      showToast('请手动选中并复制上方命令');
    }
  });
});

// ==================== 5. AUTO-SYNC LATEST GITHUB RELEASE LINKS ====================
fetch(`https://api.github.com/repos/${REPO}/releases/latest`)
  .then((r) => (r.ok ? r.json() : null))
  .then((rel) => {
    if (!rel?.tag_name || !Array.isArray(rel.assets) || rel.assets.length === 0) return;
    const tag = rel.tag_name;
    const navVer = document.getElementById('navVersion');
    const dlTag = document.getElementById('dlVersionTag');
    if (navVer) navVer.textContent = tag;
    if (dlTag) dlTag.textContent = tag;

    const findAsset = (re) => rel.assets.find((a) => re.test(a.name));
    const mappings = [
      ['win-setup', /Setup-.*\.exe$/i],
      ['win-portable', /Portable-.*\.exe$/i],
      ['mac-arm64-dmg', /mac-arm64\.dmg$/i],
      ['mac-arm64-zip', /mac-arm64\.zip$/i],
      ['mac-x64-dmg', /mac-x64\.dmg$/i],
      ['android-apk', /Android-HarmonyOS-.*\.apk$/i],
      ['ios-ipa', /iOS-.*\.ipa$/i],
      ['harmony-zip', /HarmonyOS-NEXT-Project-.*\.zip$/i],
    ];
    for (const [key, re] of mappings) {
      const asset = findAsset(re);
      const el = document.querySelector(`[data-asset="${key}"]`);
      if (asset?.browser_download_url && el) {
        el.dataset.rawUrl = asset.browser_download_url;
        el.href = buildRouteUrl(asset.browser_download_url, activeRouteKey);
      }
    }
    syncSmartCta(tag);
  })
  .catch(() => {
    // keep verified v1.2.0 fallback links
  });
