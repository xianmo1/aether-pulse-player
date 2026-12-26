// Aether Pulse — Deterministic 3D Particle Target Sampler (v1.7.1 Lyric Sculpting + Extensible Point Clouds)
// Pure zero-dependency core math works identically in WebGL2 browser engines and Node.js unit tests.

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
    step = 2,
  } = {}
) {
  const out = new Float32Array(maxParticles * 4);
  if (!pixels || width <= 0 || height <= 0 || maxParticles <= 0) {
    return { buffer: out, activeCount: 0, sampledPixels: 0 };
  }

  const hits = [];
  const safeStep = Math.max(1, Math.floor(step));
  for (let y = 0; y < height; y += safeStep) {
    for (let x = 0; x < width; x += safeStep) {
      const idx = (y * width + x) * stride + (stride === 1 ? 0 : alphaOffset);
      if (pixels[idx] >= threshold) {
        hits.push(x, y);
      }
    }
  }

  const hitCount = hits.length >> 1;
  if (hitCount === 0) {
    return { buffer: out, activeCount: 0, sampledPixels: 0 };
  }

  const sculptCount = Math.max(1, Math.min(maxParticles, Math.floor(maxParticles * Math.max(0.05, Math.min(0.9, sculptRatio)))));
  const halfW = width * 0.5;
  const halfH = height * 0.5;
  // Deterministic LCG for crisp zero-flicker micro-jitter across character strokes
  let rng = 20261227;
  const nextRand = () => {
    rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
    return rng / 4294967296 - 0.5;
  };

  // Use golden-ratio stride to spread particles evenly across every stroke of every glyph
  const golden = 0.61803398875;
  for (let i = 0; i < sculptCount; i++) {
    const pick = Math.floor(((i * golden) % 1) * hitCount);
    const px = hits[pick * 2];
    const py = hits[pick * 2 + 1];
    const nx = (px - halfW) / Math.max(1, halfW); // -1 .. +1
    const ny = (halfH - py) / Math.max(1, halfH); // +1 .. -1 (WebGL Y-up)

    const off = i * 4;
    out[off + 0] = nx * scaleX + nextRand() * 0.022;
    out[off + 1] = ny * scaleY + yOffset + nextRand() * 0.022;
    out[off + 2] = 0.35 + nextRand() * depthJitter;
    out[off + 3] = 1.0; // flagged as sculpted lyric particle
  }

  return { buffer: out, activeCount: sculptCount, sampledPixels: hitCount };
}

let _lyricCanvas = null;

/**
 * Browser helper: rasterizes active lyric text (CJK / Latin) onto a crisp offscreen HiDPI canvas
 * and returns a Float32Array(maxParticles * 4) target buffer for WebGL2 vertex sculpting.
 */
export function sampleLyricTextToBuffer(text, maxParticles, options = {}) {
  const clean = normalizeLyricForSculpt(text, options.maxChars || 16);
  if (!clean || typeof document === 'undefined') {
    return { buffer: new Float32Array(maxParticles * 4), activeCount: 0, text: '' };
  }

  const W = options.width || 640;
  const H = options.height || 160;
  if (!_lyricCanvas) {
    _lyricCanvas = document.createElement('canvas');
  }
  if (_lyricCanvas.width !== W || _lyricCanvas.height !== H) {
    _lyricCanvas.width = W;
    _lyricCanvas.height = H;
  }
  const ctx = _lyricCanvas.getContext('2d', { willReadFrequently: true });
  ctx.clearRect(0, 0, W, H);

  // Dynamically size font so both 4-char CJK lines and 16-char lines fill the constellation crisply
  const charLen = Array.from(clean).length;
  const fontSize = Math.max(38, Math.min(84, Math.floor((W * 0.88) / Math.max(4, charLen * 0.96))));
  ctx.font = `800 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", "SF Pro Display", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.fillText(clean, W / 2, H / 2, W * 0.92);

  const imgData = ctx.getImageData(0, 0, W, H);
  const res = sampleMaskPoints(imgData.data, W, H, maxParticles, {
    stride: 4,
    alphaOffset: 3,
    threshold: 82,
    sculptRatio: options.sculptRatio ?? 0.32,
    scaleX: options.scaleX ?? 2.35,
    scaleY: options.scaleY ?? 0.68,
    yOffset: options.yOffset ?? 0.45,
    step: 2,
  });
  return { ...res, text: clean };
}
