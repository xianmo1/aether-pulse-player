// Aether Pulse Website 2.0 — Main Orchestrator
// Connects all 12 upgrades:
// 1. Live Playable 89K+ WebGL2 Hero Stage
// 2. Scroll Cruise Particle Morphing (Prism -> Lyrics -> Offline Vault -> Portal)
// 3. Mouse Gravity Vortex / Dwell Orbit Ring / Click Supernova Burst / Touch Trail
// 4. Cover World (Click any album cover -> entire website palette repaints instantaneously)
// 5. Local Time-of-Day & Four-Seasons / Holiday Atmosphere
// 6. Audible Website (3 Royalty-Free WebAudio Synth Tracks + Corner Glass Mini-Player)
// 7. Download Ceremony (Platform Icon Particle Morph -> Star-Trail -> "欢迎来到星云")
// 8. Breathing Interactive Particle Typography Stats (89K+ / 473 / 6)
// 9. v1.7 9:16 Lyric Video Wall
// 10. Smart OS Primary Download + Collapsible All-Platform Drawer + China Acceleration
// 11. Full SEO / OG / JSON-LD (in index.html)
// 12. Synced Changelog Timeline & Interactive FAQ Accordion

import { WebGLStageEngine, ATMOSPHERE_PRESETS, detectLocalAtmosphere } from './webgl-stage.js?v=2.10.1';
import { computeGyroGravityFlow } from './mobile-stage-utils.js?v=2.10.1';
import { parseIncomingStageDeepLink, buildWebsiteShareLandingUrl } from './share-deeplink.js?v=2.10.1';
import { DEMO_WORLDS, WebsiteAudioSynth, createCoverDataUrl } from './audio-synth.js?v=2.10.1';
import {
  classifyDroppedFiles,
  parseTrackFilenameMeta,
  parseSimpleLrcForWeb,
} from './local-audio-helper.js?v=2.10.1';
import {
  BreathingParticleStat,
  DownloadCeremony,
  initVideoWall,
  CHANGELOG_ENTRIES,
  FAQ_ITEMS,
} from './widgets.js?v=2.10.1';
import {
  resilienceStats,
  createRetryLimiter,
  installGlobalImageFallback,
  installNetworkMonitor,
  createStatusBannerController,
  setTextWithTooltip,
  isImeComposingEvent,
  installImeFormGuard,
  installViewportKeyboardGuard,
} from './resilience.js?v=2.10.1';

installImeFormGuard(window);
installViewportKeyboardGuard(window, { prefix: 'web' });

const FALLBACK_VERSION = 'v2.10.1';
const webResilienceBanner = createStatusBannerController({ id: 'apResilienceBanner', root: document.body });
const webManifestRetry = createRetryLimiter({ maxAttempts: 2, baseDelayMs: 600, maxDelayMs: 3000 });
installGlobalImageFallback(document);
const $ = (id) => document.getElementById(id);
const webReducedMotionQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
let prefersReducedMotion = Boolean(webReducedMotionQuery?.matches);
const webScrollBehavior = () => (prefersReducedMotion ? 'auto' : 'smooth');
let moodAutoEnabled = false;
const WEB_MOOD_MAP = {
  euphoric: { label: '燃情高能 · 大调', rgb: [[1.0, 0.34, 0.68], [0.28, 0.88, 1.0], [1.0, 0.78, 0.34]], hex: ['#ff57ad', '#47e0ff', '#ffc757'] },
  cyber_drive: { label: '赛博暗涌 · 小调', rgb: [[0.46, 0.38, 1.0], [0.92, 0.28, 0.88], [0.22, 0.86, 1.0]], hex: ['#7561ff', '#eb47e0', '#38dbff'] },
  golden_warmth: { label: '明媚暖阳 · 大调', rgb: [[1.0, 0.74, 0.38], [0.98, 0.46, 0.56], [0.46, 0.78, 1.0]], hex: ['#ffbd61', '#fa758f', '#75c7ff'] },
  midnight_blue: { label: '忧郁深海 · 小调', rgb: [[0.24, 0.56, 1.0], [0.18, 0.78, 0.84], [0.54, 0.42, 0.96]], hex: ['#3d8fff', '#2ec7d6', '#8a6bf5'] },
  ethereal_heal: { label: '治愈空灵 · 大调', rgb: [[0.28, 0.94, 0.82], [0.66, 0.62, 1.0], [0.88, 0.94, 1.0]], hex: ['#47f0d1', '#a89eff', '#e0f0ff'] },
};

function applyMoodFromTrack(track, metrics = {}) {
  const bpm = Number(track?.bpm || 108);
  const bright = (metrics.treble || 0.25) > (metrics.bass || 0.25) * 0.65;
  const pick =
    bpm >= 120
      ? (bright ? WEB_MOOD_MAP.euphoric : WEB_MOOD_MAP.cyber_drive)
      : bpm <= 96
        ? (bright ? WEB_MOOD_MAP.ethereal_heal : WEB_MOOD_MAP.midnight_blue)
        : WEB_MOOD_MAP.golden_warmth;
  stage.setPalette(pick.rgb[0], pick.rgb[1], pick.rgb[2]);
  document.documentElement.style.setProperty('--accent-a', pick.hex[0]);
  document.documentElement.style.setProperty('--accent-b', pick.hex[1]);
  document.documentElement.style.setProperty('--accent-c', pick.hex[2]);
  ceremony.setPalette(pick.hex);
  statEngines.forEach((st) => st.setColors(pick.hex[0], pick.hex[1]));
  return { bpm, ...pick };
}

// Toast helper
let toastTimer = null;
function showToast(msg) {
  const el = $('siteToast');
  if (!el) return;
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
}

// ==================== 1. INIT WEBGL2 89K STAGE + AUDIO SYNTH ====================
const stage = new WebGLStageEngine($('webglStage'));
const synth = new WebsiteAudioSynth();
const ceremony = new DownloadCeremony($('ceremonyModal'));

const particleLabel = $('stageParticleCountLabel');
function updateParticleStatusLabel(count = stage.activeDrawCount, tierLabel = stage.perfTierLabel) {
  if (!particleLabel) return;
  if (stage.isMobile || stage.reducedMotion) {
    particleLabel.textContent = `${count.toLocaleString()} WebGL2 粒子 · ${tierLabel}`;
  } else {
    particleLabel.textContent = `${count.toLocaleString()}+ WebGL2 GPU 粒子实时运行中`;
  }
}
updateParticleStatusLabel();
stage.onPerformanceTierChange = ({ activeDrawCount, tierLabel }) => {
  updateParticleStatusLabel(activeDrawCount, tierLabel);
};
window.__aetherStage = stage;

// ==================== 5. DAY/NIGHT & SEASONAL ATMOSPHERE ====================
const atmoOrder = ['auto', 'dawn', 'afternoon', 'dusk', 'night', 'winter_snow', 'spring_festival', 'sakura'];
let atmoMode = 'auto';

function applyAtmosphere(mode, { announce = false, overridePalette = false } = {}) {
  atmoMode = mode;
  const preset = mode === 'auto' ? detectLocalAtmosphere(new Date()) : ATMOSPHERE_PRESETS[mode] || detectLocalAtmosphere();
  stage.setAtmosphere(preset);
  if (overridePalette && preset.tintPalette) {
    stage.setPalette(...preset.tintPalette);
  }
  const lbl = $('atmoLabel');
  if (lbl) lbl.textContent = preset.badge;
  if (announce) showToast(`昼夜与四季氛围：${preset.label}`);
}

applyAtmosphere('auto');

$('btnAtmosphere')?.addEventListener('click', () => {
  const nextIdx = (atmoOrder.indexOf(atmoMode) + 1) % atmoOrder.length;
  const next = atmoOrder[nextIdx];
  applyAtmosphere(next, { announce: true, overridePalette: next !== 'auto' });
});

// Bilingual EN / ZH live switcher on Website 2.0 (v2.10.1)
const WEB_LOCALE_KEY = 'aether_ui_locale';
let webLocale = (() => {
  try {
    const saved = localStorage.getItem(WEB_LOCALE_KEY);
    if (saved === 'en' || saved === 'zh-CN') return saved;
  } catch {}
  return /^en/i.test(navigator.language || '') ? 'en' : 'zh-CN';
})();
function applyWebLocale(loc, { announce = false } = {}) {
  webLocale = loc === 'en' ? 'en' : 'zh-CN';
  document.documentElement.lang = webLocale;
  const isEn = webLocale === 'en';
  const map = [
    ['.nav-links a[href="#heroStage"]', isEn ? 'Live Stage' : '实时舞台'],
    ['.nav-links a[href="#scrollCruise"]', isEn ? 'Universes' : '粒子巡游'],
    ['.nav-links a[href="#videoWall"]', isEn ? 'Showcase' : '作品墙'],
    ['.nav-links a[href="#download"]', isEn ? 'Download' : '下载'],
    ['.nav-links a[href="#changelog"]', isEn ? 'Changelog & FAQ' : '日志与 FAQ'],
    ['#navBringHomeBtn', isEn ? 'Get Aether Pulse' : '把这个带回家'],
    ['#btnWebLocale', isEn ? '中文' : 'EN'],
  ];
  for (const [sel, txt] of map) {
    const el = document.querySelector(sel);
    if (el) el.textContent = txt;
  }
  if (announce) showToast(isEn ? 'Switched Website UI to English' : '官网界面已切换为简体中文');
}
if (webLocale === 'en') applyWebLocale('en');
$('btnWebLocale')?.addEventListener('click', () => {
  const next = webLocale === 'en' ? 'zh-CN' : 'en';
  try { localStorage.setItem(WEB_LOCALE_KEY, next); } catch {}
  applyWebLocale(next, { announce: true });
});

// ==================== 4. COVER WORLD (CLICK ANY COVER -> REPAINT WHOLE SITE) ====================
const coverUrls = DEMO_WORLDS.map((w) => createCoverDataUrl(w, 220));
const coverDock = $('coverDock');

