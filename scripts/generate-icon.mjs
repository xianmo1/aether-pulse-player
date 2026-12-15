import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILD_DIR = path.join(__dirname, '..', 'build');
fs.mkdirSync(BUILD_DIR, { recursive: true });

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter None
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function clamp(v, lo = 0, hi = 1) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

// Procedural high-craft Aether Pulse Cosmic Nebula Disc Icon
function renderIconRgba(size, { insetScale = 1.0 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = ((x + 0.5) / size * 2 - 1) / insetScale;
      const v = ((y + 0.5) / size * 2 - 1) / insetScale;

      // Squircle rounded-icon mask
      const squircle = Math.pow(Math.pow(Math.abs(u), 4.6) + Math.pow(Math.abs(v), 4.6), 1 / 4.6);
      const mask = 1 - smoothstep(0.92, 0.96, squircle);
      if (mask <= 0.001) continue;

      const r = Math.hypot(u, v);
      const ang = Math.atan2(v, u);

      // Deep cosmic obsidian backdrop
      let cr = 0.03 + 0.05 * (1 - r);
      let cg = 0.04 + 0.06 * (1 - r);
      let cb = 0.11 + 0.14 * (1 - r);

      // Swirling dual-arm galaxy nebula glow
      const spiral1 = Math.sin(ang * 2.0 - r * 7.2 + 0.6) * 0.5 + 0.5;
      const spiral2 = Math.cos(ang * 3.0 - r * 5.5 - 0.8) * 0.5 + 0.5;
      const nebula = Math.exp(-Math.pow((r - 0.44) * 2.6, 2)) * (0.45 + 0.55 * spiral1);

      // Cyan / Violet / Magenta palette
      cr += nebula * (0.28 + 0.65 * spiral2);
      cg += nebula * (0.72 * spiral1 + 0.18);
      cb += nebula * 1.15;

      // Tilted glowing orbital accretion ring
      const rx = u * Math.cos(0.45) - v * Math.sin(0.45);
      const ry = (u * Math.sin(0.45) + v * Math.cos(0.45)) * 2.35;
      const ringDist = Math.abs(Math.hypot(rx, ry) - 0.64);
      const ring = Math.exp(-ringDist * 26.0) * 0.95;
      cr += ring * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(ang)));
      cg += ring * (0.85 + 0.15 * Math.sin(ang));
      cb += ring * 1.05;

      // Central luminous supernova vinyl core + outer rim
      const coreHalo = Math.exp(-r * 4.4) * 0.95;
      cr += coreHalo * 0.42;
      cg += coreHalo * 0.92;
      cb += coreHalo * 1.1;

      const vinylRing = Math.exp(-Math.abs(r - 0.34) * 32.0) * 0.85;
      cr += vinylRing * 0.95;
      cg += vinylRing * 0.52;
      cb += vinylRing * 1.0;

      // Crisp 4-point star flare at center
      const flare =
        Math.exp(-Math.abs(v) * 26.0) * Math.exp(-Math.abs(u) * 3.4) +
        Math.exp(-Math.abs(u) * 26.0) * Math.exp(-Math.abs(v) * 3.4);
      cr += flare * 0.95;
      cg += flare * 0.98;
      cb += flare * 1.0;

      // Subtle glossy rim light
      const rim = smoothstep(0.84, 0.93, squircle) * (0.5 + 0.5 * (-u * 0.6 - v * 0.8));
      cr += rim * 0.32;
      cg += rim * 0.72;
      cb += rim * 0.95;

      const idx = (y * size + x) * 4;
      buf[idx + 0] = Math.round(clamp(cr) * 255);
      buf[idx + 1] = Math.round(clamp(cg) * 255);
      buf[idx + 2] = Math.round(clamp(cb) * 255);
      buf[idx + 3] = Math.round(clamp(mask) * 255);
    }
  }
  return buf;
}

