// Aether Pulse — Deterministic 3D Particle Target Sampler (v1.7.1 Lyric Sculpting + Extensible Point Clouds)
// Pure zero-dependency core math works identically in WebGL2 browser engines and Node.js unit tests.

export const LYRIC_CLARITY_DEFAULTS = Object.freeze({
  desktop: Object.freeze({
    density: 0.68,
    sculptRatio: 0.085,
    maxSculptParticles: 7200,
    sampleStep: 3,
    alphaThreshold: 132,
    fontWeight: 600,
    strokeJitter: 0.006,
    depthJitter: 0.024,
    coreAlpha: 0.80,
    edgeAlpha: 0.16,
    minPointPx: 1.3,
    maxPointPx: 3.6,
    bgDimFactor: 0.30,
    maxCharsPerLine: 14,
    shortMaxChars: 5,
    maxTotalChars: 34,
  }),
  fullscreen: Object.freeze({
    density: 0.68,
    sculptRatio: 0.095,
    maxSculptParticles: 8800,
    sampleStep: 3,
    alphaThreshold: 132,
    fontWeight: 600,
    strokeJitter: 0.006,
    depthJitter: 0.024,
    coreAlpha: 0.82,
    edgeAlpha: 0.16,
    minPointPx: 1.4,
    maxPointPx: 4.0,
    bgDimFactor: 0.28,
    maxCharsPerLine: 16,
    shortMaxChars: 5,
    maxTotalChars: 38,
  }),
  mobile: Object.freeze({
    density: 0.58,
    sculptRatio: 0.06,
    maxSculptParticles: 3200,
    sampleStep: 3,
    alphaThreshold: 136,
    fontWeight: 600,
    strokeJitter: 0.005,
    depthJitter: 0.020,
    coreAlpha: 0.78,
    edgeAlpha: 0.14,
    minPointPx: 1.1,
    maxPointPx: 2.9,
    bgDimFactor: 0.24,
    maxCharsPerLine: 12,
    shortMaxChars: 5,
    maxTotalChars: 28,
  }),
});

export function resolveLyricClarityProfile({
  viewportWidth = 1440,
  isFullscreen = false,
  isMobile = false,
} = {}) {
  const vw = Number(viewportWidth) || 1440;
  if (isMobile || vw <= 768) {
    return { tier: 'mobile', ...LYRIC_CLARITY_DEFAULTS.mobile };
  }
  if (isFullscreen || vw >= 1680) {
    return { tier: 'fullscreen', ...LYRIC_CLARITY_DEFAULTS.fullscreen };
  }
  return { tier: 'desktop', ...LYRIC_CLARITY_DEFAULTS.desktop };
}