function applyWorldPalette(worldIndex, { announce = false } = {}) {
  const world = DEMO_WORLDS[worldIndex] || DEMO_WORLDS[0];
  stage.setPalette(world.rgb[0], world.rgb[1], world.rgb[2]);
  document.documentElement.style.setProperty('--accent-a', world.hex[0]);
  document.documentElement.style.setProperty('--accent-b', world.hex[1]);
  document.documentElement.style.setProperty('--accent-c', world.hex[2]);
  ceremony.setPalette(world.hex);
  statEngines.forEach((st) => st.setColors(world.hex[0], world.hex[1]));

  const coverSrc = coverUrls[worldIndex];
  stage.updateCoverPointCloudFromDataUrl(coverSrc);
  if ($('dockCover')) $('dockCover').src = coverSrc;
  if ($('miniCover')) $('miniCover').src = coverSrc;
  setTextWithTooltip($('dockTitle'), world.title);
  setTextWithTooltip($('dockArtist'), `${world.artist} · ${world.quality}`);
  setTextWithTooltip($('miniTitle'), world.title.split('·')[0].trim());

  coverDock?.querySelectorAll('.cover-tile').forEach((btn, idx) => {
    btn.classList.toggle('active', idx === worldIndex);
    btn.setAttribute('aria-selected', idx === worldIndex ? 'true' : 'false');
  });
  if (announce) showToast(`封面即世界：已切换「${world.title.split('·')[0].trim()}」全站星云色板`);
}

if (coverDock) {
  DEMO_WORLDS.forEach((w, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `cover-tile${idx === 0 ? ' active' : ''}`;
    btn.setAttribute('role', 'option');
    btn.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
    btn.innerHTML = `<img src="${coverUrls[idx]}" alt="${w.title}" width="72" height="72" loading="lazy" decoding="async" /><span>${w.title.split('·')[0].trim()}</span>`;
    btn.addEventListener('click', (e) => {
      synth.selectTrack(idx, { autoplay: false });
      applyWorldPalette(idx, { announce: true });
      stage.triggerBurst(e.clientX, e.clientY, 1.35);
    });
    coverDock.appendChild(btn);
  });
}

// ==================== 8. BREATHING PARTICLE STATS ====================
const statEngines = [
  new BreathingParticleStat($('statParticles'), { text: '89K+', accent: '#52dbff', accent2: '#9473ff' }),
  new BreathingParticleStat($('statTests'), { text: '473', accent: '#9473ff', accent2: '#f580db' }),
  new BreathingParticleStat($('statPlatforms'), { text: '6', accent: '#52dbff', accent2: '#38f5cc' }),
];

// Pause off-screen stat canvases automatically
const statIo = new IntersectionObserver(
  (entries) => {
    for (const e of entries) {
      const target = statEngines.find((s) => s.canvas === e.target);
      if (target) target.visible = e.isIntersecting;
    }
  },
  { threshold: 0.05 }
);
statEngines.forEach((s) => statIo.observe(s.canvas));

applyWorldPalette(0);

// Apply shared friend palette & particle universe when arriving from share.html (?c=...&p=...) (v2.10.1)
try {
  const shared = parseIncomingStageDeepLink(window.location.search);
  if (shared) {
    stage.setPalette(shared.rgb[0], shared.rgb[1], shared.rgb[2]);
    document.documentElement.style.setProperty('--accent-a', shared.hex[0]);
    document.documentElement.style.setProperty('--accent-b', shared.hex[1]);
    document.documentElement.style.setProperty('--accent-c', shared.hex[2]);
    ceremony.setPalette(shared.hex);
    if (shared.formationIdx !== null && shared.formationIdx > 0) {
      stage.setManualFormation(shared.formationIdx);
      const pill = document.querySelector(`#cruiseManualPills [data-form="${shared.formationIdx}"]`);
      if (pill) {
        document.querySelectorAll('#cruiseManualPills [data-form]').forEach((b) => b.classList.toggle('active', b === pill));
      }
    }
    setTimeout(() => {
      stage.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.44, 1.45);
      showToast(shared.title ? `✦ 已加载好友分享的「${shared.title}」星云舞台配色` : '✦ 已加载好友分享的专属星云舞台配色');
    }, 320);
  }
} catch {}

// ==================== 6. AUDIBLE WEBSITE (HERO BAR + CORNER MINI-PLAYER) ====================
const webLiveTimers = new Map();
const webLastAnnounced = new Map();
let webHasInteracted = false;
let webLastTrackIdx = -1;
let webLastProgressSec = -1;

function announceWebStatus(message, { key = 'general', minIntervalMs = 0 } = {}) {
  const el = $('webPlaybackLive');
  const txt = String(message || '').trim();
  if (!el || !txt) return;
  const flush = () => {
    if (webLastAnnounced.get(key) === txt) return;
    webLastAnnounced.set(key, txt);
    el.textContent = txt;
  };
  const prevTimer = webLiveTimers.get(key);
  if (prevTimer) clearTimeout(prevTimer);
  if (minIntervalMs > 0) {
    webLiveTimers.set(key, setTimeout(() => {
      webLiveTimers.delete(key);
      flush();
    }, minIntervalMs));
  } else {
    flush();
  }
}

function syncDockProgressAria(curSec, durSec) {
  const bar = $('dockProgressBar');
  if (!bar) return;
  const safeDur = Math.max(0, Number(durSec) || 0);
  const safeCur = Math.max(0, Math.min(safeDur || 0, Number(curSec) || 0));
  const pct = safeDur > 0 ? Math.round((safeCur / safeDur) * 100) : 0;
  bar.setAttribute('aria-valuenow', String(pct));
  bar.setAttribute('aria-valuetext', `${formatSec(safeCur)} / ${formatSec(safeDur)}`);
}

function syncPlayUi(playing) {
  const heroBtn = $('btnHeroPlay');
  const heroIcon = $('heroPlayIcon');
  const heroHint = $('heroPlayHint');
  const miniBtn = $('btnMiniPlay');
  const miniEl = $('miniPlayer');
  if (heroBtn) {
    heroBtn.classList.toggle('playing', playing);
    heroBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  }
  if (heroIcon) heroIcon.textContent = playing ? '⏸' : '▶';
  if (heroHint) heroHint.textContent = playing ? '声浪律动中' : '唤醒声浪';
  if (miniBtn) {
    miniBtn.textContent = playing ? '⏸' : '▶';
    miniBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
  }
  if (miniEl) miniEl.classList.toggle('playing', playing);
  if (webHasInteracted) {
    announceWebStatus(
      `${playing ? '正在播放' : '已暂停'}：${synth.currentTrack?.title || ''}`,
      { key: 'playState', minIntervalMs: 0 },
    );
  }
}

synth.onPlayStateChange = syncPlayUi;
synth.onTrackChange = (tr, idx) => {
  applyWorldPalette(idx);
  if (moodAutoEnabled) {
    const m = applyMoodFromTrack(tr);
    const btn = $('btnMoodPalette');
    if (btn) btn.textContent = `${m.bpm} BPM · ${m.label.split('·')[0].trim()}`;
  }
  if (webHasInteracted && idx !== webLastTrackIdx && tr?.title) {
    announceWebStatus(`切换示例曲：${tr.title}`, { key: 'track', minIntervalMs: 120 });
  }
  webLastTrackIdx = idx;
};

async function togglePlayWithBurst(e) {
  webHasInteracted = true;
  const nowPlaying = await synth.toggle();
  if (e?.clientX) stage.triggerBurst(e.clientX, e.clientY, 1.4);
  showToast(nowPlaying ? `正在实时合成：${synth.currentTrack.title}` : '已暂停示例声场');
}

$('btnHeroPlay')?.addEventListener('click', togglePlayWithBurst);
$('btnMiniPlay')?.addEventListener('click', togglePlayWithBurst);
$('btnPrevTrack')?.addEventListener('click', () => {
  webHasInteracted = true;
  synth.selectTrack(synth.trackIndex - 1);
  applyWorldPalette(synth.trackIndex);
});
$('btnNextTrack')?.addEventListener('click', () => {
  webHasInteracted = true;
  synth.selectTrack(synth.trackIndex + 1);
  applyWorldPalette(synth.trackIndex);
});
$('btnMiniNext')?.addEventListener('click', () => {
  webHasInteracted = true;
  synth.selectTrack((synth.trackIndex + 1) % 3);
  applyWorldPalette(synth.trackIndex);
});
$('btnMiniMute')?.addEventListener('click', () => {
  webHasInteracted = true;
  synth.setMuted(!synth.muted);
  const muteBtn = $('btnMiniMute');
  muteBtn.textContent = synth.muted ? '🔇' : '🔊';
  muteBtn.setAttribute('aria-pressed', synth.muted ? 'true' : 'false');
  announceWebStatus(synth.muted ? '已静音' : '已取消静音', { key: 'mute', minIntervalMs: 0 });
  showToast(synth.muted ? '已静音' : '已恢复声音');
});

$('dockProgressBar')?.addEventListener('click', (e) => {
  webHasInteracted = true;
  const rect = e.currentTarget.getBoundingClientRect();
  const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
  synth.seek(ratio);
  const dur = synth.currentTrack.duration || 48;
  const cur = ratio * dur;
  syncDockProgressAria(cur, dur);
  announceWebStatus(`播放进度 ${formatSec(cur)} / ${formatSec(dur)}`, { key: 'seek', minIntervalMs: 500 });
});
$('dockProgressBar')?.addEventListener('keydown', (e) => {
  const dur = synth.currentTrack.duration || 48;
  let nextSec = synth.elapsed || 0;
  if (e.key === 'ArrowRight') nextSec += 5;
  else if (e.key === 'ArrowLeft') nextSec -= 5;
  else if (e.key === 'Home') nextSec = 0;
  else if (e.key === 'End') nextSec = dur;
  else return;
  e.preventDefault();
  webHasInteracted = true;
  nextSec = Math.max(0, Math.min(dur, nextSec));
  synth.seek(dur > 0 ? nextSec / dur : 0);
  syncDockProgressAria(nextSec, dur);
  announceWebStatus(`播放进度 ${formatSec(nextSec)} / ${formatSec(dur)}`, { key: 'seek', minIntervalMs: 500 });
});

