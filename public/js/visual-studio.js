// Aether Pulse Visual Studio (v1.7.0)
// 1. 9:16 Vertical Lyric Video Exporter (15-30s, MediaRecorder MP4/WebM, <100ms sync, <50MB, toggleable watermark)
// 2. Apple Liquid Glass Share Card PNG Generator (Cover + Lyric Quote + Release QR Code -> Generate / Save / Clipboard)
import { renderQrToCanvas } from './qrcode-mini.js';
import { encodeShareLandingUrl } from './share-link.js';

export const RELEASE_QR_URL = 'https://github.com/xianmo1/aether-pulse-player/releases/latest';
export const MAX_EXPORT_BYTES = 50 * 1024 * 1024;

export const VIDEO_ASPECTS = {
  '9:16': { label: '9:16 竖屏（抖音 / 小红书 / B站）', r720: [720, 1280], r1080: [1080, 1920] },
  '1:1': { label: '1:1 方形（朋友圈 / Instagram）', r720: [720, 720], r1080: [1080, 1080] },
  '16:9': { label: '16:9 横屏（B站 / YouTube MV）', r720: [1280, 720], r1080: [1920, 1080] },
};

export const VIDEO_TEMPLATES = {
  liquid: { id: 'liquid', label: '液态极光（默认）' },
  vinyl: { id: 'vinyl', label: '旋转黑胶唱片' },
  cinema: { id: 'cinema', label: '极简电影宽银幕' },
};

export const SHARE_CARD_THEMES = {
  liquid: {
    id: 'liquid',
    label: '液态极光',
    bg: '#060916',
    cardFill: 'rgba(13, 19, 40, 0.74)',
    cardBorder: 'rgba(255, 255, 255, 0.24)',
    textPrimary: '#ffffff',
    textQuote: '#f5f9ff',
    textSub: 'rgba(205, 220, 252, 0.78)',
  },
  vinyl: {
    id: 'vinyl',
    label: '暗夜黑胶',
    bg: '#09090c',
    cardFill: 'rgba(18, 18, 22, 0.86)',
    cardBorder: 'rgba(255, 220, 168, 0.26)',
    textPrimary: '#fff6e8',
    textQuote: '#f8efe2',
    textSub: 'rgba(235, 214, 186, 0.72)',
  },
  letter: {
    id: 'letter',
    label: '暖金信笺',
    bg: '#16111c',
    cardFill: 'rgba(28, 20, 34, 0.80)',
    cardBorder: 'rgba(255, 196, 128, 0.34)',
    textPrimary: '#fff5e4',
    textQuote: '#ffeed2',
    textSub: 'rgba(255, 215, 175, 0.78)',
  },
};

export function resolveVideoDimensions(aspect = '9:16', resolution = '720p') {
  const spec = VIDEO_ASPECTS[aspect] || VIDEO_ASPECTS['9:16'];
  const [width, height] = resolution === '1080p' ? spec.r1080 : spec.r720;
  return { aspect: VIDEO_ASPECTS[aspect] ? aspect : '9:16', width, height };
}

