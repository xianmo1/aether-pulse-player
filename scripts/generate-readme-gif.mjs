// Zero-dependency pure-Node GIF89a animated preview generator for README hero
// Renders a seamless 36-frame 9:16 vertical Lyric Video showcase (320x568, 12fps) -> docs/preview-lyric-video.gif
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_PATH = path.resolve(__dirname, '..', 'docs', 'preview-lyric-video.gif');
const WEB_OUT_PATH = path.resolve(__dirname, '..', 'website', 'assets', 'preview-lyric-video.gif');

const W = 320;
const H = 568;
const FRAMES = 36;
const DELAY_CS = 8; // 80ms (~12.5fps -> 2.88s seamless loop)

// Minimal crisp 5x7 uppercase bitmap font
const FONT5X7 = {
  ' ': ['00000', '00000', '00000', '00000', '00000', '00000', '00000'],
  'A': ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  'B': ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  'C': ['01110', '10001', '10000', '10000', '10000', '10001', '01110'],
  'D': ['11100', '10010', '10001', '10001', '10001', '10010', '11100'],
  'E': ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  'F': ['11111', '10000', '10000', '11110', '10000', '10000', '10000'],
  'G': ['01110', '10001', '10000', '10111', '10001', '10001', '01110'],
  'H': ['10001', '10001', '10001', '11111', '10001', '10001', '10001'],
  'I': ['01110', '00100', '00100', '00100', '00100', '00100', '01110'],
  'J': ['00111', '00010', '00010', '00010', '10010', '10010', '01100'],
  'K': ['10001', '10010', '10100', '11000', '10100', '10010', '10001'],
  'L': ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
  'M': ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  'N': ['10001', '11001', '10101', '10011', '10001', '10001', '10001'],
  'O': ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  'P': ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  'Q': ['01110', '10001', '10001', '10001', '10101', '10010', '01101'],
  'R': ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  'S': ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  'T': ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  'U': ['10001', '10001', '10001', '10001', '10001', '10001', '01110'],
  'V': ['10001', '10001', '10001', '10001', '10001', '01010', '00100'],
  'W': ['10001', '10001', '10001', '10101', '10101', '11011', '10001'],
  'X': ['10001', '10001', '01010', '00100', '01010', '10001', '10001'],
  'Y': ['10001', '10001', '01010', '00100', '00100', '00100', '00100'],
  'Z': ['11111', '00001', '00010', '00100', '01000', '10000', '11111'],
  '0': ['01110', '10011', '10101', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '01100'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000'],
  '·': ['00000', '00000', '00100', '01110', '00100', '00000', '00000'],
};

// Build a 256-color palette optimized for deep nebula + liquid glass + cyan/violet/rose highlights:
// 0..215: 6x6x6 RGB web cube
// 216..255: 40 rich deep-indigo / midnight / cyan-glow / lavender-glow tones for smooth dark gradients
const PALETTE = new Uint8Array(256 * 3);
const R_STEPS = [0, 51, 102, 153, 204, 255];
let pIdx = 0;
for (let r = 0; r < 6; r++) {
  for (let g = 0; g < 6; g++) {
    for (let b = 0; b < 6; b++) {
      PALETTE[pIdx * 3 + 0] = R_STEPS[r];
      PALETTE[pIdx * 3 + 1] = R_STEPS[g];
      PALETTE[pIdx * 3 + 2] = R_STEPS[b];
      pIdx++;
    }
  }
}
const EXTRA_TONES = [
  [4, 7, 18], [7, 11, 26], [11, 16, 36], [16, 23, 50],
  [21, 31, 66], [28, 40, 84], [36, 52, 104], [46, 66, 126],
  [12, 26, 48], [18, 40, 72], [24, 58, 98], [32, 80, 128],
  [44, 110, 165], [64, 150, 208], [86, 198, 240], [132, 228, 255],
  [184, 244, 255], [226, 250, 255], [244, 248, 255], [255, 255, 255],
  [28, 16, 52], [44, 24, 80], [64, 36, 112], [88, 52, 148],
  [118, 72, 188], [148, 98, 224], [178, 132, 246], [210, 174, 255],
  [48, 18, 44], [76, 28, 66], [112, 42, 92], [156, 62, 124],
  [202, 88, 158], [238, 122, 188], [252, 168, 214], [255, 214, 236],
  [18, 36, 46], [28, 62, 74], [44, 96, 110], [68, 138, 148],
];
for (const [r, g, b] of EXTRA_TONES) {
  PALETTE[pIdx * 3 + 0] = r;
  PALETTE[pIdx * 3 + 1] = g;
  PALETTE[pIdx * 3 + 2] = b;
  pIdx++;
}

// Precompute fast 5-bit-per-channel RGB -> nearest palette index LUT (32*32*32 = 32768 entries)
const LUT = new Uint8Array(32 * 32 * 32);
for (let r5 = 0; r5 < 32; r5++) {
  const r = (r5 << 3) | (r5 >> 2);
  for (let g5 = 0; g5 < 32; g5++) {
    const g = (g5 << 3) | (g5 >> 2);
    for (let b5 = 0; b5 < 32; b5++) {
      const b = (b5 << 3) | (b5 >> 2);
      let best = 0;
      let bestDist = 1e9;
      for (let i = 0; i < 256; i++) {
        const dr = r - PALETTE[i * 3];
        const dg = g - PALETTE[i * 3 + 1];
        const db = b - PALETTE[i * 3 + 2];
        const d = dr * dr * 2 + dg * dg * 4 + db * db * 3;
        if (d < bestDist) {
          bestDist = d;
          best = i;
        }
      }
      LUT[(r5 << 10) | (g5 << 5) | b5] = best;
    }
  }
}

// 4x4 Bayer ordered dithering matrix (-0.5 .. +0.5)
const BAYER4 = [
  0, 8, 2, 10,
  12, 4, 14, 6,
  3, 11, 1, 9,
  15, 7, 13, 5,
].map((v) => (v + 0.5) / 16 - 0.5);

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

function blendPixel(rgb, x, y, r, g, b, alpha) {
  if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
  const idx = (y * W + x) * 3;
  const a = alpha > 1 ? 1 : alpha;
  const inv = 1 - a;
  rgb[idx] = rgb[idx] * inv + r * a;
  rgb[idx + 1] = rgb[idx + 1] * inv + g * a;
  rgb[idx + 2] = rgb[idx + 2] * inv + b * a;
}

function addPixel(rgb, x, y, r, g, b, alpha) {
  if (x < 0 || y < 0 || x >= W || y >= H || alpha <= 0) return;
  const idx = (y * W + x) * 3;
  rgb[idx] = Math.min(255, rgb[idx] + r * alpha);
  rgb[idx + 1] = Math.min(255, rgb[idx + 1] + g * alpha);
  rgb[idx + 2] = Math.min(255, rgb[idx + 2] + b * alpha);
}

function drawGlowDot(rgb, cx, cy, radius, r, g, b, alpha) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const x1 = Math.min(W - 1, Math.ceil(cx + radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const y1 = Math.min(H - 1, Math.ceil(cy + radius));
  const invR = 1 / Math.max(0.5, radius);
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) * invR;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) * invR;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 1) continue;
      const falloff = Math.pow(1 - d2, 2.2) * alpha;
      addPixel(rgb, x, y, r, g, b, falloff);
    }
  }
}