// ==================== LIQUID GLASS PRESETS & REAL-TIME SLIDERS ====================
const GLASS_PRESETS = {
  clear: { blur: 14, alpha: 24, label: '清透 Clear' },
  balanced: { blur: 24, alpha: 40, label: '标准 Balanced' },
  tinted: { blur: 36, alpha: 66, label: '雾面 Tinted' },
};

function applyGlassParams(blurPx, alphaPct, activePreset = null) {
  document.documentElement.style.setProperty('--glass-blur', `${blurPx}px`);
  document.documentElement.style.setProperty('--glass-bg', `rgba(14, 20, 42, ${(alphaPct / 100).toFixed(2)})`);
  if ($('valBlur')) $('valBlur').textContent = `${blurPx}px`;
  if ($('valAlpha')) $('valAlpha').textContent = `${alphaPct}%`;
  if ($('rangeBlur')) {
    $('rangeBlur').value = String(blurPx);
    $('rangeBlur').setAttribute('aria-valuetext', `${blurPx} 像素`);
  }
  if ($('rangeAlpha')) {
    $('rangeAlpha').value = String(alphaPct);
    $('rangeAlpha').setAttribute('aria-valuetext', `${alphaPct}%`);
  }
  $('heroGlassPills')?.querySelectorAll('[data-glass]').forEach((b) => {
    b.classList.toggle('active', b.dataset.glass === activePreset);
  });
}

$('heroGlassPills')?.addEventListener('click', (e) => {
  if (e.target.closest('#btnToggleLyricSculpt')) {
    const btn = $('btnToggleLyricSculpt');
    const next = !stage.lyricSculptEnabled;
    stage.setLyricSculptEnabled(next);
    btn?.classList.toggle('active', next);
    showToast(next ? '已开启粒子歌词成形：星芒将聚成汉字轮廓并随换句散开' : '已关闭粒子歌词成形');
    return;
  }
  if (e.target.closest('#btnToggleCoverCloud')) {
    const btn = $('btnToggleCoverCloud');
    const active = stage.manualFormation === 5;
    $('btnToggleTerrain')?.classList.remove('active');
    if (active) {
      autoScrollCruise = true;
      stage.setManualFormation(null);
      btn?.classList.remove('active');
      showToast('已恢复随滚动粒子巡游');
    } else {
      autoScrollCruise = false;
      stage.setManualFormation(5);
      btn?.classList.add('active');
      showToast('封面点阵重构：89K+ 粒子已化作当前专辑 3D 真彩浮雕点云');
    }
    return;
  }
  if (e.target.closest('#btnToggleTerrain')) {
    const btn = $('btnToggleTerrain');
    const active = stage.manualFormation === 6;
    $('btnToggleCoverCloud')?.classList.remove('active');
    if (active) {
      autoScrollCruise = true;
      stage.setManualFormation(null);
      btn?.classList.remove('active');
      showToast('已恢复随滚动粒子巡游');
    } else {
      autoScrollCruise = false;
      stage.setManualFormation(6);
      btn?.classList.add('active');
      showToast('声波地形形态：实时 FFT 滚动频谱 3D 山脉已展开');
    }
    return;
  }
  if (e.target.closest('#btnMoodPalette')) {
    moodAutoEnabled = !moodAutoEnabled;
    const btn = $('btnMoodPalette');
    btn?.classList.toggle('active', moodAutoEnabled);
    if (moodAutoEnabled) {
      const m = applyMoodFromTrack(synth.currentTrack);
      if (btn) btn.textContent = `${m.bpm} BPM · ${m.label.split('·')[0].trim()}`;
      showToast(`情绪配色已开启：${m.bpm} BPM · ${m.label}`);
    } else {
      if (btn) btn.textContent = '情绪配色';
      applyWorldPalette(synth.trackIndex);
      showToast('已恢复封面取色模式');
    }
    return;
  }
  if (e.target.closest('#btnWebSpatial')) {
    const btn = $('btnWebSpatial');
    const next = synth.setSpatialHall(!synth.spatialEnabled);
    btn?.classList.toggle('active', next);
    showToast(next ? '3D 星云大厅混响已开启（播放示例曲即可聆听沉浸立体声尾韵）' : '已切换为干声原音输出');
    return;
  }
  if (e.target.closest('#btnWebMic')) {
    const btn = $('btnWebMic');
    synth.toggleMicInput().then((on) => {
      btn?.classList.toggle('active', on);
      showToast(on ? '麦克风实时声场已启动：89K+ 星芒正在聆听你的声音/乐器（无回放防啸叫）' : '已关闭麦克风声场');
    }).catch((err) => {
      showToast(`无法打开麦克风：${err?.message || '请授权浏览器麦克风权限'}`);
    });
    return;
  }
  if (e.target.closest('#btnWebGyro')) {
    toggleGyroLiquidFlow();
    return;
  }
  if (e.target.closest('#btnWebRandomPalette')) {
    const h = Math.floor(Math.random() * 360);
    const hsl2rgb = (hd, s, l) => {
      const hh = ((hd % 360) + 360) % 360;
      const c = (1 - Math.abs(2 * l - 1)) * s;
      const x = c * (1 - Math.abs(((hh / 60) % 2) - 1));
      const m = l - c / 2;
      const [r, g, b] = hh < 60 ? [c, x, 0] : hh < 120 ? [x, c, 0] : hh < 180 ? [0, c, x] : hh < 240 ? [0, x, c] : hh < 300 ? [x, 0, c] : [c, 0, x];
      return [r + m, g + m, b + m];
    };
    const rgb = [hsl2rgb(h, 0.92, 0.68), hsl2rgb(h + 118, 0.86, 0.64), hsl2rgb(h + 242, 0.86, 0.68)];
    const hex = rgb.map(([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
    stage.setPalette(rgb[0], rgb[1], rgb[2]);
    document.documentElement.style.setProperty('--accent-a', hex[0]);
    document.documentElement.style.setProperty('--accent-b', hex[1]);
    document.documentElement.style.setProperty('--accent-c', hex[2]);
    ceremony.setPalette(hex);
    statEngines.forEach((st) => st.setColors(hex[0], hex[1]));
    stage.triggerBurst(window.innerWidth * 0.5, window.innerHeight * 0.45, 1.3);
    showToast(`已生成全站和声星云色板：${hex.join(' · ')}`);
    return;
  }
  if (e.target.closest('#btnWebShareUniverse')) {
    const cs = getComputedStyle(document.documentElement);
    const hexA = cs.getPropertyValue('--accent-a').trim() || '#52dbff';
    const hexB = cs.getPropertyValue('--accent-b').trim() || '#9473ff';
    const title = $('dockTitle')?.textContent?.trim() || '星云漂移 · Starlight Drift';
    const artist = $('dockArtist')?.textContent?.trim() || 'Aether Pulse Studio';
    const quote = $('lyricActiveBase')?.textContent?.trim() || '每一缕星尘都在呼吸你的节拍';
    const shareBase = new URL('./share.html', window.location.href).href;
    const shareUrl = buildWebsiteShareLandingUrl({
      baseUrl: shareBase,
      title,
      artist,
      quote,
      bpm: Number((synth.currentTrack || DEMO_WORLDS[0])?.bpm || 112),
      formationIdx: stage.manualFormation ?? Math.round(stage.scrollFormation || 0),
      hexA,
      hexB,
    });
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).then(() => {
        showToast('已复制互动分享卡片链接！打开即可直达当前粒子形态与星云配色');
      }).catch(() => {
        window.prompt('复制互动分享卡片链接：', shareUrl);
      });
    } else {
      window.prompt('复制互动分享卡片链接：', shareUrl);
    }
    return;
  }
  if (e.target.closest('#btnWebCinema')) {
    toggleWebCinemaMode();
    return;
  }
  const btn = e.target.closest('[data-glass]');
  const cfg = btn && GLASS_PRESETS[btn.dataset.glass];
  if (!cfg) return;
  applyGlassParams(cfg.blur, cfg.alpha, btn.dataset.glass);
  showToast(`液态玻璃材质：${cfg.label}`);
});
$('rangeBlur')?.addEventListener('input', () => applyGlassParams(Number($('rangeBlur').value), Number($('rangeAlpha').value), null));
$('rangeAlpha')?.addEventListener('input', () => applyGlassParams(Number($('rangeBlur').value), Number($('rangeAlpha').value), null));

// ==================== 3. MOUSE GRAVITY + DWELL RING + CLICK BURST + TOUCH TRAIL ====================
const ringHint = $('cursorRingHint');
let cursorDwellTimer = null;

function handlePointerMove(clientX, clientY) {
  stage.setPointer(clientX / Math.max(1, window.innerWidth), clientY / Math.max(1, window.innerHeight), true);
  if (ringHint) {
    ringHint.classList.add('visible');
    ringHint.classList.remove('orbiting');
    ringHint.style.transform = `translate3d(${clientX - 17}px, ${clientY - 17}px, 0)`;
    clearTimeout(cursorDwellTimer);
    cursorDwellTimer = setTimeout(() => {
      ringHint.classList.add('orbiting');
      ringHint.style.transform = `translate3d(${clientX - 34}px, ${clientY - 34}px, 0)`;
    }, 340);
  }
}

window.addEventListener('pointermove', (e) => handlePointerMove(e.clientX, e.clientY), { passive: true });
window.addEventListener('touchmove', (e) => {
  const t = e.touches?.[0];
  if (t) {
    stage.setPointer(t.clientX / Math.max(1, window.innerWidth), t.clientY / Math.max(1, window.innerHeight), true);
    if (Math.random() < 0.25) stage.triggerBurst(t.clientX, t.clientY, 0.45);
  }
}, { passive: true });

let stageCharging = false;
window.addEventListener('pointerdown', (e) => {
  if (e.target.closest('button, a, input, summary, .cover-tile, .ceremony-card')) return;
  stageCharging = true;
  stage.beginCharge(e.clientX, e.clientY);
});
window.addEventListener('pointerup', (e) => {
  if (!stageCharging) return;
  stageCharging = false;
  stage.releaseCharge(e.clientX, e.clientY);
});
const cancelStageCharge = () => {
  if (!stageCharging) return;
  stageCharging = false;
  stage.cancelCharge?.();
};
window.addEventListener('pointercancel', cancelStageCharge, { passive: true });
window.addEventListener('blur', cancelStageCharge);

window.addEventListener('resize', () => {
  stage.resize();
  updateParticleStatusLabel();
});

// ==================== MOBILE GYROSCOPE LIQUID GRAVITY FLOW ====================
let gyroEnabled = false;
let gyroListenerAttached = false;
let gyroNeutralBeta = null;
let gyroNeutralGamma = null;

function handleDeviceOrientation(ev) {
  if (!gyroEnabled) return;
  if (ev.beta === null || ev.gamma === null || (ev.beta === 0 && ev.gamma === 0)) return;
  if (gyroNeutralBeta === null) {
    gyroNeutralBeta = Math.max(-20, Math.min(80, Number(ev.beta) || 45));
    gyroNeutralGamma = Math.max(-25, Math.min(25, Number(ev.gamma) || 0));
  }
  const orientationAngle = screen?.orientation?.angle ?? window.orientation ?? 0;
  const flow = computeGyroGravityFlow({
    beta: ev.beta,
    gamma: ev.gamma,
    neutralBeta: gyroNeutralBeta,
    neutralGamma: gyroNeutralGamma,
    orientationAngle,
  });
  stage.setGyroFlow(flow.gx, flow.gy, true);
  document.documentElement.style.setProperty('--gyro-x', `${(flow.gx * 16).toFixed(1)}px`);
  document.documentElement.style.setProperty('--gyro-y', `${(flow.gy * 12).toFixed(1)}px`);
}

function attachGyroListener() {
  if (gyroListenerAttached) return;
  gyroListenerAttached = true;
  window.addEventListener('deviceorientation', handleDeviceOrientation, true);
}

async function toggleGyroLiquidFlow() {
  const btn = $('btnWebGyro');
  if (gyroEnabled) {
    gyroEnabled = false;
    stage.setGyroFlow(0, 0, false);
    document.documentElement.style.setProperty('--gyro-x', '0px');
    document.documentElement.style.setProperty('--gyro-y', '0px');
    btn?.classList.remove('active');
    showToast('已关闭陀螺仪液态流动');
    return;
  }
  if (typeof window.DeviceOrientationEvent === 'undefined') {
    showToast('当前设备浏览器未提供陀螺仪传感器，可用手指滑动驱动星芒');
    return;
  }
  try {
    if (typeof window.DeviceOrientationEvent.requestPermission === 'function') {
      const state = await window.DeviceOrientationEvent.requestPermission();
      if (state !== 'granted') {
        showToast('未获得陀螺仪权限，可在系统浏览器设置中重新开启');
        return;
      }
    }
    gyroNeutralBeta = null;
    gyroNeutralGamma = null;
    gyroEnabled = true;
    attachGyroListener();
    btn?.classList.add('active');
    showToast('陀螺仪液态流动已开启：轻倾手机即可让星云随重力流动');
  } catch {
    showToast('当前环境需 HTTPS 真机移动端方可授权陀螺仪');
  }
}

// Auto-activate gyroscope flow silently on Android / non-permission-gated mobile browsers
if (
  stage.isMobile &&
  typeof window.DeviceOrientationEvent !== 'undefined' &&
  typeof window.DeviceOrientationEvent.requestPermission !== 'function'
) {
  let probed = false;
  const probeHandler = (ev) => {
    if (probed) return;
    if (ev.beta !== null && ev.gamma !== null && (Math.abs(ev.beta) > 0.01 || Math.abs(ev.gamma) > 0.01)) {
      probed = true;
      window.removeEventListener('deviceorientation', probeHandler, true);
      gyroEnabled = true;
      attachGyroListener();
      $('btnWebGyro')?.classList.add('active');
      handleDeviceOrientation(ev);
    }
  };
  window.addEventListener('deviceorientation', probeHandler, true);
}
window.__aetherGyroControl = { toggleGyroLiquidFlow, handleDeviceOrientation, isEnabled: () => gyroEnabled };

// ==================== 2. SCROLL CRUISE FORMATION MORPHING ====================
const FORMATION_LABELS = [
  '液态星环 · 首屏自由舞台',
  '玻璃棱镜 · Apple Liquid Glass',
  '歌词星行 · 逐字 3D 浮动歌词',
  '离线魔方 · 本地曲库与缓存',
  '超新星旋涡 · 全端启程',
  '封面点阵 · 专辑 3D 真彩点云重构',
  '声波地形 · 实时 FFT 滚动频谱山脉',
  '4D 量子魔方 · 四维超立方体立体投影',
  '深海星母 · 脉动伞盖与流光触须',
  '星海莲台 · 三层底鼓绽放玻璃莲瓣',
  '混沌蝶影 · 洛伦兹吸引子双翼微分流线',
  '莫比乌斯环 · (3,5) 编织三维流光结丝带',
  '星环土星 · 卡西尼环缝双星环与伴星卫',
  '极光幕布 · 三重太阳风磁力线频谱极光',
  '星沙漏斗 · 双曲面晶莹沙漏与倾泻星沙流',
  '星弦竖琴 · 24 根实时频谱驻波振动竖琴弦',
  '星象浑天仪 · 四重嵌套三维星刻环与太阳核心',
  '琉璃生命树 · 六脉分枝流光冠盖与飘浮星火',
  '琉璃珊瑚海 · 七扇荧光珊瑚、脉动海葵与上升浮游星泡',
  '量子磁通环 · 托卡马克超导磁环、十二磁线圈与极向喷流',
  '琉璃光瀑 · 八道抛物线液态光弧、激波涟漪与彩虹水雾',
  '九曜星曼陀罗 · 九瓣玫瑰几何核、九曜行星与十八重彩窗',
];
let autoScrollCruise = true;

$('cruiseManualPills')?.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-form]');
  if (!btn) return;
  $('cruiseManualPills').querySelectorAll('[data-form]').forEach((b) => b.classList.toggle('active', b === btn));
  if (btn.dataset.form === 'auto') {
    autoScrollCruise = true;
    stage.setManualFormation(null);
    showToast('已恢复随滚动巡游粒子宇宙');
  } else {
    autoScrollCruise = false;
    const idx = Number(btn.dataset.form);
    stage.setManualFormation(idx);
    if ($('cruiseStatusText')) $('cruiseStatusText').textContent = `已锁定形态：${FORMATION_LABELS[idx]}`;
  }
});