// Generate 512x512 PNG icon (Windows/PWA/Tray) and 1024x1024 macOS HIG Dock icon (with ~10% Apple safe margin)
const png512 = encodePng(512, 512, renderIconRgba(512));
fs.writeFileSync(path.join(BUILD_DIR, 'icon.png'), png512);
const pngMac1024 = encodePng(1024, 1024, renderIconRgba(1024, { insetScale: 0.855 }));
fs.writeFileSync(path.join(BUILD_DIR, 'icon-mac.png'), pngMac1024);

// Generate multi-size Windows .ico (embedding PNG frames — supported on all Windows Vista+/10/11 & electron-builder)
const icoSizes = [256, 128, 64, 48, 32, 16];
const pngFrames = icoSizes.map((s) => ({
  size: s,
  data: encodePng(s, s, renderIconRgba(s)),
}));

const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0); // Reserved
header.writeUInt16LE(1, 2); // Icon type
header.writeUInt16LE(pngFrames.length, 4);

const dirEntries = [];
let offset = 6 + pngFrames.length * 16;
for (const frame of pngFrames) {
  const entry = Buffer.alloc(16);
  entry[0] = frame.size >= 256 ? 0 : frame.size;
  entry[1] = frame.size >= 256 ? 0 : frame.size;
  entry[2] = 0; // palette
  entry[3] = 0;
  entry.writeUInt16LE(1, 4); // planes
  entry.writeUInt16LE(32, 6); // bpp
  entry.writeUInt32LE(frame.data.length, 8);
  entry.writeUInt32LE(offset, 12);
  dirEntries.push(entry);
  offset += frame.data.length;
}

function encodeRgbPng(width, height, rgb) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB (no alpha — required by Apple App Store & TestFlight!)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 3;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgb.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIconOpaqueRgb(size) {
  const buf = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1;
      const v = (y + 0.5) / size * 2 - 1;
      const r = Math.hypot(u, v);
      const ang = Math.atan2(v, u);

      let cr = 0.025 + 0.055 * clamp(1 - r * 0.8);
      let cg = 0.035 + 0.065 * clamp(1 - r * 0.8);
      let cb = 0.10 + 0.16 * clamp(1 - r * 0.8);

      const spiral1 = Math.sin(ang * 2.0 - r * 7.2 + 0.6) * 0.5 + 0.5;
      const spiral2 = Math.cos(ang * 3.0 - r * 5.5 - 0.8) * 0.5 + 0.5;
      const nebula = Math.exp(-Math.pow((r - 0.44) * 2.5, 2)) * (0.45 + 0.55 * spiral1);

      cr += nebula * (0.28 + 0.65 * spiral2);
      cg += nebula * (0.72 * spiral1 + 0.18);
      cb += nebula * 1.15;

      const rx = u * Math.cos(0.45) - v * Math.sin(0.45);
      const ry = (u * Math.sin(0.45) + v * Math.cos(0.45)) * 2.35;
      const ringDist = Math.abs(Math.hypot(rx, ry) - 0.62);
      const ring = Math.exp(-ringDist * 26.0) * 0.95;
      cr += ring * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(ang)));
      cg += ring * (0.85 + 0.15 * Math.sin(ang));
      cb += ring * 1.05;

      const coreHalo = Math.exp(-r * 4.4) * 0.95;
      cr += coreHalo * 0.42;
      cg += coreHalo * 0.92;
      cb += coreHalo * 1.1;

      const vinylRing = Math.exp(-Math.abs(r - 0.34) * 32.0) * 0.85;
      cr += vinylRing * 0.95;
      cg += vinylRing * 0.52;
      cb += vinylRing * 1.0;

      const flare =
        Math.exp(-Math.abs(v) * 26.0) * Math.exp(-Math.abs(u) * 3.4) +
        Math.exp(-Math.abs(u) * 26.0) * Math.exp(-Math.abs(v) * 3.4);
      cr += flare * 0.95;
      cg += flare * 0.98;
      cb += flare * 1.0;

      const idx = (y * size + x) * 3;
      buf[idx + 0] = Math.round(clamp(cr) * 255);
      buf[idx + 1] = Math.round(clamp(cg) * 255);
      buf[idx + 2] = Math.round(clamp(cb) * 255);
    }
  }
  return buf;
}

