import { WebGLParticleEngine, PARTICLE_PRESETS, COLOR_THEMES } from './particle-engine.js';
import { KineticOverlay } from './kinetic-overlay.js';
import { FloatingLyricsEngine } from './lyrics-engine.js';
import { AudioEngine, DEMO_TRACKS, EQ_PRESETS, SPATIAL_PRESETS, AMBIENT_CHANNELS, VOCAL_MODES, TAPE_MODES, extractPaletteFromCover } from './audio-engine.js';
import { renderQrToCanvas } from './qrcode-mini.js';
import {
  DEFAULT_PUBLIC_GATEWAY,
  GATEWAY_STORAGE_KEY,
  ensureLocalProxyReady,
  getNativeLocalProxyBase,
  isNativeCapacitorApp,
  normalizeGatewayUrl,
  resolveGatewayBase,
  resolveMediaBase,
  shouldUseMobileDirectMode,
} from './runtime-config.js';
import { createMobileDirectEngine } from './mobile-direct-engine.js';
import { initInAppUpdater } from './updater-ui.js';
import { createVisualStudio, selectShareQuoteLines } from './visual-studio.js';
import {
  exportPlaylistToM3u,
  parseM3uPlaylist,
  exportPlaylistToJson,
  parsePortablePlaylistJson,
} from './playlist-io.js';
import { createCrashDiagnostics } from './crash-diagnostics.js';
import { MoodPaletteTracker } from './mood-palette.js';
import { formatTelemetryHud } from './prism-postfx.js';
import { SCENE_PRESETS, encodeSceneCode, decodeSceneCode } from './scene-presets.js';
import { StageChoreographer } from './stage-choreographer.js';
import {
  upsertCustomEqProfile,
  removeCustomEqProfile,
  TapTempoTracker,
} from './eq-profiles.js';
import { ABLoopController, LyricOffsetManager } from './playback-tools.js';
import { KEYBOARD_SHORTCUTS, computeLocalListeningInsights } from './listening-stats.js';
import {
  insertTrackPlayNext,
  moveQueueItem,
  dedupeQueue,
  smartShuffleQueue,
} from './queue-ops.js';
import {
  FOCUS_PRESETS,
  FocusPomodoroTimer,
  playFocusCrystalChime,
} from './focus-timer.js';
import { StageSyncBridge } from './stage-sync-bridge.js';
import { HARMONY_MODES, generateHarmoniousPalette, buildCustomPaletteFromHex } from './palette-studio.js';
import { WebMidiStageBridge } from './midi-bridge.js';
import { exportLyricsToLrc, exportLyricsToSrt, selectBestPoeticLyricQuote } from './lyric-exporter.js';
import { BREATHING_PRESETS, BreathingCoachController } from './breathing-guide.js';
import { BINAURAL_MODES } from './binaural-beats.js';
import { AudioTelemetryMeter } from './audio-meter.js';
import { computeSmartCrossfadePlan } from './dj-transition.js';
import { findChorusAnchor } from './lyric-search.js';
import { spectrumBinsToChroma12, estimateMusicalKey } from './key-estimator.js';
import { resolveAutoEqProfile, blendAutoEqWithUserEq } from './headphone-autoeq.js';
import { mergeCrossPlatformTracks } from './track-matcher.js';
import {
  PERF_TIER_PROFILES,
  resolveInitialAutoTier,
  AdaptivePerfGovernor,
} from './perf-governor.js';
import { createAsyncLatestGuard, createObjectUrlTracker } from './playback-guard.js';
import { revokeAllMobileBlobUrls } from './offline-cache-client.js';
import {
  PLAYBACK_SESSION_KEY,
  serializePlaybackSession,
  deserializePlaybackSession,
} from './session-resume.js';
import { computeListeningHeatmap, renderListeningHeatmapHtml } from './listening-heatmap.js';
import { renderMosaicCoverHtml } from './mosaic-cover.js';
import { probeWebGpuCapability } from './webgpu-probe.js';
import { BootProfiler, scheduleIdleBootTask } from './boot-profiler.js';
import {
  LOCALE_STORAGE_KEY,
  detectInitialLocale,
  applyPlayerI18n,
} from './i18n.js';
import {
  resolveSocialExportPreset,
  buildSocialPublishCaption,
} from './export-presets.js';
import { TrailingSilenceTrimmer } from './silence-trimmer.js';
import { curateSmartMix } from './smart-curator.js';
import { synthesizeMusicalWaveform, renderWaveformCanvas } from './waveform-peaks.js';
import { QueueUndoStack, formatTracklistMarkdown } from './queue-history.js';
import { buildListeningPersona, formatPersonaShareText } from './taste-card.js';
import { formatLrcTimestamp, LyricTapSyncSession } from './lyric-syncer.js';
import { LufsLoudnessTracker } from './lufs-meter.js';
import { filterQueueTracks } from './queue-filter.js';
import { buildCommandCatalog, searchCommands } from './command-palette.js';
import { normalizeOutputDevices } from './audio-balance.js';
import {
  resilienceStats,
  safeStorageReadJson,
  isPlainObject,
  sanitizeCustomEqProfiles,
  createRetryLimiter,
  createPollerBackoff,
  installGlobalImageFallback,
  installNetworkMonitor,
  createStatusBannerController,
  buildEmptyOrErrorStateHtml,
  setTextWithTooltip,
  isImeComposingEvent,
  installImeFormGuard,
  installViewportKeyboardGuard,
} from './resilience.js';

installImeFormGuard(window);
installViewportKeyboardGuard(window, { prefix: 'ap' });
import { sortQueueByDjFlow } from './dj-flow.js';
import {
  BOOKMARKS_STORAGE_KEY,
  formatCueTimestamp,
  TrackBookmarkStore,
} from './track-bookmarks.js';
import {
  SEARCH_HISTORY_KEY,
  STARTER_SEARCH_CHIPS,
  SearchHistoryStore,
} from './search-history.js';
import { auditTrackCollection } from './playlist-health.js';

const $ = (id) => document.getElementById(id);

// Remote Gateway & Multi-User Session Isolation support for Public Cloud / iOS Capacitor
const GATEWAY_KEY = GATEWAY_STORAGE_KEY;
const SESSION_KEY = 'aether_session_id';

function generateSessionId() {
  const bytes = new Uint8Array(32);
  if (window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function getOrCreateSessionId() {
  try {
    let sid = (localStorage.getItem(SESSION_KEY) || '').trim();
    if (!/^[a-f0-9_-]{24,96}$/i.test(sid)) {
      sid = generateSessionId();
      localStorage.setItem(SESSION_KEY, sid);
    }
    return sid;
  } catch {
    return generateSessionId();
  }
}

function rotateSessionId() {
  const fresh = generateSessionId();
  try {
    localStorage.setItem(SESSION_KEY, fresh);
  } catch {
    // ignore storage errors
  }
  return fresh;
}

function getGatewayBase() {
  return resolveGatewayBase();
}

function apiUrl(path) {
  const raw = String(path || '');
  if (!raw.startsWith('/api/')) return path;
  if (raw.startsWith('/api/proxy/')) {
    const mediaBase = resolveMediaBase();
    if (mediaBase) return `${mediaBase}${raw}`;
    if (shouldUseMobileDirectMode()) {
      // HarmonyOS ArkWeb without loopback proxy: load direct HTTPS cover/audio URL cleanly
      try {
        const u = new URL(raw, 'https://aether.local');
        const direct = u.searchParams.get('url');
        if (direct) return direct;
      } catch {
        // fallback
      }
    }
    return raw;
  }
  const base = getGatewayBase();
  if (!base) return raw;
  return `${base}${raw}`;
}

// Seamlessly route relative /api/* fetches:
// 1. Native Mobile (Android/iOS/HarmonyOS) without custom gateway -> Built-in Standalone Direct Engine (zero server!)
// 2. Desktop Electron / Cloud Web / Custom Remote Gateway -> HTTP Gateway with isolated session token
const _origFetch = window.fetch.bind(window);
const _mobileProxyReady = ensureLocalProxyReady(_origFetch).catch(() => '');
const _mobileDirectEngine = createMobileDirectEngine({
  rawFetch: _origFetch,
  getLocalProxyBase: getNativeLocalProxyBase,
});

function formatReadableFetchError(err) {
  const raw = String(err?.message || err || '网络请求异常').trim();
  if (/expected pattern|unexpected token|json parse error|unexpected end of json/i.test(raw)) {
    return '服务响应格式异常或远程网关已失效（已支持一键切回手机免服务器直连）';
  }
  return raw;
}

async function parseJsonResponseSafe(resp) {
  const text = await resp.text();
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw new Error(
      resp.status >= 400
        ? `接口返回异常页面 (HTTP ${resp.status})`
        : '接口返回非 JSON 数据（可能是远程网关地址配置有误）'
    );
  }
}

function attachSafeJson(resp) {
  if (!resp || typeof resp.text !== 'function') return resp;
  try {
    Object.defineProperty(resp, 'json', {
      configurable: true,
      value: () => parseJsonResponseSafe(resp),
    });
  } catch {
    // non-extensible Response fallback
  }
  return resp;
}

window.fetch = async (input, init) => {
  if (typeof input === 'string' && input.startsWith('/api/')) {
    if (shouldUseMobileDirectMode()) {
      await _mobileProxyReady;
      return attachSafeJson(await _mobileDirectEngine.handleApiRequest(input, init));
    }
    try {
      const nextInit = { ...(init || {}) };
      const headers = new Headers(nextInit.headers || {});
      if (!headers.has('X-Aether-Session')) {
        headers.set('X-Aether-Session', getOrCreateSessionId());
      }
      nextInit.headers = headers;
      const targetUrl = apiUrl(input);
      const useMobileTimeout = isNativeCapacitorApp() && !nextInit.signal && typeof AbortController !== 'undefined';
      const gwCtrl = useMobileTimeout ? new AbortController() : null;
      const gwTimer = gwCtrl ? setTimeout(() => gwCtrl.abort(new Error('远程网关响应超时')), 4500) : null;
      if (gwCtrl) nextInit.signal = gwCtrl.signal;
      let resp;
      try {
        resp = await _origFetch(targetUrl, nextInit);
      } finally {
        if (gwTimer) clearTimeout(gwTimer);
      }
      const ct = String(resp.headers?.get?.('content-type') || '').toLowerCase();
      if (isNativeCapacitorApp() && (!resp.ok || (ct && !ct.includes('json') && !ct.includes('octet-stream') && !ct.includes('audio') && !ct.includes('image')))) {
        // Stale or unreachable custom gateway on mobile -> seamlessly recover via built-in Direct Mobile Engine!
        await _mobileProxyReady;
        return attachSafeJson(await _mobileDirectEngine.handleApiRequest(input, init));
      }
      return attachSafeJson(resp);
    } catch (gatewayErr) {
      if (isNativeCapacitorApp()) {
        await _mobileProxyReady;
        return attachSafeJson(await _mobileDirectEngine.handleApiRequest(input, init));
      }
      throw gatewayErr;
    }
  }
  return _origFetch(input, init);
};

function syncMediaSession(track) {
  if (!('mediaSession' in navigator) || !track) return;
  try {
    const artworkSrc = getCoverDisplaySrc(track.cover);
    const artwork = artworkSrc && !artworkSrc.startsWith('data:image/svg')
      ? [{ src: artworkSrc, sizes: '512x512', type: 'image/jpeg' }]
      : [{ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' }];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: track.title || 'Aether Pulse',
      artist: track.artist || 'Aether Pulse Studio',
      album: track.album || 'Aether Pulse',
      artwork,
    });
  } catch {
    // ignore unsupported mediaSession fields
  }
}

const QUALITY_LABELS = {
  jymaster: '超清母带',
  sky: '沉浸环绕',
  hires: 'Hi-Res',
  lossless: '无损 SQ',
  exhigh: '极高 HQ',
  higher: '较高',
  standard: '标准 128k',
};

// Core Engines — Adaptive GPU budget (prevents HarmonyOS/Mali GPU watchdog & renderer OOM crashes!)
const glCanvas = $('glCanvas');
const vfxCanvas = $('vfxCanvas');
const lyricsStage = $('lyricsStage');

const IS_ANDROID_OR_HARMONY =
  Boolean(window.AetherNative || window.__AETHER_HARMONY__) ||
  /Android|HarmonyOS|HMSCore|HUAWEI|HONOR/i.test(navigator.userAgent || '');
const IS_HARMONY_DEVICE =
  Boolean(window.__AETHER_HARMONY__ || window.AetherNative?.isHarmonyDevice?.()) ||
  /HarmonyOS|HMSCore|HUAWEI|HONOR/i.test(navigator.userAgent || '');
const IS_LOW_GPU_RECOVERY = Boolean(window.AetherNative?.isLowGpuRecovery?.());
const MOBILE_GPU_BUDGET = IS_LOW_GPU_RECOVERY
  ? { maxParticles: 36000, maxDpr: 1.25, mobileFastNebula: true }
  : IS_ANDROID_OR_HARMONY
    ? { maxParticles: IS_HARMONY_DEVICE ? 54000 : 64000, maxDpr: 1.5, mobileFastNebula: true }
    : { maxParticles: 105000, maxDpr: 2, mobileFastNebula: window.innerWidth <= 940 };

const particles = new WebGLParticleEngine(glCanvas, { ...MOBILE_GPU_BUDGET, deferInit: true });
const vfx = new KineticOverlay(vfxCanvas, {
  maxDpr: MOBILE_GPU_BUDGET.maxDpr,
  mobileLight: IS_ANDROID_OR_HARMONY,
});
const moodTracker = new MoodPaletteTracker({ switchCooldownMs: 2200 });
const perfGovernor = new AdaptivePerfGovernor({
  initialTier: IS_LOW_GPU_RECOVERY ? 'eco' : IS_ANDROID_OR_HARMONY ? 'balanced' : 'ultra',
  ceilingTier: IS_LOW_GPU_RECOVERY ? 'eco' : IS_ANDROID_OR_HARMONY ? 'balanced' : 'ultra',
});
const choreographer = new StageChoreographer({ switchCooldownMs: 7500 });
const tapTempo = new TapTempoTracker();
const abLoop = new ABLoopController();
const silenceTrimmer = new TrailingSilenceTrimmer();
const queueUndo = new QueueUndoStack({ maxDepth: 20 });
const lyricOffsets = new LyricOffsetManager();
const trackBookmarks = new TrackBookmarkStore();
try {
  trackBookmarks.loadFromObject(safeStorageReadJson(BOOKMARKS_STORAGE_KEY, {}, { validate: isPlainObject }));
} catch {}
const searchHistory = new SearchHistoryStore({ maxItems: 12 });
try {
  searchHistory.loadFromArray(safeStorageReadJson(SEARCH_HISTORY_KEY, [], { validate: Array.isArray }));
} catch {}
const focusTimer = new FocusPomodoroTimer();
const breathingCoach = new BreathingCoachController();
const audioMeter = new AudioTelemetryMeter();
const lufsMeter = new LufsLoudnessTracker();
let hudTimeBuf = null;
let focusTimerInterval = null;
const IS_STAGE_ONLY_WINDOW = new URLSearchParams(window.location.search).get('stageOnly') === '1';
let remoteStageMetrics = null;
const stageSyncBridge = new StageSyncBridge({
  role: IS_STAGE_ONLY_WINDOW ? 'stage' : 'host',
  onPacket: (pkt) => {
    if (!IS_STAGE_ONLY_WINDOW || !pkt) return;
    if (pkt.presetId && PARTICLE_PRESETS[state.currentPresetIdx]?.id !== pkt.presetId) {
      setPresetUI(pkt.presetId, true);
    }
    if (pkt.cameraMode && particles.cameraRig?.mode !== pkt.cameraMode) {
      particles.setCameraMode(pkt.cameraMode);
    }
    if (pkt.palette) applyPalette(pkt.palette);
    if (pkt.metrics) remoteStageMetrics = pkt.metrics;
    if (pkt.lyricText && $('chkLyricSculpt')?.checked) {
      particles.updateLyricSculpt(pkt.lyricText, pkt.lyricProgress ?? 0.5);
    }
  },
});
const CUSTOM_EQ_KEY = 'aether_custom_eq_profiles_v1';
const LYRIC_OFFSET_KEY = 'aether_lyric_offsets_v1';
try {
  lyricOffsets.loadFromObject(safeStorageReadJson(LYRIC_OFFSET_KEY, {}, { validate: isPlainObject }));
} catch {}

const _liveAnnounceTimers = new Map();
const _liveLastAnnounced = new Map();
let _hasPlaybackInteracted = false;
let _lastAnnouncedTrackUid = '';
let _lastProgressAriaKey = -1;
const _modalReturnFocus = new Map();

function announcePlayback(message, { key = 'general', minIntervalMs = 0 } = {}) {
  const el = $('playbackLiveRegion');
  const txt = String(message || '').trim();
  if (!el || !txt) return;
  const flush = () => {
    if (_liveLastAnnounced.get(key) === txt) return;
    _liveLastAnnounced.set(key, txt);
    el.textContent = txt;
  };
  const prev = _liveAnnounceTimers.get(key);
  if (prev) clearTimeout(prev);
  if (minIntervalMs > 0) {
    _liveAnnounceTimers.set(key, setTimeout(() => {
      _liveAnnounceTimers.delete(key);
      flush();
    }, minIntervalMs));
  } else {
    flush();
  }
}

function syncVolumeAria(pct) {
  const el = $('volumeSlider');
  if (!el) return;
  const clamped = Math.max(0, Math.min(100, Math.round(Number(pct) || 0)));
  el.setAttribute('aria-valuetext', `音量 ${clamped}%`);
}

function syncProgressAria(cur, dur) {
  const trackEl = $('progressTrack');
  if (!trackEl) return;
  const safeDur = Math.max(0, Number(dur) || 0);
  const safeCur = Math.max(0, Math.min(safeDur || 0, Number(cur) || 0));
  const pct = safeDur > 0 ? Math.min(100, (safeCur / safeDur) * 100) : 0;
  trackEl.setAttribute('aria-valuenow', String(Math.round(pct)));
  trackEl.setAttribute('aria-valuetext', `${formatTime(safeCur)} / ${formatTime(safeDur)}`);
}

function saveModalFocus(id) {
  if (document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
    _modalReturnFocus.set(id, document.activeElement);
  }
}

function restoreModalFocus(id, fallbackEl = null) {
  const prev = _modalReturnFocus.get(id);
  _modalReturnFocus.delete(id);
  const isVisible = (el) => Boolean(el && el.isConnected && el.offsetParent !== null && el.getClientRects().length > 0);
  const target = isVisible(prev) ? prev : (isVisible(fallbackEl) ? fallbackEl : $('btnTopbarMore'));
  target?.focus?.();
}

function focusInsideModal(modal, preferredEl) {
  if (!modal) return;
  void modal.offsetHeight;
  preferredEl?.focus?.();
  if (preferredEl && document.activeElement !== preferredEl) {
    setTimeout(() => {
      if (modal.classList.contains('open')) preferredEl.focus?.();
    }, 20);
  }
}

function openInsightsModal() {
  const modal = $('insightsModal');
  if (!modal) return;
  if (!modal.classList.contains('open')) saveModalFocus('insightsModal');
  const stats = computeLocalListeningInsights({
    history: state.history,
    favorites: state.favorites,
    customPlaylists: state.customPlaylists,
  });
  const statsEl = $('insightsStatsBody');
  if (statsEl) {
    const persona = buildListeningPersona({
      history: state.history,
      favorites: state.favorites,
      customPlaylists: state.customPlaylists,
      peakPeriod: stats.peakPeriod,
    });
    const topHtml = stats.topArtists.length
      ? stats.topArtists.map((a, i) => `<span class="fx-pill">#${i + 1} ${escapeHtml(a.name)} (${a.score})</span>`).join(' ')
      : '<span class="ap-insight-empty">播放几首歌曲后，这里将生成你的本机专属歌手排行</span>';
    const heatmapHtml = renderListeningHeatmapHtml(computeListeningHeatmap(state.history));
    statsEl.innerHTML = `
      <div class="ap-insight-card">
        <div>
          <div class="ap-insight-title">${escapeHtml(persona.archetype.title)}<span class="ap-insight-badge">${escapeHtml(persona.archetype.badge)}</span></div>
          <div class="ap-insight-tagline">${escapeHtml(persona.archetype.tagline)} · 多元度 ${persona.diversityScore}/100</div>
        </div>
        <button type="button" class="mini-btn accent" id="btnCopyPersonaCard">📋 复制人格档案</button>
      </div>
      <div class="ap-insight-stats-grid">
        <div class="ap-insight-stat"><strong class="ap-insight-stat-val">${stats.totalPlays}</strong><span class="ap-insight-stat-lbl">累计聆听次</span></div>
        <div class="ap-insight-stat"><strong class="ap-insight-stat-val">${stats.estimatedMinutes}m</strong><span class="ap-insight-stat-lbl">估算时长</span></div>
        <div class="ap-insight-stat"><strong class="ap-insight-stat-val">${stats.favoriteCount}</strong><span class="ap-insight-stat-lbl">红心收藏</span></div>
        <div class="ap-insight-stat"><strong class="ap-insight-stat-val">${escapeHtml(stats.peakPeriod)}</strong><span class="ap-insight-stat-lbl">活跃时段</span></div>
      </div>
      ${heatmapHtml}
      <div class="ap-insight-section-lbl">本机最常聆听歌手（纯本地计算 · 零云端上报）：</div>
      <div class="ap-insight-artists">${topHtml}</div>
    `;
    $('btnCopyPersonaCard')?.addEventListener('click', async () => {
      const txt = formatPersonaShareText(persona, { topArtist: stats.topArtists[0]?.name || '' });
      try {
        await navigator.clipboard.writeText(txt);
        showToast('已复制我的星云听歌人格档案，快去分享吧 ✨');
      } catch {
        showToast('剪贴板写入受限，请稍后重试');
      }
    });
  }
  const keysEl = $('insightsShortcutsBody');
  if (keysEl) {
    keysEl.innerHTML = KEYBOARD_SHORTCUTS.map(
      (s) => `<div class="ap-shortcut-row"><kbd class="ap-shortcut-kbd">${escapeHtml(s.key)}</kbd><span class="ap-shortcut-label">${escapeHtml(s.label)}</span></div>`
    ).join('');
  }
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  focusInsideModal(modal, $('btnCloseInsights'));
}

function closeInsightsModal(restoreFocus = true) {
  const modal = $('insightsModal');
  if (!modal?.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (restoreFocus) restoreModalFocus('insightsModal', $('btnInsightsModal'));
}

function renderTrackBookmarks() {
  const row = $('trackBookmarksRow');
  if (!row) return;
  const uid = state.queue[state.currentIndex]?.uid;
  const cues = trackBookmarks.list(uid);
  if (!cues.length) {
    row.innerHTML = '';
    return;
  }
  row.innerHTML = cues
    .map(
      (c) =>
        `<button type="button" class="mini-btn" data-cue-id="${escapeHtml(c.id)}" data-cue-time="${c.time}" title="单击跳至 ${formatCueTimestamp(c.time)} · 右键删除标记">📌 ${formatCueTimestamp(c.time)} ${escapeHtml(c.label)}</button>`
    )
    .join('');
}

function syncLyricOffsetBadge() {
  const uid = state.queue[state.currentIndex]?.uid;
  const off = lyricOffsets.get(uid);
  const el = $('lyricOffsetBadge');
  if (el) el.textContent = `${off > 0 ? '+' : ''}${off.toFixed(2).replace(/\.00$/, '.0')}s`;
}

function loadCustomEqProfiles() {
  return safeStorageReadJson(CUSTOM_EQ_KEY, [], { sanitize: sanitizeCustomEqProfiles });
}

function renderCustomEqProfiles() {
  const row = $('customEqProfilesRow');
  if (!row) return;
  const list = loadCustomEqProfiles();
  row.innerHTML = list
    .map(
      (p) =>
        `<span class="ap-eq-chip-group"><button type="button" class="fx-pill ap-eq-chip-btn" data-custom-eq-id="${p.id}">${escapeHtml(p.name)}</button><button type="button" class="mini-btn ap-eq-chip-del" data-del-eq-id="${p.id}" title="删除" aria-label="删除自定义均衡器 ${escapeHtml(p.name)}">×</button></span>`
    )
    .join('');
}

const state = {
  searchPlatform: 'all',
  queue: [...DEMO_TRACKS],
  currentIndex: 0,
  loopMode: 'list',
  audioQuality: 'exhigh',
  colorTheme: 'auto',
  coverPalette: null,
  autoCruise: false,
  autoCruiseElapsed: 0,
  currentPresetIdx: 0,
  serverState: null,
  chartsLoaded: false,
  albumsLoaded: false,
  playlistsLoaded: false,
  customPlaylists: [],
  favorites: [],
  history: [],
  myView: 'playlists',
  localLibrary: {
    supported: true,
    folders: [],
    totalTracks: 0,
    tracks: [],
    artists: [],
    albums: [],
    loaded: false,
  },
  localGroup: 'all',
  localSelectedGroup: null,
  lanSyncTimer: null,
  lanSyncPollTimer: null,
  lanSyncExpiresAt: 0,
  lanSyncUrl: '',
  pendingLanConfirmId: '',
  offlineCache: {
    supported: true,
    enabled: true,
    maxMb: 512,
    maxBytes: 512 * 1024 * 1024,
    usedBytes: 0,
    totalTracks: 0,
    tracks: [],
    loaded: false,
  },
  cachedKeys: new Set(),
  fmTracks: [],
  fmLoaded: false,
  fmSalt: 0,
  wallpaperMode: false,
  wallpaperIdleTimer: null,
  wallpaperPrevTier: null,
  powerPaused: false,
  lastRenderTickAt: 0,
  performanceTier: 'auto',
  activeCustomId: null,
  plMode: 'discover',
  plPlatform: 'all',
  activeAlbumUid: null,
  activePlaylistUid: null,
  pickerTracks: [],
  ncmQrTimer: null,
  qqQrTimer: null,
  kgQrTimer: null,
  fpsFrames: 0,
  fpsLast: performance.now(),
  fps: 60,
  telemetryHudVisible: false,
  lastMoodSnap: null,
  lastPointer: { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 },
  pointerNorm: { x: 0.5, y: 0.5 },
  currentLyricPayload: null,
  currentQualityBadge: '',
  wpCmdSeq: 0,
  lastWpPushAt: 0,
  lastWidgetPushAt: 0,
  lastWidgetLyric: '',
  landscapeImmersive: false,
  lsHudTimer: null,
};

function triggerNativeHaptic(style = 'light') {
  try {
    window.AetherIOS?.haptic?.(style);
  } catch {
    // ignore
  }
}

function syncAndroidHomeWidget(force = false, lyricOverride = null) {
  const hasAndroid = Boolean(window.AetherNative?.syncWidgetState);
  const hasIOS = Boolean(window.AetherIOS?.syncNowPlaying);
  if (!hasAndroid && !hasIOS) return;
  const now = performance.now();
  const track = state.queue[state.currentIndex];
  if (!track) return;
  const activeLyric =
    lyricOverride !== null
      ? lyricOverride
      : (document.querySelector('.float-lyric-line.is-active .float-lyric-main')?.textContent || '').trim();
  if (!force && activeLyric === state.lastWidgetLyric && now - state.lastWidgetPushAt < 1800) return;
  state.lastWidgetPushAt = now;
  state.lastWidgetLyric = activeLyric;
  const playing = audio.isPlaying();
  const coverUrl = track.cover && track.cover.startsWith('http') ? track.cover : '';
  if (hasAndroid) {
    try {
      window.AetherNative.syncWidgetState(
        JSON.stringify({
          title: track.title || 'Aether Pulse',
          artist: track.artist || 'Aether Pulse Studio',
          lyric: activeLyric || track.album || '',
          badge: state.currentQualityBadge || platformLabel(track.platform, true) || '无损',
          playing,
          cover: coverUrl,
        })
      );
    } catch {
      // ignore android widget bridge errors
    }
    try {
      if (typeof window.AetherNative.syncMediaSession === 'function') {
        window.AetherNative.syncMediaSession(
          JSON.stringify({
            title: track.title || 'Aether Pulse',
            artist: track.artist || 'Aether Pulse Studio',
            album: track.album || 'Aether Pulse',
            cover: coverUrl,
            duration: Number(audio.getDuration(track.duration || 0) || 0),
            elapsed: Number(audio.getCurrentTime() || 0),
            speed: Number(audio.playbackRate || 1.0),
            playing,
          })
        );
      }
    } catch {
      // ignore android media session bridge errors
    }
  }
  if (hasIOS) {
    try {
      window.AetherIOS.syncNowPlaying({
        title: track.title || 'Aether Pulse',
        artist: track.artist || 'Aether Pulse Studio',
        album: track.album || 'Aether Pulse',
        duration: Number(audio.getDuration(track.duration || 0) || 0),
        elapsed: Number(audio.getCurrentTime() || 0),
        playing,
        cover: coverUrl,
      });
    } catch {
      // ignore iOS NowPlaying bridge errors
    }
  }
}

function isLocalWallpaperBridgeHost() {
  const h = (window.location?.hostname || '').toLowerCase();
  return h === '127.0.0.1' || h === 'localhost';
}

function pushWallpaperNowPlaying(force = false) {
  if (!isLocalWallpaperBridgeHost()) return;
  const now = performance.now();
  if (!force && now - state.lastWpPushAt < 1400) return;
  state.lastWpPushAt = now;
  const track = state.queue[state.currentIndex];
  if (!track) return;
  fetch('/api/wallpaper/now-playing', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      uid: track.uid || '',
      title: track.title || '',
      artist: track.artist || '',
      album: track.album || '',
      albumId: track.albumId || '',
      cover: track.cover || '',
      platform: track.platform || 'demo',
      qualityText: state.currentQualityBadge || QUALITY_LABELS[state.audioQuality] || '',
      playing: audio.isPlaying(),
      currentTime: audio.getCurrentTime(),
      duration: audio.getDuration(track.duration || 0),
      lyric: state.currentLyricPayload || null,
    }),
  }).catch(() => {});
}

let wallpaperCmdTimer = null;
const wpPollerBackoff = createPollerBackoff({ baseMs: 600, maxMs: 15000, maxConsecutiveFailures: 5 });

function startWallpaperCommandSync() {
  if (!isLocalWallpaperBridgeHost()) return;
  if (wallpaperCmdTimer) {
    clearTimeout(wallpaperCmdTimer);
    wallpaperCmdTimer = null;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  let inFlight = false;
  const scheduleNext = (delayMs) => {
    wallpaperCmdTimer = setTimeout(tick, delayMs);
  };
  const tick = async () => {
    wallpaperCmdTimer = null;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    if (inFlight || wpPollerBackoff.isExhausted()) return;
    inFlight = true;
    let nextDelay = wpPollerBackoff.nextDelayMs();
    try {
      const resp = await fetch(`/api/wallpaper/command?since=${state.wpCmdSeq}`);
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const res = await resp.json();
      wpPollerBackoff.recordSuccess();
      nextDelay = wpPollerBackoff.nextDelayMs();
      if (res?.seq > state.wpCmdSeq && res.command) {
        state.wpCmdSeq = res.seq;
        const { cmd, value } = res.command;
        if (cmd === 'toggle') togglePlay();
        else if (cmd === 'play') audio.play().catch(() => {});
        else if (cmd === 'pause') audio.pause();
        else if (cmd === 'next') playNext(false);
        else if (cmd === 'prev') playPrev();
        else if (cmd === 'seek' && typeof value === 'number') {
          audio.seek(value);
          pushWallpaperNowPlaying(true);
        } else if (cmd === 'volume' && typeof value === 'number') {
          const v = Math.max(0, Math.min(1, value));
          audio.setVolume(v);
          if ($('volumeSlider')) { const _vp = Math.round(v * 100); $('volumeSlider').value = String(_vp); syncVolumeAria(_vp); }
        } else if (cmd === 'quality' && typeof value === 'string') {
          switchAudioQuality(value);
        } else if (cmd === 'cross-match') {
          tryCrossPlatformMatch();
        }
      }
    } catch {
      const st = wpPollerBackoff.recordFailure();
      if (st.exhausted) {
        inFlight = false;
        return;
      }
      nextDelay = st.delayMs;
    } finally {
      inFlight = false;
    }
    if (!wpPollerBackoff.isExhausted()) scheduleNext(nextDelay);
  };
  scheduleNext(wpPollerBackoff.nextDelayMs());
}

function openWallpaperOrbitTextDialog() {
  let modal = document.getElementById('wpRemoteOrbitModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.id = 'wpRemoteOrbitModal';
    modal.className = 'modal-backdrop';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'remoteOrbitModalTitle');
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `
      <div class="account-shell ap-orbit-shell">
        <div class="account-header">
          <div>
            <h2 id="remoteOrbitModalTitle">编辑桌面壁纸 3D 环绕文字</h2>
            <p>保存后将实时同步到 Wallpaper Engine 桌面壁纸（未用播放器时环绕中心大时钟展示）</p>
          </div>
          <button type="button" class="close-btn" id="btnCloseRemoteOrbit" aria-label="关闭编辑环绕文字对话框">✕</button>
        </div>
        <div class="ap-orbit-presets">
          <button type="button" class="fx-pill" data-ro="focus">专注格言</button>
          <button type="button" class="fx-pill" data-ro="zen">极简禅意</button>
          <button type="button" class="fx-pill" data-ro="cyber">星海指令</button>
          <button type="button" class="fx-pill" data-ro="default">清空恢复默认</button>
        </div>
        <textarea id="remoteOrbitTextarea" class="ap-orbit-textarea" aria-label="壁纸 3D 环绕文字内容" rows="5" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" enterkeyhint="enter" placeholder="每行一句（可选 :: 英文/副行），例如：&#10;保持热爱 · 奔赴山海::Stay Passionate · Keep Moving&#10;此刻专注 · 静待花开"></textarea>
        <div class="ap-orbit-actions">
          <button type="button" class="mini-btn" id="btnResetRemoteOrbit">恢复默认</button>
          <button type="button" class="mini-btn accent" id="btnSaveRemoteOrbit">同步到桌面壁纸</button>
        </div>
      </div>`;
    document.body.appendChild(modal);
    const presets = {
      focus: '保持热爱 · 奔赴山海::Stay Passionate · Keep Moving\n道阻且长 · 行则将至::Every Step Counts\n此刻专注 · 静待花开::Deep Focus Mode\n星辰不问赶路人::Stars Guide Every Step',
      zen: '浮生若梦 · 静听星河\n心如止水 · 万象澄明\n一念花开 · 岁岁安澜\n风起云涌 · 自在从容',
      cyber: 'SYNCHRONIZING NEBULA::星云频率实时同步\n89K STARLIGHT ONLINE::八万九千星芒在线\nBEYOND THE HORIZON::越过视界边界\nWELCOME BACK, PILOT::欢迎回到星海桌面',
      default: '',
    };
    const closeM = () => {
      modal.classList.remove('open');
      modal.setAttribute('aria-hidden', 'true');
      restoreModalFocus('wpRemoteOrbitModal', $('btnTopbarMore'));
    };
    window.addEventListener('keydown', (e) => {
      if (isImeComposingEvent(e)) return;
      if (e.key === 'Escape' && modal.classList.contains('open')) {
        e.preventDefault();
        closeM();
      }
    });
    modal.querySelector('#btnCloseRemoteOrbit').addEventListener('click', closeM);
    modal.addEventListener('click', (e) => { if (e.target === modal) closeM(); });
    modal.querySelectorAll('[data-ro]').forEach((b) => b.addEventListener('click', () => {
      modal.querySelector('#remoteOrbitTextarea').value = presets[b.dataset.ro] || '';
    }));
    const saveOrbit = async (text) => {
      await fetch('/api/wallpaper/orbit-text', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      }).catch(() => {});
      showToast(text.trim() ? '✨ 已同步到 Wallpaper Engine 桌面壁纸！' : '已恢复壁纸默认星海环绕词');
      closeM();
    };
    modal.querySelector('#btnResetRemoteOrbit').addEventListener('click', () => saveOrbit(''));
    modal.querySelector('#btnSaveRemoteOrbit').addEventListener('click', () => {
      saveOrbit(modal.querySelector('#remoteOrbitTextarea').value || '');
    });
  }
  fetch('/api/wallpaper/now-playing').then((r) => r.json()).then((d) => {
    if (typeof d?.orbitText === 'string') modal.querySelector('#remoteOrbitTextarea').value = d.orbitText;
  }).catch(() => {});
  modal.classList.add('open');
  setTimeout(() => modal.querySelector('#remoteOrbitTextarea')?.focus(), 80);
}

const resilienceBanner = createStatusBannerController({ id: 'apResilienceBanner', root: document.body });
const audioRetryLimiter = createRetryLimiter({ maxAttempts: 2, baseDelayMs: 600, maxDelayMs: 4000 });
let audioErrorHandling = false;

function stopBrokenAudioElement() {
  try {
    audio.audioEl?.pause?.();
    audio.audioEl?.removeAttribute?.('src');
  } catch {
    // ignore
  }
}

function getTrackRetryKey(track) {
  return track?.uid || `${track?.platform || 'unknown'}:${track?.id || '0'}`;
}

function showAudioFailureBanner(track, message) {
  if (toastTimer) {
    clearTimeout(toastTimer);
    toastTimer = null;
  }
  $('toast')?.classList.remove('show');
  resilienceBanner.show({
    state: 'error',
    message,
    actions: [
      {
        label: '重试播放',
        primary: true,
        onClick: () => {
          if (track) audioRetryLimiter.reset(getTrackRetryKey(track));
          resilienceBanner.hide();
          playTrack(track || DEMO_TRACKS[0], { autoPlay: true, bypassCache: true });
        },
      },
      {
        label: '下一首',
        onClick: () => {
          resilienceBanner.hide();
          playNext(false);
        },
      },
      {
        label: '播放示范曲',
        onClick: () => {
          resilienceBanner.hide();
          playTrack(DEMO_TRACKS[0], { autoPlay: true });
        },
      },
    ],
  });
}

async function handleStreamFailure(track, err, { expectedToken = null, allowAutoMatch = true } = {}) {
  const cur = track || state.queue[state.currentIndex];
  if (!cur || cur.platform === 'demo' || cur.platform === 'local') return false;
  if (audioErrorHandling) return false;
  const errToken = expectedToken ?? playGuard.current();
  const trackKey = getTrackRetryKey(cur);
  audioErrorHandling = true;
  stopBrokenAudioElement();
  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      updateNowPlayingUI(cur, '离线不可播');
      showAudioFailureBanner(cur, '当前处于离线状态，无法加载在线音频流');
      return false;
    }
    const autoMatch = allowAutoMatch && state.serverState?.preferences?.autoCrossMatch !== false;
    const retryState = audioRetryLimiter.recordFailure(trackKey);
    if (autoMatch && retryState.allowed) {
      showToast(`播放失败: ${formatReadableFetchError(err)}，正在尝试替代音源（${retryState.attempts}/${retryState.maxAttempts}）...`);
      if (retryState.delayMs > 0) {
        await new Promise((r) => setTimeout(r, Math.min(retryState.delayMs, 400)));
      }
      if (!playGuard.isCurrent(errToken)) return false;
      audioErrorHandling = false;
      const matched = await tryCrossPlatformMatch(cur, { silent: true, expectedToken: errToken });
      if (matched) {
        audioRetryLimiter.reset(trackKey);
        if (resilienceBanner.getState().state === 'error') resilienceBanner.hide();
        return true;
      }
      audioErrorHandling = true;
    }
    updateNowPlayingUI(cur, '加载失败');
    showAudioFailureBanner(cur, `「${cur.title || '当前曲目'}」音频源加载失败，已停止自动重试`);
    return false;
  } finally {
    audioErrorHandling = false;
  }
}