export function formatLyricDisplayLayout(
  rawText = '',
  {
    maxCharsPerLine = 14,
    shortMaxChars = 5,
    maxTotalChars = 34,
    canvasWidth = 640,
  } = {}
) {
  let clean = String(rawText || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!clean) {
    return {
      text: '',
      lines: [],
      lineCount: 0,
      bucket: 'empty',
      charCount: 0,
      splitIndex: 0,
      fontScale: 1,
      canvasFontPx: 46,
    };
  }
  let chars = Array.from(clean);
  if (chars.length > maxTotalChars) {
    chars = chars.slice(0, maxTotalChars);
    clean = chars.join('').trim();
    chars = Array.from(clean);
  }
  const charCount = chars.length;

  if (charCount <= shortMaxChars) {
    return {
      text: clean,
      lines: [clean],
      lineCount: 1,
      bucket: 'short',
      charCount,
      splitIndex: charCount,
      fontScale: 0.92,
      canvasFontPx: Math.round(Math.min(56, Math.max(44, canvasWidth * 0.084))),
    };
  }

  if (charCount <= maxCharsPerLine) {
    return {
      text: clean,
      lines: [clean],
      lineCount: 1,
      bucket: 'normal',
      charCount,
      splitIndex: charCount,
      fontScale: 1.0,
      canvasFontPx: Math.round(
        Math.max(40, Math.min(54, (canvasWidth * 0.80) / Math.max(6, charCount * 0.98)))
      ),
    };
  }

  const mid = Math.ceil(charCount / 2);
  const punctRe = /[，。、；：！？,·—]/;
  let bestSplit = -1;
  let bestDist = Infinity;
  const searchMin = Math.max(2, mid - 4);
  const searchMax = Math.min(charCount - 2, mid + 4);
  for (let i = searchMin; i <= searchMax; i++) {
    const ch = chars[i - 1];
    if (punctRe.test(ch)) {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = i;
      }
    } else if (ch === ' ' && bestSplit === -1) {
      const dist = Math.abs(i - mid);
      if (dist < bestDist) {
        bestDist = dist;
        bestSplit = i;
      }
    }
  }
  const splitIdx = bestSplit > 0 ? bestSplit : mid;
  const line1 = chars.slice(0, splitIdx).join('').trim();
  const line2 = chars.slice(splitIdx).join('').trim();
  const lines = line1 && line2 ? [line1, line2] : [clean];
  const maxLineLen = lines.reduce((acc, s) => Math.max(acc, Array.from(s).length), 1);
  const rawScale = 0.92 - Math.max(0, maxLineLen - 10) * 0.02;
  const fontScale = Number(Math.max(0.80, Math.min(0.92, rawScale)).toFixed(3));
  const canvasFontPx = Math.round(
    Math.max(32, Math.min(44, (canvasWidth * 0.84) / Math.max(8, maxLineLen * 1.02)))
  );

  return {
    text: clean,
    lines,
    lineCount: lines.length,
    bucket: 'long',
    charCount,
    splitIndex: Array.from(lines[0]).length,
    fontScale,
    canvasFontPx,
  };
}

export function normalizeLyricForSculpt(raw = '', maxChars = 16) {
  const cleaned = String(raw || '')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/[《》「」『』()（）【】]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  const chars = Array.from(cleaned);
  return chars.length > maxChars ? chars.slice(0, maxChars).join('') : cleaned;
}

/**
 * Computes gather -> crystalline hold -> stardust disperse envelope from lyric line progress [0..1].
 * - [0.00 .. gatherEnd]: particles sweep in and lock onto Chinese character strokes
 * - [gatherEnd .. disperseStart]: luminous hold with subtle breathing
 * - [disperseStart .. 1.00]: particles burst outward back into the nebula
 */
export function computeLyricMorphPhase(progress = 0, { gatherEnd = 0.22, disperseStart = 0.80 } = {}) {
  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  if (p < gatherEnd) {
    const t = p / Math.max(0.001, gatherEnd);
    const easeOut = 1 - Math.pow(1 - t, 3);
    return { phase: 'gather', strength: easeOut, disperse: 0 };
  }
  if (p <= disperseStart) {
    return { phase: 'hold', strength: 1.0, disperse: 0 };
  }
  const t = (p - disperseStart) / Math.max(0.001, 1 - disperseStart);
  const easeIn = t * t * (3 - 2 * t);
  return {
    phase: 'disperse',
    strength: Math.max(0, 1 - easeIn * 0.92),
    disperse: easeIn,
  };
}

/**
 * Pure pixel-mask sampler (usable in Node.js without DOM):
 * Reads RGBA (stride 4) or single-channel alpha (stride 1) buffer and fills a Float32Array(maxParticles * 4)
 * with [x, y, z, sculptFlag(0|1)] centered in 3D world space.
 */