function updateScrollChoreography() {
  const y = window.scrollY || 0;
  const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const ratio = Math.max(0, Math.min(1, y / maxY));

  // Show persistent corner mini-player once user scrolls past 45% of Hero Stage
  const miniEl = $('miniPlayer');
  if (miniEl) {
    miniEl.classList.toggle('visible', y > window.innerHeight * 0.45);
  }

  if (autoScrollCruise) {
    // Map scroll cleanly across 0..4 formations:
    // Hero = 0, Prism = 1, Lyrics = 2, Offline Vault = 3, Wall/Download = 4
    const fFloat = Math.min(4, ratio * 4.6);
    stage.setScrollFormation(fFloat);
    const nearest = Math.round(fFloat);
    if ($('cruiseStatusText')) $('cruiseStatusText').textContent = `当前粒子形态：${FORMATION_LABELS[nearest]}`;
  }
}

window.addEventListener('scroll', updateScrollChoreography, { passive: true });
updateScrollChoreography();

// ==================== 9. v1.7 9:16 LYRIC VIDEO WALL ====================
const videoWall = initVideoWall($('videoWallGrid'), (worldIdx, demo) => {
  synth.selectTrack(worldIdx);
  applyWorldPalette(worldIdx);
  window.scrollTo({ top: 0, behavior: webScrollBehavior() });
  showToast(`已将「${demo.title}」配色加载到首屏舞台`);
});

// Make Card 1 (real exported GIF) also clickable to apply Ice Cyan world
document.querySelector('.wall-card-featured')?.addEventListener('click', () => {
  synth.selectTrack(0);
  applyWorldPalette(0);
  window.scrollTo({ top: 0, behavior: webScrollBehavior() });
  showToast('已将官方样片「星云漂移」加载到首屏舞台');
});