installGlobalImageFallback(document, { fallbackUrl: DEMO_TRACKS[0].cover });

installNetworkMonitor({
  onOffline: () => {
    if (wallpaperCmdTimer) {
      clearTimeout(wallpaperCmdTimer);
      wallpaperCmdTimer = null;
    }
    resilienceBanner.show({
      state: 'offline',
      message: '当前网络已断开，可继续收听离线缓存、本地曲库或内置示范曲',
      actions: [
        {
          label: '重新检测',
          primary: true,
          onClick: () => {
            if (typeof navigator !== 'undefined' && navigator.onLine === false) {
              showToast('仍处于离线状态，请检查网络连接');
              return;
            }
            wpPollerBackoff.reset();
            audioRetryLimiter.reset();
            resilienceBanner.hide();
            fetchInitialState();
            startWallpaperCommandSync();
          },
        },
        {
          label: '播放示范曲',
          onClick: () => {
            resilienceBanner.hide();
            playTrack(DEMO_TRACKS[0], { autoPlay: true });
          },
        },
      ],
    });
  },
  onOnline: () => {
    wpPollerBackoff.reset();
    audioRetryLimiter.reset();
    resilienceBanner.show({
      state: 'recovered',
      message: '网络已恢复',
      dismissible: true,
      autoHideMs: 2200,
    });
    fetchInitialState();
    startWallpaperCommandSync();
  },
});

const audio = new AudioEngine({
  onEnded: () => {
    if (audio.consumeSleepAfterTrack()) return;
    playNext(true);
  },
  onError: async (err) => {
    const cur = state.queue[state.currentIndex];
    if (!cur || cur.platform === 'demo' || audio.mode !== 'stream') return;
    await handleStreamFailure(cur, err, { allowAutoMatch: true });
  },
  onStateChange: (playing) => {
    const playBtn = $('btnPlay');
    if (playBtn) {
      playBtn.textContent = playing ? '⏸' : '▶';
      playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
      playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
    $('coverMotionLayer')?.classList.toggle('paused', !playing);
    lyrics.setDesktopVisualState({ playing });
    pushWallpaperNowPlaying(true);
    syncAndroidHomeWidget(true);
    if (_hasPlaybackInteracted) {
      const tr = state.queue[state.currentIndex];
      announcePlayback(`${playing ? '正在播放' : '已暂停'}${tr?.title ? '：' + tr.title : ''}`, { key: 'playState', minIntervalMs: 0 });
    }
  },
});

const lyrics = new FloatingLyricsEngine(lyricsStage, {
  onSeek: (sec) => {
    audio.seek(sec);
    particles.triggerBurst(0, 0, 1.0);
    vfx.onBeat(0.95);
  },
  onLineChange: (rect) => {
    vfx.emitLyricStardust(rect, 8);
    const activeTxt = (document.querySelector('.float-lyric-line.is-active .float-lyric-main')?.textContent || '').trim();
    if (activeTxt && activeTxt !== state.lastWidgetLyric) {
      syncAndroidHomeWidget(true, activeTxt);
    }
  },
});

// Toast Helper
let toastTimer = null;
let inAppUpdater = null;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 3200);
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function applyPalette(palette) {
  if (!palette) return;
  const [a, b, c] = palette.rgb;
  particles.setPalette(a, b, c);
  vfx.setColors(palette.hex);
  lyrics.setDesktopVisualState({ colors: palette.hex });
  document.documentElement.style.setProperty('--accent-a', palette.hex[0]);
  document.documentElement.style.setProperty('--accent-b', palette.hex[1]);
  document.documentElement.style.setProperty('--accent-c', palette.hex[2]);
}

function applyColorTheme(themeId) {
  state.colorTheme = themeId;
  document.querySelectorAll('#themeSwatches .theme-dot').forEach((b) => {
    b.classList.toggle('active', b.dataset.theme === themeId);
  });
  const badge = $('moodLiveBadge');
  if (themeId === 'mood') {
    const m = moodTracker.currentMood;
    if (m) applyPalette({ rgb: m.rgb, hex: m.hex });
    if (badge) {
      badge.hidden = false;
      badge.textContent = `${moodTracker.bpm} BPM · ${m.label}`;
    }
    showToast(`情绪配色已开启：${moodTracker.bpm} BPM · ${m.label} (${m.modeLabel})`);
    return;
  }
  if (badge) badge.hidden = true;
  if (themeId === 'auto') {
    if (state.coverPalette) applyPalette(state.coverPalette);
    return;
  }
  const theme = COLOR_THEMES.find((t) => t.id === themeId);
  if (theme?.rgb) {
    applyPalette({ rgb: theme.rgb, hex: theme.hex });
  }
}

function updateQualityUI(qualityKey, negotiatedLabel = '') {
  state.audioQuality = qualityKey || 'exhigh';
  $('qualityBtnLabel').textContent = negotiatedLabel || QUALITY_LABELS[state.audioQuality] || '极高 HQ';
  document.querySelectorAll('#qualityMenu .q-option').forEach((opt) => {
    const isAct = opt.dataset.quality === state.audioQuality;
    opt.classList.toggle('active', isAct);
    opt.setAttribute('aria-checked', isAct ? 'true' : 'false');
  });
}

const PROXY_IMG_SUFFIXES = ['126.net', '163.com', 'qq.com', 'gtimg.cn', 'qlogo.cn', 'kugou.com', 'kugou.net', 'kgimg.com', 'kuwo.cn'];

function getCoverDisplaySrc(cover) {
  if (!cover) return DEMO_TRACKS[0].cover;
  if (cover.startsWith('/api/local/cover/') || cover.startsWith('/api/cache/cover/')) return apiUrl(cover);
  if (cover.startsWith('http://') || cover.startsWith('https://')) {
    try {
      const h = new URL(cover).hostname.toLowerCase();
      if (PROXY_IMG_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`))) {
        return apiUrl(`/api/proxy/image?url=${encodeURIComponent(cover)}`);
      }
    } catch {
      // direct
    }
    return cover;
  }
  return cover;
}

function platformLabel(pf, short = false) {
  const full = {
    netease: '网易云音乐',
    qq: 'QQ 音乐',
    kugou: '酷狗音乐',
    kuwo: '开放无损',
    local_lib: '本地曲库',
    audius: 'Audius 免费',
    demo: '精选原声',
    local: '本地音频',
  };
  const brief = {
    netease: '网易云',
    qq: 'QQ',
    kugou: '酷狗',
    kuwo: '开放源',
    local_lib: '本地',
    audius: 'Audius',
    demo: '原声',
    local: '本地',
  };
  return (short ? brief[pf] : full[pf]) || String(pf || '').toUpperCase();
}

let lastUiTrackUid = '';
let lastSessionSaveAt = 0;
const playGuard = createAsyncLatestGuard();
const paletteGuard = createAsyncLatestGuard();
const localBlobTracker = createObjectUrlTracker();

function savePlaybackSession({ force = false } = {}) {
  const now = Date.now();
  if (!force && now - lastSessionSaveAt < 4500) return;
  lastSessionSaveAt = now;
  try {
    const snap = serializePlaybackSession({
      queue: state.queue,
      currentIndex: state.currentIndex,
      currentTime: state.pendingResumeTrackUid ? state.pendingResumeTime || 0 : audio.getCurrentTime(),
      loopMode: state.loopMode,
      volume: audio.volume,
    });
    if (snap) {
      localStorage.setItem(PLAYBACK_SESSION_KEY, JSON.stringify(snap));
    }
  } catch {
    // ignore storage quota errors
  }
}

function restorePlaybackSession() {
  if (IS_STAGE_ONLY_WINDOW) return false;
  try {
    const raw = localStorage.getItem(PLAYBACK_SESSION_KEY);
    const restored = deserializePlaybackSession(raw, DEMO_TRACKS);
    if (!restored || !restored.queue.length) return false;
    state.queue = restored.queue;
    state.currentIndex = restored.currentIndex;
    state.loopMode = restored.loopMode;
    const icons = { list: '⟳', single: '🔂', shuffle: '🔀' };
    const names = { list: '列表循环', single: '单曲循环', shuffle: '随机漫游' };
    if ($('btnLoopMode')) {
      $('btnLoopMode').textContent = icons[state.loopMode] || '⟳';
      $('btnLoopMode').title = names[state.loopMode] || '列表循环';
    }
    audio.setVolume(restored.volume);
    if ($('volumeSlider')) { const _rv = Math.round(restored.volume * 100); $('volumeSlider').value = String(_rv); syncVolumeAria(_rv); }
    const active = state.queue[state.currentIndex];
    if (active) {
      state.pendingResumeTrackUid = active.uid;
      state.pendingResumeTime = restored.currentTime || 0;
      updateNowPlayingUI(active, restored.currentTime > 2 ? `续听 ${formatTime(restored.currentTime)}` : '上次进度');
      if (active.lyric) {
        state.currentLyricPayload = active.lyric;
        lyrics.setLyrics(active.lyric);
      }
      if ($('timeCurrent') && restored.currentTime > 0) {
        $('timeCurrent').textContent = formatTime(restored.currentTime);
      }
      if ($('timeTotal') && active.duration > 0) {
        $('timeTotal').textContent = formatTime(active.duration);
      }
      renderQueueList();
      showToast(
        restored.currentTime > 2
          ? `已恢复上次队列（${state.queue.length} 首）· 点播放从 ${formatTime(restored.currentTime)} 续听`
          : `已恢复上次队列（共 ${state.queue.length} 首）`
      );
      return true;
    }
  } catch {
    // ignore corrupt session storage
  }
  return false;
}

function pruneUnusedLocalObjectUrls() {
  const active = [];
  for (const t of state.queue || []) {
    if (t?.objectUrl) active.push(t.objectUrl);
  }
  const cur = state.queue?.[state.currentIndex];
  if (cur?.objectUrl) active.push(cur.objectUrl);
  localBlobTracker.syncActive(active);
}

window.addEventListener('pagehide', () => {
  savePlaybackSession({ force: true });
  localBlobTracker.revokeAll();
  revokeAllMobileBlobUrls();
  clearTimeout(wallpaperCmdTimer); wallpaperCmdTimer = null;
  clearInterval(focusTimerInterval); focusTimerInterval = null;
  clearInterval(wallpaperClockTimer); wallpaperClockTimer = null;
  clearInterval(state.lanSyncTimer); state.lanSyncTimer = null;
  clearInterval(state.lanSyncPollTimer); state.lanSyncPollTimer = null;
  clearInterval(state.ncmQrTimer); state.ncmQrTimer = null;
  clearInterval(state.qqQrTimer); state.qqQrTimer = null;
  clearInterval(state.kgQrTimer); state.kgQrTimer = null;
  try { audio.stopMicVisualizer?.(); } catch { /* ignore */ }
  try { audio.ambientMixer?.dispose?.(); } catch { /* ignore */ }
  try { audio.binauralEngine?.dispose?.(); } catch { /* ignore */ }
  try { audio.clearSleepTimer?.(); } catch { /* ignore */ }
  try { lyrics?.pipWindow?.close?.(); } catch { /* ignore */ }
  try { particles?.dispose?.(); } catch { /* ignore */ }
  try { visualStudio?.dispose?.(); } catch { /* ignore */ }
  try { stageSyncBridge?.close?.(); } catch { /* ignore */ }
  try { audio.dispose?.(); } catch { /* ignore */ }
});

function updateNowPlayingUI(track, qualityText = '') {
  if (track?.uid && track.uid !== lastUiTrackUid) {
    lastUiTrackUid = track.uid;
    abLoop.reset();
    lufsMeter.reset();
    renderTrackBookmarks();
    if ($('btnABLoop')) {
      $('btnABLoop').textContent = 'A-B 循环';
      $('btnABLoop').classList.remove('active');
    }
    syncLyricOffsetBadge();
  }
  const title = track.title || '未知曲目';
  const artist = track.artist || '未知歌手';
  const album = track.album || 'Aether Pulse Soundstage';

  setTextWithTooltip($('trackTitle'), title);
  setTextWithTooltip($('trackArtist'), artist);
  const albEl = $('trackAlbum');
  const hasAlbum = Boolean(track.albumId && ['netease', 'qq', 'kugou', 'kuwo'].includes(track.platform));
  setTextWithTooltip(albEl, album, { prefix: hasAlbum ? '查看专辑：' : '' });
  albEl.classList.toggle('clickable', hasAlbum);
  if ($('btnOpenCurrentAlbum')) $('btnOpenCurrentAlbum').hidden = !hasAlbum;
  setTextWithTooltip($('dockTrackTitle'), title);
  setTextWithTooltip($('dockTrackArtist'), artist);
  updateFavoriteButtonUI(track);

  const badge = $('trackPlatformBadge');
  badge.className = `source-badge ${track.platform}`;
  badge.textContent = platformLabel(track.platform, false);

  const dockBadge = $('dockPlatformBadge');
  dockBadge.className = `source-badge ${track.platform}`;
  dockBadge.textContent = platformLabel(track.platform, true);

  $('trackQualityBadge').textContent = qualityText || QUALITY_LABELS[state.audioQuality] || '无损';
  state.currentQualityBadge = qualityText || QUALITY_LABELS[state.audioQuality] || '无损';

  // Sync Album Cover to both 3D Stage Showcase & Bottom Playback Bar (with seamless fallback)
  const coverSrc = getCoverDisplaySrc(track.cover);
  const stageImg = $('stageCoverImg');
  const dockImg = $('dockCoverImg');
  if (stageImg) {
    stageImg.onload = () => {
      particles.queueCoverPointCloud(stageImg, state.coverPalette?.hex);
    };
    stageImg.onerror = () => { stageImg.onerror = null; stageImg.src = DEMO_TRACKS[0].cover; };
    stageImg.src = coverSrc;
  }
  if (dockImg) {
    dockImg.onerror = () => { dockImg.onerror = null; dockImg.src = DEMO_TRACKS[0].cover; };
    dockImg.src = coverSrc;
  }

  if (track.palette) {
    paletteGuard.invalidate();
    state.coverPalette = track.palette;
    if (state.colorTheme === 'auto') applyPalette(track.palette);
  } else if (track.cover) {
    const palToken = paletteGuard.begin();
    extractPaletteFromCover(track.cover).then((pal) => {
      if (!paletteGuard.isCurrent(palToken)) return;
      if (pal) {
        state.coverPalette = pal;
        if (state.colorTheme === 'auto') applyPalette(pal);
      }
    });
  }

  lyrics.setTrackMeta({ title, artist });
  syncMediaSession(track);
  syncAndroidHomeWidget(true, '');
  renderQueueList();
}

async function playTrack(track, { autoPlay = true, addToQueue = false, preserveTime = 0, bypassCache = false } = {}) {
  if (!track) return;
  state.pendingResumeTrackUid = '';
  state.pendingResumeTime = 0;
  const playToken = playGuard.begin();
  if (addToQueue) {
    const existingIdx = state.queue.findIndex((t) => t.uid === track.uid);
    if (existingIdx >= 0) {
      state.currentIndex = existingIdx;
    } else {
      state.queue.push(track);
      state.currentIndex = state.queue.length - 1;
    }
  } else {
    const idx = state.queue.findIndex((t) => t.uid === track.uid);
    if (idx >= 0) state.currentIndex = idx;
  }

  updateNowPlayingUI(track, '加载中...');
  if (_hasPlaybackInteracted && track.uid && track.uid !== _lastAnnouncedTrackUid) {
    _lastAnnouncedTrackUid = track.uid;
    announcePlayback(`切换曲目：${track.title}${track.artist ? ' - ' + track.artist : ''}`, { key: 'track', minIntervalMs: 120 });
  }
  savePlaybackSession({ force: true });
  if (autoPlay && track.platform !== 'demo') {
    recordPlayHistory(track);
  }
  particles.triggerBurst(0, 0, 1.35);
  vfx.onBeat(1.25);

  if (track.platform === 'demo') {
    state.currentLyricPayload = track.lyric || null;
    lyrics.setLyrics(track.lyric || {});
    updateNowPlayingUI(track, '无损原声');
    updateQualityUI(state.audioQuality, QUALITY_LABELS[state.audioQuality]);
    await audio.loadDemoTrack(track, autoPlay);
    if (!playGuard.isCurrent(playToken)) return;
    audioRetryLimiter.reset(getTrackRetryKey(track));
    if (resilienceBanner.getState().state === 'error') resilienceBanner.hide();
    if (preserveTime > 0) audio.seek(preserveTime);
    pushWallpaperNowPlaying(true);
    return;
  }

  if (track.platform === 'local') {
    state.currentLyricPayload = track.lyric || null;
    lyrics.setLyrics(track.lyric || {});
    updateNowPlayingUI(track, '本地无损');
    updateQualityUI(state.audioQuality, '本地原盘');
    try {
      await audio.loadStreamUrl(track.objectUrl, autoPlay, preserveTime);
      if (!playGuard.isCurrent(playToken)) return;
      pushWallpaperNowPlaying(true);
    } catch (err) {
      if (!playGuard.isCurrent(playToken)) return;
      showToast(`本地音频无法播放: ${err.message}`);
    }
    return;
  }

  // Multi-Platform & Free Libraries Stream + Lyrics with active audioQuality!
  const lyricParams = new URLSearchParams({
    platform: track.platform,
    id: track.id,
    keyword: `${track.artist || ''} - ${track.title || ''}`,
    duration: String(track.duration || 0),
    albumId: track.albumId || '',
  });
  const lyricPromise =
    preserveTime > 0
      ? Promise.resolve(null)
      : fetch(`/api/lyric?${lyricParams}`)
          .then((r) => parseJsonResponseSafe(r))
          .catch(() => ({}));

  const urlParams = new URLSearchParams({
    platform: track.platform,
    id: track.id,
    mediaMid: track.mediaMid || '',
    albumId: track.albumId || '',
    emixsongid: track.emixsongid || '',
    hash320: track.hash320 || '',
    sqHash: track.sqHash || '',
    hiresHash: track.hiresHash || '',
    needCover: track.cover ? '0' : '1',
    quality: state.audioQuality,
    bypassCache: bypassCache ? '1' : '0',
  });
  const streamRes = await fetch(`/api/track/url?${urlParams}`).then((r) => parseJsonResponseSafe(r)).catch(() => ({}));
  const lyricData = await lyricPromise;
  if (!playGuard.isCurrent(playToken)) return;
  if (streamRes.cover && !track.cover) {
    track.cover = streamRes.cover;
  }
  const hasOriginalLyrics = Boolean(lyricData && (lyricData.lrc || lyricData.yrc));
  if (lyricData) {
    state.currentLyricPayload = lyricData;
    lyrics.setLyrics(lyricData);
  }

  const autoMatchEnabled = state.serverState?.preferences?.autoCrossMatch !== false;

  // If the official platform returned only a 30s VIP trial snippet, automatically unlock full lossless audio via Free Libraries first!
  if (streamRes.proxyUrl && streamRes.isTrial && autoMatchEnabled) {
    updateNowPlayingUI(track, '多源匹配中...');
    const unlocked = await tryCrossPlatformMatch(track, {
      requireFull: true,
      silent: true,
      preserveTime,
      autoPlay,
      needLyricFallback: !hasOriginalLyrics,
      expectedToken: playToken,
    });
    if (!playGuard.isCurrent(playToken)) return;
    if (unlocked) return;
  }

  if (streamRes.proxyUrl) {
    const brKbps = streamRes.br ? `${Math.round(streamRes.br / 1000)}k` : '';
    const extTag = (streamRes.type || '').toUpperCase();
    const levelLabel = QUALITY_LABELS[streamRes.level] || QUALITY_LABELS[state.audioQuality] || extTag;
    const shortQ = brKbps ? `${extTag || levelLabel} ${brKbps}` : levelLabel;
    const trialTag = streamRes.isTrial ? ' · 试听' : streamRes.cached ? ' · 离线缓存' : '';
    updateNowPlayingUI(track, `${shortQ}${trialTag}`);
    updateQualityUI(state.audioQuality, streamRes.cached ? `离线 · ${shortQ}` : shortQ);
    try {
      await audio.loadStreamUrl(apiUrl(streamRes.proxyUrl), autoPlay, preserveTime);
      if (!playGuard.isCurrent(playToken)) return;
      audioRetryLimiter.reset(getTrackRetryKey(track));
      if (resilienceBanner.getState().state === 'error') resilienceBanner.hide();
      pushWallpaperNowPlaying(true);
      if (streamRes.isTrial) {
        showToast('当前为试听片段，可点「跨平台换源」或关联平台账号');
      } else if (!streamRes.cached && ['netease', 'qq', 'kugou', 'kuwo', 'audius'].includes(track.platform)) {
        triggerOfflineCachePrefetch(track, streamRes, lyricData, shortQ);
      }
      return;
    } catch (streamErr) {
      if (!playGuard.isCurrent(playToken)) return;
      if (track.platform === 'local_lib') {
        updateNowPlayingUI(track, '本地文件不可读');
        showAudioFailureBanner(track, '本地音频文件无法读取，请检查文件或重新扫描本地曲库');
        showToast('本地音频文件无法读取，请点击「本地曲库 → 重新扫描」');
        return;
      }
      await handleStreamFailure(track, streamErr, { expectedToken: playToken, allowAutoMatch: autoMatchEnabled });
      return;
    }
  }

  if (track.platform === 'local_lib') {
    updateNowPlayingUI(track, '本地文件缺失');
    showAudioFailureBanner(track, streamRes.error || '本地曲目文件不存在或已移动，请重新扫描文件夹');
    showToast(streamRes.error || '本地曲目文件不存在或已移动，请重新扫描文件夹');
    return;
  }

  if (autoMatchEnabled && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
    const retryState = audioRetryLimiter.recordFailure(getTrackRetryKey(track));
    if (retryState.allowed) {
      showToast(`${platformLabel(track.platform)}音源受限，正在自动匹配可用音源（${retryState.attempts}/${retryState.maxAttempts}）...`);
      const ok = await tryCrossPlatformMatch(track, {
        requireFull: false,
        preserveTime,
        autoPlay,
        needLyricFallback: !hasOriginalLyrics,
      });
      if (ok) {
        audioRetryLimiter.reset(getTrackRetryKey(track));
        return;
      }
    }
  }

  updateNowPlayingUI(track, '无可用音源');
  showAudioFailureBanner(track, `「${track.title || '当前曲目'}」暂无可用直连音源，可重试或播放示范曲`);
  showToast('该曲目暂无可用直连音源，可尝试搜索「开放源」曲库或关联账号');
}

async function switchAudioQuality(newQuality) {
  updateQualityUI(newQuality, QUALITY_LABELS[newQuality]);
  $('qualityMenu').classList.remove('open');
  $('qualityMenu').setAttribute('aria-hidden', 'true');

  fetch('/api/preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ audioQuality: newQuality }),
  }).catch(() => {});

  const track = state.queue[state.currentIndex];
  if (track && ['netease', 'qq', 'kugou', 'kuwo'].includes(track.platform)) {
    const curTime = audio.getCurrentTime();
    const wasPlaying = audio.isPlaying();
    showToast(`正在无缝切换至 ${QUALITY_LABELS[newQuality]}...`);
    await playTrack(track, { autoPlay: wasPlaying, preserveTime: curTime, bypassCache: true });
  } else {
    showToast(`音质偏好已切换为: ${QUALITY_LABELS[newQuality]}（在线曲目生效）`);
  }
}

async function tryCrossPlatformMatch(
  targetTrack = null,
  { requireFull = false, silent = false, preserveTime = 0, autoPlay = true, needLyricFallback = false, expectedToken = null } = {}
) {
  const track = targetTrack || state.queue[state.currentIndex];
  const matchToken = expectedToken ?? playGuard.current();
  if (!track || track.platform === 'demo' || track.platform === 'local' || track.platform === 'local_lib') {
    if (!silent) showToast('仅在线曲目支持跨平台智能换源');
    return false;
  }
  try {
    const res = await fetch('/api/track/match', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: track.title,
        artist: track.artist,
        excludePlatform: track.platform,
        requireFull,
        quality: state.audioQuality,
      }),
    }).then((r) => parseJsonResponseSafe(r));
    if (!playGuard.isCurrent(matchToken)) return false;

    if (res.matched && res.stream?.proxyUrl) {
      const targetName = platformLabel(res.sourcePlatform, false);
      const brKbps = res.stream.br ? `${Math.round(res.stream.br / 1000)}k` : '';
      const extTag = (res.stream.type || '').toUpperCase();
      const shortQ = brKbps ? `${extTag || '无损'} ${brKbps}` : targetName;
      const badgeText = res.freeSource ? `开放源 · ${shortQ}` : `跨平台 · ${targetName}`;
      if (!track.cover && res.track?.cover) track.cover = res.track.cover;
      if (needLyricFallback && res.track?.id && ['kuwo', 'netease', 'qq', 'kugou'].includes(res.sourcePlatform)) {
        fetch(`/api/lyric?platform=${res.sourcePlatform}&id=${encodeURIComponent(res.track.id)}`)
          .then((r) => parseJsonResponseSafe(r))
          .then((ld) => {
            if (!playGuard.isCurrent(matchToken)) return;
            if (ld && (ld.lrc || ld.yrc)) {
              state.currentLyricPayload = ld;
              lyrics.setLyrics(ld);
            }
          })
          .catch(() => {});
      }
      updateNowPlayingUI(track, badgeText);
      updateQualityUI(state.audioQuality, shortQ);
      await audio.loadStreamUrl(apiUrl(res.stream.proxyUrl), autoPlay, preserveTime);
      if (!playGuard.isCurrent(matchToken)) return false;
      pushWallpaperNowPlaying(true);
      if (!res.stream.isTrial) {
        triggerOfflineCachePrefetch(track, res.stream, state.currentLyricPayload, shortQ);
      }
      showToast(
        res.freeSource
          ? `已自动匹配${targetName}完整音源：${track.title}（${shortQ}）`
          : `已成功从 ${targetName} 补全音源：${res.track.title}`
      );
      return true;
    }
    if (!silent) showToast('其他平台暂未找到同名完整音源');
    return false;
  } catch (err) {
    if (!silent && playGuard.isCurrent(matchToken)) showToast(`跨平台匹配失败: ${formatReadableFetchError(err)}`);
    return false;
  }
}

function playNext(fromEnded = false) {
  if (!state.queue.length) return;
  if (fromEnded && state.loopMode === 'single') {
    audio.seek(0);
    audio.play();
    return;
  }
  if (state.loopMode === 'shuffle' && state.queue.length > 1) {
    let next = state.currentIndex;
    while (next === state.currentIndex) {
      next = Math.floor(Math.random() * state.queue.length);
    }
    state.currentIndex = next;
  } else {
    state.currentIndex = (state.currentIndex + 1) % state.queue.length;
  }
  playTrack(state.queue[state.currentIndex], { autoPlay: true });
}

function playPrev() {
  if (!state.queue.length) return;
  state.currentIndex = (state.currentIndex - 1 + state.queue.length) % state.queue.length;
  playTrack(state.queue[state.currentIndex], { autoPlay: true });
}

function playTrackCollection(tracks, startIdx = 0, label = '') {
  if (!tracks || !tracks.length) {
    showToast('当前列表暂无可播放曲目');
    return;
  }
  state.queue = [...tracks];
  state.currentIndex = Math.max(0, Math.min(startIdx, tracks.length - 1));
  pruneUnusedLocalObjectUrls();
  playTrack(state.queue[state.currentIndex], { autoPlay: true });
  if (label) showToast(`开始播放: ${label}（共 ${tracks.length} 首）`);
}

function renderTrackRows(
  container,
  tracks,
  {
    replaceQueue = false,
    customPlaylistId = null,
    cacheMode = false,
    queueMode = false,
    emptyMessage = '',
    emptyActions = null,
    onEmptyAction = null,
  } = {}
) {
  container.innerHTML = '';
  if (!tracks || tracks.length === 0) {
    container.dataset.state = 'empty';
    const actions =
      Array.isArray(emptyActions) && emptyActions.length
        ? emptyActions
        : [
            { label: '去搜索音乐', action: 'go-search', primary: true },
            { label: '播放示范曲', action: 'play-demo' },
          ];
    container.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'empty',
      message: emptyMessage || '当前列表暂无曲目，可搜索歌曲或播放内置示范曲',
      actions,
    });
    container.querySelectorAll('[data-state-action]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const act = btn.dataset.stateAction || '';
        if (typeof onEmptyAction === 'function' && onEmptyAction(act)) return;
        if (act === 'go-search') {
          openDrawer('search');
          $('searchInput')?.focus();
        } else if (act === 'play-demo') {
          playTrack(DEMO_TRACKS[0], { autoPlay: true });
        }
      });
    });
    return;
  }
  container.dataset.state = 'ready';
  const activeUid = state.queue[state.currentIndex]?.uid;
  const frag = document.createDocumentFragment();
  tracks.forEach((t, idx) => {
    const row = document.createElement('div');
    row.className = `track-row${t.uid === activeUid ? ' playing' : ''}`;

    const thumbSrc = getCoverDisplaySrc(t.cover);
    const thumbHtml = `<img class="track-thumb" src="${thumbSrc}" width="40" height="40" loading="lazy" decoding="async" alt="" aria-hidden="true" />`;
    const pfName = platformLabel(t.platform, true);
    const hasAlbum = Boolean(t.albumId && ['netease', 'qq', 'kugou', 'kuwo'].includes(t.platform));
    const isFreeTag = t.platform === 'kuwo' || t.platform === 'audius' || t.freeSource;
    const isCached = Boolean(t.cached || state.cachedKeys.has(`${t.platform}:${t.id}`));
    const sizeText = cacheMode && t.cacheSize ? `${(t.cacheSize / (1024 * 1024)).toFixed(1)} MB` : '';
    const subLine = `${t.artist || ''}${t.album ? ' · ' + t.album : ''}${sizeText ? ' · ' + sizeText : ''}`;

    row.innerHTML = `
      ${thumbHtml}
      <div class="track-main">
        <div class="track-name">
          <span class="source-badge ${t.platform}">${pfName}</span>
          <span class="track-title-text" title="${escapeHtml(t.title)}">${escapeHtml(t.title)}</span>
          ${t.vip ? '<span class="vip-tag" title="受限曲目，播放时将自动尝试匹配可用音源">受限</span>' : isFreeTag ? '<span class="free-tag">开放</span>' : ''}
          ${isCached ? '<span class="cached-tag" title="已离线缓存，断网也可播放">已缓存</span>' : ''}
          ${t.recommendReason ? `<span class="fm-reason-tag">${escapeHtml(t.recommendReason)}</span>` : ''}
        </div>
        <div class="track-sub" title="${escapeHtml(subLine)}">${escapeHtml(subLine)}</div>
      </div>
      <div class="track-actions">
        ${hasAlbum && !cacheMode && !queueMode ? '<button type="button" class="track-act-btn act-album" title="查看并播放所属专辑" aria-label="查看并播放所属专辑">💿</button>' : ''}
        ${!queueMode && !cacheMode ? '<button type="button" class="track-act-btn act-play-next" title="插队到下一首播放" aria-label="插队到下一首播放">⏭</button>' : ''}
        ${
          queueMode
            ? `${idx > 0 ? '<button type="button" class="track-act-btn act-q-up" title="在队列中上移" aria-label="在队列中上移">↑</button>' : ''}${idx < tracks.length - 1 ? '<button type="button" class="track-act-btn act-q-down" title="在队列中下移" aria-label="在队列中下移">↓</button>' : ''}`
            : cacheMode
              ? '<button type="button" class="track-act-btn danger act-cache-del" title="删除该曲离线缓存" aria-label="删除该曲离线缓存">✕</button>'
              : customPlaylistId
                ? `${idx > 0 ? '<button type="button" class="track-act-btn act-up" title="上移" aria-label="上移">↑</button>' : ''}<button type="button" class="track-act-btn danger act-remove" title="从歌单移出" aria-label="从歌单移出">✕</button>`
                : '<button type="button" class="track-act-btn act-add" title="添加到我的自定义歌单" aria-label="添加到我的自定义歌单">＋</button>'
        }
      </div>
      <div class="track-dur">${formatTime(t.duration)}</div>
    `;

    const imgEl = row.querySelector('.track-thumb');
    if (imgEl) {
      imgEl.addEventListener('error', () => {
        if (imgEl.dataset.fallbackApplied) return;
        imgEl.dataset.fallbackApplied = '1';
        imgEl.src = DEMO_TRACKS[0].cover;
      });
    }
    row.querySelector('.act-album')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openAlbumDetail(t.platform, t.albumId);
    });
    row.querySelector('.act-play-next')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const res = insertTrackPlayNext(state.queue, state.currentIndex, t);
      state.queue = res.queue;
      state.currentIndex = res.currentIndex;
      renderQueueList();
      showToast(`已插队至下一首播放：${t.title}`);
    });
    row.querySelector('.act-q-up')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const res = moveQueueItem(state.queue, state.currentIndex, idx, idx - 1);
      state.queue = res.queue;
      state.currentIndex = res.currentIndex;
      renderQueueList();
    });
    row.querySelector('.act-q-down')?.addEventListener('click', (e) => {
      e.stopPropagation();
      const res = moveQueueItem(state.queue, state.currentIndex, idx, idx + 1);
      state.queue = res.queue;
      state.currentIndex = res.currentIndex;
      renderQueueList();
    });
    row.querySelector('.act-add')?.addEventListener('click', (e) => {
      e.stopPropagation();
      openPlaylistPicker([t], `将「${t.title}」添加到自定义播放列表`);
    });
    row.querySelector('.act-remove')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await removeTrackFromCustomPlaylist(customPlaylistId, t.uid);
    });
    row.querySelector('.act-cache-del')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await deleteOfflineCacheItem(t.cacheKey);
    });
    row.querySelector('.act-up')?.addEventListener('click', async (e) => {
      e.stopPropagation();
      await moveCustomTrack(customPlaylistId, idx, idx - 1);
    });

    row.addEventListener('click', () => {
      if (replaceQueue) {
        state.queue = [...tracks];
        state.currentIndex = idx;
        pruneUnusedLocalObjectUrls();
        playTrack(tracks[idx], { autoPlay: true });
      } else {
        playTrack(t, { autoPlay: true, addToQueue: true });
      }
    });
    frag.appendChild(row);
  });
  container.appendChild(frag);
}

function renderQueueList() {
  const query = $('queueSearchInput')?.value || '';
  const res = filterQueueTracks(state.queue, query);
  const metaEl = $('queueFilterMeta');
  if (metaEl) {
    metaEl.textContent = res.active
      ? `匹配 ${res.matched}/${res.total} 首 · ${formatTime(res.totalDurationSec)}`
      : `${res.total} 首 · ${formatTime(res.totalDurationSec)}`;
  }
  renderTrackRows($('queueTracksList'), res.tracks, {
    replaceQueue: false,
    queueMode: !res.active,
    emptyMessage: res.active
      ? `当前队列中未找到与「${query}」匹配的曲目`
      : '当前播放队列为空，可加载内置示范曲或去搜索添加歌曲',
    emptyActions: res.active
      ? [{ label: '清空筛选', action: 'clear-queue-filter', primary: true }]
      : [
          { label: '播放示范曲', action: 'play-demo', primary: true },
          { label: '去搜索音乐', action: 'go-search' },
        ],
    onEmptyAction: (act) => {
      if (act === 'clear-queue-filter' && $('queueSearchInput')) {
        $('queueSearchInput').value = '';
        renderQueueList();
        $('queueSearchInput').focus();
        return true;
      }
      return false;
    },
  });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let libraryReturnFocusEl = null;

function openDrawer(tabName = null) {
  const drawer = $('libraryDrawer');
  const wasOpen = drawer.classList.contains('open');
  if (
    !wasOpen &&
    document.activeElement instanceof HTMLElement &&
    document.activeElement !== document.body &&
    !drawer.contains(document.activeElement)
  ) {
    libraryReturnFocusEl = document.activeElement;
  }
  drawer.classList.add('open');
  drawer.setAttribute('aria-hidden', 'false');
  $('btnDrawerToggle').classList.add('active');
  if (tabName) switchDrawerTab(tabName);
  if (!wasOpen) {
    void drawer.offsetHeight;
    const focusTarget = drawer.querySelector('.d-tab.active') || $('btnCloseDrawer');
    if (
      drawer.classList.contains('open') &&
      !$('topBar')?.classList.contains('ap-search-expanded') &&
      document.activeElement !== $('searchInput')
    ) {
      focusTarget?.focus?.();
      if (document.activeElement !== focusTarget) {
        setTimeout(() => {
          if (drawer.classList.contains('open') && !$('topBar')?.classList.contains('ap-search-expanded')) {
            focusTarget?.focus?.();
          }
        }, 20);
      }
    }
  }
}

function closeDrawer(restoreFocus = false) {
  const drawer = $('libraryDrawer');
  if (!drawer.classList.contains('open')) return;
  drawer.classList.remove('open');
  drawer.setAttribute('aria-hidden', 'true');
  $('btnDrawerToggle').classList.remove('active');
  const target =
    libraryReturnFocusEl &&
    libraryReturnFocusEl.isConnected &&
    libraryReturnFocusEl.offsetParent !== null
      ? libraryReturnFocusEl
      : $('btnDrawerToggle');
  libraryReturnFocusEl = null;
  if (restoreFocus) target?.focus?.();
}

function switchDrawerTab(tabName) {
  document.querySelectorAll('.d-tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === tabName));
  document.querySelectorAll('.drawer-pane').forEach((p) => p.classList.toggle('active', p.id === `pane-${tabName}`));
  if (tabName === 'charts' && !state.chartsLoaded) loadInitialChart();
  if (tabName === 'playlists' && !state.playlistsLoaded) loadPlaylistsView();
  if (tabName === 'albums' && !state.albumsLoaded) searchAlbums($('albumSearchInput')?.value.trim() || '周杰伦');
  if (tabName === 'custom') renderCustomPlaylistsView();
}

function renderSearchHistoryRow() {
  const row = $('searchHistoryRow');
  if (!row) return;
  const recent = searchHistory.list();
  const isStarter = recent.length === 0;
  const items = isStarter ? STARTER_SEARCH_CHIPS : recent;
  const label = isStarter ? '推荐热搜：' : '最近搜索：';
  row.innerHTML = `<span class="ap-inline-meta-label">${label}</span>${items
    .map(
      (kw) =>
        `<button type="button" class="mini-btn" data-search-chip="${escapeHtml(kw)}" title="${isStarter ? '点击一键试搜' : '点击重新检索 · 右键移除'}">${escapeHtml(kw)}</button>`
    )
    .join('')}${!isStarter ? '<button type="button" class="mini-btn" id="btnClearSearchHistory" title="清空最近搜索记录">清空</button>' : ''}`;
}

let searchRequestSeq = 0;

async function runSearch(query) {
  const q = query.trim();
  if (!q) return;
  const reqSeq = ++searchRequestSeq;
  searchHistory.record(q);
  try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory.toArray())); } catch {}
  renderSearchHistoryRow();
  openDrawer('search');
  const searchListEl = $('searchResultsList');
  $('searchMeta').textContent = `正在检索「${q}」...`;
  searchListEl.dataset.state = 'loading';
  searchListEl.setAttribute('aria-busy', 'true');
  searchListEl.innerHTML = buildEmptyOrErrorStateHtml({ state: 'loading', message: '正在跨平台高速查询...' });
  if ($('albumSearchInput')) $('albumSearchInput').value = q;
  try {
    const resp = await fetch(
      `/api/search?q=${encodeURIComponent(q)}&platform=${encodeURIComponent(state.searchPlatform || 'all')}&limit=15`
    );
    const res = await parseJsonResponseSafe(resp);
    if (reqSeq !== searchRequestSeq) return;
    if (res?.error && !Array.isArray(res?.tracks)) {
      throw new Error(res.error);
    }
    const tracks = Array.isArray(res?.tracks) ? res.tracks : [];
    const providerErrEntries = res?.errors && typeof res.errors === 'object' ? Object.entries(res.errors).filter(([, msg]) => Boolean(msg)) : [];
    if (tracks.length === 0 && providerErrEntries.length > 0) {
      const firstErr = formatReadableFetchError(providerErrEntries[0][1]);
      throw new Error(firstErr);
    }
    searchListEl.setAttribute('aria-busy', 'false');
    if (tracks.length === 0) {
      searchListEl.dataset.state = 'empty';
      $('searchMeta').textContent = `未找到「${q}」的相关曲目`;
      const emptyActions = [{ label: '重新搜索', id: 'btnRetrySearch', action: 'retry-search', primary: true }];
      if ((state.searchPlatform || 'all') !== 'all') {
        emptyActions.push({ label: '切换全网', action: 'switch-all' });
      }
      emptyActions.push({ label: '清空搜索', action: 'clear-search' });
      searchListEl.innerHTML = buildEmptyOrErrorStateHtml({
        state: 'empty',
        message: `未找到与「${q}」匹配的歌曲，请尝试更换关键词或切换全网音源`,
        actions: emptyActions,
      });
      searchListEl.querySelector('[data-state-action="retry-search"]')?.addEventListener('click', () => runSearch(q));
      searchListEl.querySelector('[data-state-action="switch-all"]')?.addEventListener('click', () => {
        state.searchPlatform = 'all';
        document.querySelectorAll('#searchPlatformSwitch .pf-chip').forEach((b) => b.classList.toggle('active', b.dataset.platform === 'all'));
        runSearch(q);
      });
      searchListEl.querySelector('[data-state-action="clear-search"]')?.addEventListener('click', () => {
        if ($('searchInput')) { $('searchInput').value = ''; $('searchInput').focus(); }
        $('searchMeta').textContent = '在顶部输入关键词，即可聚合检索「开放无损曲库 + Audius 开源曲库 + 网易云 / QQ / 酷狗」。';
        searchListEl.dataset.state = 'idle';
        searchListEl.innerHTML = '';
      });
      return;
    }
    const kwC = res.counts?.kuwo || 0;
    const audC = res.counts?.audius || 0;
    const ncmC = res.counts?.netease || 0;
    const qqC = res.counts?.qq || 0;
    const kgC = res.counts?.kugou || 0;
    const parts = [];
    if (kwC) parts.push(`开放无损 ${kwC}`);
    if (audC) parts.push(`Audius ${audC}`);
    if (ncmC) parts.push(`网易云 ${ncmC}`);
    if (qqC) parts.push(`QQ ${qqC}`);
    if (kgC) parts.push(`酷狗 ${kgC}`);
    searchListEl.dataset.state = 'ready';
    $('searchMeta').textContent = `共找到 ${tracks.length} 首（${parts.join(' · ') || '全平台'}）· 免登录直接播完整版`;
    renderTrackRows(searchListEl, tracks, { replaceQueue: false });
  } catch (err) {
    if (reqSeq !== searchRequestSeq) return;
    const friendly = formatReadableFetchError(err);
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    $('searchMeta').textContent = isOffline ? '当前处于离线状态，无法检索在线曲库' : `检索异常: ${friendly}`;
    searchListEl.dataset.state = 'error';
    searchListEl.setAttribute('aria-busy', 'false');
    const hasCustomGateway = Boolean(getGatewayBase());
    const errActions = [{ label: '重新搜索', id: 'btnRetrySearch', action: 'retry-search', primary: true }];
    if (isOffline) errActions.push({ label: '播放示范曲', action: 'play-demo' });
    if (hasCustomGateway && isNativeCapacitorApp()) errActions.push({ label: '切回手机直连', id: 'btnResetDirectSearch', action: 'reset-direct' });
    searchListEl.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'error',
      message: isOffline ? '网络连接已断开，可重试搜索或播放内置示范曲' : friendly,
      actions: errActions,
    });
    searchListEl.querySelector('[data-state-action="retry-search"]')?.addEventListener('click', () => runSearch(q));
    searchListEl.querySelector('[data-state-action="play-demo"]')?.addEventListener('click', () => playTrack(DEMO_TRACKS[0], { autoPlay: true }));
    searchListEl.querySelector('[data-state-action="reset-direct"]')?.addEventListener('click', () => {
      try { localStorage.removeItem(GATEWAY_KEY); } catch {}
      showToast('已清除失效远程网关，切回手机免服务器直连');
      runSearch(q);
    });
  }
}

async function loadChart(platform, id, btnEl = null) {
  if (btnEl) {
    document.querySelectorAll('#chartPills .fx-pill').forEach((b) => b.classList.remove('active'));
    btnEl.classList.add('active');
  }
  const chartListEl = $('chartTracksList');
  chartListEl.dataset.state = 'loading';
  chartListEl.innerHTML = buildEmptyOrErrorStateHtml({ state: 'loading', message: '正在加载榜单...' });
  try {
    const res = await parseJsonResponseSafe(await fetch(`/api/charts/${platform}/${id}`));
    const tracks = res.tracks || [];
    chartListEl.dataset.state = tracks.length ? 'ready' : 'empty';
    renderTrackRows(chartListEl, tracks, { replaceQueue: true });
  } catch (err) {
    chartListEl.dataset.state = 'error';
    chartListEl.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `加载榜单失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试加载', action: 'retry-chart', primary: true }],
    });
    chartListEl.querySelector('[data-state-action="retry-chart"]')?.addEventListener('click', () => loadChart(platform, id, btnEl));
  }
}