const icoBuf = Buffer.concat([header, ...dirEntries, ...pngFrames.map((f) => f.data)]);
fs.writeFileSync(path.join(BUILD_DIR, 'icon.ico'), icoBuf);

// Generate App Store / TestFlight compliant 1024x1024 opaque RGB PNG icon (no alpha channel)
const iosIconPng = encodeRgbPng(1024, 1024, renderIconOpaqueRgb(1024));
const iosIconPath = path.join(
  __dirname,
  '..',
  'ios',
  'App',
  'App',
  'Assets.xcassets',
  'AppIcon.appiconset',
  'AppIcon-512@2x.png'
);
if (fs.existsSync(path.dirname(iosIconPath))) {
  fs.writeFileSync(iosIconPath, iosIconPng);
}
const pwaIconDir = path.join(__dirname, '..', 'public', 'icons');
fs.mkdirSync(pwaIconDir, { recursive: true });
fs.writeFileSync(path.join(pwaIconDir, 'apple-touch-icon.png'), iosIconPng);
fs.writeFileSync(path.join(pwaIconDir, 'icon-512.png'), png512);

// Generate Android Adaptive Launcher Icons (all mipmap densities: mdpi -> xxxhdpi)
const androidResDir = path.join(__dirname, '..', 'android', 'app', 'src', 'main', 'res');
if (fs.existsSync(androidResDir)) {
  const androidDensities = [
    { name: 'mdpi', legacy: 48, fg: 108 },
    { name: 'hdpi', legacy: 72, fg: 162 },
    { name: 'xhdpi', legacy: 96, fg: 216 },
    { name: 'xxhdpi', legacy: 144, fg: 324 },
    { name: 'xxxhdpi', legacy: 192, fg: 432 },
  ];
  for (const d of androidDensities) {
    const dir = path.join(androidResDir, `mipmap-${d.name}`);
    fs.mkdirSync(dir, { recursive: true });
    const legacyPng = encodePng(d.legacy, d.legacy, renderIconRgba(d.legacy, { insetScale: 0.96 }));
    // Adaptive icon foreground keeps safe-zone padding (~66% center) so circular/squircle masks never clip the core
    const fgPng = encodePng(d.fg, d.fg, renderIconRgba(d.fg, { insetScale: 0.66 }));
    fs.writeFileSync(path.join(dir, 'ic_launcher.png'), legacyPng);
    fs.writeFileSync(path.join(dir, 'ic_launcher_round.png'), legacyPng);
    fs.writeFileSync(path.join(dir, 'ic_launcher_foreground.png'), fgPng);
  }
}

// Generate HarmonyOS NEXT App Icon (1024px & 512px)
const harmonyAppMedia = path.join(__dirname, '..', 'harmonyos', 'AppScope', 'resources', 'base', 'media');
const harmonyEntryMedia = path.join(__dirname, '..', 'harmonyos', 'entry', 'src', 'main', 'resources', 'base', 'media');
for (const hDir of [harmonyAppMedia, harmonyEntryMedia]) {
  if (fs.existsSync(path.dirname(hDir))) {
    fs.mkdirSync(hDir, { recursive: true });
    fs.writeFileSync(path.join(hDir, 'app_icon.png'), iosIconPng);
    fs.writeFileSync(path.join(hDir, 'icon.png'), png512);
  }
}

console.log(
  `Generated build/icon.png (${png512.length} B), build/icon-mac.png (${pngMac1024.length} B), build/icon.ico (${icoBuf.length} B), iOS 1024px, Android mipmaps, and HarmonyOS icons`
);
