// Lightweight zero-dependency QR Code Matrix Generator (Byte mode, ECC-L, Versions 1..6)
// Used locally so NetEase QR login needs zero external CDN requests.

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

function rsGeneratorPoly(ecLen) {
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

// Version specs for ECC-L (single block versions 1..6 cover up to 134 bytes)
const VERSIONS = [
  null,
  { size: 21, total: 26, data: 19, ec: 7, align: [] },
  { size: 25, total: 44, data: 34, ec: 10, align: [6, 18] },
  { size: 29, total: 70, data: 55, ec: 15, align: [6, 22] },
  { size: 33, total: 100, data: 80, ec: 20, align: [6, 26] },
  { size: 37, total: 134, data: 108, ec: 26, align: [6, 30] },
  { size: 41, total: 172, data: 136, ec: 18, blocks: 2, align: [6, 34] },
];

export function renderQrToCanvas(canvas, text, { size = 188, fg = '#0b1022', bg = '#ffffff' } = {}) {
  const bytes = new TextEncoder().encode(text);
  let ver = 1;
  while (ver <= 6 && bytes.length + 3 > VERSIONS[ver].data) ver++;
  if (ver > 6) throw new Error('QR payload too long');

  const spec = VERSIONS[ver];
  const n = spec.size;

  // Build bit stream
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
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

  let codewords = [];
  if (spec.blocks === 2) {
    const half = dataBytes.length / 2;
    const b1 = dataBytes.slice(0, half);
    const b2 = dataBytes.slice(half);
    const e1 = rsRemainder(b1, spec.ec);
    const e2 = rsRemainder(b2, spec.ec);
    for (let i = 0; i < half; i++) codewords.push(b1[i], b2[i]);
    for (let i = 0; i < spec.ec; i++) codewords.push(e1[i], e2[i]);
  } else {
    codewords = [...dataBytes, ...rsRemainder(dataBytes, spec.ec)];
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

  // Alignment patterns
  if (spec.align.length >= 2) {
    const pos = spec.align;
    for (const r of pos) {
      for (const c of pos) {
        if (reserved[r][c]) continue;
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

  // Place data bits (mask 0: (r + c) % 2 === 0)
  const cwBits = [];
  for (const b of codewords) {
    for (let i = 7; i >= 0; i--) cwBits.push((b >> i) & 1);
  }
  let bitIdx = 0;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col--;
    for (let rowStep = 0; rowStep < n; rowStep++) {
      const row = upward ? n - 1 - rowStep : rowStep;
      for (let dc = 0; dc < 2; dc++) {
        const c = col - dc;
        if (reserved[row][c]) continue;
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

  // Render to canvas with quiet zone
  const quiet = 3;
  const totalMods = n + quiet * 2;
  const scale = Math.floor(size / totalMods) || 4;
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