function loadInitialChart() {
  state.chartsLoaded = true;
  const charts = [
    ...(state.serverState?.charts?.kuwo || []),
    ...(state.serverState?.charts?.audius || []),
    ...(state.serverState?.charts?.netease || []),
    ...(state.serverState?.charts?.qq || []),
    ...(state.serverState?.charts?.kugou || []),
  ];
  const container = $('chartPills');
  container.innerHTML = '';
  charts.forEach((ch, idx) => {
    const btn = document.createElement('button');
    btn.className = `fx-pill${idx === 0 ? ' active' : ''}`;
    btn.textContent = ch.name;
    btn.addEventListener('click', () => loadChart(ch.platform, ch.id, btn));
    container.appendChild(btn);
  });
  if (charts[0]) loadChart(charts[0].platform, charts[0].id);
}

// ============================================================
// ALBUMS (Tri-Platform Album Search, Selection & Full Playback)
// ============================================================
async function searchAlbums(keyword, platform = null) {
  const q = String(keyword || '').trim();
  const pf = platform || $('albumPlatformSelect')?.value || 'all';
  const grid = $('albumsGrid');
  if (!grid) return;
  state.albumsLoaded = true;
  if (!q) {
    grid.innerHTML = '<div class="pane-hint" style="grid-column:1/-1;">输入专辑名或歌手即可检索网易云 / QQ / 酷狗整张专辑</div>';
    return;
  }
  grid.innerHTML = `<div class="pane-hint" style="grid-column:1/-1;">正在检索「${escapeHtml(q)}」三平台专辑...</div>`;
  try {
    const res = await parseJsonResponseSafe(
      await fetch(`/api/albums/search?q=${encodeURIComponent(q)}&platform=${encodeURIComponent(pf)}&limit=8`)
    );
    const albums = res.albums || [];
    grid.innerHTML = '';
    if (!albums.length) {
      grid.innerHTML = '<div class="pane-hint" style="grid-column:1/-1;">未找到匹配专辑，试试换个关键词或平台</div>';
      return;
    }
    for (const alb of albums) {
      const card = document.createElement('div');
      card.className = `album-card${state.activeAlbumUid === alb.uid ? ' active' : ''}`;
      const pfName = platformLabel(alb.platform, true);
      const coverSrc = getCoverDisplaySrc(alb.cover);
      card.innerHTML = `
        <img src="${coverSrc}" width="46" height="46" loading="lazy" decoding="async" alt="" />
        <div class="album-card-meta">
          <div class="album-card-title" title="${escapeHtml(alb.name)}">${escapeHtml(alb.name)}</div>
          <div class="album-card-artist" title="${escapeHtml(alb.artist)}">${escapeHtml(alb.artist)}</div>
          <div class="album-card-foot">
            <span class="source-badge ${alb.platform}">${pfName}</span>
            <span>${alb.trackCount ? `${alb.trackCount}首` : ''}${alb.publishTime ? ` · ${alb.publishTime.slice(0, 4)}` : ''}</span>
          </div>
        </div>
      `;
      const albImg = card.querySelector('img');
      if (albImg) albImg.addEventListener('error', () => { albImg.src = DEMO_TRACKS[0].cover; }, { once: true });
      card.addEventListener('click', () => openAlbumDetail(alb.platform, alb.id, { fallbackMeta: alb }));
      grid.appendChild(card);
    }
  } catch (err) {
    grid.dataset.state = 'error';
    grid.innerHTML = `<div style="grid-column:1/-1;">${buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `专辑检索失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试检索', action: 'retry-album-search', primary: true }],
    })}</div>`;
    grid.querySelector('[data-state-action="retry-album-search"]')?.addEventListener('click', () => searchAlbums(q, pf));
  }
}

async function openAlbumDetail(platform, albumId, { autoPlay = false, fallbackMeta = null } = {}) {
  if (!platform || !albumId) return;
  openDrawer('albums');
  const uid = `${platform}:alb:${albumId}`;
  state.activeAlbumUid = uid;
  document.querySelectorAll('#albumsGrid .album-card').forEach((el) => el.classList.remove('active'));
  const banner = $('albumDetailBanner');
  const listEl = $('albumTracksList');
  if (banner) banner.hidden = true;
  listEl.innerHTML = '<div class="pane-hint" style="padding:14px;text-align:center;">正在载入整张专辑曲目...</div>';
  try {
    const res = await parseJsonResponseSafe(await fetch(`/api/album/${platform}/${encodeURIComponent(albumId)}`));
    const alb = res.album || fallbackMeta || { platform, id: albumId, name: '专辑详情', artist: '', cover: '' };
    const tracks = res.tracks || [];
    const pfName = platformLabel(platform, false);
    const coverSrc = getCoverDisplaySrc(alb.cover || tracks[0]?.cover || '');
    if (banner) {
      banner.hidden = false;
      banner.innerHTML = `
        <img src="${coverSrc}" width="58" height="58" loading="lazy" decoding="async" alt="" aria-hidden="true" />
        <div class="cb-body">
          <div class="cb-title">
            <span class="source-badge ${platform}">${pfName}</span>
            <span>${escapeHtml(alb.name || '未知专辑')}</span>
          </div>
          <div class="cb-sub" title="${escapeHtml(`${alb.artist || ''}${alb.publishTime ? ' · ' + alb.publishTime : ''} · ${tracks.length} 首`)}">${escapeHtml(alb.artist || '')}${alb.publishTime ? ' · ' + escapeHtml(alb.publishTime) : ''} · ${tracks.length} 首</div>
          <div class="cb-actions">
            <button type="button" class="mini-btn accent" id="btnPlayWholeAlbum">▶ 播放整张专辑</button>
            <button type="button" class="mini-btn" id="btnSaveAlbumToCustom">＋ 存为我的歌单</button>
          </div>
        </div>
      `;
      $('btnPlayWholeAlbum')?.addEventListener('click', () => playTrackCollection(tracks, 0, alb.name));
      $('btnSaveAlbumToCustom')?.addEventListener('click', () =>
        openPlaylistPicker(tracks, `收藏专辑「${alb.name}」(${tracks.length} 首)`, alb.name)
      );
    }
    renderTrackRows(listEl, tracks, { replaceQueue: true });
    if (autoPlay && tracks.length) {
      playTrackCollection(tracks, 0, alb.name);
    } else {
      showToast(`已载入专辑「${alb.name}」（${tracks.length} 首）`);
    }
  } catch (err) {
    listEl.dataset.state = 'error';
    listEl.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `载入专辑失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试载入', action: 'retry-album-detail', primary: true }],
    });
    listEl.querySelector('[data-state-action="retry-album-detail"]')?.addEventListener('click', () => openAlbumDetail(platform, albumId, { autoPlay, fallbackMeta }));
  }
}

// ============================================================
// TRI-PLATFORM PLAYLISTS (Featured / Search / Import / Linked)
// ============================================================
function detectPlatformAndId(raw, explicitPlatform = 'auto') {
  const s = String(raw || '').trim();
  if (!s) return { kind: 'empty' };
  const lower = s.toLowerCase();
  let detected = explicitPlatform === 'auto' ? '' : explicitPlatform;
  if (lower.includes('163.com') || lower.includes('163cn')) detected = 'netease';
  else if (lower.includes('qq.com')) detected = 'qq';
  else if (lower.includes('kugou.com')) detected = 'kugou';
  else if (lower.includes('kuwo.cn')) detected = 'kuwo';
  else if (lower.includes('audius.co')) detected = 'audius';

  const importPf = (p) => (p === 'free' ? 'kuwo' : p);
  const urlMatch = s.match(/(?:id=|playlist\/|details\/|special\/single\/|specialid=|playlist_detail\/)(\d+)/i);
  if (urlMatch) {
    return { kind: 'import', platform: importPf(detected || 'netease'), id: urlMatch[1] };
  }
  if (/^\d{5,}$/.test(s)) {
    return { kind: 'import', platform: importPf(detected || (state.plPlatform !== 'all' ? state.plPlatform : 'netease')), id: s };
  }
  return { kind: 'search', query: s, platform: detected || state.plPlatform || 'all' };
}

async function loadPlaylistsView({ query = '' } = {}) {
  state.playlistsLoaded = true;
  if (state.plMode === 'linked') {
    return loadUserPlaylists();
  }
  return loadDiscoverPlaylists(query);
}

function renderPlaylistCardsGrid(playlists, emptyMsg) {
  const grid = $('userPlaylistsGrid');
  grid.innerHTML = '';
  if (!playlists.length) {
    grid.innerHTML = `<div class="pane-hint" style="grid-column:1/-1;">${emptyMsg}</div>`;
    return;
  }
  for (const pl of playlists) {
    const card = document.createElement('div');
    card.className = `pl-card${state.activePlaylistUid === pl.uid ? ' active' : ''}`;
    const coverSrc = getCoverDisplaySrc(pl.cover);
    const pfName = platformLabel(pl.platform, true);
    card.innerHTML = `
      <img src="${coverSrc}" width="40" height="40" loading="lazy" decoding="async" alt="" />
      <div class="pl-card-meta">
        <div class="pl-card-name" title="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</div>
        <div class="pl-card-sub">
          <span class="source-badge ${pl.platform}">${pfName}</span>
          <span>${pl.trackCount ? `${pl.trackCount}首` : pl.creator || '歌单'}</span>
        </div>
      </div>
    `;
    const plImg = card.querySelector('img');
    if (plImg) plImg.addEventListener('error', () => { plImg.src = DEMO_TRACKS[0].cover; }, { once: true });
    card.addEventListener('click', () => loadPlaylistTracks(pl.platform, pl.id, pl.name, pl));
    grid.appendChild(card);
  }
}

async function loadDiscoverPlaylists(query = '') {
  const grid = $('userPlaylistsGrid');
  const pf = state.plPlatform || 'all';
  grid.innerHTML = `<div class="pane-hint" style="grid-column:1/-1;">${
    query ? `正在检索全平台歌单「${escapeHtml(query)}」...` : '正在加载开放曲库 / Audius / 网易云 / QQ / 酷狗精选歌单...'
  }</div>`;
  try {
    const params = new URLSearchParams({ platform: pf, limit: pf === 'all' ? '6' : '12' });
    if (query) params.set('q', query);
    const res = await parseJsonResponseSafe(await fetch(`/api/playlists/discover?${params}`));
    renderPlaylistCardsGrid(
      res.playlists || [],
      query ? '未找到相关歌单，试试换个关键词或直接粘贴歌单链接/ID' : '暂未拉取到精选歌单，请尝试搜索或粘贴歌单链接/ID'
    );
  } catch (err) {
    grid.dataset.state = 'error';
    grid.innerHTML = `<div style="grid-column:1/-1;">${buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `加载歌单失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试加载', action: 'retry-discover-pl', primary: true }],
    })}</div>`;
    grid.querySelector('[data-state-action="retry-discover-pl"]')?.addEventListener('click', () => loadDiscoverPlaylists(query));
  }
}

async function loadUserPlaylists() {
  const grid = $('userPlaylistsGrid');
  grid.innerHTML = '<div class="pane-hint" style="grid-column:1/-1;">正在同步已关联的三平台个人歌单...</div>';
  try {
    const res = await parseJsonResponseSafe(await fetch('/api/playlists'));
    let all = [...(res.netease || []), ...(res.qq || []), ...(res.kugou || [])];
    if (state.plPlatform !== 'all') {
      all = all.filter((p) => p.platform === state.plPlatform);
    }
    renderPlaylistCardsGrid(
      all,
      '尚未关联账号或歌单为空。点击顶部「三平台账号」登录，或切换到「精选 / 搜歌单」直接畅听三平台公开歌单。'
    );
  } catch (err) {
    grid.dataset.state = 'error';
    grid.innerHTML = `<div style="grid-column:1/-1;">${buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `同步歌单失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试同步', action: 'retry-user-pl', primary: true }],
    })}</div>`;
    grid.querySelector('[data-state-action="retry-user-pl"]')?.addEventListener('click', () => loadUserPlaylists());
  }
}

async function loadPlaylistTracks(platform, id, name = '', fallbackMeta = null) {
  state.activePlaylistUid = `${platform}:pl:${id}`;
  document.querySelectorAll('#userPlaylistsGrid .pl-card').forEach((el) => el.classList.remove('active'));
  const banner = $('playlistDetailBanner');
  if (banner) banner.hidden = true;
  $('playlistTracksList').innerHTML = `<div class="pane-hint" style="padding:14px;text-align:center;">正在载入歌单 ${escapeHtml(name || id)}...</div>`;
  try {
    const res = await parseJsonResponseSafe(await fetch(`/api/playlist/${platform}/${encodeURIComponent(id)}`));
    const tracks = res.tracks || [];
    const pl = res.playlist || fallbackMeta || { platform, id, name: name || `歌单 #${id}`, cover: '' };
    const pfName = platformLabel(platform, false);
    const coverSrc = getCoverDisplaySrc(pl.cover || tracks[0]?.cover || '');
    if (banner) {
      banner.hidden = false;
      banner.innerHTML = `
        <img src="${coverSrc}" width="58" height="58" loading="lazy" decoding="async" alt="" />
        <div class="cb-body">
          <div class="cb-title">
            <span class="source-badge ${platform}">${pfName}</span>
            <span>${escapeHtml(pl.name || name || id)}</span>
          </div>
          <div class="cb-sub" title="${escapeHtml(`${pl.creator ? pl.creator + ' · ' : ''}共 ${tracks.length} 首曲目`)}">${pl.creator ? escapeHtml(pl.creator) + ' · ' : ''}共 ${tracks.length} 首曲目</div>
          <div class="cb-actions">
            <button type="button" class="mini-btn accent" id="btnPlayWholePl">▶ 播放全部</button>
            <button type="button" class="mini-btn" id="btnSavePlToCustom">＋ 存为我的歌单</button>
          </div>
        </div>
      `;
      $('btnPlayWholePl')?.addEventListener('click', () => playTrackCollection(tracks, 0, pl.name));
      $('btnSavePlToCustom')?.addEventListener('click', () =>
        openPlaylistPicker(tracks, `收藏歌单「${pl.name}」(${tracks.length} 首)`, pl.name)
      );
    }
    renderTrackRows($('playlistTracksList'), tracks, { replaceQueue: true });
    showToast(`已载入「${pl.name || id}」（${tracks.length} 首）`);
  } catch (err) {
    const plList = $('playlistTracksList');
    plList.dataset.state = 'error';
    plList.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'error',
      message: `载入歌单失败: ${formatReadableFetchError(err)}`,
      actions: [{ label: '重试载入', action: 'retry-pl-tracks', primary: true }],
    });
    plList.querySelector('[data-state-action="retry-pl-tracks"]')?.addEventListener('click', () => loadPlaylistTracks(platform, id, name, fallbackMeta));
  }
}

// ============================================================
// CUSTOM PLAYLISTS (Create / Rename / Delete / Add & Remove)
// ============================================================
function syncCustomPlaylists(list) {
  state.customPlaylists = Array.isArray(list) ? list : [];
  if (state.activeCustomId && !state.customPlaylists.some((p) => p.id === state.activeCustomId)) {
    state.activeCustomId = state.customPlaylists[0]?.id || null;
  } else if (!state.activeCustomId && state.customPlaylists.length) {
    state.activeCustomId = state.customPlaylists[0].id;
  }
  renderCustomPlaylistsView();
}

