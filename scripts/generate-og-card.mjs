// Pure-Node zero-dependency 1200x630 Open Graph / WeChat / Bilibili Social Share Card Generator
// Outputs website/assets/og-card.png and copies docs/preview-lyric-video.gif -> website/assets/preview-lyric-video.gif
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OG_OUT = path.join(ROOT, 'website', 'assets', 'og-card.png');
const GIF_SRC = path.join(ROOT, 'docs', 'preview-lyric-video.gif');
const GIF_DST = path.join(ROOT, 'website', 'assets', 'preview-lyric-video.gif');
const PKG_MAJOR_MINOR = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version.split('.').slice(0, 2).join('.');

const W = 1200;
const H = 630;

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
  '.': ['00000', '00000', '00000', '00000', '00000', '01100', '01100'],
  '+': ['00000', '00100', '00100', '11111', '00100', '00100', '00000'],
  '-': ['00000', '00000', '00000', '11111', '00000', '00000', '00000'],
  ':': ['00000', '00100', '00100', '00000', '00100', '00100', '00000'],
  '/': ['00001', '00010', '00100', '00100', '01000', '10000', '00000'],
  '·': ['00000', '00000', '00100', '01110', '00100', '00000', '00000'],
};

const rgb = new Float32Array(W * H * 3);

function blendPx(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const idx = (y * W + x) * 3;
  const ca = a > 1 ? 1 : a;
  const inv = 1 - ca;
  rgb[idx] = rgb[idx] * inv + r * ca;
  rgb[idx + 1] = rgb[idx + 1] * inv + g * ca;
  rgb[idx + 2] = rgb[idx + 2] * inv + b * ca;
}

function addPx(x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= W || y >= H || a <= 0) return;
  const idx = (y * W + x) * 3;
  rgb[idx] = Math.min(255, rgb[idx] + r * a);
  rgb[idx + 1] = Math.min(255, rgb[idx + 1] + g * a);
  rgb[idx + 2] = Math.min(255, rgb[idx + 2] + b * a);
}

function drawGlow(cx, cy, rad, r, g, b, a) {
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(W - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(H - 1, Math.ceil(cy + rad));
  const invR = 1 / Math.max(1, rad);
  for (let y = y0; y <= y1; y++) {
    const dy = (y - cy) * invR;
    for (let x = x0; x <= x1; x++) {
      const dx = (x - cx) * invR;
      const d2 = dx * dx + dy * dy;
      if (d2 >= 1) continue;
      addPx(x, y, r, g, b, Math.pow(1 - d2, 2.3) * a);
    }
  }
}

function rrSdf(px, py, cx, cy, hw, hh, rad) {
  const qx = Math.abs(px - cx) - hw + rad;
  const qy = Math.abs(py - cy) - hh + rad;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
}

function drawGlassRect(x, y, w, h, rad, fill, alpha, rimAlpha = 0.36) {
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
      const d = rrSdf(px, py, cx, cy, hw, hh, rad);
      if (d <= 0) {
        const spec = Math.max(0, 1 - grad * 3.8) * 0.16;
        blendPx(px, py, fill[0] + 65 * spec, fill[1] + 85 * spec, fill[2] + 115 * spec, alpha + spec);
      }
      if (d >= -1.6 && d <= 1.2) {
        const rim = (1 - Math.abs(d + 0.2) / 1.5) * rimAlpha * (1.28 - grad * 0.55);
        addPx(px, py, 198, 238, 255, Math.max(0, rim));
      }
    }
  }
}