export function sampleMaskPoints(
  pixels,
  width,
  height,
  maxParticles,
  {
    stride = 4,
    alphaOffset = 3,
    threshold = 84,
    sculptRatio = 0.34,
    scaleX = 2.45,
    scaleY = 0.72,
    yOffset = 0.42,
    depthJitter = 0.10,
    jitter = 0.022,
    step = 2,
    maxSculptParticles = null,
    encodeEdgeWeight = false,
  } = {}
) {
  const out = new Float32Array(maxParticles * 4);
  if (!pixels || width <= 0 || height <= 0 || maxParticles <= 0) {
    return { buffer: out, activeCount: 0, sampledPixels: 0 };
  }

  const hits = [];
  const safeStep = Math.max(1, Math.floor(step));
  const readAlpha = (x, y) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return 0;
    const idx = (y * width + x) * stride + (stride === 1 ? 0 : alphaOffset);
    return pixels[idx] || 0;
  };
  for (let y = 0; y < height; y += safeStep) {
    for (let x = 0; x < width; x += safeStep) {
      const a = readAlpha(x, y);
      if (a >= threshold) {
        hits.push(x, y, a);
      }
    }
  }

  const hitCount = Math.floor(hits.length / 3);
  if (hitCount === 0) {
    return { buffer: out, activeCount: 0, sampledPixels: 0 };
  }

  let sculptCount = Math.max(1, Math.min(maxParticles, Math.floor(maxParticles * Math.max(0.05, Math.min(0.9, sculptRatio)))));
  if (Number.isFinite(maxSculptParticles) && maxSculptParticles > 0) {
    sculptCount = Math.min(sculptCount, Math.floor(maxSculptParticles));
  }
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const safeJitter = Math.max(0, Number(jitter) || 0);
  // Deterministic LCG for crisp zero-flicker micro-jitter across character strokes
  let rng = 20261227;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296 - 0.5;
  };

  // Use golden-ratio stride to spread particles evenly across every stroke of every glyph
  const golden = 0.61803398875;
  for (let i = 0; i < sculptCount; i++) {
    const pick = Math.floor(((i * golden) % 1) * hitCount) * 3;
    const px = hits[pick];
    const py = hits[pick + 1];
    const pa = hits[pick + 2];
    const nx = (px - halfW) / Math.max(1, halfW); // -1 .. +1
    const ny = (halfH - py) / Math.max(1, halfH); // +1 .. -1 (WebGL Y-up)

    let packedFlag = 1.0;
    if (encodeEdgeWeight) {
      let neighbors = 0;
      if (readAlpha(px - safeStep, py) >= threshold) neighbors++;
      if (readAlpha(px + safeStep, py) >= threshold) neighbors++;
      if (readAlpha(px, py - safeStep) >= threshold) neighbors++;
      if (readAlpha(px, py + safeStep) >= threshold) neighbors++;
      const neighborRatio = neighbors / 4;
      const alphaNorm = Math.max(0, Math.min(1, pa / 255));
      const coreWeight = Math.max(0, Math.min(1, neighborRatio * 0.65 + alphaNorm * 0.35));
      // Keep w strictly in [0.55, 1.0] so GLSL (aMorphTarget.w > 0.5) stays intact while carrying core weight
      packedFlag = 0.55 + 0.45 * coreWeight;
    }

    const off = i * 4;
    out[off + 0] = nx * scaleX + nextRand() * safeJitter;
    out[off + 1] = ny * scaleY + yOffset + nextRand() * safeJitter;
    out[off + 2] = 0.35 + nextRand() * depthJitter;
    out[off + 3] = packedFlag;
  }

  return { buffer: out, activeCount: sculptCount, sampledPixels: hitCount };
}

let _lyricCanvas = null;

/**
 * Browser helper: rasterizes active lyric text (CJK / Latin) onto a crisp offscreen HiDPI canvas
 * and returns a Float32Array(maxParticles * 4) target buffer for WebGL2 vertex sculpting.
 */