function roundedRectSdf(px, py, cx, cy, hw, hh, rad) {
  const qx = Math.abs(px - cx) - hw + rad;
  const qy = Math.abs(py - cy) - hh + rad;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inn = Math.min(Math.max(qx, qy), 0);
  return out + inn - rad;
}

function drawGlassCard(rgb, x, y, w, h, rad, fillRgb, fillAlpha, borderAlpha = 0.28) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const hw = w / 2;
  const hh = h / 2;
  const x0 = Math.max(0, Math.floor(x - 2));
  const x1 = Math.min(W - 1, Math.ceil(x + w + 2));
  const y0 = Math.max(0, Math.floor(y - 2));
  const y1 = Math.min(H - 1, Math.ceil(y + h + 2));
  for (let py = y0; py <= y1; py++) {
    const grad = (py - y) / Math.max(1, h);
    for (let px = x0; px <= x1; px++) {
      const d = roundedRectSdf(px, py, cx, cy, hw, hh, rad);
      if (d <= 0) {
        const spec = Math.max(0, 1 - grad * 3.5) * 0.14;
        blendPixel(rgb, px, py, fillRgb[0] + 45 * spec, fillRgb[1] + 55 * spec, fillRgb[2] + 75 * spec, fillAlpha + spec);
      }
      if (d >= -1.2 && d <= 0.9) {
        const rim = (1 - Math.abs(d + 0.15) / 1.15) * borderAlpha * (1.25 - grad * 0.55);
        addPixel(rgb, px, py, 200, 238, 255, Math.max(0, rim));
      }
    }
  }
}