export function pickBestRecorderMime(isTypeSupported = null) {
  const check =
    typeof isTypeSupported === 'function'
      ? isTypeSupported
      : (m) => (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function' ? MediaRecorder.isTypeSupported(m) : false);

  const candidates = [
    { mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4;codecs=avc1,mp4a.40.2', ext: 'mp4' },
    { mimeType: 'video/mp4', ext: 'mp4' },
    { mimeType: 'video/webm;codecs=vp9,opus', ext: 'webm' },
    { mimeType: 'video/webm;codecs=vp8,opus', ext: 'webm' },
    { mimeType: 'video/webm', ext: 'webm' },
  ];
  for (const c of candidates) {
    try {
      if (check(c.mimeType)) return c;
    } catch {
      // try next codec
    }
  }
  return { mimeType: '', ext: 'webm' };
}

export function computeVideoBudget(durationSec = 15, width = 720) {
  const dur = Math.max(5, Math.min(30, Number(durationSec) || 15));
  const audioBitsPerSecond = 128_000;
  // Target well below 50 MB (use 40 MB safety cap -> at 30s that allows up to ~10 Mbps, cap at 4.8 Mbps for 1080p / 3.2 Mbps for 720p)
  const targetByRes = width >= 1080 ? 4_800_000 : 3_200_000;
  const maxBySize = Math.floor(((40 * 1024 * 1024 * 8) / dur) - audioBitsPerSecond);
  const videoBitsPerSecond = Math.max(1_200_000, Math.min(targetByRes, maxBySize));
  const estimatedBytes = Math.round(((videoBitsPerSecond + audioBitsPerSecond) / 8) * dur);
  return { durationSec: dur, videoBitsPerSecond, audioBitsPerSecond, estimatedBytes };
}

export function selectShareQuoteLines(lines = [], activeIndex = 0, maxLines = 4) {
  if (!Array.isArray(lines) || lines.length === 0) return [];
  const clean = lines.filter((l) => l && String(l.text || '').trim());
  if (!clean.length) return [];
  const start = Math.max(0, Math.min(clean.length - 1, Number(activeIndex) || 0));
  const slice = clean.slice(start, start + Math.max(1, maxLines));
  return slice.map((l) => String(l.text).trim());
}

export function sanitizeExportFilename(raw = 'track') {
  return String(raw || 'track')
    .replace(/[\\/:*?"<>|\r\n]+/g, '_')
    .trim()
    .slice(0, 48) || 'track';
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function wrapTextLines(ctx, text, maxWidth, maxLines = 4) {
  const rawParagraphs = String(text || '').split(/\r?\n/);
  const out = [];
  for (const para of rawParagraphs) {
    const trimmed = para.trim();
    if (!trimmed) continue;
    let cur = '';
    for (const ch of trimmed) {
      const test = cur + ch;
      if (ctx.measureText(test).width > maxWidth && cur) {
        out.push(cur);
        cur = ch;
        if (out.length >= maxLines) return out;
      } else {
        cur = test;
      }
    }
    if (cur) {
      out.push(cur);
      if (out.length >= maxLines) return out;
    }
  }
  return out;
}

const _cleanReadbackCache = new WeakMap();
let _probeCanvas = null;
let _probeCtx = null;

function isCanvasReadbackClean(img) {
  if (!img || img.complete === false || !img.naturalWidth || !img.naturalHeight) return false;
  if (typeof document === 'undefined') return true;
  const srcKey = String(img.currentSrc || img.src || '');
  const cached = _cleanReadbackCache.get(img);
  if (cached && cached.srcKey === srcKey) return cached.clean;
  try {
    if (!_probeCanvas) {
      _probeCanvas = document.createElement('canvas');
      _probeCanvas.width = 1;
      _probeCanvas.height = 1;
      _probeCtx = _probeCanvas.getContext?.('2d', { willReadFrequently: true }) || _probeCanvas.getContext?.('2d');
    }
    if (!_probeCtx) return true;
    _probeCtx.clearRect(0, 0, 1, 1);
    _probeCtx.drawImage(img, 0, 0, 1, 1);
    if (typeof _probeCtx.getImageData === 'function') _probeCtx.getImageData(0, 0, 1, 1);
    _cleanReadbackCache.set(img, { srcKey, clean: true });
    return true;
  } catch {
    // Tainted probe canvas must be discarded so subsequent clean images don't inherit taint
    _probeCanvas = null;
    _probeCtx = null;
    _cleanReadbackCache.set(img, { srcKey, clean: false });
    return false;
  }
}

function drawCoverFit(ctx, img, dx, dy, dw, dh, { requireClean = false } = {}) {
  if (!img || img.complete === false || !img.naturalWidth || !img.naturalHeight) return false;
  if (requireClean && !isCanvasReadbackClean(img)) return false;
  const sw = img.naturalWidth;
  const sh = img.naturalHeight;
  const scale = Math.max(dw / sw, dh / sh);
  const cw = dw / scale;
  const ch = dh / scale;
  const sx = (sw - cw) / 2;
  const sy = (sh - ch) / 2;
  try {
    ctx.drawImage(img, sx, sy, cw, ch, dx, dy, dw, dh);
    return true;
  } catch {
    return false;
  }
}

function drawCanvasCoverCrop(ctx, srcCanvas, dw, dh) {
  if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return false;
  const sw = srcCanvas.width;
  const sh = srcCanvas.height;
  const scale = Math.max(dw / sw, dh / sh);
  const cw = dw / scale;
  const ch = dh / scale;
  const sx = (sw - cw) / 2;
  const sy = (sh - ch) / 2;
  try {
    ctx.drawImage(srcCanvas, sx, sy, cw, ch, 0, 0, dw, dh);
    return true;
  } catch {
    return false;
  }
}

export function createVisualStudio({
  glCanvas,
  vfxCanvas,
  getTrack,
  getCoverElement,
  getPaletteHex,
  getLyricSnapshot,
  getCurrentTime,
  getRecordableAudioStream,
  ensurePlaying,
  showToast,
} = {}) {
  const compositor = document.createElement('canvas');
  compositor.width = 720;
  compositor.height = 1280;
  const cCtx = compositor.getContext('2d', { alpha: false });

  let recorder = null;
  let recordingChunks = [];
  let isRecording = false;
  let disposed = false;
  let recStartedAt = 0;
  let recDurationSec = 15;
  let recShowWatermark = true;
  let recAspect = '9:16';
  let recTemplate = 'liquid';
  let recMime = 'video/webm';
  let recExt = 'webm';
  let recTimer = null;
  let recOnProgress = null;
  let recOnComplete = null;
  let recOnError = null;
  let previewTargetCanvas = null;
  let lastVideoObjectUrl = '';
  let activeVideoCaptureStream = null;

  function releaseCaptureTracks() {
    if (!activeVideoCaptureStream) return;
    try {
      for (const t of activeVideoCaptureStream.getTracks?.() || []) {
        try { t.stop(); } catch { /* ignore */ }
      }
    } catch {
      // ignore
    }
    activeVideoCaptureStream = null;
  }

  function getColors() {
    const pal = typeof getPaletteHex === 'function' ? getPaletteHex() : null;
    if (Array.isArray(pal) && pal.length >= 3) return pal;
    return ['#52dbff', '#9473ff', '#f28fe0'];
  }

  function drawVideoFrame(metrics = {}) {
    if (!cCtx) return;
    const w = compositor.width;
    const h = compositor.height;
    const [colA, colB, colC] = getColors();
    const track = getTrack?.() || { title: 'Aether Pulse', artist: 'Aether Pulse Studio', album: '' };
    const coverImg = getCoverElement?.();
    const curTime = Number(getCurrentTime?.() || 0);
    const snap = getLyricSnapshot?.(curTime) || { prevLine: null, activeLine: null, nextLines: [], progress: 0 };
    const beat = Number(metrics?.beatPulse || 0);
    const bass = Number(metrics?.bass || 0);

    // 1. Deep backdrop + live WebGL2 particle universe & Canvas2D VFX center-cropped to 9:16
    cCtx.fillStyle = '#050816';
    cCtx.fillRect(0, 0, w, h);
    const drewGl = drawCanvasCoverCrop(cCtx, glCanvas, w, h);
    if (!drewGl) {
      const bg = cCtx.createRadialGradient(w * 0.3, h * 0.25, 20, w * 0.5, h * 0.5, h * 0.8);
      bg.addColorStop(0, colA + '55');
      bg.addColorStop(0.5, colB + '33');
      bg.addColorStop(1, '#050816');
      cCtx.fillStyle = bg;
      cCtx.fillRect(0, 0, w, h);
    }
    drawCanvasCoverCrop(cCtx, vfxCanvas, w, h);

    // Subtle cinematic top/bottom readability vignette
    const vig = cCtx.createLinearGradient(0, 0, 0, h);
    vig.addColorStop(0, 'rgba(5, 8, 22, 0.42)');
    vig.addColorStop(0.35, 'rgba(5, 8, 22, 0.08)');
    vig.addColorStop(0.68, 'rgba(5, 8, 22, 0.25)');
    vig.addColorStop(1, 'rgba(5, 8, 22, 0.72)');
    cCtx.fillStyle = vig;
    cCtx.fillRect(0, 0, w, h);

    // 2. Template-Aware Recessed Album Cover / Vinyl Disc / Cinema Letterbox Framing
    const scalePulse = 1 + beat * 0.032 + bass * 0.018;
    const minSide = Math.min(w, h);
    const isWide = w > h;
    const isSquare = w === h;

    if (recTemplate === 'cinema') {
      // Minimalist Widescreen Cinema Letterbox Bars + Subtle Small Floating Cover
      const barH = Math.round(h * 0.075);
      cCtx.fillStyle = 'rgba(2, 4, 10, 0.88)';
      cCtx.fillRect(0, 0, w, barH);
      cCtx.fillRect(0, h - barH, w, barH);
      const miniSize = Math.round(minSide * 0.24);
      const mx = Math.round(w * 0.08);
      const my = Math.round(barH + h * 0.06);
      cCtx.save();
      drawRoundedRectPath(cCtx, mx, my, miniSize, miniSize, Math.round(miniSize * 0.14));
      cCtx.clip();
      if (!drawCoverFit(cCtx, coverImg, mx, my, miniSize, miniSize, { requireClean: true })) {
        const g = cCtx.createLinearGradient(mx, my, mx + miniSize, my + miniSize);
        g.addColorStop(0, colA);
        g.addColorStop(1, colB);
        cCtx.fillStyle = g;
        cCtx.fillRect(mx, my, miniSize, miniSize);
      }
      cCtx.restore();
      drawRoundedRectPath(cCtx, mx, my, miniSize, miniSize, Math.round(miniSize * 0.14));
      cCtx.strokeStyle = 'rgba(255,255,255,0.34)';
      cCtx.lineWidth = 2;
      cCtx.stroke();
    } else if (recTemplate === 'vinyl') {
      // Rotating Vinyl Record Disc + Grooves + Center Cover Label
      const discR = Math.round(minSide * (isWide ? 0.30 : isSquare ? 0.26 : 0.29));
      const discCx = isWide ? Math.round(w * 0.28) : w / 2;
      const discCy = isWide ? Math.round(h * 0.48) : Math.round(h * (isSquare ? 0.34 : 0.28));
      const spin = curTime * 0.65;
      cCtx.save();
      cCtx.translate(discCx, discCy);
      cCtx.scale(scalePulse, scalePulse);
      cCtx.rotate(spin);
      cCtx.shadowColor = colA + '55';
      cCtx.shadowBlur = 36 + beat * 20;
      cCtx.beginPath();
      cCtx.arc(0, 0, discR, 0, Math.PI * 2);
      cCtx.fillStyle = '#0c0d14';
      cCtx.fill();
      cCtx.shadowBlur = 0;
      cCtx.strokeStyle = 'rgba(255,255,255,0.12)';
      cCtx.lineWidth = 1.5;
      for (let gr = 0.56; gr <= 0.92; gr += 0.08) {
        cCtx.beginPath();
        cCtx.arc(0, 0, discR * gr, 0, Math.PI * 2);
        cCtx.stroke();
      }
      const lblR = Math.round(discR * 0.46);
      cCtx.save();
      cCtx.beginPath();
      cCtx.arc(0, 0, lblR, 0, Math.PI * 2);
      cCtx.clip();
      if (!drawCoverFit(cCtx, coverImg, -lblR, -lblR, lblR * 2, lblR * 2, { requireClean: true })) {
        const g = cCtx.createLinearGradient(-lblR, -lblR, lblR, lblR);
        g.addColorStop(0, colA);
        g.addColorStop(1, colC);
        cCtx.fillStyle = g;
        cCtx.fillRect(-lblR, -lblR, lblR * 2, lblR * 2);
      }
      cCtx.restore();
      cCtx.beginPath();
      cCtx.arc(0, 0, Math.max(6, discR * 0.08), 0, Math.PI * 2);
      cCtx.fillStyle = '#050816';
      cCtx.fill();
      cCtx.restore();
    } else {
      // Liquid Glass Dynamic Album Artwork Card
      const cardSize = Math.round(minSide * (isWide ? 0.50 : isSquare ? 0.44 : 0.54));
      const cardCx = isWide ? Math.round(w * 0.28) : w / 2;
      const cardCy = isWide ? Math.round(h * 0.47) : Math.round(h * (isSquare ? 0.34 : 0.275));
      cCtx.save();
      cCtx.translate(cardCx, cardCy);
      cCtx.scale(scalePulse, scalePulse);
      cCtx.shadowColor = colA + '66';
      cCtx.shadowBlur = 42 + beat * 24;
      drawRoundedRectPath(cCtx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, Math.round(cardSize * 0.1));
      cCtx.fillStyle = 'rgba(18, 24, 48, 0.72)';
      cCtx.fill();
      cCtx.shadowBlur = 0;

      cCtx.save();
      drawRoundedRectPath(cCtx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, Math.round(cardSize * 0.1));
      cCtx.clip();
      if (!drawCoverFit(cCtx, coverImg, -cardSize / 2, -cardSize / 2, cardSize, cardSize, { requireClean: true })) {
        const g = cCtx.createLinearGradient(-cardSize / 2, -cardSize / 2, cardSize / 2, cardSize / 2);
        g.addColorStop(0, colA);
        g.addColorStop(1, colB);
        cCtx.fillStyle = g;
        cCtx.fillRect(-cardSize / 2, -cardSize / 2, cardSize, cardSize);
      }
      const sheen = cCtx.createLinearGradient(0, -cardSize / 2, 0, cardSize * 0.1);
      sheen.addColorStop(0, 'rgba(255,255,255,0.22)');
      sheen.addColorStop(1, 'rgba(255,255,255,0)');
      cCtx.fillStyle = sheen;
      cCtx.fillRect(-cardSize / 2, -cardSize / 2, cardSize, cardSize * 0.6);
      cCtx.restore();

      drawRoundedRectPath(cCtx, -cardSize / 2, -cardSize / 2, cardSize, cardSize, Math.round(cardSize * 0.1));
      cCtx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      cCtx.lineWidth = Math.max(2, minSide / 360);
      cCtx.stroke();
      cCtx.restore();
    }

    // 3. Track Title & Artist (adapts cleanly to 9:16, 1:1 & 16:9!)
    const textCenterX = isWide && recTemplate !== 'cinema' ? Math.round(w * 0.70) : w / 2;
    const titleY = isWide && recTemplate !== 'cinema' ? Math.round(h * 0.24) : Math.round(h * (isSquare ? 0.62 : 0.495));
    cCtx.textAlign = 'center';
    cCtx.textBaseline = 'middle';
    cCtx.fillStyle = '#ffffff';
    cCtx.font = `700 ${Math.round(minSide * 0.046)}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
    cCtx.fillText(String(track.title || 'Aether Pulse').slice(0, 26), textCenterX, titleY, w * (isWide ? 0.48 : 0.84));

    cCtx.fillStyle = 'rgba(215, 228, 255, 0.76)';
    cCtx.font = `500 ${Math.round(minSide * 0.028)}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
    cCtx.fillText(String(track.artist || '').slice(0, 32), textCenterX, titleY + Math.round(minSide * 0.056), w * (isWide ? 0.46 : 0.8));

    // 4. 3D Floating Synced Lyrics (exact active snapshot -> <33ms sync accuracy!)
    const lyricCenterY = isWide && recTemplate !== 'cinema' ? Math.round(h * 0.56) : Math.round(h * (isSquare ? 0.79 : 0.68));
    const maxLyricW = isWide && recTemplate !== 'cinema' ? w * 0.48 : w * 0.84;

    if (snap.prevLine?.text) {
      cCtx.fillStyle = 'rgba(210, 224, 255, 0.36)';
      cCtx.font = `500 ${Math.round(minSide * 0.032)}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
      cCtx.fillText(snap.prevLine.text, textCenterX, lyricCenterY - Math.round(h * 0.072), maxLyricW);
    }

    const activeText = snap.activeLine?.text || track.title || '♪ 沉浸星海律动 ♪';
    const activeFontPx = Math.round(minSide * 0.050);
    cCtx.font = `700 ${activeFontPx}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
    const activeWrapped = wrapTextLines(cCtx, activeText, maxLyricW, 2);
    const lineGap = Math.round(activeFontPx * 1.32);
    const startActiveY = lyricCenterY - ((activeWrapped.length - 1) * lineGap) / 2;

    activeWrapped.forEach((lineStr, idx) => {
      const ly = startActiveY + idx * lineGap;
      const lineW = Math.min(maxLyricW, cCtx.measureText(lineStr).width);
      cCtx.fillStyle = 'rgba(255, 255, 255, 0.42)';
      cCtx.fillText(lineStr, textCenterX, ly, maxLyricW);
      const prog = Math.max(0.08, Math.min(1, snap.progress || 0));
      cCtx.save();
      cCtx.beginPath();
      cCtx.rect(textCenterX - lineW / 2 - 4, ly - activeFontPx, (lineW + 8) * prog, activeFontPx * 2);
      cCtx.clip();
      cCtx.shadowColor = colA;
      cCtx.shadowBlur = 22 + beat * 16;
      const txtGrad = cCtx.createLinearGradient(textCenterX - lineW / 2, ly, textCenterX + lineW / 2, ly);
      txtGrad.addColorStop(0, '#ffffff');
      txtGrad.addColorStop(0.55, colA);
      txtGrad.addColorStop(1, colC);
      cCtx.fillStyle = txtGrad;
      cCtx.fillText(lineStr, textCenterX, ly, maxLyricW);
      cCtx.restore();
    });

    let nextBaseY = startActiveY + activeWrapped.length * lineGap + Math.round(h * 0.015);
    if (snap.activeLine?.trans) {
      cCtx.fillStyle = 'rgba(220, 232, 255, 0.72)';
      cCtx.font = `400 ${Math.round(minSide * 0.028)}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
      cCtx.fillText(snap.activeLine.trans, textCenterX, nextBaseY, maxLyricW);
      nextBaseY += Math.round(h * 0.048);
    } else {
      nextBaseY += Math.round(h * 0.025);
    }

    (snap.nextLines || []).slice(0, 2).forEach((nl, i) => {
      cCtx.fillStyle = i === 0 ? 'rgba(210, 224, 255, 0.48)' : 'rgba(210, 224, 255, 0.24)';
      cCtx.font = `500 ${Math.round(minSide * (i === 0 ? 0.033 : 0.028))}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
      cCtx.fillText(nl.text, textCenterX, nextBaseY + i * Math.round(h * 0.052), maxLyricW);
    });

    // 5. Minimal Reactive Spectrum Horizon Bar
    const bars = 28;
    const barAreaW = w * 0.62;
    const barGap = barAreaW / bars;
    const barBaseY = Math.round(h * 0.895);
    const bins = metrics?.bins64;
    for (let i = 0; i < bars; i++) {
      const val = bins ? (bins[Math.floor((i / bars) * 40)] || 0) : (0.18 + Math.abs(Math.sin(curTime * 4 + i * 0.5)) * 0.35);
      const bh = Math.max(4, Math.min(48, val * 58 + beat * 16));
      const bx = (w - barAreaW) / 2 + i * barGap;
      cCtx.fillStyle = i % 2 === 0 ? colA + 'cc' : colC + 'bb';
      drawRoundedRectPath(cCtx, bx, barBaseY - bh / 2, Math.max(3, barGap * 0.52), bh, 4);
      cCtx.fill();
    }

    // 6. Toggleable Watermark Pill (scaled by minSide so 16:9 landscape stays crisp & never collides with spectrum bars)
    if (recShowWatermark) {
      const wmText = `AETHER PULSE  ·  ${String(track.title || '星云律动').slice(0, 18)}`;
      const wmFont = Math.round(minSide * 0.023);
      cCtx.font = `600 ${wmFont}px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif`;
      const pillW = Math.min(w * 0.78, cCtx.measureText(wmText).width + 44);
      const pillH = Math.round(minSide * 0.052);
      const px = (w - pillW) / 2;
      const py = Math.round(h * 0.945) - pillH / 2;
      drawRoundedRectPath(cCtx, px, py, pillW, pillH, pillH / 2);
      cCtx.fillStyle = 'rgba(12, 18, 36, 0.56)';
      cCtx.fill();
      cCtx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      cCtx.lineWidth = 1.5;
      cCtx.stroke();
      cCtx.fillStyle = 'rgba(235, 244, 255, 0.88)';
      cCtx.fillText(wmText, w / 2, py + pillH / 2 + 1, pillW - 24);
    }

    // Mirror onto modal mini preview canvas if open
    if (previewTargetCanvas && previewTargetCanvas.width && previewTargetCanvas.height) {
      const pCtx = previewTargetCanvas.getContext('2d');
      if (pCtx) {
        pCtx.clearRect(0, 0, previewTargetCanvas.width, previewTargetCanvas.height);
        pCtx.drawImage(compositor, 0, 0, previewTargetCanvas.width, previewTargetCanvas.height);
      }
    }
  }

  function startVideoRecording({
    durationSec = 15,
    resolution = '720p',
    aspect = '9:16',
    template = 'liquid',
    showWatermark = true,
    previewCanvas = null,
    onProgress,
    onComplete,
    onError,
  } = {}) {
    if (isRecording) return false;
    if (typeof MediaRecorder === 'undefined' || typeof compositor.captureStream !== 'function') {
      onError?.(new Error('当前运行环境不支持 MediaRecorder 视频录制'));
      return false;
    }

    const dims = resolveVideoDimensions(aspect, resolution);
    compositor.width = dims.width;
    compositor.height = dims.height;
    recAspect = dims.aspect;
    recTemplate = VIDEO_TEMPLATES[template] ? template : 'liquid';
    recShowWatermark = Boolean(showWatermark);
    previewTargetCanvas = previewCanvas;

    const budget = computeVideoBudget(durationSec, Math.max(compositor.width, compositor.height) >= 1920 ? 1080 : 720);
    recDurationSec = budget.durationSec;
    const codec = pickBestRecorderMime();
    recMime = codec.mimeType;
    recExt = codec.ext;
    recOnProgress = onProgress;
    recOnComplete = onComplete;
    recOnError = onError;

    // Auto-start playback so exported clip has real audio & moving lyrics
    try { ensurePlaying?.(); } catch { /* ignore */ }

    drawVideoFrame({});
    releaseCaptureTracks();
    let videoStream = null;
    try {
      videoStream = compositor.captureStream(30);
    } catch (capErr) {
      onError?.(capErr || new Error('当前画布受跨域限制，无法启动视频捕获'));
      return false;
    }
    activeVideoCaptureStream = videoStream;
    const tracks = [...videoStream.getVideoTracks()];
    try {
      const audioStream = getRecordableAudioStream?.();
      if (audioStream) {
        tracks.push(...audioStream.getAudioTracks());
      }
    } catch {
      // fallback to video-only if audio stream capture is restricted
    }
    const combined = new MediaStream(tracks);

    const opts = {
      videoBitsPerSecond: budget.videoBitsPerSecond,
      audioBitsPerSecond: budget.audioBitsPerSecond,
    };
    if (recMime) opts.mimeType = recMime;

    try {
      recorder = new MediaRecorder(combined, opts);
    } catch {
      try {
        recorder = new MediaRecorder(combined);
        recMime = recorder.mimeType || 'video/webm';
        recExt = recMime.includes('mp4') ? 'mp4' : 'webm';
      } catch (initErr) {
        releaseCaptureTracks();
        onError?.(initErr);
        return false;
      }
    }

    recordingChunks = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) recordingChunks.push(e.data);
    };
    recorder.onerror = (e) => {
      isRecording = false;
      clearInterval(recTimer);
      recTimer = null;
      recordingChunks = [];
      releaseCaptureTracks();
      if (!disposed) recOnError?.(e?.error || new Error('视频录制过程出现异常'));
    };
    recorder.onstop = () => {
      isRecording = false;
      clearInterval(recTimer);
      recTimer = null;
      const finalMime = recMime || recorder?.mimeType || 'video/webm';
      const ext = finalMime.includes('mp4') ? 'mp4' : 'webm';
      const chunksCopy = recordingChunks;
      recordingChunks = [];
      releaseCaptureTracks();
      if (disposed) return;
      const blob = new Blob(chunksCopy, { type: finalMime });
      if (lastVideoObjectUrl) {
        try { URL.revokeObjectURL(lastVideoObjectUrl); } catch { /* ignore */ }
      }
      lastVideoObjectUrl = URL.createObjectURL(blob);
      const track = getTrack?.();
      const aspectTag = recAspect.replace(':', 'x');
      const fileName = `Aether-Pulse-${sanitizeExportFilename(track?.title)}-${aspectTag}.${ext}`;
      recOnComplete?.({
        blob,
        url: lastVideoObjectUrl,
        size: blob.size,
        ext,
        mimeType: finalMime,
        fileName,
        elapsedSec: Math.min(recDurationSec, (Date.now() - recStartedAt) / 1000),
      });
    };

    isRecording = true;
    recStartedAt = Date.now();
    try {
      recorder.start(250);
    } catch (startErr) {
      isRecording = false;
      recordingChunks = [];
      releaseCaptureTracks();
      recorder = null;
      onError?.(startErr || new Error('无法启动视频录制器'));
      return false;
    }

    recTimer = setInterval(() => {
      if (!isRecording) return;
      const elapsedSec = (Date.now() - recStartedAt) / 1000;
      const pct = Math.min(100, (elapsedSec / recDurationSec) * 100);
      recOnProgress?.({ elapsedSec, durationSec: recDurationSec, pct });
      if (elapsedSec >= recDurationSec) {
        stopVideoRecording();
      }
    }, 100);

    return true;
  }

  function stopVideoRecording() {
    if (!isRecording || !recorder) return;
    isRecording = false;
    clearInterval(recTimer);
    recTimer = null;
    try {
      if (recorder.state !== 'inactive') recorder.stop();
    } catch {
      // ignore
    }
  }

  function renderShareCardToCanvas(
    canvas,
    { quoteText = '', showWatermark = true, themeId = 'liquid', moodTag = '', preset = 'supernova', bpm = 0 } = {}
  ) {
    if (!canvas) return null;
    const W = 1080;
    const H = 1520;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const theme = SHARE_CARD_THEMES[themeId] || SHARE_CARD_THEMES.liquid;
    const [colA, colB, colC] = getColors();
    const track = getTrack?.() || { title: '星海脉动', artist: 'Aether Pulse Studio', album: 'Nebula Resonance' };
    const coverImg = getCoverElement?.();

    // 1. Theme-Aware Deep Luminous Nebula Gradient Backdrop
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    const g1 = ctx.createRadialGradient(W * 0.22, H * 0.18, 30, W * 0.25, H * 0.25, W * 0.95);
    g1.addColorStop(0, colA + '68');
    g1.addColorStop(0.55, colB + '32');
    g1.addColorStop(1, 'rgba(6, 9, 22, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.82, H * 0.78, 20, W * 0.8, H * 0.75, W * 0.85);
    g2.addColorStop(0, colC + '58');
    g2.addColorStop(0.6, colB + '22');
    g2.addColorStop(1, 'rgba(6, 9, 22, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);

    // Subtle deterministic bokeh starlight points
    for (let i = 0; i < 65; i++) {
      const rx = ((Math.sin(i * 12.9898) * 43758.5453) % 1 + 1) % 1;
      const ry = ((Math.sin(i * 78.233) * 24634.6345) % 1 + 1) % 1;
      const rr = 1.4 + (i % 4) * 1.1;
      ctx.beginPath();
      ctx.arc(rx * W, ry * H, rr, 0, Math.PI * 2);
      ctx.fillStyle = i % 3 === 0 ? colA + '66' : 'rgba(255,255,255,0.34)';
      ctx.fill();
    }

    // 2. Main Apple Liquid Glass Editorial Poster Shell
    const pad = 64;
    const cardX = pad;
    const cardY = 72;
    const cardW = W - pad * 2;
    const cardH = H - 144;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 52;
    ctx.shadowOffsetY = 20;
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 46);
    ctx.fillStyle = theme.cardFill;
    ctx.fill();
    ctx.restore();

    // Specular rim & subtle top reflection
    ctx.save();
    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 46);
    ctx.clip();
    const topSheen = ctx.createLinearGradient(cardX, cardY, cardX, cardY + 260);
    topSheen.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    topSheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = topSheen;
    ctx.fillRect(cardX, cardY, cardW, 260);
    ctx.restore();

    drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 46);
    ctx.strokeStyle = theme.cardBorder;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Optional live BPM / Mood header badge stamp (v1.8.0)
    if (moodTag) {
      ctx.save();
      ctx.font = '600 22px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
      const tw = ctx.measureText(moodTag).width + 38;
      drawRoundedRectPath(ctx, W / 2 - tw / 2, cardY + 22, tw, 38, 19);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = colA + '88';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = colA;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(moodTag, W / 2, cardY + 42);
      ctx.restore();
    }

    // 3. Recessed Album Cover Art
    const artSize = 460;
    const artX = (W - artSize) / 2;
    const artY = cardY + 74;

    ctx.save();
    ctx.shadowColor = colA + '55';
    ctx.shadowBlur = 44;
    drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 34);
    ctx.fillStyle = 'rgba(20, 28, 56, 0.9)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.clip();
    if (!drawCoverFit(ctx, coverImg, artX, artY, artSize, artSize, { requireClean: true })) {
      const fg = ctx.createLinearGradient(artX, artY, artX + artSize, artY + artSize);
      fg.addColorStop(0, colA);
      fg.addColorStop(1, colB);
      ctx.fillStyle = fg;
      ctx.fillRect(artX, artY, artSize, artSize);
    }
    ctx.restore();
    drawRoundedRectPath(ctx, artX, artY, artSize, artSize, 34);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 4. Track Title & Artist
    const safeTitle = String(track.title || 'Aether Pulse');
    const safeArtist = String(track.artist || 'Aether Pulse Studio');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.textPrimary || '#ffffff';
    ctx.font = '700 44px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
    ctx.fillText(safeTitle.slice(0, 22), W / 2, artY + artSize + 58, cardW - 120);

    ctx.fillStyle = theme.textSub || 'rgba(205, 220, 252, 0.78)';
    ctx.font = '500 26px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
    const subMeta = [track.artist, track.album].filter(Boolean).join(' · ');
    ctx.fillText(subMeta.slice(0, 38), W / 2, artY + artSize + 108, cardW - 120);

    // 5. Lyric Quote Block with Glowing Accent Quote Bar
    const quoteTop = artY + artSize + 162;
    const quoteTextClean = String(quoteText || '').trim() || '每一记鼓点，都化作漫天通透星芒。';
    ctx.textAlign = 'left';
    ctx.font = '600 38px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
    const qLines = wrapTextLines(ctx, quoteTextClean, cardW - 210, 5);
    const qLineH = 60;
    const qBlockH = Math.max(120, qLines.length * qLineH + 24);

    // Accent bar
    const barGrad = ctx.createLinearGradient(0, quoteTop, 0, quoteTop + qBlockH);
    barGrad.addColorStop(0, colA);
    barGrad.addColorStop(1, colC);
    ctx.fillStyle = barGrad;
    drawRoundedRectPath(ctx, cardX + 78, quoteTop + 4, 8, Math.min(280, qBlockH - 12), 4);
    ctx.fill();

    ctx.fillStyle = theme.textQuote || '#f5f9ff';
    qLines.forEach((line, i) => {
      ctx.fillText(line, cardX + 114, quoteTop + 34 + i * qLineH, cardW - 190);
    });

    // 6. Footer Divider + Brand + Release QR Code
    const footY = cardY + cardH - 238;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cardX + 64, footY);
    ctx.lineTo(cardX + cardW - 64, footY);
    ctx.stroke();

    // Left brand copy
    ctx.textAlign = 'left';
    if (showWatermark) {
      ctx.fillStyle = '#ffffff';
      ctx.font = '700 32px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
      ctx.fillText('AETHER PULSE · 星云律动', cardX + 68, footY + 76);

      ctx.fillStyle = 'rgba(195, 214, 248, 0.78)';
      ctx.font = '400 22px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
      ctx.fillText('Apple 液态玻璃 · 实时星芒粒子 · 3D 浮动歌词', cardX + 68, footY + 122);

      ctx.fillStyle = colA;
      ctx.font = '500 20px ui-monospace,SFMono-Regular,Menlo,Consolas,monospace';
      ctx.fillText('扫码打开星云互动卡片 · 免费下载全平台开源版', cardX + 68, footY + 166);
    } else {
      ctx.fillStyle = 'rgba(210, 224, 255, 0.82)';
      ctx.font = '500 24px "PingFang SC","Microsoft YaHei",-apple-system,sans-serif';
      ctx.fillText('扫码体验同款液态玻璃互动卡片', cardX + 68, footY + 116);
    }

    // Right scannable QR code pointing to interactive Share Card Landing Page (falls back to Releases URL if QR overflows)
    const qrSize = 166;
    const qrX = cardX + cardW - 68 - qrSize;
    const qrY = footY + 34;
    const qrCanvas = document.createElement('canvas');
    const shareUrl = encodeShareLandingUrl(
      {
        title: safeTitle,
        artist: safeArtist,
        quote: quoteTextClean,
        theme: theme.id || themeId,
        accentA: colA,
        accentB: colB,
        preset,
        bpm,
      },
      { maxUrlChars: 440 }
    );
    try {
      try {
        renderQrToCanvas(qrCanvas, shareUrl, { size: qrSize, fg: '#0a1026', bg: '#ffffff' });
      } catch {
        renderQrToCanvas(qrCanvas, RELEASE_QR_URL, { size: qrSize, fg: '#0a1026', bg: '#ffffff' });
      }
      drawRoundedRectPath(ctx, qrX - 10, qrY - 10, qrSize + 20, qrSize + 20, 20);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.drawImage(qrCanvas, qrX, qrY, qrSize, qrSize);
    } catch {
      // fallback box
    }

    return canvas;
  }

  function saveShareCardPng(canvas) {
    if (!canvas) return false;
    const track = getTrack?.();
    const fileName = `Aether-Pulse-${sanitizeExportFilename(track?.title)}-card.png`;
    let url = '';
    try {
      url = canvas.toDataURL('image/png');
    } catch {
      showToast?.('封面图存在跨域限制，暂时无法导出 PNG，请切歌或重试', true);
      return false;
    }
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast?.(`已保存分享卡片：${fileName}`);
    return true;
  }

  async function copyShareCardToClipboard(canvas) {
    if (!canvas) return { ok: false, error: '画布未就绪' };
    // Path A: Native Electron OS clipboard (works regardless of HTTPS/focus permission quirks)
    if (window.aetherDesktop?.writeClipboardImage) {
      let dataUrl = '';
      try {
        dataUrl = canvas.toDataURL('image/png');
      } catch {
        throw new Error('封面图存在跨域限制，暂时无法复制到剪贴板');
      }
      const ok = await window.aetherDesktop.writeClipboardImage(dataUrl);
      if (ok) {
        showToast?.('分享卡片 PNG 已复制到系统剪贴板，可直接 Ctrl+V 粘贴发送');
        return { ok: true, method: 'electron-native' };
      }
    }
    // Path B: Standard Browser ClipboardItem API
    if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
      const blob = await new Promise((resolve) => {
        try {
          canvas.toBlob(resolve, 'image/png');
        } catch {
          resolve(null);
        }
      });
      if (blob) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
        showToast?.('分享卡片 PNG 已复制到剪贴板');
        return { ok: true, method: 'web-clipboard' };
      }
    }
    throw new Error('当前浏览器限制剪贴板写图，请点击「保存 PNG」');
  }

  function dispose() {
    disposed = true;
    stopVideoRecording();
    releaseCaptureTracks();
    recordingChunks = [];
    if (lastVideoObjectUrl) {
      try { URL.revokeObjectURL(lastVideoObjectUrl); } catch { /* ignore */ }
      lastVideoObjectUrl = '';
    }
  }

  return {
    compositor,
    isRecording: () => isRecording,
    drawVideoFrame,
    startVideoRecording,
    stopVideoRecording,
    renderShareCardToCanvas,
    saveShareCardPng,
    copyShareCardToClipboard,
    dispose,
  };
}