function drawText(text, x, y, scale, col, alpha = 1, glow = null) {
  const str = String(text || '').toUpperCase();
  const charW = 6 * scale;
  for (let ci = 0; ci < str.length; ci++) {
    const g = FONT5X7[str[ci]] || FONT5X7[' '];
    const gx = Math.round(x + ci * charW);
    for (let row = 0; row < 7; row++) {
      for (let colI = 0; colI < 5; colI++) {
        if (g[row][colI] !== '1') continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            const px = gx + colI * scale + sx;
            const py = Math.round(y) + row * scale + sy;
            if (glow) {
              addPx(px - 1, py, glow[0], glow[1], glow[2], 0.18 * alpha);
              addPx(px + 1, py, glow[0], glow[1], glow[2], 0.18 * alpha);
              addPx(px, py - 1, glow[0], glow[1], glow[2], 0.18 * alpha);
              addPx(px, py + 1, glow[0], glow[1], glow[2], 0.18 * alpha);
            }
            blendPx(px, py, col[0], col[1], col[2], alpha);
          }
        }
      }
    }
  }
}

// 1. Deep Obsidian Cosmic Nebula
for (let y = 0; y < H; y++) {
  const ny = y / H;
  for (let x = 0; x < W; x++) {
    const nx = x / W;
    const d1 = Math.hypot((nx - 0.78) * 1.4, (ny - 0.44) * 1.1);
    const d2 = Math.hypot((nx - 0.22) * 1.2, (ny - 0.28) * 1.2);
    const d3 = Math.hypot((nx - 0.52) * 1.3, (ny - 0.88) * 1.2);
    const g1 = Math.exp(-d1 * d1 * 2.3) * 0.62;
    const g2 = Math.exp(-d2 * d2 * 2.5) * 0.48;
    const g3 = Math.exp(-d3 * d3 * 2.8) * 0.36;
    const wave = Math.pow(0.5 + 0.5 * Math.sin(nx * 6.5 + ny * 3.2 + Math.sin(ny * 4.5)), 3.0) * 0.14;
    const idx = (y * W + x) * 3;
    rgb[idx] = 5 + g1 * 138 + g2 * 44 + g3 * 188 + wave * 64;
    rgb[idx + 1] = 8 + g1 * 96 + g2 * 165 + g3 * 68 + wave * 138;
    rgb[idx + 2] = 22 + g1 * 242 + g2 * 224 + g3 * 164 + wave * 208;
  }
}

// 2. 600+ Starlight Orbital Halo Particles on the right half
let seed = 13372026;
const rand = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
};
const orbCx = 915;
const orbCy = 315;
for (let i = 0; i < 650; i++) {
  const ang = rand() * Math.PI * 2;
  const r = 68 + Math.pow(rand(), 0.68) * 265;
  const px = orbCx + Math.cos(ang) * r * (0.95 + rand() * 0.2);
  const py = orbCy + Math.sin(ang) * r * (0.78 + rand() * 0.25);
  const size = i % 19 === 0 ? 5.5 + rand() * 4.5 : 1.6 + rand() * 3.0;
  const col = i % 3 === 0 ? [82, 224, 255] : i % 3 === 1 ? [164, 126, 255] : [250, 128, 210];
  drawGlow(px, py, size, col[0], col[1], col[2], 0.32 + rand() * 0.64);
}

// Crisp orbital energy ring
for (let i = 0; i < 180; i++) {
  const a = (i / 180) * Math.PI * 2;
  const rx = orbCx + Math.cos(a) * 165;
  const ry = orbCy + Math.sin(a) * 165;
  drawGlow(rx, ry, 4.5, 114, 230, 255, 0.35);
}

// 3. Recessed Liquid Glass Album Orb on Right
const cardW = 246;
const cardH = 246;
const cardX = orbCx - cardW / 2;
const cardY = orbCy - cardH / 2;
drawGlassRect(cardX - 16, cardY - 16, cardW + 32, cardH + 32, 42, [14, 22, 46], 0.56, 0.48);
for (let y = cardY; y < cardY + cardH; y++) {
  for (let x = cardX; x < cardX + cardW; x++) {
    if (rrSdf(x, y, orbCx, orbCy, cardW / 2, cardH / 2, 30) > 0) continue;
    const dx = (x - orbCx) / (cardW * 0.5);
    const dy = (y - orbCy) / (cardH * 0.5);
    const dist = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const swirl = 0.5 + 0.5 * Math.sin(dist * 7.2 + Math.sin(ang * 3));
    const ring = Math.exp(-Math.pow((dist - 0.46) * 6.5, 2));
    const core = Math.exp(-dist * dist * 5.0);
    blendPx(
      x,
      y,
      Math.min(255, 18 + swirl * 108 + ring * 124 + core * 185),
      Math.min(255, 24 + swirl * 145 + ring * 195 + core * 228),
      Math.min(255, 58 + swirl * 185 + ring * 220 + core * 248),
      0.96
    );
  }
}
drawGlassRect(cardX, cardY, cardW, cardH, 30, [255, 255, 255], 0.05, 0.52);