function renderCustomPlaylistsView() {
  const grid = $('customPlaylistsGrid');
  const banner = $('customDetailBanner');
  const listEl = $('customTracksList');
  if (!grid || !listEl) return;

  grid.innerHTML = '';
  if (!state.customPlaylists.length) {
    if (banner) banner.hidden = true;
    grid.dataset.state = 'empty';
    grid.innerHTML = `<div style="grid-column:1/-1;">${buildEmptyOrErrorStateHtml({
      state: 'empty',
      message: '还没有自定义播放列表，可立即新建歌单或去搜索收藏喜爱曲目',
      actions: [
        { label: '新建播放列表', action: 'focus-new-pl', primary: true },
        { label: '去搜索音乐', action: 'go-search' },
      ],
    })}</div>`;
    grid.querySelector('[data-state-action="focus-new-pl"]')?.addEventListener('click', () => $('newCustomPlName')?.focus());
    grid.querySelector('[data-state-action="go-search"]')?.addEventListener('click', () => {
      openDrawer('search');
      $('searchInput')?.focus();
    });
    listEl.innerHTML = '';
    return;
  }
  grid.dataset.state = 'ready';

  for (const pl of state.customPlaylists) {
    const card = document.createElement('div');
    card.className = `pl-card${pl.id === state.activeCustomId ? ' active' : ''}`;
    const coverHtml = renderMosaicCoverHtml({
      tracks: pl.tracks || [],
      explicitCover: pl.cover || '',
      resolveSrc: (u) => getCoverDisplaySrc(u),
      fallbackSrc: DEMO_TRACKS[0].cover,
      className: 'mosaic-cover-box mosaic-sm',
    });
    card.innerHTML = `
      ${coverHtml}
      <div class="pl-card-meta">
        <div class="pl-card-name" title="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</div>
        <div class="pl-card-sub">自定义 · ${(pl.tracks || []).length} 首</div>
      </div>
    `;
    card.querySelectorAll('img').forEach((img) => {
      img.addEventListener('error', () => { img.src = DEMO_TRACKS[0].cover; }, { once: true });
    });
    card.addEventListener('click', () => {
      state.activeCustomId = pl.id;
      renderCustomPlaylistsView();
    });
    grid.appendChild(card);
  }

  const active = state.customPlaylists.find((p) => p.id === state.activeCustomId) || state.customPlaylists[0];
  if (!active) return;
  state.activeCustomId = active.id;
  const tracks = active.tracks || [];
  const bannerCoverHtml = renderMosaicCoverHtml({
    tracks,
    explicitCover: active.cover || '',
    resolveSrc: (u) => getCoverDisplaySrc(u),
    fallbackSrc: DEMO_TRACKS[0].cover,
    className: 'mosaic-cover-box mosaic-lg',
  });

  if (banner) {
    banner.hidden = false;
    banner.innerHTML = `
      ${bannerCoverHtml}
      <div class="cb-body">
        <div class="cb-title" id="customTitleDisplay">
          <span class="source-badge demo">自建</span>
          <span>${escapeHtml(active.name)}</span>
        </div>
        <div class="cb-sub">共 ${tracks.length} 首曲目 · 跨网易云 / QQ / 酷狗自由混编</div>
        <div class="cb-actions" id="customBannerActions">
          <button type="button" class="mini-btn accent" id="btnPlayCustomAll">▶ 播放全部</button>
          <button type="button" class="mini-btn" id="btnAddPlayingToCustom">＋ 加入正在播放</button>
          <button type="button" class="mini-btn" id="btnExportCustomM3u" title="导出标准 M3U8 播放列表文件">导出 M3U</button>
          <button type="button" class="mini-btn" id="btnExportCustomJson" title="导出通用 JSON 歌单文件（不含凭据）">导出 JSON</button>
          <button type="button" class="mini-btn" id="btnRenameCustom">✎ 重命名</button>
          <button type="button" class="mini-btn danger" id="btnDeleteCustom">删除</button>
        </div>
      </div>
    `;
    $('btnPlayCustomAll')?.addEventListener('click', () => playTrackCollection(tracks, 0, active.name));
    $('btnExportCustomM3u')?.addEventListener('click', () => {
      const m3u = exportPlaylistToM3u(active);
      downloadTextFile(`${active.name || 'playlist'}.m3u8`, m3u, 'audio/x-mpegurl;charset=utf-8');
      showToast(`已导出标准 M3U8 歌单：${active.name}`);
    });
    $('btnExportCustomJson')?.addEventListener('click', () => {
      const json = JSON.stringify(exportPlaylistToJson(active), null, 2);
      downloadTextFile(`${active.name || 'playlist'}.json`, json, 'application/json;charset=utf-8');
      showToast(`已导出通用 JSON 歌单：${active.name}`);
    });
    $('btnAddPlayingToCustom')?.addEventListener('click', async () => {
      const cur = state.queue[state.currentIndex];
      if (!cur) return showToast('当前没有正在播放的曲目');
      await addTracksToCustomPlaylist(active.id, [cur]);
    });
    $('btnRenameCustom')?.addEventListener('click', () => {
      const actions = $('customBannerActions');
      if (!actions) return;
      actions.innerHTML = `
        <input id="inlineRenameInput" class="ap-inline-rename-input" type="text" maxlength="60" value="${escapeHtml(active.name)}" autocomplete="off" autocapitalize="off" spellcheck="false" inputmode="text" enterkeyhint="done" />
        <button type="button" class="mini-btn accent" id="btnConfirmRename">保存</button>
        <button type="button" class="mini-btn" id="btnCancelRename">取消</button>
      `;
      const inp = $('inlineRenameInput');
      inp?.focus();
      inp?.select();
      const doSave = async () => {
        const nextName = inp?.value.trim();
        if (!nextName) return showToast('歌单名称不能为空');
        const res = await fetch(`/api/custom-playlists/${encodeURIComponent(active.id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: nextName }),
        }).then((r) => r.json());
        if (res.error) return showToast(res.error);
        syncCustomPlaylists(res.playlists);
        showToast(`已重命名为「${nextName}」`);
      };
      $('btnConfirmRename')?.addEventListener('click', doSave);
      $('btnCancelRename')?.addEventListener('click', () => renderCustomPlaylistsView());
      inp?.addEventListener('keydown', (ev) => {
        if (isImeComposingEvent(ev)) return;
        if (ev.key === 'Enter') doSave();
        else if (ev.key === 'Escape') renderCustomPlaylistsView();
      });
    });
    $('btnDeleteCustom')?.addEventListener('click', async () => {
      const res = await fetch(`/api/custom-playlists/${encodeURIComponent(active.id)}`, {
        method: 'DELETE',
      }).then((r) => r.json());
      if (res.error) return showToast(res.error);
      showToast(`已删除播放列表「${active.name}」`);
      syncCustomPlaylists(res.playlists);
    });
  }

  renderTrackRows(listEl, tracks, { replaceQueue: true, customPlaylistId: active.id });
}

async function createCustomPlaylist(name, tracks = []) {
  const cleanName = String(name || '').trim();
  if (!cleanName) {
    showToast('请输入自定义播放列表名称');
    return null;
  }
  const res = await fetch('/api/custom-playlists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cleanName, tracks }),
  }).then((r) => r.json());
  if (res.error) {
    showToast(`创建失败: ${res.error}`);
    return null;
  }
  state.activeCustomId = res.playlist?.id || null;
  syncCustomPlaylists(res.playlists);
  showToast(
    tracks.length
      ? `已创建「${cleanName}」并收录 ${res.playlist?.tracks?.length || tracks.length} 首曲目`
      : `已创建自定义播放列表「${cleanName}」`
  );
  return res.playlist;
}

async function addTracksToCustomPlaylist(plId, tracks) {
  const res = await fetch(`/api/custom-playlists/${encodeURIComponent(plId)}/tracks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tracks }),
  }).then((r) => r.json());
  if (res.error) {
    showToast(`添加失败: ${res.error}`);
    return;
  }
  syncCustomPlaylists(res.playlists);
  const plName = res.playlist?.name || '自定义歌单';
  showToast(res.addedCount > 0 ? `已加入「${plName}」(+${res.addedCount} 首)` : `曲目已在「${plName}」中`);
}

async function removeTrackFromCustomPlaylist(plId, trackUid) {
  const res = await fetch(
    `/api/custom-playlists/${encodeURIComponent(plId)}/tracks/${encodeURIComponent(trackUid)}`,
    { method: 'DELETE' }
  ).then((r) => r.json());
  if (res.error) return showToast(res.error);
  syncCustomPlaylists(res.playlists);
  showToast('已从该播放列表移出');
}

async function moveCustomTrack(plId, fromIdx, toIdx) {
  const pl = state.customPlaylists.find((p) => p.id === plId);
  if (!pl || !pl.tracks) return;
  if (toIdx < 0 || toIdx >= pl.tracks.length) return;
  const copy = [...pl.tracks];
  const [moved] = copy.splice(fromIdx, 1);
  copy.splice(toIdx, 0, moved);
  const res = await fetch(`/api/custom-playlists/${encodeURIComponent(plId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tracks: copy }),
  }).then((r) => r.json());
  if (res.error) return showToast(res.error);
  syncCustomPlaylists(res.playlists);
}

// Picker Modal to add 1 or many tracks to any Custom Playlist
function openPlaylistPicker(tracks, subtitle = '', suggestedName = '') {
  const validTracks = (tracks || []).filter((t) => t && t.title);
  if (!validTracks.length) return showToast('没有可收藏的曲目');
  state.pickerTracks = validTracks;
  $('pickerSubtitle').textContent = subtitle || `将 ${validTracks.length} 首曲目添加到自定义播放列表`;
  $('pickerNewNameInput').value = suggestedName || '';

  const listEl = $('pickerPlaylistsList');
  listEl.innerHTML = '';
  if (!state.customPlaylists.length) {
    listEl.innerHTML = '<div class="pane-hint" style="padding:10px 4px;">暂无已有播放列表，直接在上方输入名称点击「新建并加入」即可！</div>';
  } else {
    for (const pl of state.customPlaylists) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'picker-item';
      const coverSrc = getCoverDisplaySrc(pl.cover || pl.tracks?.[0]?.cover || '');
      btn.innerHTML = `
        <img src="${coverSrc}" width="38" height="38" loading="lazy" decoding="async" alt="" />
        <div class="picker-item-meta">
          <div class="picker-item-name" title="${escapeHtml(pl.name)}">${escapeHtml(pl.name)}</div>
          <div class="picker-item-sub">${(pl.tracks || []).length} 首曲目</div>
        </div>
        <span class="mini-btn accent">加入</span>
      `;
      btn.addEventListener('click', async () => {
        await addTracksToCustomPlaylist(pl.id, state.pickerTracks);
        closePlaylistPicker();
      });
      listEl.appendChild(btn);
    }
  }
  const pickerModal = $('playlistPickerModal');
  if (!pickerModal.classList.contains('open')) saveModalFocus('playlistPickerModal');
  pickerModal.classList.add('open');
  pickerModal.setAttribute('aria-hidden', 'false');
  focusInsideModal(pickerModal, $('btnClosePicker'));
}

function closePlaylistPicker(restoreFocus = true) {
  const pickerModal = $('playlistPickerModal');
  if (!pickerModal?.classList.contains('open')) return;
  pickerModal.classList.remove('open');
  pickerModal.setAttribute('aria-hidden', 'true');
  state.pickerTracks = [];
  if (restoreFocus) restoreModalFocus('playlistPickerModal');
}

function savePreferencesPatch(patch) {
  fetch('/api/preferences', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch || {}),
  }).catch(() => {});
}

function syncEqUI(presetId = 'flat', gains = [0, 0, 0, 0, 0]) {
  document.querySelectorAll('#eqPresetPills [data-eq]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.eq === presetId);
  });
  document.querySelectorAll('#eqBandsGrid .eq-band-slider').forEach((slider) => {
    const idx = Number(slider.dataset.band);
    const val = Number(gains[idx] ?? 0);
    slider.value = String(val);
    slider.setAttribute('aria-valuetext', `${val > 0 ? '+' : ''}${val} dB`);
    const label = document.querySelector(`[data-band-val="${idx}"]`);
    if (label) label.textContent = val > 0 ? `+${val}` : String(val);
  });
}

function applyGlassBlurCap(resolvedTier = state.resolvedPerfTier) {
  const cfg = PERF_TIER_PROFILES[resolvedTier] || PERF_TIER_PROFILES.balanced;
  const rawBlur = Number(state.glassBlurRawPx);
  const baseBlur = Number.isFinite(rawBlur) && rawBlur > 0 ? rawBlur : 18;
  const cap = Number.isFinite(cfg.glassBlurCapPx) ? cfg.glassBlurCapPx : baseBlur;
  const effectiveBlur = cap > 0 ? Math.min(baseBlur, cap) : 0;
  document.documentElement.style.setProperty('--glass-blur', `${effectiveBlur}px`);
  state.effectiveGlassBlurPx = effectiveBlur;
}

function applyResolvedPerformanceProfile(resolved, cleanTier = state.performanceTier, { autoReason = '' } = {}) {
  const cfg = PERF_TIER_PROFILES[resolved] || PERF_TIER_PROFILES.balanced;
  particles.setPerformanceProfile({
    maxDpr: cfg.maxDpr,
    mobileFastNebula: cfg.mobileFastNebula,
    particleCap: cfg.particleCap,
  });
  const wantTrails = Boolean(
    cfg.fluidTrails &&
      ($('chkFluidTrails')?.checked !== false) &&
      !IS_ANDROID_OR_HARMONY &&
      !particles.isSoftwareRenderer
  );
  particles.setFluidTrailsEnabled(wantTrails);
  vfx.maxDpr = cfg.maxDpr;
  vfx.mobileLight = resolved !== 'ultra';
  vfx.resize();
  lyrics.disableBlurFilter = cfg.id === 'eco' || cfg.id === 'battery_guard';
  state.resolvedPerfTier = cfg.id;
  state.targetFps = cfg.targetFps || 60;
  if (typeof document !== 'undefined' && document.body?.dataset) {
    document.body.dataset.perfTier = cfg.id;
  }
  applyGlassBlurCap(cfg.id);

  document.querySelectorAll('#perfTierPills [data-perf-tier]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.perfTier === cleanTier);
  });
  if ($('perfTierLabel')) {
    $('perfTierLabel').textContent =
      cleanTier === 'auto'
        ? `自动 (${cfg.label}${autoReason ? `·${autoReason}` : ''})`
        : cfg.label;
  }
  return cfg;
}

function applyPerformanceTier(tier = 'auto', { persist = false, announce = false } = {}) {
  const cleanTier = ['auto', 'ultra', 'balanced', 'eco'].includes(tier) ? tier : 'auto';
  state.performanceTier = cleanTier;

  const prefersReduced =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let resolved = cleanTier;
  if (cleanTier === 'auto') {
    resolved = resolveInitialAutoTier({
      prefersReducedMotion: prefersReduced,
      isLowGpuRecovery: IS_LOW_GPU_RECOVERY,
      isSoftwareRenderer: Boolean(particles.isSoftwareRenderer),
      isMobileOrHarmony: IS_ANDROID_OR_HARMONY,
      viewportWidth: typeof window !== 'undefined' ? window.innerWidth : 1440,
      hardwareConcurrency: typeof navigator !== 'undefined' ? Number(navigator.hardwareConcurrency || 8) : 8,
      deviceMemoryGb: typeof navigator !== 'undefined' ? Number(navigator.deviceMemory || 8) : 8,
    });
    perfGovernor.reset({ initialTier: resolved, ceilingTier: resolved, enabled: true });
  } else {
    perfGovernor.reset({ initialTier: resolved, ceilingTier: resolved, enabled: false });
  }

  const cfg = applyResolvedPerformanceProfile(resolved, cleanTier);
  if (persist) {
    savePreferencesPatch({ performanceTier: cleanTier });
  }
  if (announce) {
    showToast(`性能档位已切换为「${cleanTier === 'auto' ? `自动 · ${cfg.label}` : cfg.label}」`);
  }
}

function trackKey(track) {
  if (!track) return '';
  return `${track.platform || 'local'}:${track.id || track.title || ''}`;
}

function sanitizeTrackForPersist(track) {
  if (!track) return null;
  return {
    uid: track.uid || trackKey(track),
    id: track.id || track.title || '',
    platform: track.platform || 'local',
    title: track.title || '未知曲目',
    artist: track.artist || '未知歌手',
    album: track.album || '',
    albumId: track.albumId || '',
    cover: track.cover || '',
    duration: Number(track.duration || 0),
    mid: track.mid || '',
    mediaMid: track.mediaMid || '',
    emixsongid: track.emixsongid || '',
    hash: track.hash || '',
    hash320: track.hash320 || '',
    sqHash: track.sqHash || '',
    hiresHash: track.hiresHash || '',
    freeSource: Boolean(track.freeSource),
  };
}

function isTrackFavorited(track) {
  const key = trackKey(track);
  if (!key) return false;
  return (state.favorites || []).some((t) => trackKey(t) === key);
}

function updateFavoriteButtonUI(track = null) {
  const btn = $('btnFavoriteTrack');
  if (!btn) return;
  const cur = track || state.queue[state.currentIndex];
  const liked = Boolean(cur && isTrackFavorited(cur));
  btn.classList.toggle('is-liked', liked);
  btn.textContent = liked ? '♥' : '♡';
  btn.title = liked ? '取消喜欢' : '收藏到「我喜欢的音乐」';
}

async function toggleCurrentFavorite() {
  const cur = state.queue[state.currentIndex];
  if (!cur) return;
  const clean = sanitizeTrackForPersist(cur);
  try {
    const res = await fetch('/api/favorites/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ track: clean }),
    }).then((r) => r.json());
    if (Array.isArray(res.favorites)) {
      state.favorites = res.favorites;
    }
    updateFavoriteButtonUI(cur);
    renderFavoritesList();
    triggerNativeHaptic('light');
    showToast(res.liked ? `已加入「我喜欢的音乐」：${cur.title}` : `已移出「我喜欢的音乐」：${cur.title}`);
  } catch (err) {
    showToast(`收藏操作失败: ${err.message}`);
  }
}

function recordPlayHistory(track) {
  const clean = sanitizeTrackForPersist(track);
  if (!clean || clean.platform === 'demo') return;
  const key = trackKey(clean);
  const next = (state.history || []).filter((t) => trackKey(t) !== key);
  next.unshift({ ...clean, playedAt: Date.now() });
  state.history = next.slice(0, 200);
  renderHistoryList();
  fetch('/api/history/add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ track: clean }),
  })
    .then((r) => r.json())
    .then((res) => {
      if (Array.isArray(res?.history)) {
        state.history = res.history;
        renderHistoryList();
      }
    })
    .catch(() => {});
}

function renderFavoritesList() {
  if ($('favCountBadge')) $('favCountBadge').textContent = String((state.favorites || []).length);
  const container = $('favoritesTracksList');
  if (!container) return;
  renderTrackRows(container, state.favorites || [], {
    replaceQueue: true,
    emptyMessage: '还没有收藏任何歌曲，播放时点击红心或去搜索发现心仪曲目',
    emptyActions: [
      { label: '去搜索音乐', action: 'go-search', primary: true },
      { label: '播放示范曲', action: 'play-demo' },
    ],
  });
}

function renderHistoryList() {
  if ($('histCountBadge')) $('histCountBadge').textContent = String((state.history || []).length);
  const container = $('historyTracksList');
  if (!container) return;
  renderTrackRows(container, state.history || [], {
    replaceQueue: true,
    emptyMessage: '暂无最近播放记录，立即播放示范曲或搜索歌曲开始聆听',
    emptyActions: [
      { label: '播放示范曲', action: 'play-demo', primary: true },
      { label: '去搜索音乐', action: 'go-search' },
    ],
  });
}

function switchMyLibraryView(view = 'playlists') {
  state.myView = ['playlists', 'fm', 'favorites', 'history', 'local', 'cache'].includes(view) ? view : 'playlists';
  document.querySelectorAll('#myLibrarySwitch [data-my-view]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.myView === state.myView);
  });
  if ($('myPlaylistsView')) $('myPlaylistsView').hidden = state.myView !== 'playlists';
  if ($('myFmView')) $('myFmView').hidden = state.myView !== 'fm';
  if ($('myFavoritesView')) $('myFavoritesView').hidden = state.myView !== 'favorites';
  if ($('myHistoryView')) $('myHistoryView').hidden = state.myView !== 'history';
  if ($('myLocalView')) $('myLocalView').hidden = state.myView !== 'local';
  if ($('myCacheView')) $('myCacheView').hidden = state.myView !== 'cache';
  if (state.myView === 'fm' && !state.fmLoaded) loadDailyRecommendations({ refresh: false });
  if (state.myView === 'favorites') renderFavoritesList();
  if (state.myView === 'history') renderHistoryList();
  if (state.myView === 'local') {
    if (!state.localLibrary.loaded) loadLocalLibrary();
    else renderLocalLibraryView();
  }
  if (state.myView === 'cache') {
    loadOfflineCacheStatus();
  }
}

function downloadTextFile(filename, content, mime = 'text/plain;charset=utf-8') {
  const safeName = String(filename || 'export.txt').replace(/[\\/:*?"<>|]+/g, '_');
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function importStandardPlaylistFile(file) {
  try {
    const text = await file.text();
    const baseName = String(file.name || '导入歌单').replace(/\.[^.]+$/, '');
    const lower = String(file.name || '').toLowerCase();
    const parsed = lower.endsWith('.json')
      ? parsePortablePlaylistJson(text, baseName)
      : parseM3uPlaylist(text, baseName);
    if (!parsed.tracks || !parsed.tracks.length) {
      return showToast('未在文件中解析到有效曲目');
    }
    const created = await createCustomPlaylist(parsed.name || baseName, parsed.tracks);
    if (created) {
      showToast(`已成功导入「${created.name}」（共 ${created.tracks?.length || parsed.tracks.length} 首）`);
    }
  } catch (err) {
    showToast(`导入歌单失败: ${err.message || '请确认为标准 M3U / M3U8 或 JSON 歌单文件'}`);
  }
}

async function loadDailyRecommendations({ refresh = false } = {}) {
  if (refresh) state.fmSalt += 1;
  const metaEl = $('fmMetaText');
  const listEl = $('fmTracksList');
  if (metaEl) metaEl.textContent = '正在基于本机听歌偏好生成每日推荐...';
  if (listEl) listEl.innerHTML = '<div class="pane-hint" style="padding:18px;text-align:center;">正在本机计算私人 FM 歌单...</div>';
  try {
    const qs = state.fmSalt > 0 ? `?salt=${state.fmSalt}` : '';
    const res = await fetch(`/api/recommend/daily${qs}`).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    state.fmTracks = Array.isArray(res.tracks) ? res.tracks : [];
    state.fmLoaded = true;
    if (metaEl) {
      metaEl.textContent = res.basedOnLocalHistory && res.topArtists?.length
        ? `基于本机常听（${res.topArtists.slice(0, 3).join(' / ')}）生成 · 零账号隐私推荐`
        : '今日无损精选（多听几首后将自动基于本机历史定制私人 FM）';
    }
    if (listEl) renderTrackRows(listEl, state.fmTracks, { replaceQueue: true });
  } catch (err) {
    if (metaEl) metaEl.textContent = `加载每日推荐失败: ${err.message}`;
  }
}

// ==================== VISUAL STUDIO (9:16 LYRIC VIDEO + SHARE CARD PNG) & WALLPAPER MODE ====================
const visualStudio = createVisualStudio({
  glCanvas,
  vfxCanvas,
  getTrack: () => state.queue[state.currentIndex],
  getCoverElement: () => $('stageCoverImg'),
  getPaletteHex: () => {
    if (state.colorTheme === 'mood' && moodTracker.currentMood?.hex) {
      return moodTracker.currentMood.hex;
    }
    if (state.colorTheme !== 'auto') {
      const theme = COLOR_THEMES.find((t) => t.id === state.colorTheme);
      if (theme?.hex) return theme.hex;
    }
    return state.coverPalette?.hex || ['#52dbff', '#9473ff', '#f28fe0'];
  },
  getLyricSnapshot: (t) => lyrics.getActiveSnapshot(t),
  getCurrentTime: () => audio.getCurrentTime(),
  getRecordableAudioStream: () => audio.getRecordableAudioStream(),
  ensurePlaying: () => {
    if (!audio.isPlaying()) togglePlay();
  },
  showToast,
});

const crashDiagnostics = createCrashDiagnostics({
  getVersion: () => '1.8.0',
  getPlatform: () => (window.aetherDesktop?.isDesktop ? `desktop-${window.aetherDesktop.platform}` : navigator.platform || 'web'),
  onReportRecorded: (_entry, all) => {
    if ($('crashReportCount')) $('crashReportCount').textContent = `已开启（本地 ${all.length} 条）`;
  },
});
crashDiagnostics.installGlobalListeners();

function applyCrashReportUI(enabled) {
  const on = Boolean(enabled);
  crashDiagnostics.setEnabled(on);
  if ($('chkCrashReport')) $('chkCrashReport').checked = on;
  if ($('crashReportBar')) $('crashReportBar').hidden = !on;
  if ($('crashReportCount')) $('crashReportCount').textContent = `已开启（本地 ${crashDiagnostics.getReports().length} 条）`;
}

function switchStudioTab(tab = 'video') {
  const clean = tab === 'card' ? 'card' : 'video';
  document.querySelectorAll('#studioTabSwitch [data-studio-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.studioTab === clean);
  });
  if ($('studioPaneVideo')) $('studioPaneVideo').hidden = clean !== 'video';
  if ($('studioPaneCard')) $('studioPaneCard').hidden = clean !== 'card';
  if (clean === 'card') {
    refreshShareCardPreview();
  } else if (!visualStudio.isRecording()) {
    visualStudio.drawVideoFrame({});
    const prev = $('videoPreviewCanvas');
    if (prev) {
      const ctx = prev.getContext('2d');
      ctx?.drawImage(visualStudio.compositor, 0, 0, prev.width, prev.height);
    }
  }
}

function populateDefaultShareQuote() {
  const snap = lyrics.getActiveSnapshot(audio.getCurrentTime());
  const picked = selectShareQuoteLines(snap.allLines, Math.max(0, snap.activeIndex), 4);
  const track = state.queue[state.currentIndex];
  const fallback = track ? `${track.title} — ${track.artist}\n星海入耳，液态成镜。` : '每一记鼓点，都化作漫天通透星芒。';
  if ($('shareQuoteInput')) {
    $('shareQuoteInput').value = picked.length ? picked.join('\n') : fallback;
  }
}

function refreshShareCardPreview() {
  const canvas = $('shareCardCanvas');
  if (!canvas) return;
  const quoteText = $('shareQuoteInput')?.value || '';
  const showWatermark = $('chkCardWatermark')?.checked !== false;
  const themeId = $('shareCardThemeSelect')?.value || 'liquid';
  const moodTag = showWatermark && moodTracker?.currentMood
    ? `${moodTracker.bpm} BPM · ${moodTracker.currentMood.label} · ${moodTracker.currentMood.modeLabel}`
    : '';
  visualStudio.renderShareCardToCanvas(canvas, {
    quoteText,
    showWatermark,
    themeId,
    moodTag,
    preset: state.particlePreset || 'supernova',
    bpm: moodTracker?.bpm || 0,
  });
}

let wallpaperClockEnabled = true;
let wallpaperClockTimer = null;
function updateWallpaperClockDisplay() {
  const el = $('wallpaperClock');
  if (!el) return;
  const visible = Boolean(state.wallpaperMode && wallpaperClockEnabled);
  el.hidden = !visible;
  if (!visible) return;
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const weekdays = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];
  if ($('wallpaperClockTime')) $('wallpaperClockTime').textContent = `${hh}:${mm}`;
  if ($('wallpaperClockDate')) $('wallpaperClockDate').textContent = `${d.getMonth() + 1}月${d.getDate()}日 · ${weekdays[d.getDay()]}`;
}

function toggleWallpaperClock() {
  wallpaperClockEnabled = !wallpaperClockEnabled;
  updateWallpaperClockDisplay();
  showToast(wallpaperClockEnabled ? '壁纸锁屏时钟已显示' : '壁纸锁屏时钟已隐藏');
}

function openStudioModal(initialTab = 'video') {
  const modal = $('studioModal');
  if (!modal) return;
  populateDefaultShareQuote();
  if (!modal.classList.contains('open')) saveModalFocus('studioModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  switchStudioTab(initialTab);
  focusInsideModal(modal, $('btnCloseStudio'));
}

function closeStudioModal(restoreFocus = true) {
  if (visualStudio.isRecording()) {
    visualStudio.stopVideoRecording();
  }
  const modal = $('studioModal');
  if (!modal?.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (restoreFocus) restoreModalFocus('studioModal', $('btnOpenStudio'));
}

function resetWallpaperIdleTimer() {
  if (!state.wallpaperMode) return;
  document.body.classList.remove('wp-cursor-idle');
  clearTimeout(state.wallpaperIdleTimer);
  state.wallpaperIdleTimer = setTimeout(() => {
    if (state.wallpaperMode) document.body.classList.add('wp-cursor-idle');
  }, 2400);
}

async function setWallpaperMode(enabled) {
  const next = Boolean(enabled);
  if (next === state.wallpaperMode) return;
  state.wallpaperMode = next;
  document.body.classList.toggle('wallpaper-mode', next);
  $('btnWallpaperMode')?.classList.toggle('active', next);

  if (next) {
    closeDrawer();
    state.wallpaperPrevTier = state.performanceTier;
    // Automatically step down GPU draw load in wallpaper/screensaver mode for low background CPU/GPU
    if (state.performanceTier === 'ultra' || state.performanceTier === 'auto') {
      applyPerformanceTier('balanced', { persist: false, announce: false });
    }
    resetWallpaperIdleTimer();
    if (window.aetherDesktop?.setWallpaperMode) {
      await window.aetherDesktop.setWallpaperMode(true).catch(() => {});
    } else if (document.documentElement.requestFullscreen && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    showToast('已进入全屏壁纸模式（自动低功耗稳帧 · 按 ESC 或 W 退出）');
  } else {
    clearTimeout(state.wallpaperIdleTimer);
    document.body.classList.remove('wp-cursor-idle');
    if (state.wallpaperPrevTier) {
      applyPerformanceTier(state.wallpaperPrevTier, { persist: false, announce: false });
      state.wallpaperPrevTier = null;
    }
    if (window.aetherDesktop?.setWallpaperMode) {
      await window.aetherDesktop.setWallpaperMode(false).catch(() => {});
    } else if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
    showToast('已退出壁纸模式');
  }
  setTimeout(updateHaloAnchorFromCover, 120);
}

// ==================== OFFLINE AUDIO CACHE (Auto-Cache Played Tracks + LRU Management) ====================
function applyOfflineCacheData(data) {
  if (!data || typeof data !== 'object') return;
  const tracks = Array.isArray(data.tracks) ? data.tracks : [];
  state.offlineCache = {
    supported: data.supported !== false,
    enabled: data.enabled !== false,
    maxMb: Number(data.maxMb || 512),
    maxBytes: Number(data.maxBytes || 512 * 1024 * 1024),
    usedBytes: Number(data.usedBytes || 0),
    totalTracks: Number(data.totalTracks ?? tracks.length),
    tracks,
    loaded: true,
  };
  state.cachedKeys = new Set(tracks.map((t) => `${t.platform}:${t.id}`));
  if ($('cacheCountBadge')) $('cacheCountBadge').textContent = String(state.offlineCache.totalTracks);
  if ($('chkOfflineCacheEnabled')) $('chkOfflineCacheEnabled').checked = state.offlineCache.enabled;
  if ($('offlineCacheMaxSelect')) $('offlineCacheMaxSelect').value = String(state.offlineCache.maxMb);
  if (state.myView === 'cache') renderOfflineCacheView();
}

async function loadOfflineCacheStatus() {
  try {
    const res = await fetch('/api/cache/status').then((r) => r.json());
    applyOfflineCacheData(res);
  } catch {
    // ignore offline cache status error
  }
}

function triggerOfflineCachePrefetch(track, streamRes, lyricData, qualityLabel) {
  if (!state.offlineCache.supported || !state.offlineCache.enabled) return;
  if (!track?.platform || !track?.id || !streamRes?.url) return;
  fetch('/api/cache/prefetch', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      track: sanitizeTrackForPersist(track),
      audioUrl: streamRes.url,
      proxyUrl: apiUrl(streamRes.proxyUrl || ''),
      coverUrl: track.cover || '',
      lyric: lyricData || null,
      qualityLabel: qualityLabel || '',
      br: Number(streamRes.br || 0),
    }),
  })
    .then(() => {
      setTimeout(() => loadOfflineCacheStatus(), 3500);
    })
    .catch(() => {});
}

async function updateOfflineCacheConfig(patch) {
  try {
    const res = await fetch('/api/cache/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    applyOfflineCacheData(res);
    showToast(
      patch.enabled !== undefined
        ? (res.enabled ? '已开启播放自动离线缓存' : '已暂停播放自动离线缓存')
        : `离线缓存上限已调整为 ${res.maxMb >= 1024 ? `${res.maxMb / 1024} GB` : `${res.maxMb} MB`}`
    );
  } catch (err) {
    showToast(`更新缓存配置失败: ${err.message}`);
  }
}

async function deleteOfflineCacheItem(cacheKey) {
  if (!cacheKey) return;
  try {
    const res = await fetch(`/api/cache/item/${encodeURIComponent(cacheKey)}`, { method: 'DELETE' }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    applyOfflineCacheData(res);
    showToast('已删除该曲目离线缓存');
  } catch (err) {
    showToast(`删除缓存失败: ${err.message}`);
  }
}

async function clearAllOfflineCache() {
  if (!state.offlineCache.totalTracks) return showToast('离线缓存已为空');
  try {
    const res = await fetch('/api/cache', { method: 'DELETE' }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    applyOfflineCacheData(res);
    showToast('已清空全部离线音频缓存');
  } catch (err) {
    showToast(`清空缓存失败: ${err.message}`);
  }
}

function getFilteredCachedTracks() {
  const q = ($('cacheSearchInput')?.value || '').trim().toLowerCase();
  return (state.offlineCache.tracks || []).filter((t) => {
    if (!q) return true;
    return (
      String(t.title || '').toLowerCase().includes(q) ||
      String(t.artist || '').toLowerCase().includes(q) ||
      String(t.album || '').toLowerCase().includes(q)
    );
  });
}

function renderOfflineCacheView() {
  const c = state.offlineCache;
  const usageEl = $('cacheUsageText');
  const barEl = $('cacheUsageBar');
  const listEl = $('cachedTracksList');
  if (!c.supported) {
    if (usageEl) usageEl.textContent = '当前运行环境不支持离线缓存（桌面端及移动端直连版可用）';
    if (barEl) barEl.style.width = '0%';
    if (listEl) {
      listEl.dataset.state = 'empty';
      listEl.innerHTML = buildEmptyOrErrorStateHtml({
        state: 'empty',
        message: '云端多用户模式不启用服务端离线缓存，可播放示范曲或搜索在线曲库',
        actions: [
          { label: '去搜索音乐', action: 'go-search', primary: true },
          { label: '播放示范曲', action: 'play-demo' },
        ],
      });
      listEl.querySelector('[data-state-action="go-search"]')?.addEventListener('click', () => { openDrawer('search'); $('searchInput')?.focus(); });
      listEl.querySelector('[data-state-action="play-demo"]')?.addEventListener('click', () => playTrack(DEMO_TRACKS[0], { autoPlay: true }));
    }
    return;
  }
  const usedMb = (c.usedBytes / (1024 * 1024)).toFixed(1);
  const maxLabel = c.maxMb >= 1024 ? `${(c.maxMb / 1024).toFixed(c.maxMb % 1024 === 0 ? 0 : 1)} GB` : `${c.maxMb} MB`;
  const pct = c.maxBytes > 0 ? Math.min(100, (c.usedBytes / c.maxBytes) * 100) : 0;
  if (usageEl) usageEl.textContent = `已用 ${usedMb} MB / ${maxLabel} · ${c.totalTracks} 首（断网可离线播放）`;
  if (barEl) barEl.style.width = `${pct.toFixed(1)}%`;
  if (!listEl) return;
  const list = getFilteredCachedTracks();
  if (!list.length) {
    listEl.dataset.state = 'empty';
    listEl.innerHTML = buildEmptyOrErrorStateHtml({
      state: 'empty',
      message: '暂无已缓存歌曲，播放任意在线完整歌曲后将自动后台缓存，断网后仍可直接收听',
      actions: [
        { label: '去搜索音乐', action: 'go-search', primary: true },
        { label: '播放示范曲', action: 'play-demo' },
      ],
    });
    listEl.querySelector('[data-state-action="go-search"]')?.addEventListener('click', () => { openDrawer('search'); $('searchInput')?.focus(); });
    listEl.querySelector('[data-state-action="play-demo"]')?.addEventListener('click', () => playTrack(DEMO_TRACKS[0], { autoPlay: true }));
    return;
  }
  renderTrackRows(listEl, list, { replaceQueue: true, cacheMode: true });
}

function applyLocalLibraryData(data) {
  state.localLibrary = {
    supported: data?.supported !== false,
    folders: Array.isArray(data?.folders) ? data.folders : [],
    totalTracks: Number(data?.totalTracks ?? data?.tracks?.length ?? 0),
    tracks: Array.isArray(data?.tracks) ? data.tracks : [],
    artists: Array.isArray(data?.artists) ? data.artists : [],
    albums: Array.isArray(data?.albums) ? data.albums : [],
    loaded: true,
  };
  if ($('localCountBadge')) $('localCountBadge').textContent = String(state.localLibrary.totalTracks);
  if (state.myView === 'local') renderLocalLibraryView();
}

async function loadLocalLibrary() {
  try {
    const res = await fetch('/api/local/library').then((r) => r.json());
    applyLocalLibraryData(res);
  } catch (err) {
    if ($('localLibMeta')) $('localLibMeta').textContent = `加载本地曲库失败: ${err.message}`;
  }
}

async function addLocalFolderFlow() {
  let folderPath = '';
  if (window.aetherDesktop?.pickMusicFolder) {
    folderPath = (await window.aetherDesktop.pickMusicFolder()) || '';
  } else {
    folderPath = window.prompt('请输入本机音乐文件夹完整路径（例如 D:\\Music 或 /home/user/Music）：') || '';
  }
  folderPath = String(folderPath || '').trim();
  if (!folderPath) return;
  showToast('正在扫描本地音乐文件夹与封面元数据...');
  try {
    const res = await fetch('/api/local/folders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: folderPath }),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    state.localSelectedGroup = null;
    applyLocalLibraryData(res);
    showToast(`扫描完成，本地曲库共收录 ${res.totalTracks || 0} 首曲目`);
  } catch (err) {
    showToast(`添加文件夹失败: ${err.message}`);
  }
}

async function removeLocalFolder(folderPath) {
  try {
    const res = await fetch(`/api/local/folders?folder=${encodeURIComponent(folderPath)}`, {
      method: 'DELETE',
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    state.localSelectedGroup = null;
    applyLocalLibraryData(res);
    showToast('已移除本地音乐目录');
  } catch (err) {
    showToast(`移除目录失败: ${err.message}`);
  }
}

async function rescanLocalLibrary() {
  showToast('正在重新扫描本地音乐文件夹...');
  try {
    const res = await fetch('/api/local/rescan', { method: 'POST' }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    state.localSelectedGroup = null;
    applyLocalLibraryData(res);
    showToast(`重新扫描完成：共 ${res.totalTracks || 0} 首本地曲目`);
  } catch (err) {
    showToast(`重新扫描失败: ${err.message}`);
  }
}

function getFilteredLocalTracks() {
  const q = ($('localSearchInput')?.value || '').trim().toLowerCase();
  const sel = state.localSelectedGroup;
  return (state.localLibrary.tracks || []).filter((t) => {
    if (sel) {
      if (sel.type === 'artist' && t.artist !== sel.key) return false;
      if (sel.type === 'album' && t.album !== sel.key) return false;
      if (sel.type === 'folder' && t.folder !== sel.key) return false;
    }
    if (!q) return true;
    return (
      String(t.title || '').toLowerCase().includes(q) ||
      String(t.artist || '').toLowerCase().includes(q) ||
      String(t.album || '').toLowerCase().includes(q)
    );
  });
}

function renderLocalLibraryView() {
  const lib = state.localLibrary;
  const chipsEl = $('localFolderChips');
  const gridEl = $('localGroupGrid');
  const listEl = $('localTracksList');
  const crumbEl = $('localGroupCrumb');
  const filterRow = $('localFilterRow');
  const addBtn = $('btnAddLocalFolder');
  const rescanBtn = $('btnRescanLocal');
  const playAllBtn = $('btnPlayAllLocal');
  const metaEl = $('localLibMeta');

  if (!lib.supported) {
    if (addBtn) addBtn.hidden = true;
    if (rescanBtn) rescanBtn.hidden = true;
    if (playAllBtn) playAllBtn.hidden = true;
    if (filterRow) filterRow.hidden = true;
    if (chipsEl) chipsEl.innerHTML = '';
    if (gridEl) gridEl.hidden = true;
    if (crumbEl) crumbEl.hidden = true;
    if (metaEl) metaEl.textContent = '本地文件夹扫描仅在桌面端与本机服务模式可用';
    if (listEl) {
      listEl.dataset.state = 'empty';
      listEl.innerHTML = buildEmptyOrErrorStateHtml({
        state: 'empty',
        message: '手机端与公网模式可使用「队列 → 导入本地音频」临时播放，或与桌面端局域网同步',
        actions: [
          { label: '前往队列导入音频', action: 'go-queue', primary: true },
          { label: '播放示范曲', action: 'play-demo' },
        ],
      });
      listEl.querySelector('[data-state-action="go-queue"]')?.addEventListener('click', () => openDrawer('queue'));
      listEl.querySelector('[data-state-action="play-demo"]')?.addEventListener('click', () => playTrack(DEMO_TRACKS[0], { autoPlay: true }));
    }
    return;
  }

  if (addBtn) addBtn.hidden = false;
  if (rescanBtn) rescanBtn.hidden = false;
  if (playAllBtn) playAllBtn.hidden = false;
  if (filterRow) filterRow.hidden = false;

  if (metaEl) {
    metaEl.textContent = lib.folders.length
      ? `已挂载 ${lib.folders.length} 个目录 · 共 ${lib.totalTracks} 首本地曲目`
      : '点击「添加音乐文件夹」递归扫描 MP3 / FLAC / WAV / M4A / OGG 与同名 .lrc';
  }

  if (chipsEl) {
    chipsEl.innerHTML = '';
    for (const folder of lib.folders) {
      const chip = document.createElement('span');
      chip.className = 'local-folder-chip';
      const label = folder.split(/[\\/]/).filter(Boolean).pop() || folder;
      chip.title = folder;
      chip.innerHTML = `<span>${escapeHtml(label)}</span><button type="button" title="移除目录" aria-label="移除目录 ${escapeHtml(label)}">×</button>`;
      chip.querySelector('button')?.addEventListener('click', () => removeLocalFolder(folder));
      chipsEl.appendChild(chip);
    }
  }

  document.querySelectorAll('#localGroupSwitch [data-local-group]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.localGroup === state.localGroup);
  });

  if (!lib.tracks.length) {
    if (gridEl) gridEl.hidden = true;
    if (crumbEl) crumbEl.hidden = true;
    if (listEl) {
      listEl.dataset.state = 'empty';
      listEl.innerHTML = buildEmptyOrErrorStateHtml({
        state: 'empty',
        message: '暂未扫描到本地曲目，可添加本机音乐目录或播放内置示范曲',
        actions: [
          { label: '添加音乐文件夹', action: 'add-folder', primary: true },
          { label: '播放示范曲', action: 'play-demo' },
        ],
      });
      listEl.querySelector('[data-state-action="add-folder"]')?.addEventListener('click', () => $('btnAddLocalFolder')?.click());
      listEl.querySelector('[data-state-action="play-demo"]')?.addEventListener('click', () => playTrack(DEMO_TRACKS[0], { autoPlay: true }));
    }
    return;
  }

  const q = ($('localSearchInput')?.value || '').trim().toLowerCase();
  const showGroups = state.localGroup !== 'all' && !state.localSelectedGroup && !q;

  if (crumbEl) {
    crumbEl.hidden = !state.localSelectedGroup;
    if (state.localSelectedGroup && $('localGroupCrumbLabel')) {
      $('localGroupCrumbLabel').textContent = state.localSelectedGroup.label;
    }
  }

  if (showGroups && gridEl) {
    gridEl.hidden = false;
    gridEl.innerHTML = '';
    let cards = [];
    if (state.localGroup === 'artists') {
      cards = lib.artists.map((a) => ({
        type: 'artist',
        key: a.name,
        title: a.name,
        sub: `${a.count} 首歌曲`,
        cover: a.cover,
      }));
    } else if (state.localGroup === 'albums') {
      cards = lib.albums.map((a) => ({
        type: 'album',
        key: a.name,
        title: a.name,
        sub: `${a.artist} · ${a.count} 首`,
        cover: a.cover,
      }));
    } else if (state.localGroup === 'folders') {
      const byFolder = new Map();
      for (const t of lib.tracks) {
        const f = t.folder || '';
        if (!byFolder.has(f)) byFolder.set(f, { count: 0, cover: t.cover || '' });
        const entry = byFolder.get(f);
        entry.count += 1;
        if (!entry.cover && t.cover) entry.cover = t.cover;
      }
      cards = [...byFolder.entries()].map(([f, info]) => ({
        type: 'folder',
        key: f,
        title: f.split(/[\\/]/).filter(Boolean).pop() || f,
        sub: `${info.count} 首本地音频`,
        cover: info.cover,
      }));
    }
    for (const item of cards) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'local-group-card';
      btn.innerHTML = `
        <img src="${getCoverDisplaySrc(item.cover)}" width="38" height="38" loading="lazy" decoding="async" alt="" />
        <div class="local-group-meta">
          <div class="local-group-name" title="${escapeHtml(item.title)}">${escapeHtml(item.title)}</div>
          <div class="local-group-sub">${escapeHtml(item.sub)}</div>
        </div>
      `;
      btn.addEventListener('click', () => {
        state.localSelectedGroup = { type: item.type, key: item.key, label: item.title };
        renderLocalLibraryView();
      });
      gridEl.appendChild(btn);
    }
    if (listEl) listEl.innerHTML = '';
    return;
  }

  if (gridEl) gridEl.hidden = true;
  if (listEl) {
    renderTrackRows(listEl, getFilteredLocalTracks(), { replaceQueue: true });
  }
}

// ==================== EPHEMERAL LAN QR BIDIRECTIONAL SYNC ====================
function stopLanCountdownTicker() {
  if (state.lanSyncTimer) {
    clearInterval(state.lanSyncTimer);
    state.lanSyncTimer = null;
  }
}

function stopLanSyncPoller() {
  if (state.lanSyncPollTimer) {
    clearInterval(state.lanSyncPollTimer);
    state.lanSyncPollTimer = null;
  }
}

function showLanConfirmDialog(pending) {
  const modal = $('lanConfirmModal');
  if (!modal || !pending?.id) return;
  state.pendingLanConfirmId = pending.id;
  if ($('lanConfirmIp')) $('lanConfirmIp').textContent = pending.sourceIp || '未知局域网设备';
  if ($('lanConfirmCounts')) {
    $('lanConfirmCounts').textContent = `${pending.playlistsCount || 0} 个歌单 · ${pending.favoritesCount || 0} 首收藏 · ${pending.historyCount || 0} 条历史`;
  }
  if (!modal.classList.contains('open')) saveModalFocus('lanConfirmModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  focusInsideModal(modal, $('btnLanConfirmReject'));
}

function hideLanConfirmDialog(restoreFocus = true) {
  state.pendingLanConfirmId = '';
  const modal = $('lanConfirmModal');
  if (!modal?.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  if (restoreFocus) restoreModalFocus('lanConfirmModal');
}

function startLanSyncPoller() {
  stopLanSyncPoller();
  let inFlight = false;
  let consecutiveFailures = 0;
  state.lanSyncPollTimer = setInterval(async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      const st = await fetch('/api/sync/lan/status').then((r) => r.json());
      consecutiveFailures = 0;
      if (!st?.active) {
        stopLanSyncPoller();
        hideLanConfirmDialog();
        updateLanSyncHostUI({ active: false });
        return;
      }
      if (st.pendingImport?.id) {
        if (state.pendingLanConfirmId !== st.pendingImport.id) {
          showLanConfirmDialog(st.pendingImport);
        }
      } else if (state.pendingLanConfirmId) {
        hideLanConfirmDialog();
      }
    } catch {
      consecutiveFailures += 1;
      if (consecutiveFailures >= 5) {
        stopLanSyncPoller();
        showToast('局域网同步轮询连续失败，已停止轮询，请检查网络后重试');
      }
    } finally {
      inFlight = false;
    }
  }, 1500);
}

async function respondLanImportDecision(approve) {
  const reqId = state.pendingLanConfirmId;
  hideLanConfirmDialog();
  if (!reqId) return;
  try {
    const res = await fetch(approve ? '/api/sync/lan/approve' : '/api/sync/lan/reject', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: reqId }),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    if (approve) {
      showToast('已确认合并远端局域网同步数据');
      setTimeout(() => fetchInitialState(), 300);
    } else {
      showToast('已拒绝远端局域网导入请求');
    }
  } catch (err) {
    showToast(`操作失败: ${err.message}`);
  }
}

function updateLanSyncHostUI(info) {
  stopLanCountdownTicker();
  const canvas = $('lanSyncQrCanvas');
  const placeholder = $('lanSyncQrPlaceholder');
  const urlRow = $('lanSyncUrlRow');
  const urlDisplay = $('lanSyncUrlDisplay');
  const stopBtn = $('btnStopLanSync');
  const startBtn = $('btnStartLanSync');
  const ttlBadge = $('lanSyncTtlBadge');
  const statusEl = $('lanHostStatus');
  const hostCard = $('lanHostCard');

  if (info?.supportedAsHost === false) {
    if (hostCard) hostCard.hidden = true;
    return;
  }
  if (hostCard) hostCard.hidden = false;

  if (info?.active && info?.syncUrl) {
    state.lanSyncUrl = info.syncUrl;
    state.lanSyncExpiresAt = Number(info.expiresAt || Date.now() + 300000);
    if (canvas) {
      try {
        renderQrToCanvas(canvas, info.syncUrl, { size: 176 });
        canvas.hidden = false;
        if (placeholder) placeholder.hidden = true;
      } catch {
        canvas.hidden = true;
        if (placeholder) {
          placeholder.hidden = false;
          placeholder.textContent = '二维码渲染降级，请直接复制下方局域网地址';
        }
      }
    }
    if (urlDisplay) urlDisplay.value = info.syncUrl;
    if (urlRow) urlRow.hidden = false;
    if (stopBtn) stopBtn.hidden = false;
    if (startBtn) startBtn.textContent = '刷新二维码';
    if (ttlBadge) ttlBadge.hidden = false;
    if (statusEl) {
      statusEl.textContent = `通道已开启（${info.ip || info.lanIp || 'LAN'}:${info.port}），支持同 Wi-Fi 设备拉取或推送合并`;
    }
    const tick = () => {
      const remSec = Math.max(0, Math.ceil((state.lanSyncExpiresAt - Date.now()) / 1000));
      if (ttlBadge) {
        const m = String(Math.floor(remSec / 60)).padStart(2, '0');
        const s = String(remSec % 60).padStart(2, '0');
        ttlBadge.textContent = `${m}:${s}`;
      }
      if (remSec <= 0) {
        updateLanSyncHostUI({ active: false });
        if (statusEl) statusEl.textContent = '临时局域网同步令牌已到期并自动关闭';
      }
    };
    tick();
    state.lanSyncTimer = setInterval(tick, 1000);
    startLanSyncPoller();
    if (info.pendingImport?.id) showLanConfirmDialog(info.pendingImport);
    return;
  }

  stopLanSyncPoller();
  hideLanConfirmDialog();
  state.lanSyncUrl = '';
  state.lanSyncExpiresAt = 0;
  if (canvas) canvas.hidden = true;
  if (placeholder) {
    placeholder.hidden = false;
    placeholder.textContent = '点击下方生成临时局域网同步二维码，手机扫码即可快速复制地址或双向同步';
  }
  if (urlRow) urlRow.hidden = true;
  if (stopBtn) stopBtn.hidden = true;
  if (startBtn) startBtn.textContent = '生成同步二维码';
  if (ttlBadge) ttlBadge.hidden = true;
  if (statusEl) statusEl.textContent = '未开启临时局域网通道';
}

async function openLanSyncModal() {
  const modal = $('lanSyncModal');
  if (!modal) return;
  if (!modal.classList.contains('open')) saveModalFocus('lanSyncModal');
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  focusInsideModal(modal, $('btnCloseLanSync'));
  try {
    const st = await fetch('/api/sync/lan/status').then((r) => r.json());
    updateLanSyncHostUI(st);
  } catch {
    updateLanSyncHostUI({ active: false });
  }
}

function closeLanSyncModal(restoreFocus = true) {
  const modal = $('lanSyncModal');
  if (!modal?.classList.contains('open')) return;
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
  stopLanCountdownTicker();
  if (restoreFocus) restoreModalFocus('lanSyncModal');
}

async function startLanSyncSessionUI() {
  if ($('lanHostStatus')) $('lanHostStatus').textContent = '正在启动临时局域网同步通道...';
  try {
    const res = await fetch('/api/sync/lan/start', { method: 'POST' }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    updateLanSyncHostUI(res);
    showToast('已生成 5 分钟临时局域网同步二维码');
  } catch (err) {
    if ($('lanHostStatus')) $('lanHostStatus').textContent = `启动失败: ${err.message}`;
    showToast(`启动局域网同步失败: ${err.message}`);
  }
}

async function stopLanSyncSessionUI() {
  try {
    await fetch('/api/sync/lan/stop', { method: 'POST' });
    updateLanSyncHostUI({ active: false });
    showToast('已关闭临时局域网同步通道');
  } catch (err) {
    showToast(`关闭失败: ${err.message}`);
  }
}

async function pullFromLanSyncUI() {
  const url = ($('lanSyncTargetInput')?.value || '').trim();
  if (!url) return showToast('请先粘贴桌面端显示的局域网同步地址');
  if ($('lanClientStatus')) $('lanClientStatus').textContent = '正在从对方设备拉取并智能合并...';
  try {
    const res = await fetch('/api/sync/lan/pull', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    if (res.state) applyServerState(res.state);
    else await fetchInitialState();
    const msg = `拉取合并完成：新增 ${res.addedPlaylists || 0} 歌单、${res.addedFavorites || 0} 收藏、${res.addedHistory || 0} 历史`;
    if ($('lanClientStatus')) $('lanClientStatus').textContent = msg;
    showToast(msg);
  } catch (err) {
    if ($('lanClientStatus')) $('lanClientStatus').textContent = `拉取失败: ${err.message}`;
    showToast(`拉取失败: ${err.message}`);
  }
}

async function pushToLanSyncUI() {
  const url = ($('lanSyncTargetInput')?.value || '').trim();
  if (!url) return showToast('请先粘贴桌面端显示的局域网同步地址');
  if ($('lanClientStatus')) $('lanClientStatus').textContent = '正在向对方设备推送本机歌单、收藏与设置...';
  try {
    const res = await fetch('/api/sync/lan/push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    const rs = res.remoteSummary || {};
    const msg = `已推送至对方设备：对方新增 ${rs.addedPlaylists || 0} 歌单、${rs.addedFavorites || 0} 收藏、${rs.addedHistory || 0} 历史`;
    if ($('lanClientStatus')) $('lanClientStatus').textContent = msg;
    showToast(msg);
  } catch (err) {
    if ($('lanClientStatus')) $('lanClientStatus').textContent = `推送失败: ${err.message}`;
    showToast(`推送失败: ${err.message}`);
  }
}

async function exportSafeBackupFile() {
  try {
    const data = await fetch('/api/backup/export').then((r) => r.json());
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const a = document.createElement('a');
    a.href = url;
    a.download = `aether-pulse-backup-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast('已导出安全备份 JSON（含歌单、收藏、历史与设置，不含任何账号凭据）');
  } catch (err) {
    showToast(`导出备份失败: ${err.message}`);
  }
}

async function importSafeBackupFile(file) {
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const res = await fetch('/api/backup/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(parsed),
    }).then((r) => r.json());
    if (res.error) throw new Error(res.error);
    if (res.state) applyServerState(res.state);
    else await fetchInitialState();
    showToast(
      `导入合并完成：新增 ${res.addedPlaylists || 0} 个歌单、${res.addedFavorites || 0} 首收藏、${res.addedHistory || 0} 条历史`
    );
  } catch (err) {
    showToast(`导入备份失败: ${err.message || '请确认是有效的 Aether Pulse 备份 JSON'}`);
  }
}