// v2.10.1 Live One-Click Share Card PNG Exporter right inside Website 2.0!
$('btnWebExportCard')?.addEventListener('click', () => {
  const world = synth.currentTrack || DEMO_WORLDS[0];
  const ly = synth.getLyricsState();
  const c = document.createElement('canvas');
  c.width = 1080;
  c.height = 1520;
  const ctx = c.getContext('2d');
  const [colA, colB, colC] = world.hex;

  ctx.fillStyle = '#060916';
  ctx.fillRect(0, 0, 1080, 1520);
  const g1 = ctx.createRadialGradient(260, 260, 30, 320, 360, 960);
  g1.addColorStop(0, colA + '66');
  g1.addColorStop(0.55, colB + '33');
  g1.addColorStop(1, 'rgba(6,9,22,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, 1080, 1520);

  // Liquid Glass card shell
  ctx.fillStyle = 'rgba(13, 19, 40, 0.78)';
  traceRoundedRect(ctx, 64, 72, 952, 1376, 46);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Draw live cover image
  const covImg = $('dockCover');
  ctx.save();
  traceRoundedRect(ctx, 310, 160, 460, 460, 34);
  ctx.clip();
  if (covImg && covImg.complete && covImg.naturalWidth) {
    ctx.drawImage(covImg, 310, 160, 460, 460);
  } else {
    const cg = ctx.createLinearGradient(310, 160, 770, 620);
    cg.addColorStop(0, colA);
    cg.addColorStop(1, colC);
    ctx.fillStyle = cg;
    ctx.fillRect(310, 160, 460, 460);
  }
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 44px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText(world.title, 540, 692, 840);
  ctx.fillStyle = 'rgba(205,220,252,0.78)';
  ctx.font = '500 26px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText(`${world.artist} · ${world.bpm} BPM`, 540, 742, 840);

  // Lyric quote with accent bar
  ctx.fillStyle = colA;
  traceRoundedRect(ctx, 142, 835, 8, 180, 4);
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#f5f9ff';
  ctx.font = '600 38px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText(ly.active || '每一记鼓点，都化作漫天通透星芒', 178, 895, 760);
  ctx.fillStyle = 'rgba(205,220,252,0.72)';
  ctx.font = '400 26px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText(ly.sub || 'Aether Pulse — Apple Liquid Glass Music Player', 178, 965, 760);

  // Footer
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath();
  ctx.moveTo(128, 1210);
  ctx.lineTo(952, 1210);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText('AETHER PULSE · 星云律动 v2.10.1', 132, 1295);
  ctx.fillStyle = 'rgba(205,220,252,0.68)';
  ctx.font = '400 22px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
  ctx.fillText('https://xianmo1.github.io/aether-pulse-player/', 132, 1344);

  const a = document.createElement('a');
  a.href = c.toDataURL('image/png');
  a.download = `Aether-Pulse-${world.id}-ShareCard.png`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => a.remove(), 800);
  showToast('已生成并下载 1080×1520 液态玻璃分享卡片 PNG');
});

// v2.10.1 Custom Photo Upload / Drag-and-Drop -> 89K+ 3D RGB Point Cloud + Whole-Site Palette Extraction
function ingestCustomPhotoForPointCloud(file) {
  if (!file || !file.type.startsWith('image/')) {
    showToast('请选择 PNG / JPG / WebP 图片文件');
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || '');
    if (!dataUrl) return;
    stage.updateCoverPointCloudFromDataUrl(dataUrl);
    if ($('dockCover')) $('dockCover').src = dataUrl;
    if ($('miniCover')) $('miniCover').src = dataUrl;
    // Extract 3 dominant accent colors from uploaded photo to repaint whole site
    const probeImg = new Image();
    probeImg.onload = () => {
      const c = document.createElement('canvas');
      c.width = 24;
      c.height = 24;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(probeImg, 0, 0, 24, 24);
      const d = ctx.getImageData(0, 0, 24, 24).data;
      const buckets = [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]];
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        if (luma < 26) continue;
        const bIdx = luma > 168 ? 0 : luma > 96 ? 1 : 2;
        buckets[bIdx][0] += r;
        buckets[bIdx][1] += g;
        buckets[bIdx][2] += b;
        buckets[bIdx][3] += 1;
      }
      const rgb = buckets.map((bk, idx) => {
        if (!bk[3]) return DEMO_WORLDS[0].rgb[idx];
        return [
          Math.min(1, (bk[0] / bk[3] / 255) * 1.18 + 0.12),
          Math.min(1, (bk[1] / bk[3] / 255) * 1.18 + 0.12),
          Math.min(1, (bk[2] / bk[3] / 255) * 1.18 + 0.12),
        ];
      });
      const hex = rgb.map(([r, g, b]) => '#' + [r, g, b].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join(''));
      stage.setPalette(rgb[0], rgb[1], rgb[2]);
      document.documentElement.style.setProperty('--accent-a', hex[0]);
      document.documentElement.style.setProperty('--accent-b', hex[1]);
      document.documentElement.style.setProperty('--accent-c', hex[2]);
      ceremony.setPalette(hex);
      statEngines.forEach((st) => st.setColors(hex[0], hex[1]));
    };
    probeImg.onerror = () => {
      showToast('图片读取失败，已保留当前封面与星云配色');
    };
    probeImg.src = dataUrl;
    autoScrollCruise = false;
    stage.setManualFormation(5);
    $('btnToggleCoverCloud')?.classList.add('active');
    window.scrollTo({ top: 0, behavior: webScrollBehavior() });
    showToast('已将你的图片重构为 89K+ 3D 真彩星芒点云并同步重绘全站色板');
  };
  reader.onerror = () => {
    showToast('图片读取失败，已保留当前封面与星云配色');
  };
  reader.readAsDataURL(file);
}

async function ingestLocalAudioBundle(files) {
  const { audio: audioFile, image: imgFile, lyric: lrcFile } = classifyDroppedFiles(files);
  if (imgFile) ingestCustomPhotoForPointCloud(imgFile);

  let parsedLyrics = [];
  if (lrcFile) {
    try {
      const txt = await lrcFile.text();
      parsedLyrics = parseSimpleLrcForWeb(txt);
    } catch {}
  }

  if (audioFile) {
    try {
      const meta = parseTrackFilenameMeta(audioFile.name);
      const loaded = await synth.loadLocalAudioFile(audioFile, {
        title: meta.title,
        artist: meta.artist,
        lyrics: parsedLyrics,
      });
      lastLyricIdx = -1;
      setTextWithTooltip($('dockTitle'), loaded.title);
      setTextWithTooltip($('dockArtist'), `${loaded.artist} · LOCAL FFT`);
      setTextWithTooltip($('miniTitle'), loaded.title);
      showToast(
        parsedLyrics.length
          ? `正在浏览器本地直播「${loaded.title}」+ ${parsedLyrics.length} 句同步歌词（零上传）`
          : `正在浏览器本地直播「${loaded.title}」（零上传，实时驱动 89K+ 粒子与 3D 声波地形）`
      );
    } catch {
      synth.selectTrack(0, { autoplay: false });
      applyWorldPalette(0);
      webResilienceBanner.show({
        state: 'error',
        message: '本地音频无法播放，已自动恢复内置示范曲',
        actions: [{ label: '播放示范曲', primary: true, onClick: () => { webResilienceBanner.hide(); synth.play(); } }],
      });
    }
    return;
  }

  if (parsedLyrics.length) {
    if (synth.setLocalLyrics(parsedLyrics)) {
      lastLyricIdx = -1;
      showToast(`已载入 ${parsedLyrics.length} 句本地 .lrc 歌词并同步至 89K+ 粒子词形`);
    } else {
      showToast('请先拖入一首本地音频（MP3/FLAC/WAV），再搭配 .lrc 歌词文件');
    }
  }
}

$('btnUploadCoverPhoto')?.addEventListener('click', () => $('uploadCoverInput')?.click());
$('uploadCoverInput')?.addEventListener('change', (e) => {
  const f = e.target.files?.[0];
  if (f) ingestCustomPhotoForPointCloud(f);
  e.target.value = '';
});
$('btnUploadLocalAudio')?.addEventListener('click', () => $('uploadAudioInput')?.click());
$('uploadAudioInput')?.addEventListener('change', (e) => {
  if (e.target.files?.length) ingestLocalAudioBundle(e.target.files);
  e.target.value = '';
});
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  const files = e.dataTransfer?.files;
  if (!files?.length) return;
  const classified = classifyDroppedFiles(files);
  if (classified.audio || classified.image || classified.lyric) {
    e.preventDefault();
    ingestLocalAudioBundle(files);
  }
});

