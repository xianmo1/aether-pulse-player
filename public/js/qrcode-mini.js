// Lightweight zero-dependency QR Code Matrix Generator (Byte mode, ECC-L, Versions 1..15)
// Covers up to 520 UTF-8 bytes so TLS LAN Sync URLs (~138B) & Chinese Share Card deep links
// (~160-480B) always render crisp offline QR codes with zero external CDN requests.

const EXP = new Uint8Array(512);
const LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
})();

function gfMul(a, b) {
  return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
}

const _rsGenCache = new Map();

function rsGeneratorPoly(ecLen) {
  const cached = _rsGenCache.get(ecLen);
  if (cached) return cached;
  let poly = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  _rsGenCache.set(ecLen, poly);
  return poly;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array(ecLen).fill(0);
  for (const byte of data) {
    const factor = byte ^ res.shift();
    res.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecLen; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

// ISO/IEC 18004 Version Info BCH(18, 6) codeword for versions >= 7 (generator 0x1f25)
function computeVersionInfoBits(ver) {
  let d = ver << 12;
  const gen = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if (d & (1 << i)) d ^= gen << (i - 12);
  }
  return (ver << 12) | d;
}

// ISO/IEC 18004 ECC-L version specs (Versions 1..15 cover up to 520 UTF-8 bytes)
// blocks: array of [blockCount, dataCodewordsPerBlock]
const VERSIONS = [
  null,
  { size: 21, total: 26,  data: 19,  ec: 7,  blocks: [[1, 19]],           align: [],                remBits: 0 },
  { size: 25, total: 44,  data: 34,  ec: 10, blocks: [[1, 34]],           align: [6, 18],           remBits: 7 },
  { size: 29, total: 70,  data: 55,  ec: 15, blocks: [[1, 55]],           align: [6, 22],           remBits: 7 },
  { size: 33, total: 100, data: 80,  ec: 20, blocks: [[1, 80]],           align: [6, 26],           remBits: 7 },
  { size: 37, total: 134, data: 108, ec: 26, blocks: [[1, 108]],          align: [6, 30],           remBits: 7 },
  { size: 41, total: 172, data: 136, ec: 18, blocks: [[2, 68]],           align: [6, 34],           remBits: 7 },
  { size: 45, total: 196, data: 156, ec: 20, blocks: [[2, 78]],           align: [6, 22, 38],       remBits: 0 },
  { size: 49, total: 242, data: 194, ec: 24, blocks: [[2, 97]],           align: [6, 24, 42],       remBits: 0 },
  { size: 53, total: 292, data: 232, ec: 30, blocks: [[2, 116]],          align: [6, 26, 46],       remBits: 0 },
  { size: 57, total: 346, data: 274, ec: 18, blocks: [[2, 68], [2, 69]],  align: [6, 28, 50],       remBits: 0 },
  { size: 61, total: 404, data: 324, ec: 20, blocks: [[4, 81]],           align: [6, 30, 54],       remBits: 0 },
  { size: 65, total: 466, data: 370, ec: 24, blocks: [[2, 92], [2, 93]],  align: [6, 32, 58],       remBits: 0 },
  { size: 69, total: 532, data: 428, ec: 26, blocks: [[4, 107]],          align: [6, 34, 62],       remBits: 0 },
  { size: 73, total: 581, data: 461, ec: 30, blocks: [[3, 115], [1, 116]], align: [6, 26, 46, 66],  remBits: 3 },
  { size: 77, total: 655, data: 523, ec: 22, blocks: [[5, 87], [1, 88]],  align: [6, 26, 48, 70],   remBits: 3 },
];

export const MAX_QR_VERSION = VERSIONS.length - 1;

export function encodeQrMatrix(text) {
  const bytes = new TextEncoder().encode(String(text ?? ''));
  let ver = 1;
  while (ver <= MAX_QR_VERSION) {
    const countBits = ver >= 10 ? 16 : 8;
    const neededBits = 4 + countBits + bytes.length * 8;
    if (neededBits <= VERSIONS[ver].data * 8) break;
    ver++;
  }
  if (ver > MAX_QR_VERSION) throw new Error('QR payload too long');

  const spec = VERSIONS[ver];
  const n = spec.size;
  const countBits = ver >= 10 ? 16 : 8;

  // Build bit stream
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, countBits);
  for (const b of bytes) pushBits(b, 8);
  const maxBits = spec.data * 8;
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (bits.length < maxBits) {
    pushBits(padBytes[pi++ % 2], 8);
  }

  const dataBytes = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    dataBytes.push(v);
  }

  // Split into RS blocks & interleave data + EC codewords per ISO/IEC 18004 Section 8.6
  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, dcLen] of spec.blocks) {
    for (let b = 0; b < count; b++) {
      const slice = dataBytes.slice(offset, offset + dcLen);
      offset += dcLen;
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, spec.ec));
    }
  }
  const codewords = [];
  const maxDcLen = Math.max(...dataBlocks.map((blk) => blk.length));
  for (let i = 0; i < maxDcLen; i++) {
    for (const blk of dataBlocks) {
      if (i < blk.length) codewords.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ec; i++) {
    for (const ec of ecBlocks) {
      codewords.push(ec[i]);
    }
  }

  // Matrix setup
  const mat = Array.from({ length: n }, () => new Int8Array(n));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  const setMod = (r, c, dark, isRes = true) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    mat[r][c] = dark ? 1 : 0;
    if (isRes) reserved[r][c] = 1;
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const dark =
          dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setMod(r, c, dark, true);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, n - 7);
  drawFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i++) {
    setMod(6, i, i % 2 === 0, true);
    setMod(i, 6, i % 2 === 0, true);
  }

  // Alignment patterns (skip only the 3 corners overlapping finder patterns, never timing-pattern crossings)
  if (spec.align.length >= 2) {
    const pos = spec.align;
    for (const r of pos) {
      for (const c of pos) {
        const inTopLeft = r <= 8 && c <= 8;
        const inTopRight = r <= 8 && c >= n - 9;
        const inBottomLeft = r >= n - 9 && c <= 8;
        if (inTopLeft || inTopRight || inBottomLeft) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(r + dr, c + dc, dark, true);
          }
        }
      }
    }
  }

  // Reserve format info + dark module
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i++) {
    reserved[8][n - 1 - i] = 1;
    reserved[n - 1 - i][8] = 1;
  }
  setMod(n - 8, 8, true, true);

  // Version Information (two 6x3 blocks required for QR Versions >= 7)
  if (ver >= 7) {
    const vBits = computeVersionInfoBits(ver);
    for (let i = 0; i < 18; i++) {
      const bit = (vBits >> i) & 1;
      const a = Math.floor(i / 3);
      const b = n - 11 + (i % 3);
      setMod(b, a, Boolean(bit), true); // Bottom-left
      setMod(a, b, Boolean(bit), true); // Top-right
    }
  }

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const cwBits = [];
  for (const b of codewords) {
    for (let i = 7; i >= 0; i--) cwBits.push((b >> i) & 1);
  }
  let bitIdx = 0;
  let dataModules = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let rowStep = 0; rowStep < n; rowStep++) {
      const row = upward ? n - 1 - rowStep : rowStep;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row][c]) continue;
        dataModules++;
        const bit = bitIdx < cwBits.length ? cwBits[bitIdx++] : 0;
        const masked = ((row + c) % 2 === 0) ? bit ^ 1 : bit;
        mat[row][c] = masked;
      }
    }
    upward = !upward;
  }

  // Format bits for ECC-L (01) + Mask 0 (000) -> 0b01000 -> BCH+XOR = 0x77c4
  const fmt = 0x77c4;
  const fmtBit = (i) => (fmt >> i) & 1;
  for (let i = 0; i <= 5; i++) mat[8][i] = fmtBit(14 - i);
  mat[8][7] = fmtBit(8);
  mat[8][8] = fmtBit(7);
  mat[7][8] = fmtBit(6);
  for (let i = 9; i <= 14; i++) mat[14 - i][8] = fmtBit(14 - i);
  for (let i = 0; i <= 7; i++) mat[8][n - 1 - i] = fmtBit(i);
  for (let i = 0; i <= 6; i++) mat[n - 1 - i][8] = fmtBit(14 - i);

  return {
    version: ver,
    size: n,
    matrix: mat,
    codewords,
    dataModules,
    expectedModules: spec.total * 8 + spec.remBits,
  };
}

export function renderQrToCanvas(canvas, text, { size = 188, fg = '#0b1022', bg = '#ffffff' } = {}) {
  const { size: n, matrix: mat } = encodeQrMatrix(text);

  // Render to canvas with 4-module quiet zone (ISO/IEC 18004)
  const quiet = 4;
  const totalMods = n + quiet * 2;
  const scale = Math.max(2, Math.floor(size / totalMods));
  const actualSize = totalMods * scale;
  canvas.width = actualSize;
  canvas.height = actualSize;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, actualSize, actualSize);
  ctx.fillStyle = fg;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (mat[r][c]) {
        ctx.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale);
      }
    }
  }
}