function applyServerState(srv) {
  state.serverState = srv;
  const ncmOn = Boolean(srv.netease?.connected);
  const qqOn = Boolean(srv.qq?.connected);
  const kgOn = Boolean(srv.kugou?.connected);
  const linkedCount = [ncmOn, qqOn, kgOn].filter(Boolean).length;

  $('dotNcm').classList.toggle('online', ncmOn);
  $('dotQq').classList.toggle('online', qqOn);
  $('dotKg')?.classList.toggle('online', kgOn);
  if (linkedCount === 3) $('accountBtnLabel').textContent = '三平台已关联';
  else if (linkedCount === 2) $('accountBtnLabel').textContent = '已关联 2 平台';
  else if (ncmOn) $('accountBtnLabel').textContent = srv.netease.profile?.nickname || '网易云已连';
  else if (qqOn) $('accountBtnLabel').textContent = srv.qq.profile?.nickname || 'QQ已连';
  else if (kgOn) $('accountBtnLabel').textContent = srv.kugou.profile?.nickname || '酷狗已连';
  else $('accountBtnLabel').textContent = '三平台账号';

  $('ncmStatusText').textContent = ncmOn ? '已关联 · 可同步歌单与无损音源' : '未关联账号（仍可直接搜索与试听）';
  $('btnNcmLogout').hidden = !ncmOn;
  if (srv.netease?.profile) {
    $('ncmProfileBox').hidden = false;
    $('ncmAvatar').src = srv.netease.profile.avatar
      ? apiUrl(`/api/proxy/image?url=${encodeURIComponent(srv.netease.profile.avatar)}`)
      : '';
    setTextWithTooltip($('ncmNickname'), srv.netease.profile.nickname);
    setTextWithTooltip($('ncmUid'), `UID: ${srv.netease.profile.uid} ${srv.netease.profile.vipType ? '· 黑胶VIP' : ''}`);
  } else {
    $('ncmProfileBox').hidden = true;
  }
  $('ncmApiBaseInput').value = srv.netease?.apiBase || '';

  $('qqStatusText').textContent = qqOn ? '已关联 · 可同步歌单与无损音源' : '未关联账号（仍可直接搜索与听榜单）';
  $('btnQqLogout').hidden = !qqOn;
  if (srv.qq?.profile) {
    $('qqProfileBox').hidden = false;
    $('qqAvatar').src = srv.qq.profile.avatar
      ? apiUrl(`/api/proxy/image?url=${encodeURIComponent(srv.qq.profile.avatar)}`)
      : '';
    setTextWithTooltip($('qqNickname'), srv.qq.profile.nickname);
    setTextWithTooltip($('qqUid'), `QQ UIN: ${srv.qq.profile.uid}`);
  } else {
    $('qqProfileBox').hidden = true;
  }
  $('qqUinInput').value = srv.qq?.uin || '';
  $('qqApiBaseInput').value = srv.qq?.apiBase || '';

  if ($('kgStatusText')) {
    $('kgStatusText').textContent = kgOn ? '已关联 · 可同步歌单与无损音源' : '未关联账号（仍可直接搜索、听榜单与KRC逐字词）';
    $('btnKgLogout').hidden = !kgOn;
    if (srv.kugou?.profile) {
      $('kgProfileBox').hidden = false;
      $('kgAvatar').src = srv.kugou.profile.avatar
        ? apiUrl(`/api/proxy/image?url=${encodeURIComponent(srv.kugou.profile.avatar)}`)
        : '';
      setTextWithTooltip($('kgNickname'), srv.kugou.profile.nickname);
      setTextWithTooltip($('kgUid'), `KuGou ID: ${srv.kugou.profile.uid}`);
    } else {
      $('kgProfileBox').hidden = true;
    }
    $('kgUserIdInput').value = srv.kugou?.userid || '';
    $('kgApiBaseInput').value = srv.kugou?.apiBase || '';
  }
  $('chkAutoCrossMatch').checked = srv.preferences?.autoCrossMatch !== false;
  if (srv.preferences?.audioQuality) {
    updateQualityUI(srv.preferences.audioQuality);
  }
  if (state._applyGlassSettings && (srv.preferences?.glassStrength || srv.preferences?.glassOpacity)) {
    state._applyGlassSettings({
      strength: srv.preferences.glassStrength ?? 58,
      opacity: srv.preferences.glassOpacity ?? 38,
      mode: srv.preferences.glassMode || 'balanced',
    });
  }
  if (Array.isArray(srv.customPlaylists)) {
    syncCustomPlaylists(srv.customPlaylists);
  }
  if (Array.isArray(srv.favorites)) {
    state.favorites = srv.favorites;
    renderFavoritesList();
    updateFavoriteButtonUI();
  }
  if (Array.isArray(srv.history)) {
    state.history = srv.history;
    renderHistoryList();
  }
  if (Array.isArray(srv.localFolders) && srv.localFolders.length > 0 && !state.localLibrary.loaded) {
    loadLocalLibrary();
  }
  if (!state.offlineCache.loaded) {
    loadOfflineCacheStatus();
  }
  if (srv.preferences) {
    const p = srv.preferences;
    if (p.performanceTier) applyPerformanceTier(p.performanceTier, { persist: false });
    if (Array.isArray(p.eqGains) && p.eqGains.length >= 5) {
      audio.setEqGains(p.eqGains, p.eqPreset || 'custom');
      syncEqUI(p.eqPreset || 'custom', p.eqGains);
    } else if (p.eqPreset) {
      const res = audio.setEqPreset(p.eqPreset);
      syncEqUI(res.preset, res.gains);
    }
    if (Number.isFinite(Number(p.playbackRate))) {
      audio.setPlaybackRate(Number(p.playbackRate));
      if ($('speedSelect')) $('speedSelect').value = String(Number(p.playbackRate));
    }
    if (Number.isFinite(Number(p.crossfadeSec))) {
      audio.setCrossfadeSeconds(Number(p.crossfadeSec));
      if ($('fadeSelect')) $('fadeSelect').value = String(Number(p.crossfadeSec));
    }
    if (typeof p.loudnessNorm === 'boolean') {
      audio.setLoudnessNormalization(p.loudnessNorm);
      if ($('chkLoudnessNorm')) $('chkLoudnessNorm').checked = p.loudnessNorm;
    }
    if (typeof p.bassExciter === 'boolean') {
      audio.setBassExciter(p.bassExciter);
      if ($('chkBassExciter')) $('chkBassExciter').checked = p.bassExciter;
    }
    if (typeof p.spatialMode === 'string') {
      const sp = audio.setSpatialMode(p.spatialMode);
      document.querySelectorAll('#spatialModePills [data-spatial]').forEach((b) => {
        b.classList.toggle('active', b.dataset.spatial === sp.mode);
      });
    }
    applyCrashReportUI(Boolean(p.crashReportEnabled));
  }
  const secBadge = $('secretStorageBadge');
  if (secBadge) {
    const sm = srv.serverMode?.secretStorage || '';
    if (sm === 'windows-dpapi') secBadge.textContent = '凭据已由 Windows DPAPI 系统加密存储';
    else if (sm === 'macos-keychain') secBadge.textContent = '凭据已由 macOS 钥匙串加密存储';
    else if (sm === 'linux-secret-service') secBadge.textContent = '凭据已由 Linux 密钥环加密存储';
    else if (srv.serverMode?.directMobile) secBadge.textContent = '凭据仅存本机沙盒';
    else secBadge.textContent = '凭据受限权限本地保存 (0600)';
  }
  const badge = $('gatewayStatusBadge');
  if (badge) {
    const mode = srv.serverMode || {};
    const gwLabel = getGatewayBase() || window.location.origin;
    if (mode.directMobile) {
      badge.classList.add('isolated');
      badge.textContent = '📱 手机直连互联网模式 · 免电脑/免服务器，登录态仅存本机';
    } else if (mode.multiUser) {
      badge.classList.add('isolated');
      badge.textContent = `🛡 云端多用户隔离模式 · 账号仅当前设备可见，互不串号 (${gwLabel})`;
    } else {
      badge.classList.remove('isolated');
      badge.textContent = `💻 本机桌面模式 · 本地独立保存登录态 (${gwLabel})`;
    }
  }
}

async function fetchInitialState() {
  try {
    const srv = await fetch('/api/state').then((r) => r.json());
    applyServerState(srv);
  } catch {
    // offline fallback
  }
}

async function startNeteaseQr() {
  clearInterval(state.ncmQrTimer);
  $('ncmQrMsg').textContent = '正在请求网易云二维码...';
  try {
    const data = await fetch('/api/auth/netease/qr/create', { method: 'POST' }).then((r) => r.json());
    if (data.error) throw new Error(data.error);
    $('ncmQrPlaceholder').hidden = true;
    if (data.qrimg) {
      $('ncmQrCanvas').hidden = true;
      $('ncmQrImg').src = data.qrimg;
      $('ncmQrImg').hidden = false;
    } else if (data.qrurl) {
      $('ncmQrImg').hidden = true;
      $('ncmQrCanvas').hidden = false;
      renderQrToCanvas($('ncmQrCanvas'), data.qrurl, { size: 120 });
    }
    $('ncmQrMsg').textContent = '请使用网易云音乐 App 扫码确认';
    let ncmBusy = false;
    let ncmFailures = 0;
    state.ncmQrTimer = setInterval(async () => {
      if (ncmBusy) return;
      ncmBusy = true;
      try {
        const st = await fetch(`/api/auth/netease/qr/check?key=${encodeURIComponent(data.key)}`).then((r) => r.json());
        ncmFailures = 0;
        if (st.code === 800) {
          $('ncmQrMsg').textContent = '二维码已过期，请重新生成';
          clearInterval(state.ncmQrTimer);
          state.ncmQrTimer = null;
        } else if (st.code === 802) {
          $('ncmQrMsg').textContent = '已扫码，请在手机端点击确认登录';
        } else if (st.code === 803) {
          clearInterval(state.ncmQrTimer);
          state.ncmQrTimer = null;
          $('ncmQrMsg').textContent = '网易云音乐关联成功！';
          if (st.state) applyServerState(st.state);
          showToast('网易云音乐账号关联成功！');
          loadUserPlaylists();
        }
      } catch {
        ncmFailures += 1;
        if (ncmFailures >= 5) {
          clearInterval(state.ncmQrTimer);
          state.ncmQrTimer = null;
          $('ncmQrMsg').textContent = '网络连接异常，已停止轮询，请检查网络后重试';
        }
      } finally {
        ncmBusy = false;
      }
    }, 2400);
  } catch (err) {
    $('ncmQrMsg').textContent = `生成失败: ${err.message}`;
  }
}

async function startQQQr() {
  clearInterval(state.qqQrTimer);
  state.qqQrTimer = null;
  $('qqQrMsg').textContent = '正在获取 QQ 登录二维码...';
  try {
    const data = await fetch('/api/auth/qq/qr/create', { method: 'POST' }).then((r) => r.json());
    if (data.error) throw new Error(data.error);
    $('qqQrPlaceholder').hidden = true;
    $('qqQrImg').src = data.qrimg;
    $('qqQrImg').hidden = false;
    $('qqQrMsg').textContent = '请使用手机 QQ 扫描二维码';
    let qqBusy = false;
    let qqFailures = 0;
    state.qqQrTimer = setInterval(async () => {
      if (qqBusy) return;
      qqBusy = true;
      try {
        const st = await fetch(`/api/auth/qq/qr/check?token=${encodeURIComponent(data.token)}`).then((r) => r.json());
        qqFailures = 0;
        if (st.code === 65) {
          $('qqQrMsg').textContent = '二维码已失效，请重新生成';
          clearInterval(state.qqQrTimer);
          state.qqQrTimer = null;
        } else if (st.code === 67) {
          $('qqQrMsg').textContent = '已扫码，请在手机 QQ 点击确认';
        } else if (st.code === 0) {
          clearInterval(state.qqQrTimer);
          state.qqQrTimer = null;
          $('qqQrMsg').textContent = 'QQ 音乐关联成功！';
          if (st.state) applyServerState(st.state);
          showToast('QQ 音乐账号关联成功！');
          loadUserPlaylists();
        }
      } catch {
        qqFailures += 1;
        if (qqFailures >= 5) {
          clearInterval(state.qqQrTimer);
          state.qqQrTimer = null;
          $('qqQrMsg').textContent = '网络连接异常，已停止轮询，请检查网络后重试';
        }
      } finally {
        qqBusy = false;
      }
    }, 2400);
  } catch (err) {
    $('qqQrMsg').textContent = `生成失败: ${err.message}`;
  }
}

async function startKugouQr() {
  clearInterval(state.kgQrTimer);
  state.kgQrTimer = null;
  $('kgQrMsg').textContent = '正在获取酷狗登录二维码...';
  try {
    const data = await fetch('/api/auth/kugou/qr/create', { method: 'POST' }).then((r) => r.json());
    if (data.error) throw new Error(data.error);
    $('kgQrPlaceholder').hidden = true;
    if (data.qrimg) {
      $('kgQrCanvas').hidden = true;
      $('kgQrImg').src = data.qrimg;
      $('kgQrImg').hidden = false;
    } else if (data.qrurl) {
      $('kgQrImg').hidden = true;
      $('kgQrCanvas').hidden = false;
      renderQrToCanvas($('kgQrCanvas'), data.qrurl, { size: 120 });
    }
    $('kgQrMsg').textContent = '请使用酷狗音乐 App 扫码确认';
    let kgBusy = false;
    let kgFailures = 0;
    state.kgQrTimer = setInterval(async () => {
      if (kgBusy) return;
      kgBusy = true;
      try {
        const st = await fetch(`/api/auth/kugou/qr/check?key=${encodeURIComponent(data.key)}`).then((r) => r.json());
        kgFailures = 0;
        if (st.status === 0) {
          $('kgQrMsg').textContent = '二维码已失效，请重新生成';
          clearInterval(state.kgQrTimer);
          state.kgQrTimer = null;
        } else if (st.status === 2) {
          $('kgQrMsg').textContent = '已扫码，请在酷狗 App 点击确认';
        } else if (st.status === 4) {
          clearInterval(state.kgQrTimer);
          state.kgQrTimer = null;
          $('kgQrMsg').textContent = '酷狗音乐关联成功！';
          if (st.state) applyServerState(st.state);
          showToast('酷狗音乐账号关联成功！');
          loadUserPlaylists();
        }
      } catch {
        kgFailures += 1;
        if (kgFailures >= 5) {
          clearInterval(state.kgQrTimer);
          state.kgQrTimer = null;
          $('kgQrMsg').textContent = '网络连接异常，已停止轮询，请检查网络后重试';
        }
      } finally {
        kgBusy = false;
      }
    }, 2400);
  } catch (err) {
    $('kgQrMsg').textContent = `生成失败: ${err.message}`;
  }
}

async function ingestLocalFiles(fileList) {
  const files = Array.from(fileList || []);
  const audioFiles = files.filter((f) => f.type.startsWith('audio/') || /\.(mp3|flac|wav|ogg|m4a|aac)$/i.test(f.name));
  const lrcFiles = files.filter((f) => /\.(lrc|txt)$/i.test(f.name));

  const lrcMap = new Map();
  for (const lf of lrcFiles) {
    const stem = lf.name.replace(/\.[^.]+$/, '').toLowerCase();
    lrcMap.set(stem, await lf.text());
  }

  if (audioFiles.length === 0 && lrcFiles.length > 0) {
    const text = await lrcFiles[0].text();
    lyrics.setLyrics({ lrc: text });
    showToast(`已加载本地同步歌词: ${lrcFiles[0].name}`);
    return;
  }

  let firstNew = null;
  for (const af of audioFiles) {
    const stem = af.name.replace(/\.[^.]+$/, '');
    const lrcText = lrcMap.get(stem.toLowerCase()) || '';
    const track = {
      uid: `local:${Date.now()}:${af.name}`,
      platform: 'local',
      id: af.name,
      title: stem,
      artist: '本地音频文件',
      album: 'Local Drive',
      cover: '',
      duration: 0,
      objectUrl: localBlobTracker.track(URL.createObjectURL(af)),
      lyric: lrcText ? { lrc: lrcText } : {},
    };
    state.queue.push(track);
    if (!firstNew) firstNew = track;
  }
  renderQueueList();
  if (firstNew) {
    playTrack(firstNew, { autoPlay: true });
    showToast(`已导入 ${audioFiles.length} 首本地音频`);
  }
}

function setCoverStageVisible(visible) {
  document.body.classList.toggle('show-cover-stage', visible);
  if ($('chkCoverStage')) $('chkCoverStage').checked = visible;
}

function updateHaloAnchorFromCover() {
  if (!document.body.classList.contains('show-cover-stage')) {
    vfx.setHaloAnchor(null);
    return;
  }
  const well = $('coverWell');
  if (!well) return;
  const r = well.getBoundingClientRect();
  if (r.width > 40) {
    vfx.setHaloAnchor({
      x: r.left + r.width * 0.5,
      y: r.top + r.height * 0.5,
      radius: r.width * 0.64,
    });
  } else {
    vfx.setHaloAnchor(null);
  }
}

// Live Dynamic Album Cover Canvas Renderer (Caustic Liquid Sheen + Audio-Reactive Inner Ripple)
const coverCanvas = $('dynamicCoverCanvas');
const coverCtx = coverCanvas ? coverCanvas.getContext('2d') : null;
const coverRipples = [];

function spawnCoverRipple(intensity = 1.0) {
  coverRipples.push({ p: 0, speed: 0.72, alpha: Math.min(0.62, 0.28 + intensity * 0.24) });
  if (coverRipples.length > 5) coverRipples.shift();
}

let _lastCoverFxAt = 0;
const _lastEqHeights = [0, 0, 0, 0];

function renderDynamicCoverFx(dt, nowSec, metrics) {
  if (!coverCtx || !document.body.classList.contains('show-cover-stage')) return;
  if (state.resolvedPerfTier === 'battery_guard') return;
  const nowMs = nowSec * 1000;
  const minCoverInterval = state.resolvedPerfTier === 'ultra' ? 0 : 32;
  if (minCoverInterval > 0 && nowMs - _lastCoverFxAt < minCoverInterval) return;
  _lastCoverFxAt = nowMs;
  const w = coverCanvas.width;
  const h = coverCanvas.height;
  const ctx = coverCtx;
  ctx.clearRect(0, 0, w, h);

  const [c1, c2, c3] = vfx.colors;
  const bass = metrics.bass || 0;
  const beat = metrics.beatPulse || 0;

  // 1. Slow-gliding iridescent liquid glass caustic veil across the embedded cover
  const ox = w * (0.5 + Math.sin(nowSec * 0.55) * 0.28);
  const oy = h * (0.45 + Math.cos(nowSec * 0.42) * 0.24);
  const g1 = ctx.createRadialGradient(ox, oy, 10, ox, oy, w * (0.55 + bass * 0.2));
  g1.addColorStop(0, `${c1}44`);
  g1.addColorStop(0.5, `${c2}1c`);
  g1.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g1;
  ctx.fillRect(0, 0, w, h);

  // 2. Diagonal liquid silk light sweep
  const sweepX = ((nowSec * 0.22) % 1.8 - 0.4) * w;
  const g2 = ctx.createLinearGradient(sweepX - 90, 0, sweepX + 90, h);
  g2.addColorStop(0, 'rgba(255,255,255,0)');
  g2.addColorStop(0.5, `rgba(255,255,255,${(0.11 + beat * 0.08).toFixed(3)})`);
  g2.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g2;
  ctx.fillRect(0, 0, w, h);

  // 3. Smooth expanding fluid beat ripples inside the recessed glass cover
  for (let i = coverRipples.length - 1; i >= 0; i--) {
    const rp = coverRipples[i];
    rp.p += dt * rp.speed;
    if (rp.p >= 1) {
      coverRipples.splice(i, 1);
      continue;
    }
    const ease = 1 - Math.pow(1 - rp.p, 3);
    const rad = 18 + ease * (w * 0.64);
    const a = Math.sin(rp.p * Math.PI) * rp.alpha;
    ctx.save();
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.5, rad, 0, Math.PI * 2);
    ctx.strokeStyle = c1;
    ctx.globalAlpha = a;
    ctx.lineWidth = 2.4 * (1 - rp.p * 0.5);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Organic audio-driven 4-bar equalizer inside the embedded cover strip (cached to avoid redundant writes)
  const eqBars = $('coverLiveEq')?.children;
  if (eqBars && eqBars.length === 4) {
    const bins = metrics.bins64;
    const playing = audio.isPlaying();
    const idxs = [2, 10, 22, 36];
    for (let i = 0; i < 4; i++) {
      const val = playing && bins ? bins[idxs[i]] || 0 : 0.12;
      const hPx = Math.round(3 + val * 12);
      if (_lastEqHeights[i] !== hPx) {
        _lastEqHeights[i] = hPx;
        eqBars[i].style.height = `${hPx}px`;
      }
    }
  }
}

function setPresetUI(presetId, silent = false) {
  const idx = PARTICLE_PRESETS.findIndex((p) => p.id === presetId);
  if (idx >= 0) state.currentPresetIdx = idx;
  particles.setPreset(presetId);
  particles.triggerBurst(0, 0, 1.25);
  vfx.onBeat(1.1);
  document.querySelectorAll('#presetPills .fx-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.preset === presetId);
  });
  const meta = PARTICLE_PRESETS[state.currentPresetIdx];
  if (meta && !silent) showToast(`已切换：${meta.name}`);
}

function togglePlay() {
  _hasPlaybackInteracted = true;
  triggerNativeHaptic('light');
  if (audio.isPlaying()) {
    audio.pause();
    savePlaybackSession({ force: true });
  } else {
    const active = state.queue[state.currentIndex];
    if (active && state.pendingResumeTrackUid && state.pendingResumeTrackUid === active.uid) {
      const resumeAt = state.pendingResumeTime || 0;
      state.pendingResumeTrackUid = '';
      state.pendingResumeTime = 0;
      playTrack(active, { autoPlay: true, preserveTime: resumeAt });
      return;
    }
    audio.play().catch((err) => showToast(`播放启动受阻: ${err.message}`));
  }
}