// Live 10-Second 9:16 Lyric Video Recorder right inside Website 2.0!
let webRecActive = false;
let abortActiveWebRecorder = null;
function traceRoundedRect(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

$('btnWebRecordClip')?.addEventListener('click', async () => {
  const btn = $('btnWebRecordClip');
  if (webRecActive) return;
  const comp = document.createElement('canvas');
  if (typeof MediaRecorder === 'undefined' || typeof comp.captureStream !== 'function') {
    showToast('当前浏览器不支持 MediaRecorder，建议下载桌面端体验完整导出');
    return;
  }
  webRecActive = true;
  if (!synth.isPlaying) await synth.play();

  comp.width = 720;
  comp.height = 1280;
  const ctx = comp.getContext('2d', { alpha: false });
  const glEl = $('webglStage');

  const videoCaptureStream = comp.captureStream(30);
  const videoTracks = [...videoCaptureStream.getVideoTracks()];
  const releaseWebRecTracks = () => {
    for (const t of videoTracks) {
      try { t.stop(); } catch { /* ignore */ }
    }
  };
  const streamTracks = [...videoTracks];
  const audioStream = synth.getRecordableAudioStream();
  if (audioStream) streamTracks.push(...audioStream.getAudioTracks());

  const checkMime = (m) => {
    try { return typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m); } catch { return false; }
  };
  let mime = checkMime('video/mp4') ? 'video/mp4' : checkMime('video/webm;codecs=vp9,opus') ? 'video/webm;codecs=vp9,opus' : checkMime('video/webm') ? 'video/webm' : '';
  let rec;
  try {
    const opts = { videoBitsPerSecond: 3_000_000 };
    if (mime) opts.mimeType = mime;
    rec = new MediaRecorder(new MediaStream(streamTracks), opts);
  } catch {
    try {
      rec = new MediaRecorder(new MediaStream(streamTracks));
      mime = rec.mimeType || 'video/webm';
    } catch {
      releaseWebRecTracks();
      webRecActive = false;
      showToast('当前浏览器不支持网页直录编码器，建议下载桌面端导出');
      return;
    }
  }
  const finalMime = mime || rec.mimeType || 'video/webm';
  const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
  const chunks = [];
  rec.ondataavailable = (ev) => { if (ev.data?.size) chunks.push(ev.data); };

  const durSec = 10;
  const startMs = performance.now();
  let drawId = 0;

  const drawFrame = () => {
    if (!webRecActive) return;
    const elapsed = (performance.now() - startMs) / 1000;
    if (btn) btn.textContent = `● 录制中 ${Math.min(durSec, Math.ceil(elapsed))}s / ${durSec}s...`;
    const world = synth.currentTrack || DEMO_WORLDS[0];
    const ly = synth.getLyricsState();

    ctx.fillStyle = '#050816';
    ctx.fillRect(0, 0, 720, 1280);
    if (glEl && glEl.width && glEl.height) {
      try {
        const scale = Math.max(720 / glEl.width, 1280 / glEl.height);
        const cw = 720 / scale, ch = 1280 / scale;
        ctx.drawImage(glEl, (glEl.width - cw) / 2, (glEl.height - ch) / 2, cw, ch, 0, 0, 720, 1280);
      } catch {
        // ignore WebGL frame copy race
      }
    }
    const covImg = $('dockCover');
    ctx.save();
    traceRoundedRect(ctx, 180, 210, 360, 360, 32);
    ctx.clip();
    if (covImg && covImg.complete && covImg.naturalWidth) {
      try { ctx.drawImage(covImg, 180, 210, 360, 360); } catch { /* ignore CORS cover */ }
    }
    ctx.restore();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 34px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(world.title, 360, 636, 620);
    ctx.fillStyle = world.hex[0];
    ctx.font = '700 38px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText(ly.active || '', 360, 860, 640);
    ctx.fillStyle = 'rgba(220,235,255,0.68)';
    ctx.font = '500 22px "PingFang SC","Microsoft YaHei",sans-serif';
    ctx.fillText('AETHER PULSE · 9:16 LYRIC VIDEO', 360, 1190);

    if (elapsed >= durSec) {
      webRecActive = false;
      if (rec.state !== 'inactive') rec.stop();
      return;
    }
    drawId = requestAnimationFrame(drawFrame);
  };

  rec.onerror = () => {
    cancelAnimationFrame(drawId);
    webRecActive = false;
    abortActiveWebRecorder = null;
    chunks.length = 0;
    releaseWebRecTracks();
    if (btn) btn.textContent = '网页直录 10s 9:16 歌词短视频';
    showToast('网页直录编码中断，请重试或下载桌面端导出');
  };

  rec.onstop = () => {
    cancelAnimationFrame(drawId);
    const wasAborted = !abortActiveWebRecorder;
    webRecActive = false;
    abortActiveWebRecorder = null;
    releaseWebRecTracks();
    if (btn) btn.textContent = '网页直录 10s 9:16 歌词短视频';
    if (wasAborted || !chunks.length) {
      chunks.length = 0;
      return;
    }
    const blob = new Blob(chunks, { type: finalMime });
    chunks.length = 0;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Aether-Pulse-Web-9x16.${ext}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 8000);
    showToast(`网页 9:16 歌词短视频已生成（${(blob.size / (1024 * 1024)).toFixed(2)} MB）`);
  };

  abortActiveWebRecorder = () => {
    abortActiveWebRecorder = null;
    cancelAnimationFrame(drawId);
    webRecActive = false;
    chunks.length = 0;
    try { if (rec.state !== 'inactive') rec.stop(); } catch { /* ignore */ }
    releaseWebRecTracks();
  };

  try {
    rec.start(250);
  } catch {
    abortActiveWebRecorder = null;
    webRecActive = false;
    chunks.length = 0;
    releaseWebRecTracks();
    if (btn) btn.textContent = '网页直录 10s 9:16 歌词短视频';
    showToast('网页直录启动失败，请重试或下载桌面端导出');
    return;
  }
  showToast('开始录制 10 秒 9:16 实况音轨短视频...');
  drawId = requestAnimationFrame(drawFrame);
});

// ==================== 10 & 7. SMART OS DOWNLOAD + CHINA MIRRORS + CEREMONY ====================
const DOWNLOAD_ROUTES = {
  ghproxy: { label: '国内极速主线 (gh-proxy.org)', prefix: 'https://gh-proxy.org/' },
  edgeone: { label: '腾讯 EdgeOne 加速', prefix: 'https://edgeone.gh-proxy.org/' },
  hk: { label: '香港高速节点', prefix: 'https://hk.gh-proxy.org/' },
  ghfast: { label: '国内高速 (ghproxy.net)', prefix: 'https://ghproxy.net/' },
  ddlc: { label: '国内备用 (ddlc)', prefix: 'https://gh.ddlc.top/' },
  direct: { label: 'GitHub 官方直连', prefix: '' },
};

const PLATFORM_TIPS = {
  windows: '开源版未购商业签名，若弹出 Windows SmartScreen 提示，点击「更多信息 → 仍要运行」即可。',
  android: '延续 v1.6.0 固定签名密钥，从 v1.6.0 可直接无损覆盖升级；若从旧版升级请先卸载旧版一次。',
  linux: '下载后执行 chmod +x Aether-Pulse-*.AppImage 后即可直接双击或命令行启动。',
  macos: '拖入应用程序后，首次打开若提示无法验证开发者，终端执行 xattr -cr "/Applications/Aether Pulse.app"。',
  ios: '通过 SideStore / AltStore / Sideloadly / TrollStore 侧载到 iPhone 即可畅听。',
  harmony: '解压后用华为 DevEco Studio 打开 harmonyos 工程即可真机运行或打包 .hap。',
};

let manifestData = {
  tag: FALLBACK_VERSION,
  assets: {
    'win-setup': {
      name: 'Aether-Pulse-Setup-2.10.1.exe',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-Setup-2.10.1.exe',
      size: 128946485,
      sha256: '119b4f873d92a3ea6668b4de106042dbd3095992914ff84ad14487f5bd3f5e43',
    },
    'win-portable': {
      name: 'Aether-Pulse-Portable-2.10.1.exe',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-Portable-2.10.1.exe',
      size: 116883424,
      sha256: '053d5d10843ecc08961d7a2db02efa9e06093494d0af6b2ca979a3f197c2c2aa',
    },
    'android-apk': {
      name: 'Aether-Pulse-Android-HarmonyOS-2.10.1.apk',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-Android-HarmonyOS-2.10.1.apk',
      size: 5618792,
      sha256: 'd00a92b0d10bb41a242c87db0752c5e136178217ae9e5405f920d6d0f93f4320',
    },
    'linux-appimage': {
      name: 'Aether-Pulse-2.10.1-linux-x86_64.AppImage',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-2.10.1-linux-x86_64.AppImage',
      size: 134633044,
      sha256: '2c333f03107c4f7a36b20e6e1df72a332528aa4504713624c39e9d44a18c478a',
    },
    'mac-arm64-dmg': {
      name: 'Aether-Pulse-2.10.1-mac-arm64.dmg',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-2.10.1-mac-arm64.dmg',
      size: 132772624,
      sha256: '4df80a279cee5eb081cc328c93f70b74f458a6e3ba1fe98780f4df949645bb47',
    },
    'mac-x64-dmg': {
      name: 'Aether-Pulse-2.10.1-mac-x64.dmg',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-2.10.1-mac-x64.dmg',
      size: 136918176,
      sha256: 'c66c349c42f83717c79f86b1dfda220de499ee1bf5d676b9de8c7ac2ba5a9890',
    },
    'mac-x64-zip': {
      name: 'Aether-Pulse-2.10.1-mac-x64.zip',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-2.10.1-mac-x64.zip',
      size: 131338843,
      sha256: '0dddf37dd0c2de0172d07a39b7958192d232515e7ba85393ed484bf9f07485f7',
    },
    'mac-arm64-zip': {
      name: 'Aether-Pulse-2.10.1-mac-arm64.zip',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-2.10.1-mac-arm64.zip',
      size: 127194497,
      sha256: '86b46b1f0aa739310cb89e1a74032f80a9edbd8793a66822c18870d92ff5989f',
    },
    'ios-ipa': {
      name: 'Aether-Pulse-iOS-2.10.1-unsigned.ipa',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-iOS-2.10.1-unsigned.ipa',
      size: 4031525,
      sha256: 'd6399fc3e65cf14c2f8c1520a22069207f4d113b291162b16e4b9c3c69161ab2',
    },
    'harmony-zip': {
      name: 'Aether-Pulse-HarmonyOS-NEXT-Project-2.10.1.zip',
      url: 'https://github.com/xianmo1/aether-pulse-player/releases/download/v2.10.1/Aether-Pulse-HarmonyOS-NEXT-Project-2.10.1.zip',
      size: 4278927,
      sha256: 'e5108781deaad47aecf5f899e6c3f13776a5f1f63cb698af6cff368b221018ad',
    },
  },
};

function detectOS() {
  const ua = navigator.userAgent || '';
  const plat = navigator.platform || '';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Mac/i.test(plat) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/Android|HarmonyOS|HMSCore/i.test(ua)) return 'android';
  if (/Mac/i.test(ua) || /Mac/i.test(plat)) return 'macos';
  if (/Linux|X11/i.test(ua) || /Linux/i.test(plat)) return 'linux';
  return 'windows';
}