// 4. Left Main Apple Liquid Glass Editorial Panel
drawGlassRect(48, 62, 650, 506, 36, [12, 18, 38], 0.58, 0.42);

// Top Badge Pill
drawGlassRect(88, 102, 424, 42, 21, [20, 36, 68], 0.65, 0.48);
drawText(`OPEN SOURCE MUSIC PLAYER · V${PKG_MAJOR_MINOR}`, 110, 117, 2, [132, 232, 255], 0.96);

// Main Brand Title
drawText('AETHER PULSE', 88, 178, 7, [248, 252, 255], 0.99, [88, 224, 255]);
drawText('APPLE LIQUID GLASS', 90, 254, 4, [154, 214, 255], 0.94, [148, 120, 255]);

// Feature Lines
drawText('89K+ WEBGL2 GPU PARTICLES', 90, 326, 3, [224, 238, 255], 0.90);
drawText('3D KARAOKE FLOATING LYRICS', 90, 368, 3, [224, 238, 255], 0.90);
drawText('9:16 LYRIC VIDEO EXPORT + WALLPAPER', 90, 410, 2, [190, 224, 252], 0.88);

// Bottom Platform Pills
const pills = [
  ['WIN / MAC / LINUX', 88, 474, 240],
  ['ANDROID / IOS / HARMONY', 344, 474, 314],
];
for (const [label, px, py, pw] of pills) {
  drawGlassRect(px, py, pw, 44, 22, [24, 38, 74], 0.64, 0.42);
  drawText(label, px + 18, py + 15, 2, [238, 246, 255], 0.94);
}

// Equalizer bars below right album card
const eqY = 508;
for (let i = 0; i < 24; i++) {
  const norm = i / 23;
  const h = Math.round(14 + Math.sin(norm * Math.PI) * 52 * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.72))));
  const bx = orbCx - 144 + i * 12;
  for (let dy = -Math.floor(h / 2); dy <= Math.floor(h / 2); dy++) {
    for (let dx = 0; dx < 7; dx++) {
      blendPx(bx + dx, eqY + dy, 74 + norm * 168, 226 - norm * 88, 255 - norm * 14, 0.90);
    }
  }
}

// Pure-Node PNG Encoder
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const tBuf = Buffer.from(type, 'ascii');
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([tBuf, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

const raw = Buffer.alloc(H * (1 + W * 3));
for (let y = 0; y < H; y++) {
  const rowOff = y * (1 + W * 3);
  raw[rowOff] = 0;
  for (let x = 0; x < W; x++) {
    const si = (y * W + x) * 3;
    const di = rowOff + 1 + x * 3;
    raw[di] = Math.max(0, Math.min(255, Math.round(rgb[si])));
    raw[di + 1] = Math.max(0, Math.min(255, Math.round(rgb[si + 1])));
    raw[di + 2] = Math.max(0, Math.min(255, Math.round(rgb[si + 2])));
  }
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0);
ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 2; // RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  pngChunk('IHDR', ihdr),
  pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  pngChunk('IEND', Buffer.alloc(0)),
]);

fs.mkdirSync(path.dirname(OG_OUT), { recursive: true });
fs.writeFileSync(OG_OUT, png);
if (fs.existsSync(GIF_SRC)) {
  fs.copyFileSync(GIF_SRC, GIF_DST);
}
console.log(`Generated ${OG_OUT} (${W}x${H}, ${(png.length / 1024).toFixed(1)} KB) & synced GIF.`);