function bindEvents() {
  window.addEventListener('resize', () => {
    particles.resize();
    vfx.resize();
    updateHaloAnchorFromCover();
  });

  window.addEventListener('pointermove', (e) => {
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    state.pointerNorm.x = nx;
    state.pointerNorm.y = ny;
    particles.setPointer(nx, ny, true);
    lyrics.setPointer(nx, ny);

    const vx = e.clientX - state.lastPointer.x;
    const vy = e.clientY - state.lastPointer.y;
    if (Math.hypot(vx, vy) > 4) {
      vfx.spawnTrail(e.clientX, e.clientY, vx * 10, vy * 10);
    }
    state.lastPointer.x = e.clientX;
    state.lastPointer.y = e.clientY;
  });

  let stageCharging = false;
  glCanvas.addEventListener('pointerdown', (e) => {
    stageCharging = true;
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    particles.beginPointerCharge(nx, ny);
  });
  window.addEventListener('pointerup', (e) => {
    if (!stageCharging) return;
    stageCharging = false;
    const res = particles.releasePointerCharge();
    vfx.triggerStarburst(e.clientX, e.clientY, res.burstPower);
  });
  $('btnBurstNow')?.addEventListener('click', () => {
    particles.triggerBurst(0, 0, 1.85);
    vfx.triggerStarburst(window.innerWidth * 0.5, window.innerHeight * 0.48, 1.85);
  });

  // Search
  $('searchPlatformSwitch').addEventListener('click', (e) => {
    const btn = e.target.closest('.pf-chip');
    if (!btn) return;
    state.searchPlatform = btn.dataset.platform;
    document.querySelectorAll('#searchPlatformSwitch .pf-chip').forEach((b) => b.classList.toggle('active', b === btn));
    const q = $('searchInput')?.value.trim();
    if (q && $('libraryDrawer')?.classList.contains('open')) runSearch(q);
  });
  $('searchForm').addEventListener('submit', (e) => {
    e.preventDefault();
    runSearch($('searchInput').value);
  });
  renderSearchHistoryRow();
  $('searchHistoryRow')?.addEventListener('click', (e) => {
    if (e.target.closest('#btnClearSearchHistory')) {
      searchHistory.clear();
      try { localStorage.removeItem(SEARCH_HISTORY_KEY); } catch {}
      renderSearchHistoryRow();
      showToast('已清空最近搜索记录');
      return;
    }
    const chip = e.target.closest('[data-search-chip]');
    if (!chip) return;
    const kw = chip.dataset.searchChip || '';
    if ($('searchInput')) $('searchInput').value = kw;
    runSearch(kw);
  });
  $('searchHistoryRow')?.addEventListener('contextmenu', (e) => {
    const chip = e.target.closest('[data-search-chip]');
    if (!chip || searchHistory.list().length === 0) return;
    e.preventDefault();
    if (searchHistory.remove(chip.dataset.searchChip)) {
      try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory.toArray())); } catch {}
      renderSearchHistoryRow();
    }
  });

  // Drawer & Tabs
  $('btnDrawerToggle').addEventListener('click', () => {
    if ($('libraryDrawer').classList.contains('open')) closeDrawer(true);
    else openDrawer();
  });
  $('btnCloseDrawer').addEventListener('click', () => closeDrawer(true));
  $('drawerTabs').addEventListener('click', (e) => {
    const btn = e.target.closest('.d-tab');
    if (btn) switchDrawerTab(btn.dataset.tab);
  });

  // Album search & current cover album jump
  $('albumSearchForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    searchAlbums($('albumSearchInput').value);
  });
  $('albumPlatformSelect')?.addEventListener('change', () => {
    const kw = $('albumSearchInput')?.value.trim();
    if (kw) searchAlbums(kw);
  });
  const openCurrentTrackAlbum = () => {
    const cur = state.queue[state.currentIndex];
    if (cur?.albumId && ['netease', 'qq', 'kugou', 'kuwo'].includes(cur.platform)) {
      openAlbumDetail(cur.platform, cur.albumId);
    }
  };
  $('trackAlbum')?.addEventListener('click', openCurrentTrackAlbum);
  $('btnOpenCurrentAlbum')?.addEventListener('click', openCurrentTrackAlbum);
  $('btnAddCurrentToCustom')?.addEventListener('click', () => {
    const cur = state.queue[state.currentIndex];
    if (!cur) return showToast('当前没有正在播放的曲目');
    openPlaylistPicker([cur], `将「${cur.title}」添加到自定义播放列表`);
  });

  // Tri-Platform Playlists mode/platform filters & smart search/import
  $('plModeSwitch')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.plMode = btn.dataset.plMode;
    document.querySelectorAll('#plModeSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    loadPlaylistsView({ query: $('importPlInput')?.value.trim() || '' });
  });
  $('plPlatformSwitch')?.addEventListener('click', (e) => {
    const btn = e.target.closest('.seg-btn');
    if (!btn) return;
    state.plPlatform = btn.dataset.plPlatform;
    document.querySelectorAll('#plPlatformSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    loadPlaylistsView({ query: $('importPlInput')?.value.trim() || '' });
  });
  $('plSearchOrImportForm')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = $('importPlInput').value;
    const explicit = $('importPlPlatform').value;
    const parsed = detectPlatformAndId(raw, explicit);
    if (parsed.kind === 'empty') {
      state.plMode = 'discover';
      document.querySelectorAll('#plModeSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.plMode === 'discover'));
      return loadDiscoverPlaylists('');
    }
    if (parsed.kind === 'import') {
      return loadPlaylistTracks(parsed.platform, parsed.id);
    }
    state.plMode = 'discover';
    if (parsed.platform) state.plPlatform = parsed.platform;
    document.querySelectorAll('#plModeSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.plMode === 'discover'));
    document.querySelectorAll('#plPlatformSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.plPlatform === state.plPlatform));
    loadDiscoverPlaylists(parsed.query);
  });

  // Custom Playlists create / save queue / picker modal
  $('createCustomPlForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const inp = $('newCustomPlName');
    const created = await createCustomPlaylist(inp.value);
    if (created) inp.value = '';
  });
  const saveCurrentQueue = () => {
    if (!state.queue.length) return showToast('播放队列为空');
    openPlaylistPicker(state.queue, `将当前播放队列（${state.queue.length} 首）保存为自定义播放列表`, '我的精选队列');
  };
  $('btnSaveQueueAsCustom')?.addEventListener('click', saveCurrentQueue);
  $('btnQueueToCustom')?.addEventListener('click', saveCurrentQueue);
  $('btnSmartShuffleQueue')?.addEventListener('click', () => {
    if (state.queue.length <= 2) return showToast('队列曲目不足 3 首，无需打乱');
    queueUndo.push(state.queue, state.currentIndex, '智能打乱前');
    const res = smartShuffleQueue(state.queue, state.currentIndex);
    state.queue = res.queue;
    state.currentIndex = res.currentIndex;
    renderQueueList();
    showToast(`已按歌手打散智能随机重排队列（共 ${state.queue.length} 首 · 可点「撤销」还原）`);
  });
  let djFlowMode = 'arc';
  $('btnDjSortQueue')?.addEventListener('click', () => {
    if (state.queue.length <= 2) return showToast('队列曲目少于 3 首，暂无需 DJ 编排');
    queueUndo.push(state.queue, state.currentIndex, 'DJ 能量编排前');
    const res = sortQueueByDjFlow(state.queue, state.currentIndex, djFlowMode);
    state.queue = res.queue;
    state.currentIndex = res.currentIndex;
    renderQueueList();
    const label = djFlowMode === 'arc' ? '暖场 → 高潮 → 舒缓（Live 曲线）' : '深夜渐静（助眠降能）';
    djFlowMode = djFlowMode === 'arc' ? 'wind_down' : 'arc';
    showToast(`已完成 DJ 队列编排：${label} · 再点切换模式 / 可撤销`);
  });
  $('btnAuditQueue')?.addEventListener('click', () => {
    const report = auditTrackCollection(state.queue);
    showToast(report.summary);
  });
  $('btnDedupeQueue')?.addEventListener('click', () => {
    queueUndo.push(state.queue, state.currentIndex, '跨平台去重前');
    const curTrack = state.queue[state.currentIndex];
    const exactRes = dedupeQueue(state.queue, state.currentIndex);
    const mergedList = mergeCrossPlatformTracks(exactRes.queue);
    const fuzzyMerged = Math.max(0, exactRes.queue.length - mergedList.length);
    const totalRemoved = exactRes.removedCount + fuzzyMerged;
    state.queue = mergedList;
    if (curTrack) {
      const nextIdx = state.queue.findIndex(
        (t) =>
          (t.uid && t.uid === curTrack.uid) ||
          (Array.isArray(t.alternateSources) && t.alternateSources.some((a) => a.uid === curTrack.uid)) ||
          (t.title === curTrack.title && t.artist === curTrack.artist)
      );
      state.currentIndex = nextIdx >= 0 ? nextIdx : Math.min(exactRes.currentIndex, Math.max(0, state.queue.length - 1));
    }
    renderQueueList();
    showToast(
      totalRemoved > 0
        ? `已跨平台去重移除 ${totalRemoved} 首重复曲目（附带 ${fuzzyMerged} 个备选镜像源 · 可撤销）`
        : '播放队列中暂无重复曲目'
    );
  });
  $('btnUndoQueue')?.addEventListener('click', () => {
    const prev = queueUndo.undo();
    if (!prev) return showToast('当前没有可撤销的队列变更');
    state.queue = prev.queue;
    state.currentIndex = Math.min(prev.currentIndex, Math.max(0, state.queue.length - 1));
    renderQueueList();
    showToast(`已撤销并恢复至「${prev.label}」（共 ${state.queue.length} 首）`);
  });
  $('btnCopyQueueMd')?.addEventListener('click', async () => {
    const md = formatTracklistMarkdown(state.queue, { title: 'Aether Pulse 播放队列' });
    try {
      await navigator.clipboard.writeText(md);
      showToast(`已复制 ${state.queue.length} 首曲目 Markdown 清单到剪贴板`);
    } catch {
      showToast('剪贴板写入受限，请稍后重试');
    }
  });
  $('queueSearchInput')?.addEventListener('input', () => renderQueueList());

  $('btnClosePicker')?.addEventListener('click', closePlaylistPicker);
  $('playlistPickerModal')?.addEventListener('click', (e) => {
    if (e.target === $('playlistPickerModal')) closePlaylistPicker();
  });
  $('pickerQuickCreateForm')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const nm = $('pickerNewNameInput').value.trim();
    const created = await createCustomPlaylist(nm, state.pickerTracks);
    if (created) {
      $('pickerNewNameInput').value = '';
      closePlaylistPicker();
    }
  });

  // Studio 1-Click Scene Presets & Shareable AETHER1 Scene Codes (v1.8.6)
  const applySceneConfig = (cfg, label = '自定义场景') => {
    if (!cfg) return;
    if (cfg.preset) setPresetUI(cfg.preset, true);
    if (cfg.theme) applyColorTheme(cfg.theme);
    if (cfg.cameraMode) {
      particles.setCameraMode(cfg.cameraMode);
      document.querySelectorAll('#cameraModePills [data-cam-mode]').forEach((b) => {
        b.classList.toggle('active', b.dataset.camMode === cfg.cameraMode);
      });
    }
    if (cfg.spatialMode) {
      const sp = audio.setSpatialMode(cfg.spatialMode);
      document.querySelectorAll('#spatialModePills [data-spatial]').forEach((b) => {
        b.classList.toggle('active', b.dataset.spatial === sp.mode);
      });
    }
    if (cfg.glassMode) {
      document.querySelector(`#glassModePills [data-glass-mode="${cfg.glassMode}"]`)?.click();
    }
    if (typeof cfg.lyricSculpt === 'boolean') {
      particles.setLyricSculptEnabled(cfg.lyricSculpt);
      if ($('chkLyricSculpt')) $('chkLyricSculpt').checked = cfg.lyricSculpt;
    }
    if (typeof cfg.fluidTrails === 'boolean') {
      particles.setFluidTrailsEnabled(cfg.fluidTrails);
      if ($('chkFluidTrails')) $('chkFluidTrails').checked = cfg.fluidTrails;
    }
    if (typeof cfg.prismBloom === 'boolean') {
      particles.setPrismBloomEnabled(cfg.prismBloom);
      if ($('chkPrismBloom')) $('chkPrismBloom').checked = cfg.prismBloom;
    }
    if (Number.isFinite(cfg.density)) {
      particles.setDensity(cfg.density);
      const pct = Math.round(cfg.density * 100);
      if ($('densitySlider')) $('densitySlider').value = String(pct);
      if ($('densityVal')) $('densityVal').textContent = `${pct}%`;
    }
    showToast(`已切换全氛围场景：${label}`);
  };

  $('scenePresetPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-scene]');
    if (!btn) return;
    const preset = SCENE_PRESETS[btn.dataset.scene];
    if (!preset) return;
    document.querySelectorAll('#scenePresetPills [data-scene]').forEach((b) => b.classList.toggle('active', b === btn));
    applySceneConfig(preset, preset.label);
  });

  $('btnCopySceneCode')?.addEventListener('click', async () => {
    const activeGlass = document.querySelector('#glassModePills .fx-pill.active')?.dataset?.glassMode || 'balanced';
    const code = encodeSceneCode({
      preset: PARTICLE_PRESETS[state.currentPresetIdx]?.id || 'supernova',
      theme: state.colorTheme || 'auto',
      cameraMode: particles.cameraRig?.mode || 'drift',
      spatialMode: audio.spatialMode || 'off',
      glassMode: activeGlass,
      lyricSculpt: Boolean(particles.lyricSculptEnabled),
      fluidTrails: Boolean(particles.fluidTrailsEnabled),
      prismBloom: Boolean(particles.prismBloomEnabled),
      density: particles.density,
    });
    try {
      await navigator.clipboard.writeText(code);
      showToast('已复制 AETHER1 场景分享码到剪贴板！');
    } catch {
      window.prompt('复制下方 AETHER1 场景分享码：', code);
    }
  });

  $('btnImportSceneCode')?.addEventListener('click', () => {
    const raw = window.prompt('粘贴好友分享的 AETHER1: 场景码：', '');
    if (!raw) return;
    const decoded = decodeSceneCode(raw);
    if (!decoded) {
      showToast('场景码格式无效（需以 AETHER1: 开头）');
      return;
    }
    document.querySelectorAll('#scenePresetPills [data-scene]').forEach((b) => b.classList.remove('active'));
    applySceneConfig(decoded, '已导入场景码');
  });

  // Particle presets (1-8) & Auto-Cruise
  $('presetPills').addEventListener('click', (e) => {
    const btn = e.target.closest('.fx-pill');
    if (btn) setPresetUI(btn.dataset.preset);
  });
  $('chkAutoCruise').addEventListener('change', (e) => {
    state.autoCruise = e.target.checked;
    state.autoCruiseElapsed = 0;
    choreographer.reset();
    showToast(state.autoCruise ? '已开启智能乐段导播（随主歌/蓄力/副歌爆发自动编排形态与 3D 运镜）' : '已关闭智能乐段导播');
  });

  // Color Themes & v2.0.1 Harmonious 3-Stop Custom Palette Designer
  $('themeSwatches').addEventListener('click', (e) => {
    const btn = e.target.closest('.theme-dot');
    if (btn) applyColorTheme(btn.dataset.theme);
  });
  let harmonyIdx = 0;
  const applyLiveCustomColors = () => {
    const pal = buildCustomPaletteFromHex($('customColA')?.value, $('customColB')?.value, $('customColC')?.value);
    if (!pal) return;
    state.colorTheme = 'custom';
    document.querySelectorAll('#themeSwatches .theme-dot').forEach((b) => b.classList.remove('active'));
    if ($('moodLiveBadge')) $('moodLiveBadge').hidden = true;
    applyPalette(pal);
  };
  $('customColA')?.addEventListener('input', applyLiveCustomColors);
  $('customColB')?.addEventListener('input', applyLiveCustomColors);
  $('customColC')?.addEventListener('input', applyLiveCustomColors);
  $('btnRandomPalette')?.addEventListener('click', () => {
    const mode = HARMONY_MODES[harmonyIdx++ % HARMONY_MODES.length];
    const hue = Math.floor(Math.random() * 360);
    const pal = generateHarmoniousPalette(hue, mode);
    if ($('customColA')) $('customColA').value = pal.hex[0];
    if ($('customColB')) $('customColB').value = pal.hex[1];
    if ($('customColC')) $('customColC').value = pal.hex[2];
    state.colorTheme = 'custom';
    document.querySelectorAll('#themeSwatches .theme-dot').forEach((b) => b.classList.remove('active'));
    if ($('moodLiveBadge')) $('moodLiveBadge').hidden = true;
    applyPalette(pal);
    particles.triggerBurst(0, 0, 1.15);
    showToast(`已生成随机和声星云色板（${mode} · ${pal.hex.join(' / ')}）`);
  });

  // Floating Lyric Modes & VFX Toggles
  $('lyricModePills').addEventListener('click', (e) => {
    const btn = e.target.closest('.fx-pill');
    if (!btn) return;
    document.querySelectorAll('#lyricModePills .fx-pill').forEach((b) => b.classList.toggle('active', b === btn));
    lyrics.setMode(btn.dataset.lyricMode);
    particles.triggerBurst(0, 0, 0.85);
  });
  $('chkCoverStage').addEventListener('change', (e) => {
    setCoverStageVisible(e.target.checked);
    setTimeout(updateHaloAnchorFromCover, 40);
  });
  $('btnToggleCoverStage').addEventListener('click', () => {
    setCoverStageVisible(!document.body.classList.contains('show-cover-stage'));
    setTimeout(updateHaloAnchorFromCover, 40);
  });
  $('chkTranslation').addEventListener('change', (e) => lyrics.setShowTranslation(e.target.checked));
  $('chkHalo').addEventListener('change', (e) => { vfx.showHalo = e.target.checked; });
  $('chkMeteors').addEventListener('change', (e) => { vfx.showMeteors = e.target.checked; });
  $('chkHorizon').addEventListener('change', (e) => { vfx.showHorizon = e.target.checked; });
  $('chkLyricSculpt')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    particles.setLyricSculptEnabled(on);
    savePreferencesPatch({ lyricSculpt: on });
    showToast(on ? '已开启粒子歌词成形（粒子实时聚成汉字轮廓）' : '已关闭粒子歌词成形');
  });
  $('chkFluidTrails')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    particles.setFluidTrailsEnabled(on);
    savePreferencesPatch({ fluidTrails: on });
    showToast(on ? '已开启 GPU 流体拖尾与深度散景分层' : '已切换为直出低耗渲染模式');
  });
  $('chkPrismBloom')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    particles.setPrismBloomEnabled(on);
    showToast(on ? '已开启光学玻璃棱镜色散与星芒柔焦辉光' : '已关闭后处理棱镜辉光');
  });
  $('chkTelemetryHud')?.addEventListener('change', (e) => {
    state.telemetryHudVisible = Boolean(e.target.checked);
    const hud = $('telemetryHud');
    if (hud) hud.hidden = !state.telemetryHudVisible;
    showToast(state.telemetryHudVisible ? '实时渲染遥测 HUD 已开启（快捷键 I）' : '已隐藏实时遥测 HUD');
  });
  $('chkGoniometer')?.addEventListener('change', (e) => {
    vfx.showGoniometer = Boolean(e.target.checked);
    showToast(vfx.showGoniometer ? '录音室利萨如立体声相位仪已开启（右下角实时观测 Mid/Side 声场）' : '已关闭立体声相位仪');
  });
  $('cameraModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cam-mode]');
    if (!btn) return;
    document.querySelectorAll('#cameraModePills [data-cam-mode]').forEach((b) => b.classList.toggle('active', b === btn));
    particles.setCameraMode(btn.dataset.camMode);
    showToast(`3D 运镜模式：${btn.textContent}`);
  });
  $('customSculptInput')?.addEventListener('input', (e) => {
    state.customSculptText = String(e.target.value || '').trim();
    if (state.customSculptText && $('chkLyricSculpt')) {
      $('chkLyricSculpt').checked = true;
      particles.setLyricSculptEnabled(true);
    }
  });

  $('densitySlider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    $('densityVal').textContent = `${pct}%`;
    $('densitySlider')?.setAttribute('aria-valuetext', `${pct}%`);
    particles.setDensity(pct / 100);
  });
  $('beatGainSlider').addEventListener('input', (e) => {
    const pct = Number(e.target.value);
    $('beatGainVal').textContent = `${pct}%`;
    $('beatGainSlider')?.setAttribute('aria-valuetext', `${pct}%`);
    audio.setBeatGain(pct / 100);
  });

  // Apple iOS 26 / macOS Tahoe Style Liquid Glass Material Controls (Mode + Strength + Opacity)
  const applyGlassSettings = ({ strength, opacity, mode = null, persist = false } = {}) => {
    const root = document.documentElement.style;
    const s = Math.max(15, Math.min(100, Number(strength ?? $('glassStrengthSlider').value)));
    const o = Math.max(8, Math.min(82, Number(opacity ?? $('glassOpacitySlider').value)));

    // Map strength (15..100%) -> budgeted blur (8px..28px, default 58% = 18px), optical saturation (140%..210%), specular rim (0.20..0.55)
    const blurPx = Math.round(8 + ((s - 15) / 85) * 20);
    const satPct = Math.round(140 + (s / 100) * 70);
    const spec = (0.20 + (s / 100) * 0.35).toFixed(2);
    const sheen = (0.10 + (s / 100) * 0.22).toFixed(2);
    const borderA = (0.14 + (s / 100) * 0.18).toFixed(2);
    const alpha = (o / 100).toFixed(2);
    const strongAlpha = Math.min(0.94, o / 100 + 0.36).toFixed(2);

    state.glassBlurRawPx = blurPx;
    root.setProperty('--glass-sat', `${satPct}%`);
    root.setProperty('--glass-spec', spec);
    root.setProperty('--glass-sheen', sheen);
    root.setProperty('--glass-border-alpha', borderA);
    root.setProperty('--glass-alpha', alpha);
    root.setProperty('--glass-strong-alpha', strongAlpha);
    applyGlassBlurCap(state.resolvedPerfTier);

    $('glassStrengthSlider').value = String(s);
    $('glassStrengthSlider').setAttribute('aria-valuetext', `${s}%`);
    $('glassStrengthVal').textContent = `${s}%`;
    $('glassOpacitySlider').value = String(o);
    $('glassOpacitySlider').setAttribute('aria-valuetext', `${o}%`);
    $('glassOpacityVal').textContent = `${o}%`;

    if (mode) {
      document.querySelectorAll('#glassModePills .fx-pill').forEach((b) => {
        b.classList.toggle('active', b.dataset.glassMode === mode);
      });
    }
    if (persist) {
      fetch('/api/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ glassStrength: s, glassOpacity: o, glassMode: mode || 'custom' }),
      }).catch(() => {});
    }
  };

  $('glassModePills').addEventListener('click', (e) => {
    const btn = e.target.closest('.fx-pill');
    if (!btn) return;
    const m = btn.dataset.glassMode;
    const presets = {
      clear: { strength: 42, opacity: 16, label: '清透' },
      balanced: { strength: 58, opacity: 38, label: '标准' },
      tinted: { strength: 86, opacity: 68, label: '雾面' },
    };
    const cfg = presets[m];
    if (cfg) {
      applyGlassSettings({ strength: cfg.strength, opacity: cfg.opacity, mode: m, persist: true });
      showToast(`已切换：${cfg.label}`);
    }
  });
  $('glassStrengthSlider').addEventListener('input', () => applyGlassSettings({ mode: 'custom' }));
  $('glassStrengthSlider').addEventListener('change', () => applyGlassSettings({ mode: 'custom', persist: true }));
  $('glassOpacitySlider').addEventListener('input', () => applyGlassSettings({ mode: 'custom' }));
  $('glassOpacitySlider').addEventListener('change', () => applyGlassSettings({ mode: 'custom', persist: true }));
  state._applyGlassSettings = applyGlassSettings;

  // Playback Bar Quality Selector Popover
  const closeQualityMenu = (restoreFocus = false) => {
    const menu = $('qualityMenu');
    if (!menu?.classList.contains('open')) return;
    menu.classList.remove('open');
    menu.setAttribute('aria-hidden', 'true');
    $('btnQuality')?.setAttribute('aria-expanded', 'false');
    if (restoreFocus) $('btnQuality')?.focus?.();
  };
  $('btnQuality').addEventListener('click', (e) => {
    e.stopPropagation();
    const menu = $('qualityMenu');
    const willOpen = !menu.classList.contains('open');
    menu.classList.toggle('open', willOpen);
    menu.setAttribute('aria-hidden', willOpen ? 'false' : 'true');
    $('btnQuality')?.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    if (willOpen) {
      void menu.offsetHeight;
      (menu.querySelector('.q-option.active') || menu.querySelector('.q-option'))?.focus?.();
    }
  });
  $('qualityMenu').addEventListener('click', (e) => {
    const opt = e.target.closest('.q-option');
    if (opt) switchAudioQuality(opt.dataset.quality);
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('#qualityWrap')) {
      closeQualityMenu(false);
    }
  });

  // Desktop Always-On-Top Floating Lyrics
  $('btnPipLyrics').addEventListener('click', async () => {
    try {
      if (window.aetherDesktop?.isDesktop) {
        const opened = await window.aetherDesktop.toggleDesktopLyrics();
        $('btnPipLyrics').classList.toggle('active', opened);
        showToast(opened ? '原生透明桌面悬浮词已开启（悬停可拖动/锁定穿透）' : '桌面悬浮歌词已关闭');
        return;
      }
      const opened = await lyrics.openDesktopPip({
        onTogglePlay: togglePlay,
        onNext: () => playNext(false),
        onPrev: playPrev,
      });
      $('btnPipLyrics').classList.toggle('active', opened);
      showToast(opened ? '桌面悬浮歌词窗已开启，可置顶拖动至任意桌面角落' : '桌面悬浮歌词窗已关闭');
    } catch (err) {
      showToast(`无法打开悬浮窗: ${err.message}`);
    }
  });

  // Electron Desktop Window Controls (Windows / macOS)
  if (window.aetherDesktop?.isDesktop) {
    document.body.classList.add('is-desktop');
    if (window.aetherDesktop.platform === 'darwin') {
      document.body.classList.add('is-macos');
    }
    $('btnWinMin')?.addEventListener('click', () => window.aetherDesktop.windowMinimize());
    $('btnWinMax')?.addEventListener('click', () => window.aetherDesktop.windowMaximize());
    $('btnWinClose')?.addEventListener('click', () => window.aetherDesktop.windowClose());
    window.aetherDesktop.onLyricsToggled?.((isOpen) => {
      $('btnPipLyrics').classList.toggle('active', Boolean(isOpen));
    });
    window.aetherDesktop.onCommand?.((cmd) => {
      if (cmd === 'togglePlay') togglePlay();
      else if (cmd === 'next') playNext(false);
      else if (cmd === 'prev') playPrev();
      else if (cmd === 'checkUpdate') inAppUpdater?.checkNow();
      else if (cmd === 'toggleWallpaperMode') setWallpaperMode(!state.wallpaperMode);
    });
    window.aetherDesktop.onPowerState?.((phase) => {
      if (phase === 'paused') {
        state.powerPaused = true;
        stopRenderLoop();
      } else if (phase === 'resumed') {
        state.powerPaused = false;
        try {
          particles.resize();
          vfx.resize();
        } catch {
          // ignore resize on wake
        }
        resumeRenderLoop();
      }
    });
  }

  // Zen mode
  const toggleZen = () => {
    document.body.classList.toggle('zen-mode');
    setTimeout(updateHaloAnchorFromCover, 380);
  };
  $('btnZenMode').addEventListener('click', toggleZen);
  $('zenExitBtn').addEventListener('click', toggleZen);

  // Playback controls
  $('btnPlay').addEventListener('click', togglePlay);
  $('btnNext').addEventListener('click', () => playNext(false));
  $('btnPrev').addEventListener('click', playPrev);

  $('btnLoopMode').addEventListener('click', () => {
    const modes = ['list', 'single', 'shuffle'];
    const icons = { list: '⟳', single: '🔂', shuffle: '🔀' };
    const names = { list: '列表循环', single: '单曲循环', shuffle: '随机漫游' };
    state.loopMode = modes[(modes.indexOf(state.loopMode) + 1) % modes.length];
    $('btnLoopMode').textContent = icons[state.loopMode];
    $('btnLoopMode').title = names[state.loopMode];
    showToast(`播放模式: ${names[state.loopMode]}`);
  });

  $('volumeSlider').addEventListener('input', (e) => {
    const pct = Math.max(0, Math.min(100, Math.round(Number(e.target.value) || 0)));
    audio.setVolume(pct / 100);
    syncVolumeAria(pct);
    announcePlayback(`音量 ${pct}%`, { key: 'volume', minIntervalMs: 450 });
  });

  const seekFromPointer = (e, announce = false) => {
    const rect = $('progressTrack').getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const track = state.queue[state.currentIndex];
    const dur = audio.getDuration(track?.duration || 0);
    if (dur > 0) {
      const targetSec = ratio * dur;
      audio.seek(targetSec);
      syncProgressAria(targetSec, dur);
      if (announce) announcePlayback(`播放进度 ${formatTime(targetSec)} / ${formatTime(dur)}`, { key: 'seek', minIntervalMs: 500 });
    }
  };
  let scrubbing = false;
  $('progressTrack').addEventListener('pointerdown', (e) => { scrubbing = true; seekFromPointer(e, false); });
  window.addEventListener('pointermove', (e) => { if (scrubbing) seekFromPointer(e, false); });
  window.addEventListener('pointerup', (e) => {
    if (!scrubbing) return;
    scrubbing = false;
    seekFromPointer(e, true);
  });
  $('progressTrack').addEventListener('keydown', (e) => {
    const track = state.queue[state.currentIndex];
    const dur = audio.getDuration(track?.duration || 0);
    if (dur <= 0) return;
    let cur = audio.getCurrentTime();
    if (e.key === 'ArrowRight') cur += 5;
    else if (e.key === 'ArrowLeft') cur -= 5;
    else if (e.key === 'Home') cur = 0;
    else if (e.key === 'End') cur = dur;
    else return;
    e.preventDefault();
    cur = Math.max(0, Math.min(dur, cur));
    audio.seek(cur);
    syncProgressAria(cur, dur);
    announcePlayback(`播放进度 ${formatTime(cur)} / ${formatTime(dur)}`, { key: 'seek', minIntervalMs: 500 });
  });

  $('btnCrossMatch').addEventListener('click', () => tryCrossPlatformMatch());
  $('btnBurstNow').addEventListener('click', () => {
    particles.triggerBurst(0, 0, 1.65);
    vfx.onBeat(1.55);
  });

  // Account Modal
  let accountModalReturnFocusEl = null;
  const openModal = () => {
    const modal = $('accountModal');
    if (!modal.classList.contains('open') && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      accountModalReturnFocusEl = document.activeElement;
    }
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    void modal.offsetHeight;
    $('btnCloseModal')?.focus?.();
  };
  const closeModal = (restoreFocus = true) => {
    const modal = $('accountModal');
    if (!modal.classList.contains('open')) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    clearInterval(state.ncmQrTimer);
    clearInterval(state.qqQrTimer);
    clearInterval(state.kgQrTimer);
    const target =
      accountModalReturnFocusEl && accountModalReturnFocusEl.isConnected && accountModalReturnFocusEl.offsetParent !== null
        ? accountModalReturnFocusEl
        : $('btnAccounts');
    accountModalReturnFocusEl = null;
    if (restoreFocus) target?.focus?.();
  };
  $('btnAccounts').addEventListener('click', openModal);
  $('btnCloseModal').addEventListener('click', () => closeModal(true));
  $('accountModal').addEventListener('click', (e) => { if (e.target === $('accountModal')) closeModal(true); });

  $('btnNcmQr').addEventListener('click', startNeteaseQr);
  $('btnQqQr').addEventListener('click', startQQQr);
  $('btnKgQr')?.addEventListener('click', startKugouQr);

  $('btnNcmSaveConfig').addEventListener('click', async () => {
    const cookie = $('ncmCookieInput').value.trim();
    const apiBase = $('ncmApiBaseInput').value.trim();
    const res = await fetch('/api/auth/netease/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ cookie, apiBase }),
    }).then((r) => r.json());
    if (res.error) return showToast(`保存失败: ${res.error}`);
    if (res.state) applyServerState(res.state);
    showToast(res.profile ? `网易云已绑定: ${res.profile.nickname}` : '网易云配置已保存');
  });
  $('btnNcmLogout').addEventListener('click', async () => {
    const res = await fetch('/api/auth/netease/logout', { method: 'POST' }).then((r) => r.json());
    if (res.state) applyServerState(res.state);
    showToast('已断开网易云关联');
  });
  $('btnQqSaveConfig').addEventListener('click', async () => {
    const uin = $('qqUinInput').value.trim();
    const cookie = $('qqCookieInput').value.trim();
    const apiBase = $('qqApiBaseInput').value.trim();
    const res = await fetch('/api/auth/qq/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ uin, cookie, apiBase }),
    }).then((r) => r.json());
    if (res.error) return showToast(`保存失败: ${res.error}`);
    if (res.state) applyServerState(res.state);
    showToast(res.profile ? `QQ音乐已绑定: ${res.profile.nickname}` : 'QQ音乐配置已保存');
  });
  $('btnQqLogout').addEventListener('click', async () => {
    const res = await fetch('/api/auth/qq/logout', { method: 'POST' }).then((r) => r.json());
    if (res.state) applyServerState(res.state);
    showToast('已断开 QQ 音乐关联');
  });
  $('btnKgSaveConfig')?.addEventListener('click', async () => {
    const userid = $('kgUserIdInput').value.trim();
    const rawTok = $('kgCookieInput').value.trim();
    const apiBase = $('kgApiBaseInput').value.trim();
    const isCookie = rawTok.includes('=');
    const res = await fetch('/api/auth/kugou/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userid,
        cookie: isCookie ? rawTok : '',
        token: isCookie ? '' : rawTok,
        apiBase,
      }),
    }).then((r) => r.json());
    if (res.error) return showToast(`保存失败: ${res.error}`);
    if (res.state) applyServerState(res.state);
    showToast(res.profile ? `酷狗音乐已绑定: ${res.profile.nickname}` : '酷狗音乐配置已保存');
  });
  $('btnKgLogout')?.addEventListener('click', async () => {
    const res = await fetch('/api/auth/kugou/logout', { method: 'POST' }).then((r) => r.json());
    if (res.state) applyServerState(res.state);
    showToast('已断开酷狗音乐关联');
  });
  $('chkAutoCrossMatch').addEventListener('change', async (e) => {
    await fetch('/api/preferences', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ autoCrossMatch: e.target.checked }),
    });
  });
  $('btnSyncAllPlaylists').addEventListener('click', () => {
    closeModal();
    state.plMode = 'linked';
    document.querySelectorAll('#plModeSwitch .seg-btn').forEach((b) => b.classList.toggle('active', b.dataset.plMode === 'linked'));
    openDrawer('playlists');
    loadUserPlaylists();
  });

  // iOS / Remote Gateway Config & Per-Device Session Reset
  if ($('gatewayBaseInput')) {
    const savedCustom = (() => {
      try {
        return (localStorage.getItem(GATEWAY_KEY) || '').trim();
      } catch {
        return '';
      }
    })();
    $('gatewayBaseInput').value = savedCustom;
    if (DEFAULT_PUBLIC_GATEWAY) {
      $('gatewayBaseInput').placeholder = `内置默认公网网关: ${DEFAULT_PUBLIC_GATEWAY}`;
    }
    $('btnSaveGateway')?.addEventListener('click', async () => {
      const val = normalizeGatewayUrl($('gatewayBaseInput').value);
      $('gatewayBaseInput').value = val;
      try {
        if (val) localStorage.setItem(GATEWAY_KEY, val);
        else localStorage.removeItem(GATEWAY_KEY);
      } catch {
        // ignore storage quota
      }
      const targetLabel = val || DEFAULT_PUBLIC_GATEWAY || window.location.origin;
      try {
        const health = await fetch('/api/health').then((r) => r.json());
        if (health?.directMobile) {
          showToast('📱 已切换回手机直连互联网模式（免电脑/免服务器）');
        } else if (health?.ok) {
          showToast(`✅ 网关连通成功: ${targetLabel}`);
        } else {
          showToast(`已保存网关: ${targetLabel}`);
        }
      } catch {
        showToast(`⚠ 已保存网关 ${targetLabel}，但暂无法连通（请确认电脑网关已启动且 3920 端口已放行）`);
      }
      await fetchInitialState();
    });
    $('btnClearAllAuth')?.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/auth/clear-all', { method: 'POST' }).then((r) => r.json());
        if (res.state) applyServerState(res.state);
        else await fetchInitialState();
        showToast('已清除全部三平台账号登录态（歌单、收藏与历史完整保留）');
      } catch (err) {
        showToast(`清除登录态失败: ${err.message}`);
      }
    });
    $('btnResetSession')?.addEventListener('click', async () => {
      try {
        const res = await fetch('/api/session/reset', { method: 'POST' }).then((r) => r.json());
        rotateSessionId();
        if (res.state) applyServerState(res.state);
        else await fetchInitialState();
        showToast('已清空当前设备的三平台登录态并生成全新隔离会话');
      } catch (err) {
        showToast(`清空会话失败: ${err.message}`);
      }
    });
  }

  // iOS Mobile Bottom Sheet FX Controls & Cover Swipe Track Navigation
  const fxRail = $('fxRail');
  let fxSheetReturnFocusEl = null;
  const openFxSheet = () => {
    if (!fxRail) return;
    if (!fxRail.classList.contains('sheet-open') && document.activeElement instanceof HTMLElement && document.activeElement !== document.body) {
      fxSheetReturnFocusEl = document.activeElement;
    }
    fxRail.classList.add('sheet-open');
    fxRail.setAttribute('role', 'dialog');
    fxRail.setAttribute('aria-modal', 'true');
    $('btnMobileFx')?.classList.add('active');
    void fxRail.offsetHeight;
    const focusTarget = $('btnCloseFxSheet') || fxRail.querySelector('button:not([disabled])');
    focusTarget?.focus?.();
    if (document.activeElement !== focusTarget) {
      setTimeout(() => {
        if (fxRail.classList.contains('sheet-open')) focusTarget?.focus?.();
      }, 20);
    }
  };
  const closeFxSheet = (restoreFocus = false) => {
    if (!fxRail?.classList.contains('sheet-open')) return;
    fxRail.classList.remove('sheet-open');
    fxRail.setAttribute('role', 'region');
    fxRail.removeAttribute('aria-modal');
    $('btnMobileFx')?.classList.remove('active');
    const target =
      fxSheetReturnFocusEl && fxSheetReturnFocusEl.isConnected && fxSheetReturnFocusEl.offsetParent !== null
        ? fxSheetReturnFocusEl
        : $('btnMobileFx');
    fxSheetReturnFocusEl = null;
    if (restoreFocus) target?.focus?.();
  };
  $('btnMobileFx')?.addEventListener('click', () => {
    if (fxRail?.classList.contains('sheet-open')) closeFxSheet(true);
    else openFxSheet();
  });
  $('btnCloseFxSheet')?.addEventListener('click', () => closeFxSheet(true));

  // Android / Mobile Landscape Immersive Cinema Mode (One-Tap Toggle + Auto-Hide HUD + Native Rotation)
  const scheduleLandscapeHudHide = () => {
    clearTimeout(state.lsHudTimer);
    document.body.classList.remove('ls-hud-hidden');
    if (!state.landscapeImmersive) return;
    state.lsHudTimer = setTimeout(() => {
      if (
        state.landscapeImmersive &&
        !$('libraryDrawer')?.classList.contains('open') &&
        !$('fxRail')?.classList.contains('sheet-open') &&
        !$('accountModal')?.classList.contains('open') &&
        !inAppUpdater?.isOpen()
      ) {
        document.body.classList.add('ls-hud-hidden');
      }
    }, 4200);
  };

  const setLandscapeImmersive = async (enabled, { silent = false } = {}) => {
    state.landscapeImmersive = Boolean(enabled);
    document.body.classList.toggle('landscape-immersive', state.landscapeImmersive);
    $('btnLandscapeMode')?.classList.toggle('active', state.landscapeImmersive);
    if ($('btnLandscapeMode')) {
      $('btnLandscapeMode').textContent = state.landscapeImmersive ? '⛶ 竖屏' : '⛶ 横屏';
    }
    if (state.landscapeImmersive) {
      triggerNativeHaptic('medium');
      closeDrawer();
      fxRail?.classList.remove('sheet-open');
      $('btnMobileFx')?.classList.remove('active');
      if (window.AetherNative?.setLandscapeImmersive) {
        window.AetherNative.setLandscapeImmersive(true);
      } else if (window.AetherIOS?.setLandscapeImmersive) {
        window.AetherIOS.setLandscapeImmersive(true);
      } else {
        try { await document.documentElement.requestFullscreen?.(); } catch { /* ignore */ }
        try { await screen.orientation?.lock?.('landscape'); } catch { /* ignore */ }
      }
      scheduleLandscapeHudHide();
      if (!silent) showToast('已进入横屏沉浸剧场 · 轻触画面可呼出/隐藏控制栏');
    } else {
      triggerNativeHaptic('light');
      clearTimeout(state.lsHudTimer);
      document.body.classList.remove('ls-hud-hidden');
      if (window.AetherNative?.setLandscapeImmersive) {
        window.AetherNative.setLandscapeImmersive(false);
      } else if (window.AetherIOS?.setLandscapeImmersive) {
        window.AetherIOS.setLandscapeImmersive(false);
      } else {
        try { screen.orientation?.unlock?.(); } catch { /* ignore */ }
        try { if (document.fullscreenElement) await document.exitFullscreen?.(); } catch { /* ignore */ }
      }
      if (!silent) showToast('已退出横屏沉浸模式');
    }
    setTimeout(() => {
      particles.resize();
      vfx.resize();
      updateHaloAnchorFromCover();
    }, 260);
  };

  $('btnLandscapeMode')?.addEventListener('click', () => setLandscapeImmersive(!state.landscapeImmersive));
  $('landscapeExitBtn')?.addEventListener('click', () => setLandscapeImmersive(false));

  // Tap anywhere on empty stage in landscape immersive mode to toggle/reveal HUD cleanly
  window.addEventListener('pointerdown', (e) => {
    if (!state.landscapeImmersive) return;
    if (e.target.closest('button, input, select, a, .library-drawer, .fx-rail, .modal-backdrop')) {
      scheduleLandscapeHudHide();
      return;
    }
    if (document.body.classList.contains('ls-hud-hidden')) {
      scheduleLandscapeHudHide();
    } else {
      clearTimeout(state.lsHudTimer);
      document.body.classList.add('ls-hud-hidden');
    }
  });

  // Auto-adapt when user physically rotates phone into landscape!
  const onOrientationAdapt = () => {
    const isPhoneLandscape = window.innerWidth > window.innerHeight && window.innerHeight <= 560;
    const hasNativeRot = Boolean(window.AetherNative?.setLandscapeImmersive || window.AetherIOS?.setLandscapeImmersive);
    if (isPhoneLandscape && !state.landscapeImmersive) {
      document.body.classList.add('landscape-immersive');
      state.landscapeImmersive = true;
      if ($('btnLandscapeMode')) $('btnLandscapeMode').textContent = '⛶ 竖屏';
      scheduleLandscapeHudHide();
    } else if (!isPhoneLandscape && state.landscapeImmersive && !hasNativeRot) {
      document.body.classList.remove('landscape-immersive', 'ls-hud-hidden');
      state.landscapeImmersive = false;
      if ($('btnLandscapeMode')) $('btnLandscapeMode').textContent = '⛶ 横屏';
    }
    particles.resize();
    vfx.resize();
    updateHaloAnchorFromCover();
  };
  window.addEventListener('orientationchange', () => setTimeout(onOrientationAdapt, 180));

  // Android Widget + iOS Lock-Screen / Dynamic Island / AirPods Native Playback Bridge
  window.__aetherWidgetCommand = (cmd) => {
    if (cmd === 'toggle') togglePlay();
    else if (cmd === 'play') audio.play().catch(() => {});
    else if (cmd === 'pause') audio.pause();
    else if (cmd === 'next') playNext(false);
    else if (cmd === 'prev') playPrev();
  };
  window.__aetherSeekTo = (sec) => {
    if (typeof sec === 'number' && !Number.isNaN(sec)) {
      audio.seek(Math.max(0, sec));
      syncAndroidHomeWidget(true);
    }
  };

  // Android / HarmonyOS hardware back gesture hook (close overlays / exit landscape before backgrounding)
  window.__aetherHandleBack = () => {
    if (inAppUpdater?.isOpen()) {
      inAppUpdater.closeModal();
      return true;
    }
    if (state.landscapeImmersive) {
      setLandscapeImmersive(false, { silent: true });
      return true;
    }
    if ($('commandPaletteModal')?.classList.contains('open')) {
      $('btnCloseCommandPalette')?.click();
      return true;
    }
    if ($('lyricSyncerModal')?.classList.contains('open')) {
      $('btnCloseLyricSyncer')?.click();
      return true;
    }
    if ($('insightsModal')?.classList.contains('open')) {
      closeInsightsModal();
      return true;
    }
    if ($('studioModal')?.classList.contains('open')) {
      closeStudioModal();
      return true;
    }
    if ($('lanConfirmModal')?.classList.contains('open')) {
      $('btnLanConfirmReject')?.click();
      return true;
    }
    if ($('lanSyncModal')?.classList.contains('open')) {
      closeLanSyncModal();
      return true;
    }
    if ($('accountModal')?.classList.contains('open')) {
      closeModal();
      return true;
    }
    if ($('playlistPickerModal')?.classList.contains('open')) {
      closePlaylistPicker();
      return true;
    }
    if ($('qualityMenu')?.classList.contains('open')) {
      $('qualityMenu').classList.remove('open');
      $('qualityMenu').setAttribute('aria-hidden', 'true');
      return true;
    }
    if (fxRail?.classList.contains('sheet-open')) {
      fxRail.classList.remove('sheet-open');
      $('btnMobileFx')?.classList.remove('active');
      return true;
    }
    if ($('libraryDrawer')?.classList.contains('open')) {
      $('btnCloseDrawer')?.click();
      return true;
    }
    if (document.body.classList.contains('zen-mode')) {
      toggleZen();
      return true;
    }
    return false;
  };

  // Touch horizontal swipe on cover showcase -> Prev / Next track (iOS tactile gesture!)
  let touchStartX = 0;
  let touchStartY = 0;
  $('coverShowcase')?.addEventListener('touchstart', (e) => {
    const t = e.touches?.[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  }, { passive: true });
  $('coverShowcase')?.addEventListener('touchend', (e) => {
    const t = e.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) > 54 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      if (dx < 0) playNext(false);
      else playPrev();
    }
  }, { passive: true });

  // iOS Lock-Screen & Dynamic Island MediaSession Controls
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.setActionHandler('play', () => audio.play());
      navigator.mediaSession.setActionHandler('pause', () => audio.pause());
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrev());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') audio.seek(details.seekTime);
      });
    } catch {
      // ignore unsupported handlers
    }
  }

  // Android / HarmonyOS AudioFocus transient ducking bridge
  window.__aetherAudioDuck = (ducked) => {
    audio.setAudioDuck(Boolean(ducked));
  };

  // Performance Tiers (Auto / Ultra / Balanced / Eco)
  $('perfTierPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-perf-tier]');
    if (!btn) return;
    applyPerformanceTier(btn.dataset.perfTier, { persist: true, announce: true });
  });

  // 5-Band EQ Presets & Manual Sliders
  $('eqPresetPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-eq]');
    if (!btn) return;
    const res = audio.setEqPreset(btn.dataset.eq);
    syncEqUI(res.preset, res.gains);
    savePreferencesPatch({ eqPreset: res.preset, eqGains: res.gains });
    showToast(`均衡器已切换：${EQ_PRESETS[res.preset]?.name || '原声'}`);
  });
  $('spatialModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-spatial]');
    if (!btn) return;
    const sp = audio.setSpatialMode(btn.dataset.spatial);
    document.querySelectorAll('#spatialModePills [data-spatial]').forEach((b) => {
      b.classList.toggle('active', b.dataset.spatial === sp.mode);
    });
    savePreferencesPatch({ spatialMode: sp.mode });
    showToast(`3D 空间声场：${SPATIAL_PRESETS[sp.mode]?.label || '原声'}`);
  });
  $('ambientMixerPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ambient]');
    if (!btn) return;
    const id = btn.dataset.ambient;
    const lv = audio.toggleAmbientChannel(id);
    btn.classList.toggle('active', lv > 0.01);
    const label = AMBIENT_CHANNELS[id]?.label || id;
    showToast(lv > 0.01 ? `已叠加氛围音景：${label}（零外链实时合成）` : `已关闭氛围音景：${label}`);
  });
  $('vocalModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-vocal]');
    if (!btn) return;
    const res = audio.setVocalMode(btn.dataset.vocal);
    document.querySelectorAll('#vocalModePills [data-vocal]').forEach((b) => {
      b.classList.toggle('active', b.dataset.vocal === res.mode);
    });
    showToast(`实时人声处理：${VOCAL_MODES[res.mode]?.label || '原唱'}`);
  });
  $('tapeModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-tape]');
    if (!btn) return;
    const res = audio.setTapeMode(btn.dataset.tape);
    document.querySelectorAll('#tapeModePills [data-tape]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tape === res.mode);
    });
    document.querySelectorAll('#spatialModePills [data-spatial]').forEach((b) => {
      b.classList.toggle('active', b.dataset.spatial === audio.spatialMode);
    });
    const semiTxt = res.semitones ? ` (${res.semitones > 0 ? '+' : ''}${res.semitones} 半音)` : '';
    showToast(`磁带风格已切换：${TAPE_MODES[res.mode]?.label || '原速原调'}${semiTxt}`);
  });
  $('binauralModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-binaural]');
    if (!btn) return;
    const mode = btn.dataset.binaural;
    const spec = audio.setBinauralMode(mode);
    document.querySelectorAll('#binauralModePills [data-binaural]').forEach((b) => {
      b.classList.toggle('active', b.dataset.binaural === spec.mode);
    });
    const meta = BINAURAL_MODES[spec.mode] || BINAURAL_MODES.off;
    showToast(spec.mode === 'off' ? '已关闭双耳脑波节拍' : `双耳脑波已开启：${meta.desc}（L ${spec.leftHz}Hz / R ${spec.rightHz}Hz）`);
  });

  $('crossfeedModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-crossfeed]');
    if (!btn) return;
    const p = audio.setCrossfeedMode(btn.dataset.crossfeed);
    document.querySelectorAll('#crossfeedModePills [data-crossfeed]').forEach((b) => {
      b.classList.toggle('active', b.dataset.crossfeed === p.id);
    });
    savePreferencesPatch({ crossfeedMode: p.id });
    showToast(p.id === 'off' ? '已关闭耳机自然串音' : `耳机 BS2B 串音：${p.desc}`);
  });

  $('stereoWidthPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-width]');
    if (!btn) return;
    const p = audio.setStereoWidthMode(btn.dataset.width);
    document.querySelectorAll('#stereoWidthPills [data-width]').forEach((b) => {
      b.classList.toggle('active', b.dataset.width === p.id);
    });
    savePreferencesPatch({ stereoWidthMode: p.id });
    showToast(`声场宽度已切换：${p.label} · ${p.desc}`);
  });

  // v2.6.3 Constant-Headroom L/R Stereo Balance & Output Sink Switcher
  $('balanceSlider')?.addEventListener('input', (e) => {
    const pan = (Number(e.target.value) || 0) / 100;
    const g = audio.setChannelBalance(pan);
    if ($('balanceVal')) $('balanceVal').textContent = g.label;
    $('balanceSlider')?.setAttribute('aria-valuetext', g.label);
  });
  $('balanceVal')?.addEventListener('click', () => {
    if ($('balanceSlider')) { $('balanceSlider').value = '0'; $('balanceSlider').setAttribute('aria-valuetext', '居中 C'); }
    const g = audio.setChannelBalance(0);
    if ($('balanceVal')) $('balanceVal').textContent = g.label;
    showToast('左右声道平衡已复位居中 C');
  });
  $('tiltSlider')?.addEventListener('input', (e) => {
    const db = (Number(e.target.value) || 0) / 10;
    const p = audio.setToneTiltDb(db);
    if ($('tiltVal')) $('tiltVal').textContent = p.label;
    $('tiltSlider')?.setAttribute('aria-valuetext', p.label);
  });
  $('tiltVal')?.addEventListener('click', () => {
    if ($('tiltSlider')) { $('tiltSlider').value = '0'; $('tiltSlider').setAttribute('aria-valuetext', '平直 0.0dB'); }
    const p = audio.setToneTiltDb(0);
    if ($('tiltVal')) $('tiltVal').textContent = p.label;
    showToast('母带音色倾斜已复位平直 0.0dB');
  });
  const refreshAudioOutputDevices = async (silent = false) => {
    const sel = $('audioOutputSelect');
    if (!sel || !navigator.mediaDevices?.enumerateDevices) {
      if (!silent) showToast('当前环境不支持切换自定义输出设备，将沿用系统默认输出');
      return;
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const outputs = normalizeOutputDevices(devices);
      const prev = sel.value;
      sel.innerHTML = outputs
        .map((d) => `<option value="${escapeHtml(d.deviceId)}">${escapeHtml(d.label)}</option>`)
        .join('');
      if (outputs.some((d) => d.deviceId === prev)) sel.value = prev;
      if (!silent) showToast(`已检测到 ${Math.max(1, outputs.length - 1)} 台音频输出设备`);
    } catch {
      if (!silent) showToast('无法枚举音频输出设备');
    }
  };
  $('btnRefreshAudioOutputs')?.addEventListener('click', () => refreshAudioOutputDevices(false));
  $('audioOutputSelect')?.addEventListener('change', async (e) => {
    const sinkId = e.target.value || '';
    try {
      const res = await audio.setOutputSinkId(sinkId);
      const label = e.target.selectedOptions?.[0]?.textContent || '系统默认音频输出';
      showToast(
        res.supported
          ? `音频输出已切换至：${label}`
          : '当前浏览器内核未开放 AudioContext.setSinkId，请在系统声音设置中切换输出设备'
      );
    } catch (err) {
      showToast(`切换输出设备失败：${err?.message || '权限受限'}`);
    }
  });
  scheduleIdleBootTask(() => refreshAudioOutputDevices(true));

  $('autoEqSelect')?.addEventListener('change', (e) => {
    const id = e.target.value || 'off';
    const prof = resolveAutoEqProfile(id);
    const gains = blendAutoEqWithUserEq([0, 0, 0, 0, 0], prof.id, 1.0);
    audio.setEqGains(gains, prof.id === 'off' ? 'flat' : 'custom');
    syncEqSliders(gains);
    savePreferencesPatch({ autoEqProfile: prof.id, eqGains: gains });
    showToast(prof.id === 'off' ? '已恢复原声平直曲线' : `已应用 ${prof.label}：${prof.desc}`);
  });

  $('breathingModePills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-breath]');
    if (!btn) return;
    const mode = btn.dataset.breath;
    const badge = $('breathingCoachBadge');
    document.querySelectorAll('#breathingModePills [data-breath]').forEach((b) => b.classList.remove('active'));
    if (mode === 'stop') {
      breathingCoach.stop();
      if (badge) badge.hidden = true;
      showToast('呼吸引导已停止');
      return;
    }
    const st = breathingCoach.start(mode);
    btn.classList.add('active');
    if (badge) {
      badge.hidden = false;
      badge.textContent = `${st.label.split('·')[0].trim()} ${st.remainingSec.toFixed(1)}s`;
    }
    showToast(`呼吸引导已启动：${BREATHING_PRESETS[mode]?.desc || st.label}`);
  });

  $('focusTimerPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-focus]');
    if (!btn) return;
    const mode = btn.dataset.focus;
    const badge = $('focusTimerBadge');
    clearInterval(focusTimerInterval);
    focusTimerInterval = null;
    document.querySelectorAll('#focusTimerPills [data-focus]').forEach((b) => b.classList.remove('active'));
    if (mode === 'stop') {
      focusTimer.stop();
      if (badge) badge.hidden = true;
      showToast('番茄专注计时已停止');
      return;
    }
    const snap = focusTimer.start(mode);
    btn.classList.add('active');
    if (badge) {
      badge.hidden = false;
      badge.textContent = `专注 ${snap.formatted}`;
    }
    audio.ensureContext();
    showToast(`已开启番茄专注：${FOCUS_PRESETS[mode]?.label || mode}（结束将响起空灵水晶提示音）`);
    focusTimerInterval = setInterval(() => {
      const next = focusTimer.tick(1);
      if (badge) {
        badge.textContent = `${next.phase === 'break' ? '休息' : '专注'} ${next.formatted}`;
      }
      if (next.transitioned) {
        audio.ensureContext();
        playFocusCrystalChime(audio.ctx, audio.masterGain, next.event);
        particles.triggerBurst(0, 0, 1.5);
        showToast(
          next.event === 'focus_complete'
            ? `已完成第 ${next.completedFocusCycles} 轮专注！进入休息 ${next.formatted}`
            : `休息结束，开启新一轮专注 ${next.formatted}`
        );
      }
    }, 1000);
  });
  $('eqBandsGrid')?.addEventListener('input', (e) => {
    const slider = e.target.closest('.eq-band-slider');
    if (!slider) return;
    const idx = Number(slider.dataset.band);
    const val = Number(slider.value);
    audio.setEqBand(idx, val);
    syncEqUI('custom', audio.eqGains);
  });
  $('eqBandsGrid')?.addEventListener('change', () => {
    savePreferencesPatch({ eqPreset: 'custom', eqGains: [...audio.eqGains] });
  });
  renderCustomEqProfiles();
  $('btnSaveEqProfile')?.addEventListener('click', () => {
    const name = window.prompt('为当前 5 段 EQ 曲线命名（最多 18 字）：', '我的专属音效');
    if (!name) return;
    const { list, saved } = upsertCustomEqProfile(loadCustomEqProfiles(), name, audio.eqGains);
    if (!saved) return;
    try { localStorage.setItem(CUSTOM_EQ_KEY, JSON.stringify(list)); } catch {}
    renderCustomEqProfiles();
    showToast(`已保存自定义均衡器曲线：${saved.name}`);
  });
  $('customEqProfilesRow')?.addEventListener('click', (e) => {
    const delBtn = e.target.closest('[data-del-eq-id]');
    if (delBtn) {
      const next = removeCustomEqProfile(loadCustomEqProfiles(), delBtn.dataset.delEqId);
      try { localStorage.setItem(CUSTOM_EQ_KEY, JSON.stringify(next)); } catch {}
      renderCustomEqProfiles();
      showToast('已删除自定义 EQ 曲线');
      return;
    }
    const loadBtn = e.target.closest('[data-custom-eq-id]');
    if (!loadBtn) return;
    const found = loadCustomEqProfiles().find((p) => p.id === loadBtn.dataset.customEqId);
    if (!found) return;
    audio.setEqGains(found.gains, 'custom');
    syncEqUI('custom', found.gains);
    savePreferencesPatch({ eqPreset: 'custom', eqGains: [...found.gains] });
    showToast(`已应用自定义 EQ：${found.name}`);
  });
  const triggerTapTempo = () => {
    const res = tapTempo.tap(performance.now());
    particles.triggerBurst(0, 0, 1.05);
    vfx.onBeat(0.9);
    const btn = $('btnTapTempo');
    if (btn) btn.textContent = res.bpm ? `节拍 ${res.bpm} BPM` : `点测中 (${res.taps})`;
    if (res.locked) {
      showToast(`手动节拍测速已锁定：${res.bpm} BPM`);
    }
  };
  $('btnTapTempo')?.addEventListener('click', triggerTapTempo);

  $('btnInsightsModal')?.addEventListener('click', () => openInsightsModal());
  $('btnLocaleToggle')?.addEventListener('click', () => {
    const next = state.uiLocale === 'en' ? 'zh-CN' : 'en';
    state.uiLocale = applyPlayerI18n(document, next);
    try { localStorage.setItem(LOCALE_STORAGE_KEY, state.uiLocale); } catch {}
    showToast(state.uiLocale === 'en' ? 'Language switched to English' : '界面语言已切换为简体中文');
  });
  $('btnCloseInsights')?.addEventListener('click', () => closeInsightsModal());
  $('insightsModal')?.addEventListener('click', (e) => {
    if (e.target === $('insightsModal')) closeInsightsModal();
  });

  // v1.9.2 A-B Section Loop & Per-Track Lyric Sync Offset Calibrator
  $('btnABLoop')?.addEventListener('click', () => {
    const track = state.queue[state.currentIndex];
    const dur = audio.getDuration(track?.duration || 0);
    const res = abLoop.toggle(audio.getCurrentTime(), dur);
    const btn = $('btnABLoop');
    if (btn) {
      btn.textContent = abLoop.getLabel(formatTime);
      btn.classList.toggle('active', res.state !== 'off');
    }
    if (res.state === 'A') showToast(`已标记 A-B 起点 A：${formatTime(res.pointA)}，再点一次设为终点 B`);
    else if (res.state === 'AB') showToast(`A-B 区间循环已开启：${formatTime(res.pointA)} ↔ ${formatTime(res.pointB)}`);
    else showToast('已关闭 A-B 区间循环');
  });
  const shiftLyricOffset = (delta) => {
    const uid = state.queue[state.currentIndex]?.uid;
    if (!uid) return;
    const next = lyricOffsets.adjust(uid, delta);
    try { localStorage.setItem(LYRIC_OFFSET_KEY, JSON.stringify(lyricOffsets.toObject())); } catch {}
    syncLyricOffsetBadge();
    showToast(`当前曲目歌词偏移：${next > 0 ? '+' : ''}${next.toFixed(2)} 秒`);
  };
  $('btnLyricEarly')?.addEventListener('click', () => shiftLyricOffset(-0.25));
  $('btnLyricLate')?.addEventListener('click', () => shiftLyricOffset(0.25));
  $('lyricOffsetBadge')?.addEventListener('click', () => {
    const uid = state.queue[state.currentIndex]?.uid;
    lyricOffsets.resetTrack(uid);
    try { localStorage.setItem(LYRIC_OFFSET_KEY, JSON.stringify(lyricOffsets.toObject())); } catch {}
    syncLyricOffsetBadge();
    showToast('已重置当前曲目歌词偏移为 0.0s');
  });

  const downloadSubtitleFile = (format) => {
    const track = state.queue[state.currentIndex];
    const lines = lyrics.lines || [];
    if (!lines.length) {
      showToast('当前曲目暂无可导出的时间轴歌词');
      return;
    }
    const offsetSec = track?.uid ? lyricOffsets.get(track.uid) : 0;
    const baseName = String(track?.title || 'Aether-Pulse-Lyrics').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 64);
    const content =
      format === 'srt'
        ? exportLyricsToSrt(lines, { offsetSec, includeTranslation: true })
        : exportLyricsToLrc(lines, {
            title: track?.title || '',
            artist: track?.artist || '',
            album: track?.album || '',
            offsetSec,
            includeTranslation: true,
          });
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.${format}`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    const peakQuote = selectBestPoeticLyricQuote(lines, 1)[0];
    showToast(
      `已导出双语 .${format.toUpperCase()}（已烘焙 ${offsetSec >= 0 ? '+' : ''}${offsetSec.toFixed(2)}s 校准）${peakQuote ? ` · 金句：「${peakQuote.slice(0, 14)}」` : ''}`
    );
  };
  $('btnExportLrc')?.addEventListener('click', () => downloadSubtitleFile('lrc'));
  $('btnExportSrt')?.addEventListener('click', () => downloadSubtitleFile('srt'));
  $('btnPinBookmark')?.addEventListener('click', () => {
    const track = state.queue[state.currentIndex];
    if (!track?.uid) return showToast('请先播放一首曲目再标记亮点');
    const cur = audio.getCurrentTime();
    const activeLine = lyrics.getActiveSnapshot(Math.max(0, cur + lyricOffsets.get(track.uid)))?.activeLine?.text || '';
    const hint = activeLine ? activeLine.slice(0, 12) : `亮点 ${formatCueTimestamp(cur)}`;
    const cue = trackBookmarks.add(track.uid, cur, hint);
    try { localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(trackBookmarks.toObject())); } catch {}
    renderTrackBookmarks();
    particles.triggerBurst(0, 0, 0.9);
    if (cue) showToast(`已标记时间轴书签 ${formatCueTimestamp(cue.time)} · 「${cue.label}」`);
  });
  $('trackBookmarksRow')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cue-time]');
    if (!btn) return;
    const t = Number(btn.dataset.cueTime) || 0;
    audio.seek(t);
    particles.triggerBurst(0, 0, 1.0);
    showToast(`已跳至书签 ${formatCueTimestamp(t)}`);
  });
  $('trackBookmarksRow')?.addEventListener('contextmenu', (e) => {
    const btn = e.target.closest('[data-cue-id]');
    if (!btn) return;
    e.preventDefault();
    const uid = state.queue[state.currentIndex]?.uid;
    if (trackBookmarks.remove(uid, btn.dataset.cueId)) {
      try { localStorage.setItem(BOOKMARKS_STORAGE_KEY, JSON.stringify(trackBookmarks.toObject())); } catch {}
      renderTrackBookmarks();
      showToast('已删除该时间轴书签');
    }
  });

  // Interactive Plain-Text Lyric Tap-Sync Studio (v2.5.4)
  let lyricSyncSession = null;
  const renderLyricSyncList = () => {
    const listEl = $('lyricSyncList');
    const progEl = $('lyricSyncProgress');
    if (!listEl) return;
    if (!lyricSyncSession || !lyricSyncSession.lines.length) {
      listEl.innerHTML = '<div class="ap-sync-empty">粘贴歌词文本后点击「载入文本」，然后播放歌曲按空格逐行打轴</div>';
      if (progEl) progEl.textContent = '0 / 0 行';
      return;
    }
    const prog = lyricSyncSession.getProgress();
    if (progEl) progEl.textContent = `${prog.stamped} / ${prog.total} 行 (${prog.percent}%)`;
    listEl.innerHTML = lyricSyncSession.lines
      .map((line, idx) => {
        const active = idx === prog.cursor;
        const stamped = typeof line.time === 'number';
        const badge = stamped ? formatLrcTimestamp(line.time) : '[--:--.--]';
        const rowCls = `ap-sync-row${active ? ' is-active' : stamped ? ' is-stamped' : ''}`;
        return `<div data-sync-row="${idx}" class="${rowCls}">
          <code class="ap-sync-code${stamped ? ' is-stamped' : ''}">${badge}</code>
          <span class="ap-sync-text">${escapeHtml(line.text)}</span>
        </div>`;
      })
      .join('');
    const activeRow = listEl.querySelector(`[data-sync-row="${prog.cursor}"]`);
    activeRow?.scrollIntoView({ block: 'nearest' });
  };

  const openLyricSyncerModal = () => {
    const modal = $('lyricSyncerModal');
    if (!modal) return;
    const track = state.queue[state.currentIndex];
    const input = $('lyricSyncInput');
    if (input && !input.value.trim() && (lyrics.lines || []).length) {
      input.value = lyrics.lines.map((l) => l.text).filter(Boolean).join('\n');
    }
    if (input?.value.trim() && !lyricSyncSession) {
      lyricSyncSession = new LyricTapSyncSession(input.value, {
        title: track?.title || '',
        artist: track?.artist || '',
      });
    }
    renderLyricSyncList();
    if (!modal.classList.contains('open')) saveModalFocus('lyricSyncerModal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    focusInsideModal(modal, $('btnCloseLyricSyncer'));
  };
  const closeLyricSyncerModal = (restoreFocus = true) => {
    const modal = $('lyricSyncerModal');
    if (!modal?.classList.contains('open')) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (restoreFocus) restoreModalFocus('lyricSyncerModal');
  };

  $('btnOpenLyricSyncer')?.addEventListener('click', openLyricSyncerModal);
  $('btnCloseLyricSyncer')?.addEventListener('click', closeLyricSyncerModal);
  $('lyricSyncerModal')?.addEventListener('click', (e) => {
    if (e.target === $('lyricSyncerModal')) closeLyricSyncerModal();
  });
  $('btnLyricSyncLoad')?.addEventListener('click', () => {
    const track = state.queue[state.currentIndex];
    const raw = $('lyricSyncInput')?.value || '';
    lyricSyncSession = new LyricTapSyncSession(raw, {
      title: track?.title || '',
      artist: track?.artist || '',
    });
    renderLyricSyncList();
    showToast(`已载入 ${lyricSyncSession.lines.length} 行歌词，播放后按 Space 逐句打轴`);
  });
  $('btnLyricSyncStamp')?.addEventListener('click', () => {
    if (!lyricSyncSession || !lyricSyncSession.lines.length) {
      $('btnLyricSyncLoad')?.click();
      if (!lyricSyncSession?.lines.length) {
        showToast('请先粘贴歌词文本并载入');
        return;
      }
    }
    const res = lyricSyncSession.stampNext(audio.getCurrentTime());
    renderLyricSyncList();
    if (res.done) {
      showToast('全部歌词打轴完成！点击「应用到 3D 歌词舞台」即可实时预览');
    }
  });
  $('btnLyricSyncUndo')?.addEventListener('click', () => {
    if (!lyricSyncSession?.undoLast()) return;
    renderLyricSyncList();
  });
  $('btnLyricSyncShiftEarly')?.addEventListener('click', () => {
    if (!lyricSyncSession) return;
    lyricSyncSession.shiftAll(-0.15);
    renderLyricSyncList();
    showToast('已将全部已打轴行提前 0.15 秒');
  });
  $('btnLyricSyncShiftLate')?.addEventListener('click', () => {
    if (!lyricSyncSession) return;
    lyricSyncSession.shiftAll(0.15);
    renderLyricSyncList();
    showToast('已将全部已打轴行延后 0.15 秒');
  });
  $('btnLyricSyncApply')?.addEventListener('click', () => {
    if (!lyricSyncSession || !lyricSyncSession.getProgress().stamped) {
      showToast('请至少先打轴一行歌词');
      return;
    }
    const lrc = lyricSyncSession.toLrcString();
    state.currentLyricPayload = { lrc };
    lyrics.setLyrics({ lrc });
    closeLyricSyncerModal();
    showToast(`已将 ${lyricSyncSession.getProgress().stamped} 行打轴歌词应用至 3D 粒子舞台`);
  });
  $('btnLyricSyncDownload')?.addEventListener('click', () => {
    if (!lyricSyncSession || !lyricSyncSession.getProgress().stamped) {
      showToast('请至少先打轴一行歌词');
      return;
    }
    const track = state.queue[state.currentIndex];
    const baseName = String(track?.title || 'Aether-Pulse-TapSync').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 64);
    const lrc = lyricSyncSession.toLrcString();
    const blob = new Blob([lrc], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${baseName}.lrc`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 1000);
    showToast(`已下载打轴歌词：${baseName}.lrc`);
  });
  $('btnJumpChorus')?.addEventListener('click', () => {
    const track = state.queue[state.currentIndex];
    const dur = audio.getDuration(track?.duration || 0);
    const anchor = findChorusAnchor(lyrics.lines || [], dur);
    audio.seek(anchor.time);
    particles.triggerBurst(0, 0, 1.35);
    const mm = Math.floor(anchor.time / 60);
    const ss = String(Math.floor(anchor.time % 60)).padStart(2, '0');
    showToast(
      anchor.text
        ? `已跳转${anchor.repeated ? '副歌高潮' : '黄金乐段'} (${mm}:${ss})：「${anchor.text.slice(0, 16)}」`
        : `已跳转歌曲黄金乐段 (${mm}:${ss})`
    );
  });

  // Playback Speed, Smooth Fade, Sleep Timer & Loudness Normalization
  $('speedSelect')?.addEventListener('change', (e) => {
    const rate = Number(e.target.value) || 1.0;
    audio.setPlaybackRate(rate);
    savePreferencesPatch({ playbackRate: rate });
    syncAndroidHomeWidget(true);
    showToast(`播放倍速已调整为 ${rate}x`);
  });
  $('fadeSelect')?.addEventListener('change', (e) => {
    const sec = Number(e.target.value) || 0;
    audio.setCrossfadeSeconds(sec);
    savePreferencesPatch({ crossfadeSec: sec });
    showToast(sec > 0 ? `已开启 ${sec} 秒切歌平滑淡入` : '已关闭切歌淡入淡出');
  });
  $('chkSilenceSkip')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    silenceTrimmer.setEnabled(on);
    savePreferencesPatch({ silenceSkip: on });
    showToast(on ? '已开启「跳过尾白」：长曲结尾静音超过 1.8s 将自动平滑衔接下一首' : '已关闭智能尾白静音跳过');
  });
  $('chkDjAutoFade')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    savePreferencesPatch({ djAutoFade: on });
    if (on) {
      const curTrack = state.queue[state.currentIndex];
      const nextTrack = state.queue[(state.currentIndex + 1) % Math.max(1, state.queue.length)];
      const plan = computeSmartCrossfadePlan({
        currentBpm: moodTracker?.bpm || curTrack?.bpm || 112,
        nextBpm: nextTrack?.bpm || 112,
        baseFadeSec: Number($('fadeSelect')?.value) || 3.0,
        trackDurationSec: audio.getDuration(curTrack?.duration || 180),
      });
      audio.setCrossfadeSeconds(plan.fadeSec);
      showToast(`DJ 等功率智能衔接已开启：${plan.label}（建议 ${plan.fadeSec}s）`);
    } else {
      audio.setCrossfadeSeconds(Number($('fadeSelect')?.value) || 0);
      showToast('已关闭 DJ 智能衔接，恢复手动淡入时长');
    }
  });
  $('sleepSelect')?.addEventListener('change', (e) => {
    const val = e.target.value;
    audio.setSleepTimer(val, {
      onTick: ({ active, remainingSec, mode }) => {
        const badgeEl = $('sleepCountdownBadge');
        if (!badgeEl) return;
        if (!active) {
          badgeEl.hidden = true;
          return;
        }
        badgeEl.hidden = false;
        if (mode === 'track') {
          badgeEl.textContent = '本曲后停';
        } else {
          const m = Math.floor(remainingSec / 60);
          const s = remainingSec % 60;
          badgeEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
        }
      },
      onExpire: () => {
        if ($('sleepSelect')) $('sleepSelect').value = 'off';
        showToast('睡眠定时已到达，音乐已平滑暂停');
      },
    });
    if (val === 'off') showToast('已关闭睡眠定时');
    else if (val === 'track') showToast('已设置睡眠定时：当前曲目播完后停止');
    else showToast(`已设置睡眠定时：${val} 分钟后平滑淡出暂停`);
  });
  $('chkLoudnessNorm')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    audio.setLoudnessNormalization(on);
    savePreferencesPatch({ loudnessNorm: on });
    showToast(on ? '已开启跨音源响度均衡' : '已关闭响度均衡');
  });
  $('chkBassExciter')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    audio.setBassExciter(on);
    savePreferencesPatch({ bassExciter: on });
    showToast(on ? '低音谐波激励已开启：小扬声器与耳机也能呈现饱满不破音的重低音' : '已关闭低音谐波激励');
  });
  $('chkMicStage')?.addEventListener('change', async (e) => {
    const want = Boolean(e.target.checked);
    if (!want) {
      audio.stopMicVisualizer();
      showToast('已关闭麦克风实时声场');
      return;
    }
    try {
      await audio.toggleMicVisualizer();
      showToast('麦克风实时声场已开启：人声/乐器/音箱外放将直接驱动 89K+ 星芒（无回放防啸叫）');
    } catch (err) {
      e.target.checked = false;
      showToast(`无法启动麦克风声场：${err?.message || '请授予麦克风访问权限'}`);
    }
  });

  const midiBridge = new WebMidiStageBridge({
    onBurst(burst) {
      particles.setPointer(burst.xNorm, burst.yNorm, true);
      particles.triggerBurst(burst.xNorm, burst.yNorm, burst.power);
      if (burst.power >= 1.65) {
        const pal = generateHarmoniousPalette(burst.hueDeg, 'triadic');
        applyPalette(pal);
      }
    },
    onCC(msg) {
      if (msg.controller === 1) {
        const nextDensity = 0.35 + msg.normValue * 0.65;
        particles.setDensity(nextDensity);
      } else if (msg.controller === 7) {
        audio.setVolume(msg.normValue);
      }
    },
  });

  $('chkMidiStage')?.addEventListener('change', async (e) => {
    const want = Boolean(e.target.checked);
    if (!want) {
      midiBridge.stop();
      showToast('已断开 MIDI 硬件舞台联控');
      return;
    }
    try {
      const count = await midiBridge.start();
      showToast(
        count > 0
          ? `MIDI 舞台联控已连接（检测到 ${count} 台 MIDI 设备）：敲击琴键即刻绽放星芒`
          : 'MIDI 舞台联控已就绪（等待插入 USB/蓝牙 MIDI 键盘或打击垫）'
      );
    } catch (err) {
      e.target.checked = false;
      showToast(`无法开启 MIDI 联控：${err?.message || '当前浏览器未开放 Web MIDI 权限'}`);
    }
  });

  // Favorites, Play History & Safe JSON Backup / Restore
  $('btnFavoriteTrack')?.addEventListener('click', () => toggleCurrentFavorite());
  $('myLibrarySwitch')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-my-view]');
    if (!btn) return;
    switchMyLibraryView(btn.dataset.myView);
  });
  $('btnPlayAllFavorites')?.addEventListener('click', () => {
    if (!state.favorites.length) return showToast('「我喜欢的音乐」还没有收藏曲目');
    state.queue = state.favorites.map((t) => ({ ...t, uid: t.uid || `${t.platform}:${t.id}` }));
    renderQueueList();
    playTrack(state.queue[0], { autoPlay: true });
    showToast(`开始播放「我喜欢的音乐」(${state.queue.length} 首)`);
  });
  $('btnPlayAllHistory')?.addEventListener('click', () => {
    if (!state.history.length) return showToast('暂无播放历史');
    state.queue = state.history.map((t) => ({ ...t, uid: t.uid || `${t.platform}:${t.id}` }));
    renderQueueList();
    playTrack(state.queue[0], { autoPlay: true });
    showToast(`开始播放最近听过的 ${state.queue.length} 首曲目`);
  });
  $('btnClearHistory')?.addEventListener('click', async () => {
    try {
      await fetch('/api/history', { method: 'DELETE' });
      state.history = [];
      renderHistoryList();
      showToast('已清空最近播放历史');
    } catch {
      showToast('清空历史失败');
    }
  });
  $('btnExportBackup')?.addEventListener('click', () => exportSafeBackupFile());
  $('btnImportBackup')?.addEventListener('click', () => $('backupFileInput')?.click());
  $('backupFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) importSafeBackupFile(file);
    e.target.value = '';
  });

  // Desktop Local Music Library bindings
  $('btnAddLocalFolder')?.addEventListener('click', () => addLocalFolderFlow());
  $('btnRescanLocal')?.addEventListener('click', () => rescanLocalLibrary());
  $('btnPlayAllLocal')?.addEventListener('click', () => {
    const list = getFilteredLocalTracks();
    if (!list.length) return showToast('当前没有可播放的本地曲目');
    playTrackCollection(list, 0, '本地曲库');
  });
  $('localGroupSwitch')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-local-group]');
    if (!btn) return;
    state.localGroup = btn.dataset.localGroup || 'all';
    state.localSelectedGroup = null;
    renderLocalLibraryView();
  });
  $('btnLocalBackToGroup')?.addEventListener('click', () => {
    state.localSelectedGroup = null;
    renderLocalLibraryView();
  });
  $('localSearchInput')?.addEventListener('input', () => renderLocalLibraryView());

  // Ephemeral LAN QR Bidirectional Sync bindings
  $('btnOpenLanSync')?.addEventListener('click', () => openLanSyncModal());
  $('btnCloseLanSync')?.addEventListener('click', () => closeLanSyncModal());
  $('lanSyncModal')?.addEventListener('click', (e) => {
    if (e.target === $('lanSyncModal')) closeLanSyncModal();
  });
  $('btnStartLanSync')?.addEventListener('click', () => startLanSyncSessionUI());
  $('btnStopLanSync')?.addEventListener('click', () => stopLanSyncSessionUI());
  $('btnCopyLanUrl')?.addEventListener('click', async () => {
    const val = $('lanSyncUrlDisplay')?.value || '';
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      showToast('已复制局域网同步地址');
    } catch {
      $('lanSyncUrlDisplay')?.select();
      showToast('请长按或 Ctrl+C 复制同步地址');
    }
  });
  $('btnLanPull')?.addEventListener('click', () => pullFromLanSyncUI());
  $('btnLanPush')?.addEventListener('click', () => pushToLanSyncUI());
  $('btnLanConfirmApprove')?.addEventListener('click', () => respondLanImportDecision(true));
  $('btnLanConfirmReject')?.addEventListener('click', () => respondLanImportDecision(false));

  // Offline Audio Cache bindings
  $('chkOfflineCacheEnabled')?.addEventListener('change', (e) => {
    updateOfflineCacheConfig({ enabled: Boolean(e.target.checked) });
  });
  $('offlineCacheMaxSelect')?.addEventListener('change', (e) => {
    updateOfflineCacheConfig({ maxMb: Number(e.target.value) || 512 });
  });
  $('btnPlayAllCached')?.addEventListener('click', () => {
    const list = getFilteredCachedTracks();
    if (!list.length) return showToast('当前没有可播放的离线缓存歌曲');
    playTrackCollection(list, 0, '离线缓存');
  });
  $('btnClearOfflineCache')?.addEventListener('click', () => clearAllOfflineCache());
  $('cacheSearchInput')?.addEventListener('input', () => renderOfflineCacheView());

  // M3U / JSON Playlist Import & Local Daily Recommend / Private FM
  $('btnImportPlaylistFile')?.addEventListener('click', () => $('playlistIoFileInput')?.click());
  $('playlistIoFileInput')?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) importStandardPlaylistFile(file);
    e.target.value = '';
  });
  $('btnPlayPrivateFm')?.addEventListener('click', async () => {
    if (!state.fmTracks.length) await loadDailyRecommendations({ refresh: false });
    if (state.fmTracks.length) playTrackCollection(state.fmTracks, 0, '私人 FM · 本地推荐');
  });
  $('btnRefreshFm')?.addEventListener('click', () => loadDailyRecommendations({ refresh: true }));
  $('smartMixPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-smart-mix]');
    if (!btn) return;
    const mix = curateSmartMix(btn.dataset.smartMix, {
      favorites: state.favorites,
      history: state.history,
      customPlaylists: state.customPlaylists,
      localTracks: state.localLibrary?.tracks || [],
    });
    if (!mix.tracks.length) {
      showToast('先收藏、播放几首曲目或扫描本地音乐，即可一键生成本机智能情境歌单');
      return;
    }
    playTrackCollection(mix.tracks, 0, `${mix.label} · 本机智能歌单`);
  });

  // Visual Creation & Sharing Studio (9:16 Lyric Video + Share Card PNG)
  $('btnOpenStudio')?.addEventListener('click', () => openStudioModal('video'));
  $('btnStageStudio')?.addEventListener('click', () => openStudioModal('card'));
  $('btnCloseStudio')?.addEventListener('click', () => closeStudioModal());
  $('studioModal')?.addEventListener('click', (e) => {
    if (e.target === $('studioModal')) closeStudioModal();
  });
  $('studioTabSwitch')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-studio-tab]');
    if (btn) switchStudioTab(btn.dataset.studioTab);
  });
  let activeSocialPreset = 'douyin';
  $('socialExportPresetPills')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-social-preset]');
    if (!btn) return;
    activeSocialPreset = btn.dataset.socialPreset || 'douyin';
    const spec = resolveSocialExportPreset(activeSocialPreset);
    document.querySelectorAll('#socialExportPresetPills [data-social-preset]').forEach((b) => {
      b.classList.toggle('active', b === btn);
    });
    if ($('videoDurationSelect')) $('videoDurationSelect').value = String(spec.durationSec);
    if ($('videoAspectSelect')) $('videoAspectSelect').value = spec.aspect;
    if ($('videoResSelect')) $('videoResSelect').value = spec.resolution;
    if ($('videoTemplateSelect')) $('videoTemplateSelect').value = spec.template;
    if ($('chkVideoWatermark')) $('chkVideoWatermark').checked = Boolean(spec.watermark);
    showToast(`已应用「${spec.label}」预设 (${spec.width}×${spec.height} · ${spec.durationSec}s)`);
  });
  $('btnCopyPublishCaption')?.addEventListener('click', async () => {
    const cur = state.queue[state.currentIndex];
    const quoteLines = selectShareQuoteLines(lyrics.lines || [], lyrics.activeIndex || 0, 2);
    const caption = buildSocialPublishCaption(activeSocialPreset, {
      title: cur?.title || '星海脉动',
      artist: cur?.artist || 'Aether Pulse',
      quote: quoteLines.join(' / '),
    });
    try {
      await navigator.clipboard.writeText(caption);
      showToast('已复制带歌词金句与平台标签的发布文案，可直接粘贴发抖音/B站！');
    } catch {
      showToast('请授权剪贴板权限后重试');
    }
  });
  $('btnStartVideoRec')?.addEventListener('click', () => {
    const dur = Number($('videoDurationSelect')?.value || 15);
    const res = $('videoResSelect')?.value || '720p';
    const aspect = $('videoAspectSelect')?.value || '9:16';
    const template = $('videoTemplateSelect')?.value || 'liquid';
    const wm = $('chkVideoWatermark')?.checked !== false;
    const prevCanvas = $('videoPreviewCanvas');
    const vidEl = $('videoExportPreview');
    if (vidEl) vidEl.hidden = true;
    if (prevCanvas) prevCanvas.hidden = false;
    if ($('btnDownloadVideo')) $('btnDownloadVideo').hidden = true;
    if ($('btnStartVideoRec')) $('btnStartVideoRec').hidden = true;
    if ($('btnStopVideoRec')) $('btnStopVideoRec').hidden = false;
    if ($('studioRecBadge')) $('studioRecBadge').hidden = false;
    if ($('videoRecProgressBox')) $('videoRecProgressBox').hidden = false;

    visualStudio.startVideoRecording({
      durationSec: dur,
      resolution: res,
      aspect,
      template,
      showWatermark: wm,
      previewCanvas: prevCanvas,
      onProgress: ({ elapsedSec, durationSec, pct }) => {
        const s = String(Math.floor(elapsedSec)).padStart(2, '0');
        const d = String(Math.floor(durationSec)).padStart(2, '0');
        if ($('studioRecBadge')) $('studioRecBadge').textContent = `● REC 00:${s}`;
        if ($('videoRecStatusText')) $('videoRecStatusText').textContent = `正在实时合成 ${aspect} 歌词视频 (00:${s} / 00:${d})...`;
        if ($('videoRecPct')) $('videoRecPct').textContent = `${Math.round(pct)}%`;
        if ($('videoRecProgressFill')) $('videoRecProgressFill').style.width = `${pct.toFixed(1)}%`;
      },
      onComplete: ({ url, size, ext, fileName, elapsedSec }) => {
        if ($('btnStartVideoRec')) $('btnStartVideoRec').hidden = false;
        if ($('btnStopVideoRec')) $('btnStopVideoRec').hidden = true;
        if ($('studioRecBadge')) $('studioRecBadge').hidden = true;
        if ($('videoRecPct')) $('videoRecPct').textContent = '100%';
        if ($('videoRecProgressFill')) $('videoRecProgressFill').style.width = '100%';
        const mb = (size / (1024 * 1024)).toFixed(2);
        if ($('videoRecStatusText')) $('videoRecStatusText').textContent = `导出完成：${mb} MB · ${ext.toUpperCase()} (${elapsedSec.toFixed(1)}s)`;
        if ($('videoExportMeta')) $('videoExportMeta').textContent = `已生成 ${fileName}（${mb} MB，可直接发布抖音 / B站）`;
        if (prevCanvas) prevCanvas.hidden = true;
        if (vidEl) {
          vidEl.src = url;
          vidEl.hidden = false;
        }
        const dl = $('btnDownloadVideo');
        if (dl) {
          dl.href = url;
          dl.download = fileName;
          dl.hidden = false;
        }
        showToast(`9:16 歌词视频导出完成（${mb} MB · ${ext.toUpperCase()}）`);
      },
      onError: (err) => {
        if ($('btnStartVideoRec')) $('btnStartVideoRec').hidden = false;
        if ($('btnStopVideoRec')) $('btnStopVideoRec').hidden = true;
        if ($('studioRecBadge')) $('studioRecBadge').hidden = true;
        showToast(`视频录制失败: ${err?.message || err}`);
      },
    });
  });
  $('btnStopVideoRec')?.addEventListener('click', () => visualStudio.stopVideoRecording());
  $('btnPickCurrentLyrics')?.addEventListener('click', () => {
    populateDefaultShareQuote();
    refreshShareCardPreview();
  });
  $('shareQuoteInput')?.addEventListener('input', () => refreshShareCardPreview());
  $('shareCardThemeSelect')?.addEventListener('change', () => refreshShareCardPreview());
  $('chkCardWatermark')?.addEventListener('change', () => refreshShareCardPreview());
  $('btnGenShareCard')?.addEventListener('click', () => {
    refreshShareCardPreview();
    showToast('已重新生成高清分享卡片');
  });
  $('btnSaveShareCard')?.addEventListener('click', () => {
    refreshShareCardPreview();
    visualStudio.saveShareCardPng($('shareCardCanvas'));
  });
  $('btnCopyShareCard')?.addEventListener('click', async () => {
    refreshShareCardPreview();
    try {
      await visualStudio.copyShareCardToClipboard($('shareCardCanvas'));
    } catch (err) {
      showToast(err?.message || '复制失败，请点击保存 PNG');
    }
  });

  // Wallpaper / Screensaver Mode & Lock-screen Clock + WebGL resilience
  $('btnOpenStageWindow')?.addEventListener('click', () => {
    const url = new URL(window.location.href);
    url.searchParams.set('stageOnly', '1');
    const popup = window.open(url.toString(), 'aether_pulse_stage_monitor', 'width=1280,height=720');
    if (popup) {
      showToast('已弹出双屏副舞台窗口！拖到第二块屏幕全屏即可 30Hz 实时同步粒子与歌词');
    } else {
      showToast('浏览器拦截了弹窗，请允许本页弹出副屏窗口');
    }
  });
  $('btnWallpaperMode')?.addEventListener('click', () => {
    setWallpaperMode(!state.wallpaperMode);
    updateWallpaperClockDisplay();
    clearInterval(wallpaperClockTimer);
    if (state.wallpaperMode) {
      wallpaperClockTimer = setInterval(updateWallpaperClockDisplay, 15000);
    }
  });
  $('wallpaperClockToggle')?.addEventListener('click', () => toggleWallpaperClock());
  $('wallpaperExitBtn')?.addEventListener('click', () => {
    setWallpaperMode(false);
    clearInterval(wallpaperClockTimer);
    updateWallpaperClockDisplay();
  });
  window.addEventListener('pointermove', () => resetWallpaperIdleTimer(), { passive: true });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && state.wallpaperMode && !window.aetherDesktop?.isDesktop) {
      setWallpaperMode(false);
    }
  });

  // Opt-In Crash Diagnostics (Strictly OFF by default)
  $('chkCrashReport')?.addEventListener('change', (e) => {
    const on = Boolean(e.target.checked);
    applyCrashReportUI(on);
    savePreferencesPatch({ crashReportEnabled: on });
    showToast(on ? '已开启崩溃诊断（仅本机脱敏记录，需手动点击才跳转反馈）' : '已关闭崩溃诊断记录');
  });
  $('btnOpenCrashIssue')?.addEventListener('click', () => {
    const url = crashDiagnostics.buildLatestIssueUrl();
    if (window.aetherDesktop?.openExternal) window.aetherDesktop.openExternal(url);
    else window.open(url, '_blank', 'noopener');
  });

  $('localFileInput').addEventListener('change', (e) => ingestLocalFiles(e.target.files));
  window.addEventListener('dragover', (e) => e.preventDefault());
  window.addEventListener('drop', (e) => {
    e.preventDefault();
    if (e.dataTransfer?.files?.length) ingestLocalFiles(e.dataTransfer.files);
  });

  // Apple Spotlight Liquid Glass Command Palette (v2.6.2 · Ctrl/Cmd+K)
  const commandCatalog = buildCommandCatalog({
    presets: PARTICLE_PRESETS,
    scenes: Object.values(SCENE_PRESETS),
    eqIds: Object.keys(EQ_PRESETS),
    spatialIds: Object.keys(SPATIAL_PRESETS),
  });
  let cmdResults = [];
  let cmdSelectedIdx = 0;

  const executePaletteCommand = (cmd) => {
    if (!cmd) return;
    closeCommandPalette();
    if (cmd.type === 'preset') {
      setPresetUI(cmd.value);
    } else if (cmd.type === 'scene') {
      document.querySelector(`#scenePresetPills [data-scene="${cmd.value}"]`)?.click();
    } else if (cmd.type === 'eq') {
      document.querySelector(`#eqPresetPills [data-eq="${cmd.value}"]`)?.click();
    } else if (cmd.type === 'spatial') {
      document.querySelector(`#spatialModePills [data-spatial="${cmd.value}"]`)?.click();
    } else if (cmd.type === 'tool') {
      const actions = {
        studio_video: () => $('btnOpenStudio')?.click(),
        studio_card: () => {
          $('btnOpenStudio')?.click();
          document.querySelector('#studioTabSwitch [data-studio-tab="card"]')?.click();
        },
        lyric_syncer: () => $('btnOpenLyricSyncer')?.click(),
        wallpaper: () => $('btnWallpaperMode')?.click(),
        zen: () => toggleZen(),
        telemetry: () => {
          state.telemetryHudVisible = !state.telemetryHudVisible;
          if ($('chkTelemetryHud')) $('chkTelemetryHud').checked = state.telemetryHudVisible;
          if ($('telemetryHud')) $('telemetryHud').hidden = !state.telemetryHudVisible;
        },
        insights: () => openInsightsModal(),
        lan_sync: () => $('btnOpenLanSync')?.click(),
        second_stage: () => $('btnOpenStageWindow')?.click(),
        locale: () => $('btnLocaleToggle')?.click(),
        random_palette: () => $('btnRandomPalette')?.click(),
        smart_shuffle: () => $('btnSmartShuffleQueue')?.click(),
      };
      actions[cmd.value]?.();
    }
  };

  const renderCommandPalette = () => {
    const listEl = $('cmdPaletteList');
    if (!listEl) return;
    const q = $('cmdPaletteInput')?.value || '';
    cmdResults = searchCommands(commandCatalog, q, 12);
    cmdSelectedIdx = Math.max(0, Math.min(cmdSelectedIdx, Math.max(0, cmdResults.length - 1)));
    if (!cmdResults.length) {
      listEl.innerHTML = '<div class="ap-cmd-empty">未找到匹配命令，请尝试输入「珊瑚」「混响」「打轴」或「LUFS」</div>';
      return;
    }
    listEl.innerHTML = cmdResults
      .map((cmd, idx) => {
        const active = idx === cmdSelectedIdx;
        return `<button type="button" data-cmd-idx="${idx}" class="ap-cmd-item${active ? ' is-active' : ''}">
          <span class="ap-cmd-icon">${cmd.icon || '✦'}</span>
          <span class="ap-cmd-meta">
            <strong class="ap-cmd-title">${escapeHtml(cmd.title)}</strong>
            <span class="ap-cmd-sub">${escapeHtml(cmd.subtitle)}</span>
          </span>
          <span class="ap-cmd-cat">${escapeHtml(cmd.category)}</span>
        </button>`;
      })
      .join('');
    listEl.querySelector(`[data-cmd-idx="${cmdSelectedIdx}"]`)?.scrollIntoView({ block: 'nearest' });
  };

  const openCommandPalette = () => {
    const modal = $('commandPaletteModal');
    if (!modal) return;
    if (!modal.classList.contains('open')) saveModalFocus('commandPaletteModal');
    modal.classList.add('open');
    modal.setAttribute('aria-hidden', 'false');
    cmdSelectedIdx = 0;
    const input = $('cmdPaletteInput');
    if (input) {
      input.value = '';
      renderCommandPalette();
      setTimeout(() => input.focus(), 20);
    }
  };
  const closeCommandPalette = (restoreFocus = true) => {
    const modal = $('commandPaletteModal');
    if (!modal?.classList.contains('open')) return;
    modal.classList.remove('open');
    modal.setAttribute('aria-hidden', 'true');
    if (restoreFocus) restoreModalFocus('commandPaletteModal', $('btnCommandPalette'));
  };

  $('btnCommandPalette')?.addEventListener('click', openCommandPalette);
  $('btnCloseCommandPalette')?.addEventListener('click', closeCommandPalette);
  $('commandPaletteModal')?.addEventListener('click', (e) => {
    if (e.target === $('commandPaletteModal')) closeCommandPalette();
  });
  $('cmdPaletteInput')?.addEventListener('input', () => {
    cmdSelectedIdx = 0;
    renderCommandPalette();
  });
  $('cmdPaletteInput')?.addEventListener('keydown', (e) => {
    if (isImeComposingEvent(e)) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (cmdResults.length) cmdSelectedIdx = (cmdSelectedIdx + 1) % cmdResults.length;
      renderCommandPalette();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdResults.length) cmdSelectedIdx = (cmdSelectedIdx - 1 + cmdResults.length) % cmdResults.length;
      renderCommandPalette();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executePaletteCommand(cmdResults[cmdSelectedIdx]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closeCommandPalette();
    }
  });
  $('cmdPaletteList')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-cmd-idx]');
    if (!btn) return;
    executePaletteCommand(cmdResults[Number(btn.dataset.cmdIdx)]);
  });

  // Keyboard shortcuts (Space, 1-8 particle universes, Z zen mode, Ctrl/Cmd+K spotlight, arrows)
  window.addEventListener('keydown', (e) => {
    if (isImeComposingEvent(e)) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      if ($('commandPaletteModal')?.classList.contains('open')) closeCommandPalette();
      else openCommandPalette();
      return;
    }
    if ($('commandPaletteModal')?.classList.contains('open')) {
      if (e.key === 'Escape') closeCommandPalette();
      return;
    }
    if (e.key === 'Escape') {
      if ($('lanConfirmModal')?.classList.contains('open')) {
        e.preventDefault();
        hideLanConfirmDialog(true);
        return;
      }
      if ($('insightsModal')?.classList.contains('open')) {
        e.preventDefault();
        closeInsightsModal(true);
        return;
      }
      if ($('playlistPickerModal')?.classList.contains('open')) {
        e.preventDefault();
        closePlaylistPicker(true);
        return;
      }
      if ($('studioModal')?.classList.contains('open')) {
        e.preventDefault();
        closeStudioModal(true);
        return;
      }
      if ($('lanSyncModal')?.classList.contains('open')) {
        e.preventDefault();
        closeLanSyncModal(true);
        return;
      }
      if ($('lyricSyncerModal')?.classList.contains('open')) {
        e.preventDefault();
        closeLyricSyncerModal(true);
        return;
      }
      if ($('accountModal')?.classList.contains('open')) {
        e.preventDefault();
        closeModal(true);
        return;
      }
      if ($('qualityMenu')?.classList.contains('open')) {
        e.preventDefault();
        closeQualityMenu(true);
        return;
      }
      if (fxRail?.classList.contains('sheet-open')) {
        e.preventDefault();
        closeFxSheet(true);
        return;
      }
      if ($('libraryDrawer')?.classList.contains('open')) {
        e.preventDefault();
        closeDrawer(true);
        return;
      }
    }
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    if ($('lyricSyncerModal')?.classList.contains('open')) {
      if (e.code === 'Space') {
        e.preventDefault();
        $('btnLyricSyncStamp')?.click();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        $('btnLyricSyncUndo')?.click();
      } else if (e.key === 'Escape') {
        $('btnCloseLyricSyncer')?.click();
      }
      return;
    }
    if (e.code === 'Space') {
      e.preventDefault();
      togglePlay();
    } else if (e.key >= '1' && e.key <= '9') {
      const preset = PARTICLE_PRESETS[Number(e.key) - 1];
      if (preset) setPresetUI(preset.id);
    } else if (e.key === '0') {
      const preset = PARTICLE_PRESETS[9];
      if (preset) setPresetUI(preset.id);
    } else if (e.key.toLowerCase() === 'q') {
      setPresetUI('tesseract');
    } else if (e.key.toLowerCase() === 'j') {
      setPresetUI('jellyfish');
    } else if (e.key.toLowerCase() === 'l') {
      setPresetUI('lotus');
    } else if (e.key.toLowerCase() === 'x') {
      setPresetUI('lorenz');
    } else if (e.key.toLowerCase() === 'k') {
      setPresetUI('torusknot');
    } else if (e.key.toLowerCase() === 'g') {
      setPresetUI('saturn');
    } else if (e.key.toLowerCase() === 'a') {
      setPresetUI('aurora_curtain');
    } else if (e.key.toLowerCase() === 'h') {
      setPresetUI('hourglass');
    } else if (e.key.toLowerCase() === 'e') {
      setPresetUI('harp');
    } else if (e.key.toLowerCase() === 'o') {
      setPresetUI('astrolabe');
    } else if (e.key.toLowerCase() === 'y') {
      setPresetUI('crystal_tree');
    } else if (e.key.toLowerCase() === 'r') {
      setPresetUI('coral_reef');
    } else if (e.key.toLowerCase() === 'v') {
      setPresetUI('flux_torus');
    } else if (e.key.toLowerCase() === 'f') {
      setPresetUI('glass_fountain');
    } else if (e.key.toLowerCase() === 'm') {
      setPresetUI('star_mandala');
    } else if (e.key.toLowerCase() === 'z') {
      toggleZen();
    } else if (e.key.toLowerCase() === 'w') {
      setWallpaperMode(!state.wallpaperMode);
      updateWallpaperClockDisplay();
    } else if (e.key.toLowerCase() === 'c' && state.wallpaperMode) {
      toggleWallpaperClock();
    } else if (e.key.toLowerCase() === 'i') {
      state.telemetryHudVisible = !state.telemetryHudVisible;
      if ($('chkTelemetryHud')) $('chkTelemetryHud').checked = state.telemetryHudVisible;
      if ($('telemetryHud')) $('telemetryHud').hidden = !state.telemetryHudVisible;
      showToast(state.telemetryHudVisible ? '实时渲染遥测 HUD 已开启（按 I 关闭）' : '已隐藏实时遥测 HUD');
    } else if (e.key.toLowerCase() === 't') {
      $('btnTapTempo')?.click();
    } else if (e.key === '[') {
      $('btnLyricEarly')?.click();
    } else if (e.key === ']') {
      $('btnLyricLate')?.click();
    } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
      if ($('insightsModal')?.classList.contains('open')) closeInsightsModal();
      else openInsightsModal();
    } else if (e.key === 'Escape' && $('insightsModal')?.classList.contains('open')) {
      closeInsightsModal();
    } else if (e.key === 'Escape' && state.wallpaperMode) {
      setWallpaperMode(false);
      updateWallpaperClockDisplay();
    } else if (e.key === 'ArrowRight') {
      audio.seek(audio.getCurrentTime() + 5);
    } else if (e.key === 'ArrowLeft') {
      audio.seek(Math.max(0, audio.getCurrentTime() - 5));
    }
  });
}