const OS_PROFILES = {
  windows: {
    platform: 'windows',
    assetKey: 'win-setup',
    secondaryKey: 'win-portable',
    secondaryLabel: '下载绿色便携版 (.exe)',
    shortName: 'Windows',
    badge: '为你推荐 · Windows x64 主力维护端',
    title: 'Windows x64 安装版',
    desc: '完整内置 9:16 歌词短视频导出、一键壁纸模式、分享卡片 PNG、离线缓存、本地曲库、DPAPI 凭据加密与 SHA-256 校验自动更新。',
  },
  android: {
    platform: 'android',
    assetKey: 'android-apk',
    shortName: 'Android / 鸿蒙',
    badge: '为你推荐 · Android & 鸿蒙 2/3/4 主力维护端',
    title: 'Android & 鸿蒙直装 APK',
    desc: '零服务器手机直连互联网、离线音频缓存、分享卡片 PNG、本地每日推荐、原生前台保活、4×2 桌面小组件与固定签名无缝升级。',
  },
  macos: {
    platform: 'macos',
    assetKey: 'mac-arm64-dmg',
    secondaryKey: 'mac-x64-dmg',
    secondaryLabel: '下载 Intel Mac 版 (.dmg)',
    shortName: 'macOS',
    badge: '为你推荐 · macOS (Apple Silicon M1–M4)',
    title: 'macOS (M 芯片) DMG 安装包',
    desc: '原生交通灯液态玻璃顶栏、9:16 歌词短视频导出、壁纸模式、本地曲库与 macOS 钥匙串凭据加密。',
  },
  linux: {
    platform: 'linux',
    assetKey: 'linux-appimage',
    shortName: 'Linux',
    badge: '为你推荐 · Linux x86_64 AppImage',
    title: 'Linux x64 通用 AppImage',
    desc: '免安装单文件运行（Ubuntu/Fedora/Arch 通用），内置 9:16 视频导出、壁纸模式、离线缓存与系统密钥环加密。',
  },
  ios: {
    platform: 'ios',
    assetKey: 'ios-ipa',
    shortName: 'iOS',
    badge: '为你推荐 · iOS / iPadOS 16+',
    title: 'iOS 原生直连 IPA',
    desc: '内置 Swift 回环代理与灵动岛/锁屏控制，支持 SideStore / AltStore / Sideloadly / TrollStore 侧载。',
  },
};

const detectedOS = detectOS();
const osProfile = OS_PROFILES[detectedOS] || OS_PROFILES.windows;

let activeRoute = (() => {
  try {
    const saved = localStorage.getItem('aether_site_dl_route');
    if (saved && DOWNLOAD_ROUTES[saved]) return saved;
  } catch {}
  return 'ghproxy';
})();

function formatMb(bytes) {
  return bytes ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : '';
}

function buildDownloadUrl(rawUrl, routeKey = activeRoute) {
  const r = DOWNLOAD_ROUTES[routeKey] || DOWNLOAD_ROUTES.direct;
  return r.prefix && rawUrl.startsWith('https://github.com/') ? `${r.prefix}${rawUrl}` : rawUrl;
}

function startAssetDownload(assetKey, platform) {
  const asset = manifestData.assets?.[assetKey];
  if (!asset?.url) {
    showToast('未找到对应安装包信息，正在跳转 GitHub Releases');
    window.open(manifestData.releaseUrl || 'https://github.com/xianmo1/aether-pulse-player/releases/tag/v2.10.1', '_blank', 'noopener');
    return;
  }
  const route = DOWNLOAD_ROUTES[activeRoute] || DOWNLOAD_ROUTES.direct;
  const finalUrl = buildDownloadUrl(asset.url, activeRoute);
  ceremony.launch({
    platform: platform || detectedOS,
    label: asset.name,
    url: finalUrl,
    routeLabel: route.label,
    sha256: asset.sha256 || '',
    tip: PLATFORM_TIPS[platform || detectedOS] || '',
  });
}

function renderPrimaryDownloadCard() {
  const ver = manifestData.tag || FALLBACK_VERSION;
  const asset = manifestData.assets?.[osProfile.assetKey];
  if ($('navVersion')) $('navVersion').textContent = ver;
  if ($('dlVersionTag')) $('dlVersionTag').textContent = ver;
  if ($('footerVersion')) $('footerVersion').textContent = ver;
  if ($('heroBringHomeLabel')) $('heroBringHomeLabel').textContent = `把这个带回家 (${osProfile.shortName})`;
  if ($('primaryOsBadge')) $('primaryOsBadge').textContent = osProfile.badge;
  if ($('primaryOsTitle')) $('primaryOsTitle').textContent = `Aether Pulse ${ver} — ${osProfile.title}`;
  if ($('primaryOsDesc')) $('primaryOsDesc').textContent = osProfile.desc;
  if ($('primaryDownloadBtnText')) $('primaryDownloadBtnText').textContent = `立即下载 ${osProfile.title} (${ver})`;
  if ($('primaryAssetSize') && asset?.size) $('primaryAssetSize').textContent = `体积 ${formatMb(asset.size)}`;
  if ($('primaryAssetSha') && asset?.sha256) {
    $('primaryAssetSha').textContent = `SHA-256: ${asset.sha256.slice(0, 18)}…`;
    $('primaryAssetSha').title = asset.sha256;
  }
  if ($('btnCopyPrimarySha')) {
    $('btnCopyPrimarySha').dataset.sha = asset?.sha256 || '';
    $('btnCopyPrimarySha').hidden = !asset?.sha256;
  }
  if ($('primaryInstallTip')) {
    const tip = PLATFORM_TIPS[osProfile.platform] || '';
    $('primaryInstallTip').textContent = tip ? `安装提示：${tip}` : '';
    $('primaryInstallTip').hidden = !tip;
  }

  // Keep every expanded-drawer platform button size dynamically synced with version.json (zero stale MB drift!)
  document.querySelectorAll('.dl-trigger[data-asset]').forEach((btn) => {
    const key = btn.dataset.asset;
    const item = manifestData.assets?.[key];
    const base = btn.dataset.baseLabel;
    if (base && item?.size) {
      btn.textContent = `${base} · ${formatMb(item.size)}`;
    }
  });

  const secBtn = $('btnSecondaryDownload');
  if (secBtn) {
    if (osProfile.secondaryKey) {
      secBtn.hidden = false;
      secBtn.textContent = osProfile.secondaryLabel;
    } else {
      secBtn.hidden = true;
    }
  }
}

function setRoute(key, { announce = false } = {}) {
  if (!DOWNLOAD_ROUTES[key]) return;
  activeRoute = key;
  try { localStorage.setItem('aether_site_dl_route', key); } catch {}
  $('routePills')?.querySelectorAll('[data-route]').forEach((b) => b.classList.toggle('active', b.dataset.route === key));
  if ($('routeStatusText')) $('routeStatusText').textContent = `当前线路：${DOWNLOAD_ROUTES[key].label}`;
  if (announce) showToast(`已切换下载线路：${DOWNLOAD_ROUTES[key].label}`);
}

$('btnCopyPrimarySha')?.addEventListener('click', async () => {
  const sha = $('btnCopyPrimarySha')?.dataset?.sha || '';
  if (!sha) return;
  try {
    await navigator.clipboard.writeText(sha);
    showToast(`已复制完整 SHA-256：${sha.slice(0, 16)}…`);
  } catch {
    showToast(`SHA-256: ${sha}`);
  }
});

let routePingInFlight = false;
let routeManualOverrideSeq = 0;

$('routePills')?.addEventListener('click', (e) => {
  const b = e.target.closest('[data-route]');
  if (b) {
    routeManualOverrideSeq += 1;
    setRoute(b.dataset.route, { announce: true });
  }
});