export function sampleLyricTextToBuffer(text, maxParticles, options = {}) {
  const profile = resolveLyricClarityProfile(options);
  const W = options.width || 640;
  const H = options.height || 200;
  const cleaned = normalizeLyricForSculpt(text, options.maxChars || profile.maxTotalChars);
  const layout = formatLyricDisplayLayout(cleaned, {
    maxCharsPerLine: options.maxCharsPerLine ?? profile.maxCharsPerLine,
    shortMaxChars: options.shortMaxChars ?? profile.shortMaxChars,
    maxTotalChars: options.maxChars ?? profile.maxTotalChars,
    canvasWidth: W,
  });
  if (!layout.text || typeof document === 'undefined') {
    return {
      buffer: new Float32Array(maxParticles * 4),
      activeCount: 0,
      text: '',
      lines: [],
      layout,
      profile,
    };
  }

  if (!_lyricCanvas) {
    _lyricCanvas = document.createElement('canvas');
  }
  if (_lyricCanvas.width !== W || _lyricCanvas.height !== H) {
    _lyricCanvas.width = W;
    _lyricCanvas.height = H;
  }
  const ctx = _lyricCanvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);

  ctx.font = `${profile.fontWeight} ${layout.canvasFontPx}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "SF Pro Display", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  if (layout.lines.length === 1) {
    ctx.fillText(layout.lines[0], W / 2, H / 2, W * 0.90);
  } else {
    const gap = Math.round(layout.canvasFontPx * 0.64);
    ctx.fillText(layout.lines[0], W / 2, H / 2 - gap, W * 0.90);
    ctx.fillText(layout.lines[1], W / 2, H / 2 + gap, W * 0.90);
  }

  const imgData = ctx.getImageData(0, 0, W, H);
  const res = sampleMaskPoints(imgData.data, W, H, maxParticles, {
    stride: 4,
    alphaOffset: 3,
    threshold: options.threshold ?? profile.alphaThreshold,
    sculptRatio: options.sculptRatio ?? profile.sculptRatio,
    maxSculptParticles: options.maxSculptParticles ?? profile.maxSculptParticles,
    scaleX: options.scaleX ?? 2.35,
    scaleY: layout.lines.length > 1 ? (options.scaleY ?? 0.78) : (options.scaleY ?? 0.58),
    yOffset: options.yOffset ?? 0.45,
    step: options.step ?? profile.sampleStep,
    jitter: options.jitter ?? profile.strokeJitter,
    depthJitter: options.depthJitter ?? profile.depthJitter,
    encodeEdgeWeight: true,
  });
  return { ...res, text: layout.text, lines: layout.lines, layout, profile };
}

/**
 * Pure RGBA pixel -> 3D Luminance-Relief True-Color RGB Point Cloud sampler (v1.7.2).
 * Usable in both Node.js tests and WebGL2 engines with zero DOM dependency.
 * Returns { positions: Float32Array(maxParticles*4), colors: Float32Array(maxParticles*4), activeCount, sampledPixels }.
 */
export function sampleImagePointCloud(
  rgba,
  width,
  height,
  maxParticles,
  {
    cloudRatio = 0.74,
    scale = 1.62,
    reliefDepth = 0.82,
    minLuma = 0.04,
    step = 1,
    vibrancy = 1.14,
  } = {}
) {
  const positions = new Float32Array(maxParticles * 4);
  const colors = new Float32Array(maxParticles * 4);
  if (!rgba || width <= 0 || height <= 0 || maxParticles <= 0) {
    return { positions, colors, activeCount: 0, sampledPixels: 0 };
  }

  const hits = [];
  const s = Math.max(1, Math.floor(step));
  for (let y = 0; y < height; y += s) {
    for (let x = 0; x < width; x += s) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3] ?? 255;
      if (a < 24) continue;
      const r = rgba[idx] / 255;
      const g = rgba[idx + 1] / 255;
      const b = rgba[idx + 2] / 255;
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma < minLuma) continue;
      hits.push(x, y, r, g, b, luma);
    }
  }

  const hitCount = Math.floor(hits.length / 6);
  if (hitCount === 0) {
    return { positions, colors, activeCount: 0, sampledPixels: 0 };
  }

  const cloudCount = Math.max(
    1,
    Math.min(maxParticles, Math.floor(maxParticles * Math.max(0.1, Math.min(0.95, cloudRatio))))
  );
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  const golden = 0.61803398875;

  let rng = 2026172;
  const jitter = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296 - 0.5;
  };

  for (let i = 0; i < cloudCount; i++) {
    const pick = Math.floor(((i * golden) % 1) * hitCount) * 6;
    const px = hits[pick + 0];
    const py = hits[pick + 1];
    const r0 = hits[pick + 2];
    const g0 = hits[pick + 3];
    const b0 = hits[pick + 4];
    const luma = hits[pick + 5];

    const nx = (px - halfW) / Math.max(1, halfW);
    const ny = (halfH - py) / Math.max(1, halfH);
    const avg = (r0 + g0 + b0) / 3;
    const cr = Math.max(0, Math.min(1, avg + (r0 - avg) * vibrancy));
    const cg = Math.max(0, Math.min(1, avg + (g0 - avg) * vibrancy));
    const cb = Math.max(0, Math.min(1, avg + (b0 - avg) * vibrancy));

    const off = i * 4;
    positions[off + 0] = nx * scale + jitter() * 0.018;
    positions[off + 1] = ny * scale + jitter() * 0.018;
    positions[off + 2] = (luma - 0.5) * reliefDepth + 0.25;
    positions[off + 3] = 1.0;

    colors[off + 0] = cr;
    colors[off + 1] = cg;
    colors[off + 2] = cb;
    colors[off + 3] = luma;
  }

  return { positions, colors, activeCount: cloudCount, sampledPixels: hitCount };
}

let _coverCloudCanvas = null;

/**
 * Browser helper: samples an <img> or <canvas> album cover into a 96x96 RGB bas-relief point cloud.
 * Gracefully falls back to a synthesized iridescent gradient orb if image is cross-origin tainted.
 */
export function sampleImageElementToPointCloud(imgOrCanvas, maxParticles, options = {}) {
  if (typeof document === 'undefined') {
    return {
      positions: new Float32Array(maxParticles * 4),
      colors: new Float32Array(maxParticles * 4),
      activeCount: 0,
      sampledPixels: 0,
    };
  }
  const S = options.gridSize || 96;
  const initCanvas = () => {
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    return c;
  };
  if (!_coverCloudCanvas) {
    _coverCloudCanvas = initCanvas();
  }
  _coverCloudCanvas.width = S;
  _coverCloudCanvas.height = S;
  let ctx = _coverCloudCanvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, S, S);

  let drew = false;
  if (imgOrCanvas) {
    try {
      const iw = imgOrCanvas.naturalWidth || imgOrCanvas.width || 0;
      const ih = imgOrCanvas.naturalHeight || imgOrCanvas.height || 0;
      if (iw > 0 && ih > 0) {
        const crop = Math.min(iw, ih);
        ctx.drawImage(imgOrCanvas, (iw - crop) / 2, (ih - crop) / 2, crop, crop, 0, 0, S, S);
        // Probe readback to detect cross-origin tainted canvas immediately
        ctx.getImageData(0, 0, 1, 1);
        drew = true;
      }
    } catch {
      drew = false;
      // HTML5 canvas taint is permanent on the element; discard and allocate a fresh clean canvas
      _coverCloudCanvas = initCanvas();
      ctx = _coverCloudCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  if (!drew) {
    const pal = options.fallbackPalette || ['#52dbff', '#9473ff', '#f580db'];
    const g = ctx.createRadialGradient(S * 0.5, S * 0.45, S * 0.06, S * 0.5, S * 0.5, S * 0.55);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.35, pal[0]);
    g.addColorStop(0.72, pal[1]);
    g.addColorStop(1, pal[2]);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, S, S);
  }

  try {
    const imgData = ctx.getImageData(0, 0, S, S);
    return sampleImagePointCloud(imgData.data, S, S, maxParticles, options);
  } catch {
    return {
      positions: new Float32Array(maxParticles * 4),
      colors: new Float32Array(maxParticles * 4),
      activeCount: 0,
      sampledPixels: 0,
    };
  }
}