function drawTextCentered(rgb, text, cx, cy, scale, color, alpha = 1, highlightRatio = 1, glowColor = null) {
  const str = String(text || '').toUpperCase();
  const charW = 6 * scale;
  const totalW = str.length * charW - scale;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(cy - (7 * scale) / 2);
  const splitX = startX + totalW * Math.max(0, Math.min(1, highlightRatio));

  for (let ci = 0; ci < str.length; ci++) {
    const glyph = FONT5X7[str[ci]] || FONT5X7[' '];
    const gx = startX + ci * charW;
    for (let row = 0; row < 7; row++) {
      const bits = glyph[row];
      for (let col = 0; col < 5; col++) {
        if (bits[col] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = gx + col * scale + sx;
            const py = startY + row * scale + sy;
            const lit = px <= splitX;
            const colRgb = lit ? color : [172, 194, 224];
            const a = lit ? alpha : alpha * 0.36;
            if (glowColor && lit) {
              addPixel(rgb, px - 1, py, glowColor[0], glowColor[1], glowColor[2], 0.20 * alpha);
              addPixel(rgb, px + 1, py, glowColor[0], glowColor[1], glowColor[2], 0.20 * alpha);
              addPixel(rgb, px, py - 1, glowColor[0], glowColor[1], glowColor[2], 0.20 * alpha);
              addPixel(rgb, px, py + 1, glowColor[0], glowColor[1], glowColor[2], 0.20 * alpha);
            }
            blendPixel(rgb, px, py, colRgb[0], colRgb[1], colRgb[2], a);
          }
        }
      }
    }
  }
}

// Deterministic particle seeds for seamless looping orbital starlight halo
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const rng = makeRng(20261226);
const PARTICLES = Array.from({ length: 240 }, (_, i) => ({
  angle0: rng() * Math.PI * 2,
  radius: 42 + Math.pow(rng(), 0.72) * 140,
  speed: (i % 3 === 0 ? 1 : -1) * (1 + Math.floor(rng() * 2)), // integer cycles per loop!
  yOffset: (rng() - 0.5) * 440,
  driftAmp: 6 + rng() * 16,
  phase: rng() * Math.PI * 2,
  size: 1.4 + rng() * 2.9,
  hueType: i % 3,
  alpha: 0.36 + rng() * 0.58,
}));

const LYRICS = [
  'DRIFTING THROUGH THE NEBULA',
  'WHERE EVERY BEAT BECOMES LIGHT',
  'FLOATING IN LIQUID GLASS',
  'STARLIGHT ECHOES IN THE DARK',
];