$('btnPingRoutes')?.addEventListener('click', async () => {
  if (routePingInFlight) return;
  routePingInFlight = true;
  const startManualSeq = routeManualOverrideSeq;
  const btn = $('btnPingRoutes');
  if (btn) {
    btn.disabled = true;
    btn.textContent = '测速中...';
  }
  const target = 'https://raw.githubusercontent.com/xianmo1/aether-pulse-player/main/package.json';
  const res = [];
  try {
    await Promise.all(
      Object.entries(DOWNLOAD_ROUTES).map(async ([k, cfg]) => {
        const pill = document.querySelector(`#routePills [data-route="${k}"]`);
        const t0 = performance.now();
        const ctrl = new AbortController();
        const timer = setTimeout(() => ctrl.abort(), 4800);
        try {
          await fetch(`${cfg.prefix}${target}?_t=${Date.now()}`, { mode: 'no-cors', cache: 'no-store', signal: ctrl.signal });
          clearTimeout(timer);
          const ms = Math.round(performance.now() - t0);
          res.push({ k, ms });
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
    res.sort((a, b) => a.ms - b.ms);
    if (res.length && startManualSeq === routeManualOverrideSeq) {
      setRoute(res[0].k);
      showToast(`已自动优选最快节点：${DOWNLOAD_ROUTES[res[0].k].label} (${res[0].ms}ms)`);
    } else if (!res.length) {
      showToast('下载线路测速全部超时，请检查网络连接后重试');
      webResilienceBanner.show({
        state: 'error',
        message: '下载线路测速全部超时，请检查网络连接后重试',
        actions: [
          { label: '重新测速', primary: true, onClick: () => { webResilienceBanner.hide(); $('btnPingRoutes')?.click(); } },
          { label: '切至 GitHub 直连', onClick: () => { setRoute('direct', { announce: true }); webResilienceBanner.hide(); } },
        ],
      });
    }
  } finally {
    routePingInFlight = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = '重新测速';
    }
  }
});

$('btnPrimaryDownload')?.addEventListener('click', () => startAssetDownload(osProfile.assetKey, osProfile.platform));
$('btnSecondaryDownload')?.addEventListener('click', () => {
  if (osProfile.secondaryKey) startAssetDownload(osProfile.secondaryKey, osProfile.platform);
});
$('heroBringHomeBtn')?.addEventListener('click', () => startAssetDownload(osProfile.assetKey, osProfile.platform));
$('navBringHomeBtn')?.addEventListener('click', () => {
  $('download')?.scrollIntoView({ behavior: webScrollBehavior() });
});

document.querySelectorAll('.dl-trigger').forEach((btn) => {
  btn.addEventListener('click', () => startAssetDownload(btn.dataset.asset, btn.dataset.platform));
});

setRoute(activeRoute);
renderPrimaryDownloadCard();

// Hydrate live verified manifest from local same-origin version.json (capped retries when failing)
function hydrateVersionManifest() {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (!webManifestRetry.canAttempt('manifest')) return;
  fetch(`./version.json?t=${Date.now()}`)
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
    .then((data) => {
      if (data?.assets) {
        webManifestRetry.reset('manifest');
        manifestData = data;
        renderPrimaryDownloadCard();
        const sumsUrl =
          data.sha256SumsUrl ||
          (data.tag ? `https://github.com/xianmo1/aether-pulse-player/releases/download/${data.tag}/SHA256SUMS.txt` : '');
        if ($('shaSumsLink') && sumsUrl) $('shaSumsLink').href = sumsUrl;
      }
    })
    .catch(() => {
      webManifestRetry.recordFailure('manifest');
    });
}
hydrateVersionManifest();

synth.onLocalAudioError = () => {
  synth.selectTrack(0, { autoplay: false });
  applyWorldPalette(0);
  webResilienceBanner.show({
    state: 'error',
    message: '本地音频无法播放，已自动恢复内置示范曲',
    actions: [{ label: '播放示范曲', primary: true, onClick: () => { webResilienceBanner.hide(); synth.play(); } }],
  });
};

installNetworkMonitor({
  onOffline: () => {
    webResilienceBanner.show({
      state: 'offline',
      message: '当前网络已断开，89K 粒子舞台与本地音频试玩仍可离线使用',
      actions: [
        {
          label: '重新检测',
          primary: true,
          onClick: () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              showToast('仍处于离线状态，请检查网络连接');
              return;
            }
            webManifestRetry.reset('manifest');
            webResilienceBanner.hide();
            hydrateVersionManifest();
          },
        },
      ],
    });
  },
  onOnline: () => {
    webManifestRetry.reset('manifest');
    hydrateVersionManifest();
    webResilienceBanner.show({
      state: 'recovered',
      message: '网络已恢复',
      dismissible: true,
      autoHideMs: 2200,
    });
  },
});

try {
  window.__AETHER_WEB_RESILIENCE__ = () => {
    const b = webResilienceBanner.getState();
    return {
      online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
      bannerVisible: b.visible,
      bannerState: b.state,
      bannerMessage: b.message,
      imgFallbacks: resilienceStats.imgFallbacks,
      storageFallbackUsed: resilienceStats.storageFallbackUsed,
    };
  };
} catch {}

// ==================== 12. RENDER SYNCED CHANGELOG & FAQ ====================
const clEl = $('changelogTimeline');
if (clEl) {
  clEl.innerHTML = CHANGELOG_ENTRIES.map(
    (entry) => `
    <article class="cl-card glass-surface">
      <div class="cl-head">
        <span class="cl-ver">${entry.version}</span>
        <span class="cl-date">${entry.date}</span>
        ${entry.tag ? `<span class="cl-tag">${entry.tag}</span>` : ''}
      </div>
      <h3 class="cl-title">${entry.title}</h3>
      <ul class="cl-list">
        ${entry.highlights.map((h) => `<li>${h}</li>`).join('')}
      </ul>
    </article>
  `
  ).join('');
}

const faqEl = $('faqList');
if (faqEl) {
  faqEl.innerHTML = FAQ_ITEMS.map(
    (item, idx) => `
    <details class="faq-item glass-surface"${idx === 0 ? ' open' : ''}>
      <summary>${item.q}</summary>
      <p>${item.a}</p>
    </details>
  `
  ).join('');
}

document.querySelectorAll('.copy-cmd-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copy || '');
      showToast('命令已复制到剪贴板');
    } catch {
      showToast('请手动选中上方命令复制');
    }
  });
});

// ==================== MASTER 60/120 FPS ANIMATION LOOP ====================
function formatSec(s) {
  const sec = Math.max(0, Math.floor(s));
  const m = Math.floor(sec / 60);
  const r = sec % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

let lastTs = performance.now();
let lastLyricIdx = -1;
let customWebSculptText = '';

$('webCustomSculptInput')?.addEventListener('input', (e) => {
  customWebSculptText = String(e.target.value || '').trim().slice(0, 14);
  if (customWebSculptText && !stage.lyricSculptEnabled) {
    stage.setLyricSculptEnabled(true);
    $('btnToggleLyricSculpt')?.classList.add('active');
  }
});

let rafId = 0;
let reducedMotionTimer = 0;

function loop(now) {
  rafId = 0;
  if (document.hidden) return;
  const rawDt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
  const dt = prefersReducedMotion ? 0.001 : rawDt;
  lastTs = now;

  const metrics = synth.sampleMetrics(rawDt);
  stage.render(dt, metrics);

  // Sync Hero Floating 3D Karaoke Lyrics + Progress Bar + Particle Lyric/Custom Contour Sculpting
  const ly = synth.getLyricsState();
  stage.updateLyricSculpt(customWebSculptText || ly.active, customWebSculptText ? 0.5 : ly.progress);
  if (ly.index !== lastLyricIdx) {
    lastLyricIdx = ly.index;
    if ($('lyricPrev')) $('lyricPrev').textContent = ly.prev || ' ';
    if ($('lyricActiveBase')) $('lyricActiveBase').textContent = ly.active;
    if ($('lyricActiveLit')) $('lyricActiveLit').textContent = ly.active;
    if ($('lyricSub')) $('lyricSub').textContent = ly.sub;
    if ($('lyricNext')) $('lyricNext').textContent = ly.next;
  }
  const litEl = $('lyricActiveLit');
  if (litEl) litEl.style.setProperty('--lyric-pct', `${(ly.progress * 100).toFixed(1)}%`);

  const dur = synth.currentTrack.duration || 48;
  const pct = Math.max(0, Math.min(100, (synth.elapsed / dur) * 100));
  if ($('dockProgressFill')) $('dockProgressFill').style.width = `${pct.toFixed(2)}%`;
  if ($('timeNow')) $('timeNow').textContent = formatSec(synth.elapsed);
  if ($('timeTotal')) $('timeTotal').textContent = formatSec(dur);
  const secKey = Math.floor(synth.elapsed) * 10000 + Math.floor(dur);
  if (secKey !== webLastProgressSec) {
    webLastProgressSec = secKey;
    syncDockProgressAria(synth.elapsed, dur);
  }

  // Tick Breathing Particle Stats & Live 9:16 Video Wall (only visible cards render!)
  for (const s of statEngines) s.render(dt, prefersReducedMotion ? 0 : metrics.beatPulse);
  videoWall.tick(dt, prefersReducedMotion ? 0 : metrics.beatPulse);

  if (prefersReducedMotion) {
    if ((synth.isPlaying || synth.micActive) && !reducedMotionTimer) {
      reducedMotionTimer = setTimeout(() => {
        reducedMotionTimer = 0;
        scheduleSiteLoop();
      }, 250);
    }
    return;
  }

  rafId = requestAnimationFrame(loop);
}

function scheduleSiteLoop() {
  if (!document.hidden && !rafId) {
    lastTs = performance.now();
    rafId = requestAnimationFrame(loop);
  }
}

function requestWebStaticFrame() {
  if (reducedMotionTimer) {
    clearTimeout(reducedMotionTimer);
    reducedMotionTimer = 0;
  }
  if (!document.hidden && !rafId) {
    scheduleSiteLoop();
  }
}

if (webReducedMotionQuery) {
  const onWebReducedChange = (ev) => {
    prefersReducedMotion = Boolean(ev.matches);
    requestWebStaticFrame();
  };
  if (typeof webReducedMotionQuery.addEventListener === 'function') {
    webReducedMotionQuery.addEventListener('change', onWebReducedChange);
  } else if (typeof webReducedMotionQuery.addListener === 'function') {
    webReducedMotionQuery.addListener(onWebReducedChange);
  }
}

for (const evtName of ['resize', 'click', 'input', 'change', 'keydown', 'scroll']) {
  window.addEventListener(
    evtName,
    () => {
      if (prefersReducedMotion) requestWebStaticFrame();
    },
    { passive: true }
  );
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (reducedMotionTimer) {
      clearTimeout(reducedMotionTimer);
      reducedMotionTimer = 0;
    }
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  } else {
    scheduleSiteLoop();
  }
});

window.addEventListener('pagehide', () => {
  if (reducedMotionTimer) {
    clearTimeout(reducedMotionTimer);
    reducedMotionTimer = 0;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  abortActiveWebRecorder?.();
  synth.dispose();
});

scheduleSiteLoop();

let webCinemaActive = false;
function toggleWebCinemaMode(force = null) {
  webCinemaActive = force === null ? !webCinemaActive : Boolean(force);
  document.body.classList.toggle('cinema-mode', webCinemaActive);
  if ($('btnExitWebCinema')) $('btnExitWebCinema').hidden = !webCinemaActive;
  if ($('btnWebCinema')) $('btnWebCinema').classList.toggle('active', webCinemaActive);
  if (webCinemaActive) {
    window.scrollTo({ top: 0, behavior: webScrollBehavior() });
    showToast('已进入纯净全屏粒子剧场（按 F 或 Esc 退出）');
  }
}
$('btnExitWebCinema')?.addEventListener('click', () => toggleWebCinemaMode(false));

// Website 2.0 Interactive Keyboard Shortcuts (Space / 1-6 / M / R / F / Esc) & PWA Offline Registration
window.addEventListener('keydown', (e) => {
  if (isImeComposingEvent(e)) return;
  if (e.key === 'Escape' && ceremony?.active) {
    e.preventDefault();
    ceremony.close(true);
    return;
  }
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (e.code === 'Space') {
    e.preventDefault();
    togglePlayWithBurst();
  } else if (e.key >= '1' && e.key <= '9') {
    const idx = Number(e.key);
    autoScrollCruise = false;
    stage.setManualFormation(idx);
    showToast(`快捷键切换粒子形态 #${idx}`);
  } else if (e.key.toLowerCase() === 'm') {
    $('btnMiniMute')?.click();
  } else if (e.key.toLowerCase() === 'r') {
    $('btnWebSpatial')?.click();
  } else if (e.key.toLowerCase() === 'f') {
    toggleWebCinemaMode();
  } else if (e.key === 'Escape' && webCinemaActive) {
    toggleWebCinemaMode(false);
  }
});

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