// Main 60FPS-capped Render Loop with Idle / Blur / Hidden / Power-Pause Auto-Stop (0 GPU when idle!)
let lastTime = performance.now();
let pageVisible = typeof document === 'undefined' ? true : !document.hidden;
let windowFocused = true;
let rafId = 0;
let rafPacerTimer = 0;
let bgAudioTimer = 0;
let highRefreshDetected = false;
let lastRawRafAt = 0;
let renderedFrames = 0;
let _lastLyricDomAt = 0;
let _lastLyricTrackUid = '';
let lastInteractionAt = performance.now();
let _lastPointerWakeAt = 0;
const IDLE_STOP_MS = 3500;
let _lastTimeCurStr = '';
let _lastTimeDurStr = '';
let _lastPctStr = '';
let _lastShowcaseTransform = '';
let _lastStageImgTransform = '';
let _lastPlayBtnTransform = '';
const reducedMotionQuery =
  typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
let prefersReducedMotion = Boolean(reducedMotionQuery?.matches);
let reducedMotionTimer = 0;

function shouldAllowBackgroundRender() {
  return Boolean(
    visualStudio.isRecording() ||
      state.wallpaperMode ||
      IS_STAGE_ONLY_WINDOW
  );
}

function runBackgroundAudioHousekeeping() {
  if (!audio.isPlaying()) {
    if (bgAudioTimer) {
      clearInterval(bgAudioTimer);
      bgAudioTimer = 0;
    }
    return;
  }
  const cur = audio.getCurrentTime();
  const track = state.queue[state.currentIndex];
  const loopBackTo = abLoop.checkSeekTarget(cur);
  if (loopBackTo !== null) {
    audio.seek(loopBackTo);
  }
  const lyricTime = Math.max(0, cur + lyricOffsets.get(track?.uid));
  const snap = lyrics.getActiveSnapshot(lyricTime);
  if (snap?.activeLine && window.aetherDesktop?.isDesktop) {
    lyrics.updatePipWindow(snap.activeLine, (snap.progress ?? 0) * 100);
  }
  pushWallpaperNowPlaying(false);
  savePlaybackSession();
}