function renderFrameRgb(frameIdx) {
  const rgb = new Float32Array(W * H * 3);
  const loopT = frameIdx / FRAMES; // 0..1 exact periodic cycle
  const tau = loopT * Math.PI * 2;
  const beat = Math.pow(0.5 + 0.5 * Math.sin(tau * 4 - 0.6), 3.0);
  const swell = 0.5 + 0.5 * Math.sin(tau * 2);

  // 1. Deep Obsidian Nebula + Flowing Aurora Ribbons
  const glowAx = W * (0.28 + 0.12 * Math.cos(tau));
  const glowAy = H * (0.26 + 0.06 * Math.sin(tau));
  const glowBx = W * (0.74 + 0.11 * Math.sin(tau));
  const glowBy = H * (0.58 + 0.07 * Math.cos(tau));
  const glowCx = W * (0.48 + 0.09 * Math.cos(tau * 2));
  const glowCy = H * (0.82 + 0.05 * Math.sin(tau));

  for (let y = 0; y < H; y++) {
    const ny = y / H;
    for (let x = 0; x < W; x++) {
      const nx = x / W;
      const dA = Math.hypot((x - glowAx) / 170, (y - glowAy) / 210);
      const dB = Math.hypot((x - glowBx) / 185, (y - glowBy) / 225);
      const dC = Math.hypot((x - glowCx) / 175, (y - glowCy) / 195);
      const gA = Math.exp(-dA * dA * 1.45) * (0.42 + beat * 0.22);
      const gB = Math.exp(-dB * dB * 1.45) * (0.40 + swell * 0.16);
      const gC = Math.exp(-dC * dC * 1.55) * (0.30 + beat * 0.15);
      const ribbon = 0.5 + 0.5 * Math.sin(nx * 5.2 + ny * 3.8 + tau + Math.sin(ny * 4.0 - tau));
      const ribBoost = Math.pow(ribbon, 3.0) * 0.14;

      const idx = (y * W + x) * 3;
      rgb[idx] = 6 + gA * 38 + gB * 112 + gC * 172 + ribBoost * 58;
      rgb[idx + 1] = 10 + gA * 142 + gB * 74 + gC * 70 + ribBoost * 124;
      rgb[idx + 2] = 24 + gA * 204 + gB * 212 + gC * 148 + ribBoost * 192;
    }
  }

  // 2. Orbital Starlight Particle Halo & Flowing Silk Particles
  const centerX = W * 0.5;
  const centerY = H * 0.365;
  for (const p of PARTICLES) {
    const ang = p.angle0 + tau * p.speed;
    const pulseR = p.radius * (1 + beat * 0.09);
    const px = centerX + Math.cos(ang) * pulseR * 0.96 + Math.sin(tau + p.phase) * p.driftAmp;
    const py = centerY + Math.sin(ang) * pulseR * 0.52 + p.yOffset * 0.55 + Math.cos(tau + p.phase) * p.driftAmp * 0.5;
    const col =
      p.hueType === 0
        ? [88, 224, 255]
        : p.hueType === 1
          ? [164, 128, 255]
          : [248, 138, 214];
    drawGlowDot(rgb, px, py, p.size * (1 + beat * 0.28), col[0], col[1], col[2], p.alpha);
  }

  // Subtle orbital ring glow around cover
  for (let i = 0; i < 90; i++) {
    const a = (i / 90) * Math.PI * 2 + tau;
    const rx = centerX + Math.cos(a) * (104 + beat * 8);
    const ry = centerY + Math.sin(a) * (104 + beat * 8);
    drawGlowDot(rgb, rx, ry, 2.6, 118, 228, 255, 0.28 + beat * 0.2);
  }

  // 3. Top Header Pill Badge
  drawGlassCard(rgb, 56, 22, 208, 28, 14, [16, 24, 48], 0.56, 0.34);
  drawTextCentered(rgb, 'AETHER PULSE · 9:16', W / 2, 36, 1, [230, 246, 255], 0.94);

  // 4. Recessed Liquid Glass Album Cover Frame (156x156 centered at y=132)
  const covSize = 156;
  const covX = (W - covSize) / 2;
  const covY = 124;
  drawGlassCard(rgb, covX - 10, covY - 10, covSize + 20, covSize + 20, 28, [14, 22, 46], 0.55, 0.42);

  // Inside album artwork: rotating iridescent liquid vinyl cosmos
  const covCx = covX + covSize / 2;
  const covCy = covY + covSize / 2;
  for (let y = covY; y < covY + covSize; y++) {
    for (let x = covX; x < covX + covSize; x++) {
      if (roundedRectSdf(x, y, covCx, covCy, covSize / 2, covSize / 2, 20) > 0) continue;
      const dx = (x - covCx) / (covSize * 0.5);
      const dy = (y - covCy) / (covSize * 0.5);
      const dist = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx) + tau;
      const swirl = 0.5 + 0.5 * Math.sin(dist * 7.5 - tau * 2 + Math.sin(ang * 3));
      const ring = Math.exp(-Math.pow((dist - (0.44 + beat * 0.05)) * 6.5, 2));
      const core = Math.exp(-dist * dist * 5.2);
      const r = 18 + swirl * 102 + ring * 124 + core * 180;
      const g = 24 + swirl * 136 + ring * 188 + core * 224;
      const b = 58 + swirl * 172 + ring * 214 + core * 245;
      blendPixel(rgb, x, y, Math.min(255, r), Math.min(255, g), Math.min(255, b), 0.96);
    }
  }
  // Crisp inner highlight on cover
  drawGlassCard(rgb, covX, covY, covSize, covSize, 20, [255, 255, 255], 0.04, 0.45);

  // 5. Track Title & Artist
  drawTextCentered(rgb, 'STARLIGHT DRIFT', W / 2, 314, 2, [246, 251, 255], 0.98, 1, [92, 214, 255]);
  drawTextCentered(rgb, 'AETHER PULSE STUDIO · HI-RES', W / 2, 336, 1, [168, 204, 236], 0.82);

  // 6. Real-Time Reactive Equalizer Bars (24 bars)
  const eqY = 368;
  const barCount = 24;
  const barW = 5;
  const barGap = 4;
  const eqTotalW = barCount * (barW + barGap) - barGap;
  const eqStartX = Math.round((W - eqTotalW) / 2);
  for (let i = 0; i < barCount; i++) {
    const norm = i / (barCount - 1);
    const bell = Math.sin(norm * Math.PI);
    const wave = 0.35 + 0.65 * Math.abs(Math.sin(tau * 2 + i * 0.48));
    const h = Math.round(6 + bell * (18 + beat * 16) * wave);
    const bx = eqStartX + i * (barW + barGap);
    for (let dy = -Math.floor(h / 2); dy <= Math.floor(h / 2); dy++) {
      for (let dx = 0; dx < barW; dx++) {
        const cr = 72 + norm * 162;
        const cg = 224 - norm * 86;
        const cb = 255 - norm * 18;
        blendPixel(rgb, bx + dx, eqY + dy, cr, cg, cb, 0.88);
      }
    }
  }

  // 7. 3D Synced Karaoke Floating Lyrics Panel
  drawGlassCard(rgb, 16, 408, W - 32, 124, 20, [10, 16, 34], 0.50, 0.28);
  const seg = loopT * 2; // smoothly advances through 2 active lines across loop
  const activeIdx = Math.floor(seg) % 2 === 0 ? 1 : 2;
  const sweep = seg - Math.floor(seg);
  const prevText = LYRICS[activeIdx - 1];
  const currText = LYRICS[activeIdx];
  const nextText = LYRICS[activeIdx + 1];

  drawTextCentered(rgb, prevText, W / 2, 436, 1, [175, 198, 226], 0.46);
  drawTextCentered(rgb, currText, W / 2, 470, 1.5 > 1 ? 1 : 1, [255, 255, 255], 0.99, sweep, [84, 224, 255]);
  // Double-render active lyric slightly bolder (1px shift) so it pops as the focal karaoke line
  drawTextCentered(rgb, currText, W / 2 + 1, 470, 1, [136, 236, 255], 0.72, sweep);
  drawTextCentered(rgb, nextText, W / 2, 504, 1, [175, 198, 226], 0.42);

  // Karaoke progress hairline
  const progX = 48;
  const progW = W - 96;
  const progY = 520;
  for (let x = progX; x < progX + progW; x++) {
    const pct = (x - progX) / progW;
    if (pct <= sweep) {
      blendPixel(rgb, x, progY, 98, 228, 255, 0.92);
      blendPixel(rgb, x, progY + 1, 166, 138, 255, 0.72);
    } else {
      blendPixel(rgb, x, progY, 255, 255, 255, 0.16);
    }
  }

  return rgb;
}