function stopRenderLoop() {
  if (reducedMotionTimer) {
    clearTimeout(reducedMotionTimer);
    reducedMotionTimer = 0;
  }
  if (rafPacerTimer) {
    clearTimeout(rafPacerTimer);
    rafPacerTimer = 0;
  }
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
  if (audio.isPlaying() && !bgAudioTimer) {
    bgAudioTimer = setInterval(runBackgroundAudioHousekeeping, 250);
  }
}

function resumeRenderLoop() {
  if (rafPacerTimer) {
    clearTimeout(rafPacerTimer);
    rafPacerTimer = 0;
  }
  if (bgAudioTimer) {
    clearInterval(bgAudioTimer);
    bgAudioTimer = 0;
  }
  lastInteractionAt = performance.now();
  state.idlePaused = false;
  if (!pageVisible || state.powerPaused) return;
  if (!windowFocused && !shouldAllowBackgroundRender()) return;
  lastTime = performance.now();
  scheduleNextFrame();
}

function markUserActive() {
  const now = performance.now();
  lastInteractionAt = now;
  if (state.idlePaused && pageVisible && !state.powerPaused && (windowFocused || shouldAllowBackgroundRender())) {
    resumeRenderLoop();
  } else if (prefersReducedMotion) {
    requestStaticRender();
  }
}

function scheduleNextFrame() {
  if (!pageVisible || state.powerPaused || state.idlePaused) {
    rafId = 0;
    return;
  }
  if (!windowFocused && !shouldAllowBackgroundRender()) {
    rafId = 0;
    return;
  }
  if (!rafId) rafId = requestAnimationFrame(frame);
}

function schedulePacedFrame(frameStartMs, activeTargetFps) {
  if (!pageVisible || state.powerPaused || state.idlePaused) {
    rafId = 0;
    return;
  }
  if (!windowFocused && !shouldAllowBackgroundRender()) {
    rafId = 0;
    return;
  }
  if (activeTargetFps <= 30 || highRefreshDetected) {
    if (rafPacerTimer) return;
    const elapsed = Math.max(0, performance.now() - frameStartMs);
    const waitMs = Math.max(2, Math.round(1000 / activeTargetFps - elapsed - 3.5));
    rafPacerTimer = setTimeout(() => {
      rafPacerTimer = 0;
      scheduleNextFrame();
    }, waitMs);
    return;
  }
  scheduleNextFrame();
}

function requestStaticRender() {
  if (reducedMotionTimer) {
    clearTimeout(reducedMotionTimer);
    reducedMotionTimer = 0;
  }
  if (rafPacerTimer) {
    clearTimeout(rafPacerTimer);
    rafPacerTimer = 0;
  }
  state.idlePaused = false;
  if (!pageVisible || state.powerPaused || rafId) return;
  if (!windowFocused && !shouldAllowBackgroundRender()) return;
  scheduleNextFrame();
}

if (reducedMotionQuery) {
  const onReducedMotionChange = (ev) => {
    prefersReducedMotion = Boolean(ev.matches);
    applyPerformanceTier(state.performanceTier, { persist: false });
    requestStaticRender();
  };
  if (typeof reducedMotionQuery.addEventListener === 'function') {
    reducedMotionQuery.addEventListener('change', onReducedMotionChange);
  } else if (typeof reducedMotionQuery.addListener === 'function') {
    reducedMotionQuery.addListener(onReducedMotionChange);
  }
}

if (typeof window !== 'undefined') {
  for (const evtName of ['resize', 'click', 'input', 'change', 'keydown', 'pointerdown', 'wheel', 'touchstart']) {
    window.addEventListener(evtName, markUserActive, { passive: true });
  }
  window.addEventListener(
    'pointermove',
    () => {
      const now = performance.now();
      if (now - _lastPointerWakeAt < 250) return;
      _lastPointerWakeAt = now;
      markUserActive();
    },
    { passive: true }
  );
  window.addEventListener('blur', () => {
    windowFocused = false;
    if (!shouldAllowBackgroundRender()) {
      stopRenderLoop();
    }
  });
  window.addEventListener('focus', () => {
    windowFocused = true;
    resumeRenderLoop();
  });
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    pageVisible = !document.hidden;
    if (!pageVisible) {
      stopRenderLoop();
    } else {
      resumeRenderLoop();
    }
  });
}

function frame(now) {
  rafId = 0;
  if (!pageVisible || state.powerPaused) return;
  if (!windowFocused && !shouldAllowBackgroundRender()) {
    stopRenderLoop();
    return;
  }
  const frameStartMs = performance.now();
  const rawDelta = lastRawRafAt ? now - lastRawRafAt : 16.7;
  lastRawRafAt = now;
  if (rawDelta > 1 && rawDelta < 10.5) {
    highRefreshDetected = true;
  }
  // Frame-rate cap: prevents 120/240Hz GPU waste while staying silky 60 FPS (or 30 FPS on eco/battery_guard/wallpaper)
  const activeTargetFps = visualStudio.isRecording()
    ? 60
    : state.wallpaperMode
      ? (state.resolvedPerfTier === 'eco' || state.resolvedPerfTier === 'battery_guard' ? 24 : 30)
      : (state.targetFps || 60);
  if (!prefersReducedMotion) {
    const minIntervalMs = activeTargetFps >= 60 ? 14.5 : (1000 / activeTargetFps - 2.0);
    if (state.lastRenderTickAt && now - state.lastRenderTickAt < minIntervalMs) {
      schedulePacedFrame(state.lastRenderTickAt, activeTargetFps);
      return;
    }
  }
  state.lastRenderTickAt = now;
  renderedFrames += 1;
  const dt = Math.min(0.08, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;

  try {
    const metrics = IS_STAGE_ONLY_WINDOW && remoteStageMetrics ? remoteStageMetrics : audio.getMetrics(dt);

    // v1.7.6 Real-time BPM & Spectral Tonal Mood Emotion Palette Tracking
    const moodSnap = moodTracker.update(now, {
      beat: Boolean(metrics.beat),
      bins64: metrics.bins64,
      energy: metrics.energy,
    });
    state.lastMoodSnap = moodSnap;

    // Live FPS & Optional Telemetry HUD (Hotkey I)
    state.fpsFrames += 1;
    if (now - state.fpsLast >= 500) {
      state.fps = Math.round((state.fpsFrames * 1000) / Math.max(1, now - state.fpsLast));
      state.fpsFrames = 0;
      state.fpsLast = now;
      // v2.2.7 Adaptive Real-Time FPS Auto-Downgrade & Hysteresis Recovery (active in 'auto' tier)
      if (state.performanceTier === 'auto') {
        const isCappedHealthy = activeTargetFps <= 30 && state.fps >= 25;
        const govRes = perfGovernor.sample(state.fps, now, {
          throttledMode: Boolean(
            particles.isBootRamping ||
              prefersReducedMotion ||
              state.idlePaused ||
              !windowFocused ||
              isCappedHealthy ||
              (state.wallpaperMode && !visualStudio.isRecording())
          ),
        });
        if (govRes.changed) {
          applyResolvedPerformanceProfile(govRes.tier, 'auto', {
            autoReason: govRes.direction === 'downshift' ? '稳帧降档' : '满帧回升',
          });
        }
      }
      if (state.telemetryHudVisible && $('telemetryHud')) {
        const curPreset = PARTICLE_PRESETS[state.currentPresetIdx]?.name || '星云';
        const meterSnap = audioMeter.update(0.5, metrics);
        if (audio.analyser && typeof audio.analyser.getFloatTimeDomainData === 'function') {
          if (!hudTimeBuf || hudTimeBuf.length !== audio.analyser.fftSize) {
            hudTimeBuf = new Float32Array(audio.analyser.fftSize);
          }
          audio.analyser.getFloatTimeDomainData(hudTimeBuf);
        }
        const lufsSnap = lufsMeter.update(0.5, {
          timeData: hudTimeBuf,
          freqData: audio.freqData,
          sampleRate: audio.ctx?.sampleRate || 48000,
          fftSize: audio.analyser?.fftSize || 1024,
          energy: metrics.energy,
        });
        const keySnap = audio.freqData
          ? estimateMusicalKey(spectrumBinsToChroma12(audio.freqData, audio.ctx?.sampleRate || 48000, audio.analyser?.fftSize || 1024))
          : { key: '--', camelot: '--' };
        const baseHud = formatTelemetryHud({
          fps: state.fps,
          activeParticles: particles.activeParticles,
          bpm: moodSnap?.bpm || 0,
          moodLabel: moodSnap?.mood?.label || '',
          presetName: curPreset,
          cameraMode: particles.cameraRig?.mode || 'drift',
          spatialMode: audio.spatialMode || 'off',
          prismOn: particles.prismBloomEnabled,
          sectionLabel: state.autoCruise ? choreographer.section : '',
        });
        const keyTag = keySnap.key !== '--' ? ` · KEY ${keySnap.key} (${keySnap.camelot})` : '';
        const lufsTag = ` · LUFS ${lufsSnap.shortTermLufs} (I ${lufsSnap.integratedLufs}) · TP ${lufsSnap.truePeakDbTp} dBTP`;
        const gpuTag = state.gpuCapability?.computeReady ? ' · WebGPU-Ready' : '';
        $('telemetryHud').textContent = `${baseHud}${keyTag}${lufsTag} · ${meterSnap.balance.tag}${gpuTag}`;
      }
    }
    if (state.colorTheme === 'mood') {
      if (moodSnap.changed) {
        applyPalette({ rgb: moodSnap.mood.rgb, hex: moodSnap.mood.hex });
      }
      const badge = $('moodLiveBadge');
      if (badge) {
        badge.hidden = false;
        badge.textContent = `${moodSnap.bpm} BPM · ${moodSnap.mood.label}`;
      }
    }

    // Smooth Fluid Drum-Beat Feedback (Zero Harsh Flicker!)
    if (!prefersReducedMotion) {
      if (metrics.beat) {
        const strength = metrics.beatStrength || 1.0;
        particles.triggerBurst(0, 0, Math.min(1.55, 0.85 + strength * 0.45));
        vfx.onBeat(Math.min(1.45, 0.65 + strength * 0.55));
        spawnCoverRipple(strength);
      }
      if (metrics.snare) {
        vfx.onSnare(metrics.snarePulse);
      }
    }

    // v1.8.8 Real-Time Musical Section Auto-Choreographer (Verse / Buildup / Chorus Drop)
    const sectionSnap = choreographer.update(now, dt, metrics);
    if (state.autoCruise && (audio.isPlaying() || audio.isMicActive())) {
      if (sectionSnap.changed && sectionSnap.recommendedPreset) {
        state.autoCruiseElapsed = 0;
        setPresetUI(sectionSnap.recommendedPreset, true);
        if (sectionSnap.recommendedCamera) {
          particles.setCameraMode(sectionSnap.recommendedCamera);
          document.querySelectorAll('#cameraModePills [data-cam-mode]').forEach((b) => {
            b.classList.toggle('active', b.dataset.camMode === sectionSnap.recommendedCamera);
          });
        }
        if (sectionSnap.burstIntensity > 1.0) {
          particles.triggerBurst(0, 0, sectionSnap.burstIntensity);
        }
      } else {
        state.autoCruiseElapsed += dt;
        if (state.autoCruiseElapsed >= 24) {
          state.autoCruiseElapsed = 0;
          const nextIdx = (state.currentPresetIdx + 1) % PARTICLE_PRESETS.length;
          setPresetUI(PARTICLE_PRESETS[nextIdx].id, true);
        }
      }
    }

    // Smooth Breathing Tilt & Dynamic Liquid Cover Canvas (cached to eliminate redundant style writes)
    const showcase = $('coverShowcase');
    const motionImg = $('stageCoverImg');
    if (showcase && document.body.classList.contains('show-cover-stage')) {
      let nextShowcaseT = '';
      if (prefersReducedMotion) {
        nextShowcaseT = '';
      } else if (window.innerWidth <= 768) {
        // Skip 3D hover tilt on mobile so #coverShowcase never lifts into #topBar
        nextShowcaseT = '';
      } else {
        const rotY = (state.pointerNorm.x - 0.5) * 6;
        const rotX = (state.pointerNorm.y - 0.5) * -5;
        const smoothSwell = 1 + metrics.beatPulse * 0.020 + metrics.bass * 0.015;
        nextShowcaseT = `perspective(1000px) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg) scale(${smoothSwell.toFixed(3)})`;
      }
      if (_lastShowcaseTransform !== nextShowcaseT) {
        _lastShowcaseTransform = nextShowcaseT;
        showcase.style.transform = nextShowcaseT;
      }
      if (motionImg) {
        const nextImgT = prefersReducedMotion
          ? ''
          : `scale(${(1 + metrics.beatPulse * 0.055 + metrics.bass * 0.03).toFixed(3)})`;
        if (_lastStageImgTransform !== nextImgT) {
          _lastStageImgTransform = nextImgT;
          motionImg.style.transform = nextImgT;
        }
      }
    }
    const renderDt = prefersReducedMotion ? 0.001 : dt;
    renderDynamicCoverFx(renderDt, now * 0.001, metrics);

    const playBtn = $('btnPlay');
    if (playBtn) {
      const nextPlayT = audio.isPlaying() && !prefersReducedMotion
        ? `scale(${(1 + metrics.beatPulse * 0.075).toFixed(3)})`
        : '';
      if (_lastPlayBtnTransform !== nextPlayT) {
        _lastPlayBtnTransform = nextPlayT;
        playBtn.style.transform = nextPlayT;
      }
    }

    if (breathingCoach.active) {
      const bState = breathingCoach.tick(dt);
      if (bState) {
        metrics.bass = Math.max(metrics.bass || 0, bState.expansion * 0.62);
        metrics.energy = Math.max(metrics.energy || 0, bState.expansion * 0.52);
        const badge = $('breathingCoachBadge');
        if (badge) {
          badge.hidden = false;
          badge.textContent = `${bState.label.split('·')[0].trim()} ${bState.remainingSec.toFixed(1)}s`;
        }
      }
    }

    particles.render(renderDt, metrics);
    vfx.stereoFrames = vfx.showGoniometer ? audio.getStereoScopeFrames() : null;
    vfx.render(renderDt, metrics);
    if (visualStudio.isRecording()) {
      visualStudio.drawVideoFrame(metrics);
    }

    const cur = audio.getCurrentTime();
    const track = state.queue[state.currentIndex];
    const dur = audio.getDuration(track?.duration || 0);
    // v1.9.2 A-B Section Loop enforcement
    const loopBackTo = audio.isPlaying() ? abLoop.checkSeekTarget(cur) : null;
    if (loopBackTo !== null) {
      audio.seek(loopBackTo);
    } else if (
      silenceTrimmer.enabled &&
      audio.isPlaying() &&
      state.loopMode !== 'single' &&
      silenceTrimmer.update({
        dt,
        currentTime: cur,
        duration: dur,
        rmsEnergy: metrics.energy || 0,
        trackUid: track?.uid || track?.id || '',
        isPlaying: true,
      })
    ) {
      showToast('已智能跳过尾白静音，平滑衔接下一首');
      nextTrack();
    }
    const lyricTime = Math.max(0, cur + lyricOffsets.get(track?.uid));
    const curTrackUid = track?.uid || '';
    const lyricTrackChanged = curTrackUid !== _lastLyricTrackUid;
    if (lyricTrackChanged || !_lastLyricDomAt || now - _lastLyricDomAt >= 30 || prefersReducedMotion) {
      const ldt = _lastLyricDomAt ? Math.min(0.12, Math.max(0.001, (now - _lastLyricDomAt) / 1000)) : dt;
      _lastLyricDomAt = now;
      _lastLyricTrackUid = curTrackUid;
      lyrics.update(ldt, lyricTime, metrics);
    }
    if ($('chkLyricSculpt')?.checked && particles.ready && particles.particleProgReady && !particles.isBootRamping) {
      if (state.customSculptText) {
        particles.updateLyricSculpt(state.customSculptText, 0.5);
      } else {
        const snap = lyrics.getActiveSnapshot(lyricTime);
        particles.updateLyricSculpt(snap?.activeLine?.text || track?.title || '', snap?.progress ?? 0.5);
      }
    }

    const curStr = formatTime(cur);
    if (_lastTimeCurStr !== curStr) {
      _lastTimeCurStr = curStr;
      $('timeCurrent').textContent = curStr;
    }
    const durStr = formatTime(dur);
    if (_lastTimeDurStr !== durStr) {
      _lastTimeDurStr = durStr;
      $('timeTotal').textContent = durStr;
    }
    const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;
    const pctStr = `${(Math.round(pct * 5) / 5).toFixed(1)}%`;
    if (_lastPctStr !== pctStr) {
      _lastPctStr = pctStr;
      $('progressFill').style.width = pctStr;
      $('progressThumb').style.left = pctStr;
    }
    const _progSecKey = Math.floor(cur) * 10000 + Math.floor(dur);
    if (_progSecKey !== _lastProgressAriaKey) {
      _lastProgressAriaKey = _progSecKey;
      syncProgressAria(cur, dur);
    }
    const wfCanvas = $('waveformCanvas');
    if (wfCanvas) {
      const wfSeed = track?.uid || track?.id || track?.title || 'aether';
      if (state.waveformSeed !== wfSeed) {
        state.waveformSeed = wfSeed;
        state.waveformPeaks = synthesizeMusicalWaveform(wfSeed, 72);
      }
      if (!state.lastWfDrawAt || now - state.lastWfDrawAt > 120) {
        state.lastWfDrawAt = now;
        const loopSt = abLoop.getState ? abLoop.getState() : { active: false };
        renderWaveformCanvas(wfCanvas, state.waveformPeaks, {
          progress: pct / 100,
          loopStartRatio: loopSt.active && dur > 0 ? loopSt.a / dur : null,
          loopEndRatio: loopSt.active && dur > 0 ? loopSt.b / dur : null,
          accentA: state.coverPalette?.hex?.[0] || '#52dbff',
          accentB: state.coverPalette?.hex?.[1] || '#9473ff',
        });
      }
    }

    if (audio.isPlaying()) {
      pushWallpaperNowPlaying(false);
      savePlaybackSession();
    }
    if (!IS_STAGE_ONLY_WINDOW && stageSyncBridge.connected) {
      const snap = lyrics.getActiveSnapshot(lyricTime);
      stageSyncBridge.broadcast(
        {
          presetId: PARTICLE_PRESETS[state.currentPresetIdx]?.id || 'supernova',
          cameraMode: particles.cameraRig?.mode || 'drift',
          palette: state.coverPalette,
          track,
          lyricText: state.customSculptText || snap?.activeLine?.text || track?.title || '',
          lyricSub: snap?.activeLine?.trans || '',
          lyricProgress: state.customSculptText ? 0.5 : (snap?.progress ?? 0.5),
          metrics,
        },
        now
      );
    }
  } catch (err) {
    console.warn('[Aether Pulse] frame guard caught error:', err?.message || err);
  }

  const isActiveNow =
    audio.isPlaying() ||
    audio.isMicActive() ||
    visualStudio.isRecording() ||
    breathingCoach.active ||
    particles.isBootRamping ||
    particles.morphProgress < 0.99 ||
    state.wallpaperMode ||
    IS_STAGE_ONLY_WINDOW;

  if (prefersReducedMotion) {
    if (isActiveNow && !reducedMotionTimer) {
      reducedMotionTimer = setTimeout(() => {
        reducedMotionTimer = 0;
        scheduleNextFrame();
      }, 250);
    }
    return;
  }

  if (!isActiveNow && now - lastInteractionAt >= IDLE_STOP_MS) {
    state.idlePaused = true;
    return;
  }

  schedulePacedFrame(frameStartMs, activeTargetFps);
}

async function boot() {
  const bootProfiler = new BootProfiler();
  const isMobile = window.innerWidth <= 940;
  const initDensity = isMobile ? 0.58 : 0.68; // Calibrated for crisp lyric legibility while keeping rich starlight depth
  state.glassBlurRawPx = 18;
  state.targetFps = 60;
  state.idlePaused = false;
  particles.setDensity(initDensity);
  try {
    window.__AETHER_PARTICLE_METRICS__ = () => particles.getLyricSculptMetrics();
    window.__AETHER_PERF_STATS__ = () => ({
      perfTier: state.performanceTier || 'auto',
      resolvedTier: state.resolvedPerfTier || 'ultra',
      targetFps: state.targetFps || 60,
      renderer: particles.rendererName || '',
      isSoftwareRenderer: Boolean(particles.isSoftwareRenderer),
      ready: Boolean(particles.ready),
      particleProgReady: Boolean(particles.particleProgReady),
      isBootRamping: Boolean(particles.isBootRamping),
      activeParticles: particles.activeParticles,
      maxParticles: particles.maxParticles,
      fluidTrailsEnabled: Boolean(particles.fluidTrailsEnabled),
      glassBlurPx: Number.isFinite(state.effectiveGlassBlurPx) ? state.effectiveGlassBlurPx : 18,
      rafRunning: Boolean(rafId || rafPacerTimer),
      renderedFrames,
      idlePaused: Boolean(state.idlePaused),
      windowFocused,
      pageVisible,
      powerPaused: Boolean(state.powerPaused),
      bootProfile: bootProfiler.summary(),
    });
    window.__AETHER_RESILIENCE__ = () => {
      const b = resilienceBanner.getState();
      const cur = state.queue[state.currentIndex];
      return {
        online: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
        bannerVisible: b.visible,
        bannerState: b.state,
        bannerMessage: b.message,
        audioRetries: audioRetryLimiter.getAttempts(getTrackRetryKey(cur)),
        imgFallbacks: resilienceStats.imgFallbacks,
        searchState: $('searchResultsList')?.dataset?.state || 'idle',
        storageFallbackUsed: resilienceStats.storageFallbackUsed,
      };
    };
  } catch {
    // ignore readonly window errors
  }
  particles.setLyricSculptEnabled($('chkLyricSculpt')?.checked !== false);
  particles.setFluidTrailsEnabled($('chkFluidTrails')?.checked !== false && !IS_ANDROID_OR_HARMONY);
  if (IS_ANDROID_OR_HARMONY && $('chkFluidTrails')) $('chkFluidTrails').checked = false;
  applyPerformanceTier('auto', { persist: false });
  if (isMobile && $('densitySlider')) {
    $('densitySlider').value = '58';
    $('densityVal').textContent = '58%';
  }
  audio.setBeatGain(isMobile ? 1.25 : 1.1);
  state.uiLocale = detectInitialLocale({
    stored: (() => { try { return localStorage.getItem(LOCALE_STORAGE_KEY) || ''; } catch { return ''; } })(),
    navigatorLang: typeof navigator !== 'undefined' ? navigator.language || '' : '',
  });
  if (state.uiLocale === 'en') applyPlayerI18n(document, 'en');
  bindEvents();

  // Paint UI shell & cover immediately before WebGL2 context/shader compile or remote state hydration
  const first = state.queue[0];
  state.currentLyricPayload = first.lyric || null;
  updateNowPlayingUI(first, '无损原声');
  lyrics.setLyrics(first.lyric);
  if (IS_STAGE_ONLY_WINDOW) {
    setWallpaperMode(true);
    showToast('已连接主控窗口 · 双屏纯净粒子舞台就绪');
  }

  let particlesBootStarted = false;
  const startParticlesDeferred = () => {
    if (particlesBootStarted) return;
    particlesBootStarted = true;
    particles._onGpuInfo = ({ isSoftwareRenderer }) => {
      if (isSoftwareRenderer && state.performanceTier === 'auto') {
        applyPerformanceTier('auto', { persist: false });
      }
    };
    particles._onReady = () => {
      bootProfiler.mark('particles_ready');
      try { window.__AETHER_BOOT_PROFILE__ = bootProfiler.summary(); } catch {}
    };
    particles.initGL({ deferTrailsMs: 450, rampDurationMs: 700 });
    particles.setDensity(particles.density);
    applyPerformanceTier(state.performanceTier || 'auto', { persist: false });
    if (particles.isSoftwareRenderer && $('chkFluidTrails')) {
      $('chkFluidTrails').checked = false;
    }
    try { window.__AETHER_BOOT_PROFILE__ = bootProfiler.summary(); } catch {}
    resumeRenderLoop();
  };

  requestAnimationFrame(() => {
    updateHaloAnchorFromCover();
    bootProfiler.mark('first_frame');
    scheduleNextFrame();
    requestAnimationFrame(() => {
      setTimeout(startParticlesDeferred, 80);
    });
  });

  // Defer secondary updater check, WebGPU compute probe & wallpaper sync to browser idle slices
  scheduleIdleBootTask(() => {
    inAppUpdater = initInAppUpdater({ showToast });
    startWallpaperCommandSync();
    probeWebGpuCapability({ webgl2Supported: Boolean(particles.gl) })
      .then((cap) => {
        state.gpuCapability = cap;
        try { window.__AETHER_GPU_CAPABILITY__ = cap; } catch {}
        bootProfiler.mark('webgpu_probed');
      })
      .catch(() => {});
  }, { timeoutMs: 3500 });

  await fetchInitialState();
  restorePlaybackSession();
  bootProfiler.mark('state_hydrated');
  try { window.__AETHER_BOOT_PROFILE__ = bootProfiler.summary(); } catch {}

  // Handle pop-out launches from Wallpaper Engine (?from=wallpaper&tab=search|albums|playlists|custom|charts|queue|accounts|orbit)
  try {
    const qp = new URLSearchParams(window.location.search);
    const reqTab = qp.get('tab');
    const reqPf = qp.get('platform');
    const reqAlbumId = qp.get('albumId');
    if (reqTab === 'orbit') {
      setTimeout(() => openWallpaperOrbitTextDialog(), 150);
    } else if (reqTab === 'accounts') {
      setTimeout(() => $('btnAccounts')?.click(), 150);
    } else if (reqTab && ['search', 'albums', 'playlists', 'custom', 'charts', 'queue'].includes(reqTab)) {
      setTimeout(() => {
        openDrawer(reqTab);
        if (reqTab === 'albums' && reqPf && reqAlbumId && typeof openAlbumDetail === 'function') {
          openAlbumDetail(reqPf, reqAlbumId);
        } else if (reqTab === 'search') {
          $('searchInput')?.focus();
        } else if (reqTab === 'albums') {
          $('albumSearchInput')?.focus();
        } else if (reqTab === 'playlists') {
          $('importPlInput')?.focus();
        } else if (reqTab === 'custom') {
          $('newCustomPlName')?.focus();
        }
      }, 150);
    }
    if (qp.get('from') === 'wallpaper') {
      showToast('✦ 已从桌面壁纸唤起完整网页播放器：在此搜歌播放将自动同步回壁纸！');
    }
  } catch {
    // ignore URL param issues
  }
}

boot();