function quantizeFrame(rgb) {
  const out = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) {
    const bRow = (y & 3) << 2;
    for (let x = 0; x < W; x++) {
      const idx = (y * W + x) * 3;
      const d = BAYER4[bRow | (x & 3)] * 10;
      const r5 = clampByte(rgb[idx] + d) >> 3;
      const g5 = clampByte(rgb[idx + 1] + d) >> 3;
      const b5 = clampByte(rgb[idx + 2] + d) >> 3;
      out[y * W + x] = LUT[(r5 << 10) | (g5 << 5) | b5];
    }
  }
  return out;
}

// Pure-Node GIF89a LZW encoder (minCodeSize = 8)
function lzwEncodeExact(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const endCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = endCode + 1;
  let dict = new Map();

  const out = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emit = (code) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      out.push(bitBuf & 0xff);
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };

  emit(clearCode);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emit(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emit(clearCode);
        dict.clear();
        codeSize = minCodeSize + 1;
        nextCode = endCode + 1;
      }
      prefix = k;
    }
  }
  emit(prefix);
  emit(endCode);
  if (bitCount > 0) out.push(bitBuf & 0xff);

  // Pack into GIF sub-blocks (max 255 bytes each) + 0x00 terminator
  const blocks = [minCodeSize];
  for (let off = 0; off < out.length; off += 255) {
    const len = Math.min(255, out.length - off);
    blocks.push(len);
    for (let j = 0; j < len; j++) blocks.push(out[off + j]);
  }
  blocks.push(0x00);
  return Buffer.from(blocks);
}

function writeU16LE(v) {
  const b = Buffer.alloc(2);
  b.writeUInt16LE(v, 0);
  return b;
}

function buildGif() {
  const chunks = [];
  // Header
  chunks.push(Buffer.from('GIF89a', 'ascii'));
  // Logical Screen Descriptor (Global Color Table flag=1, color res=7, sort=0, size=7 -> 256 colors)
  chunks.push(writeU16LE(W), writeU16LE(H), Buffer.from([0xf7, 0x00, 0x00]));
  // Global Color Table (256 * 3 bytes)
  chunks.push(Buffer.from(PALETTE));
  // NETSCAPE2.0 Infinite Loop Application Extension
  chunks.push(
    Buffer.from([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ])
  );

  for (let f = 0; f < FRAMES; f++) {
    const rgb = renderFrameRgb(f);
    const indexed = quantizeFrame(rgb);
    const lzw = lzwEncodeExact(indexed, 8);
    // Graphic Control Extension (disposal=1, delay=DELAY_CS)
    chunks.push(Buffer.from([0x21, 0xf9, 0x04, 0x04, DELAY_CS & 0xff, (DELAY_CS >> 8) & 0xff, 0x00, 0x00]));
    // Image Descriptor (full frame)
    chunks.push(Buffer.from([0x2c]), writeU16LE(0), writeU16LE(0), writeU16LE(W), writeU16LE(H), Buffer.from([0x00]));
    chunks.push(lzw);
  }
  // Trailer
  chunks.push(Buffer.from([0x3b]));
  return Buffer.concat(chunks);
}

fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
fs.mkdirSync(path.dirname(WEB_OUT_PATH), { recursive: true });
const buf = buildGif();
fs.writeFileSync(OUT_PATH, buf);
fs.writeFileSync(WEB_OUT_PATH, buf);
console.log(`Generated ${OUT_PATH} & ${WEB_OUT_PATH} (${W}x${H}, ${FRAMES} frames, ${(buf.length / 1024).toFixed(1)} KB)`);
