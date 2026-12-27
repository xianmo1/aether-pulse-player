// Zero-dependency pure-JS crypto helpers for Mobile Direct Engine (iOS / Android / HarmonyOS)
// Byte-for-byte compatible with Node.js crypto (AES-128-CBC, AES-128-ECB, MD5, RSA-1024, KRC XOR+zlib)

const SBOX = new Uint8Array([
  0x63,0x7c,0x77,0x7b,0xf2,0x6b,0x6f,0xc5,0x30,0x01,0x67,0x2b,0xfe,0xd7,0xab,0x76,
  0xca,0x82,0xc9,0x7d,0xfa,0x59,0x47,0xf0,0xad,0xd4,0xa2,0xaf,0x9c,0xa4,0x72,0xc0,
  0xb7,0xfd,0x93,0x26,0x36,0x3f,0xf7,0xcc,0x34,0xa5,0xe5,0xf1,0x71,0xd8,0x31,0x15,
  0x04,0xc7,0x23,0xc3,0x18,0x96,0x05,0x9a,0x07,0x12,0x80,0xe2,0xeb,0x27,0xb2,0x75,
  0x09,0x83,0x2c,0x1a,0x1b,0x6e,0x5a,0xa0,0x52,0x3b,0xd6,0xb3,0x29,0xe3,0x2f,0x84,
  0x53,0xd1,0x00,0xed,0x20,0xfc,0xb1,0x5b,0x6a,0xcb,0xbe,0x39,0x4a,0x4c,0x58,0xcf,
  0xd0,0xef,0xaa,0xfb,0x43,0x4d,0x33,0x85,0x45,0xf9,0x02,0x7f,0x50,0x3c,0x9f,0xa8,
  0x51,0xa3,0x40,0x8f,0x92,0x9d,0x38,0xf5,0xbc,0xb6,0xda,0x21,0x10,0xff,0xf3,0xd2,
  0xcd,0x0c,0x13,0xec,0x5f,0x97,0x44,0x17,0xc4,0xa7,0x7e,0x3d,0x64,0x5d,0x19,0x73,
  0x60,0x81,0x4f,0xdc,0x22,0x2a,0x90,0x88,0x46,0xee,0xb8,0x14,0xde,0x5e,0x0b,0xdb,
  0xe0,0x32,0x3a,0x0a,0x49,0x06,0x24,0x5c,0xc2,0xd3,0xac,0x62,0x91,0x95,0xe4,0x79,
  0xe7,0xc8,0x37,0x6d,0x8d,0xd5,0x4e,0xa9,0x6c,0x56,0xf4,0xea,0x65,0x7a,0xae,0x08,
  0xba,0x78,0x25,0x2e,0x1c,0xa6,0xb4,0xc6,0xe8,0xdd,0x74,0x1f,0x4b,0xbd,0x8b,0x8a,
  0x70,0x3e,0xb5,0x66,0x48,0x03,0xf6,0x0e,0x61,0x35,0x57,0xb9,0x86,0xc1,0x1d,0x9e,
  0xe1,0xf8,0x98,0x11,0x69,0xd9,0x8e,0x94,0x9b,0x1e,0x87,0xe9,0xce,0x55,0x28,0xdf,
  0x8c,0xa1,0x89,0x0d,0xbf,0xe6,0x42,0x68,0x41,0x99,0x2d,0x0f,0xb0,0x54,0xbb,0x16,
]);

const RCON = new Uint8Array([0x00, 0x01, 0x02, 0x04, 0x08, 0x10, 0x20, 0x40, 0x80, 0x1b, 0x36]);

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export function utf8ToBytes(str) {
  return textEncoder.encode(String(str));
}

export function bytesToUtf8(bytes) {
  return textDecoder.decode(bytes);
}

export function bytesToHex(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}

export function bytesToBase64(bytes) {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function base64ToBytes(b64) {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (!clean) return new Uint8Array(0);
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function base64ToUtf8(b64) {
  if (!b64) return '';
  try {
    return bytesToUtf8(base64ToBytes(b64));
  } catch {
    return '';
  }
}

function xtime(a) {
  return ((a << 1) ^ ((a & 0x80) ? 0x1b : 0)) & 0xff;
}

function aes128ExpandKey(keyBytes) {
  const rk = new Uint8Array(176);
  rk.set(keyBytes.subarray(0, 16), 0);
  let bytesGen = 16;
  let rconIter = 1;
  const temp = new Uint8Array(4);
  while (bytesGen < 176) {
    for (let i = 0; i < 4; i++) temp[i] = rk[bytesGen - 4 + i];
    if (bytesGen % 16 === 0) {
      const t = temp[0];
      temp[0] = SBOX[temp[1]] ^ RCON[rconIter++];
      temp[1] = SBOX[temp[2]];
      temp[2] = SBOX[temp[3]];
      temp[3] = SBOX[t];
    }
    for (let i = 0; i < 4; i++) {
      rk[bytesGen] = rk[bytesGen - 16] ^ temp[i];
      bytesGen++;
    }
  }
  return rk;
}

function aes128EncryptBlock(input, offset, out, outOffset, rk) {
  const s = new Uint8Array(16);
  for (let i = 0; i < 16; i++) s[i] = input[offset + i] ^ rk[i];

  for (let round = 1; round <= 10; round++) {
    // SubBytes
    for (let i = 0; i < 16; i++) s[i] = SBOX[s[i]];
    // ShiftRows (column-major state)
    let t = s[1]; s[1] = s[5]; s[5] = s[9]; s[9] = s[13]; s[13] = t;
    t = s[2]; s[2] = s[10]; s[10] = t; t = s[6]; s[6] = s[14]; s[14] = t;
    t = s[15]; s[15] = s[11]; s[11] = s[7]; s[7] = s[3]; s[3] = t;
    // MixColumns (skip on final round)
    if (round < 10) {
      for (let c = 0; c < 4; c++) {
        const i = c * 4;
        const a0 = s[i], a1 = s[i + 1], a2 = s[i + 2], a3 = s[i + 3];
        const xr = a0 ^ a1 ^ a2 ^ a3;
        s[i]     = a0 ^ xr ^ xtime(a0 ^ a1);
        s[i + 1] = a1 ^ xr ^ xtime(a1 ^ a2);
        s[i + 2] = a2 ^ xr ^ xtime(a2 ^ a3);
        s[i + 3] = a3 ^ xr ^ xtime(a3 ^ a0);
      }
    }
    // AddRoundKey
    const rOff = round * 16;
    for (let i = 0; i < 16; i++) s[i] ^= rk[rOff + i];
  }
  out.set(s, outOffset);
}

function pkcs7Pad(bytes) {
  const padLen = 16 - (bytes.length % 16);
  const out = new Uint8Array(bytes.length + padLen);
  out.set(bytes, 0);
  out.fill(padLen, bytes.length);
  return out;
}

export function aes128CbcEncryptBase64(plainText, keyStr, ivStr) {
  const padded = pkcs7Pad(utf8ToBytes(plainText));
  const rk = aes128ExpandKey(utf8ToBytes(keyStr));
  const prev = new Uint8Array(utf8ToBytes(ivStr).subarray(0, 16));
  const out = new Uint8Array(padded.length);
  const block = new Uint8Array(16);
  for (let off = 0; off < padded.length; off += 16) {
    for (let i = 0; i < 16; i++) block[i] = padded[off + i] ^ prev[i];
    aes128EncryptBlock(block, 0, out, off, rk);
    prev.set(out.subarray(off, off + 16), 0);
  }
  return bytesToBase64(out);
}

export function aes128EcbEncryptHex(plainText, keyStr) {
  const padded = pkcs7Pad(utf8ToBytes(plainText));
  const rk = aes128ExpandKey(utf8ToBytes(keyStr));
  const out = new Uint8Array(padded.length);
  for (let off = 0; off < padded.length; off += 16) {
    aes128EncryptBlock(padded, off, out, off, rk);
  }
  return bytesToHex(out).toUpperCase();
}

// Pure-JS RFC 1321 MD5
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
const MD5_S = [
  7,12,17,22,7,12,17,22,7,12,17,22,7,12,17,22,
  5,9,14,20,5,9,14,20,5,9,14,20,5,9,14,20,
  4,11,16,23,4,11,16,23,4,11,16,23,4,11,16,23,
  6,10,15,21,6,10,15,21,6,10,15,21,6,10,15,21,
];

export function md5Hex(input) {
  const msg = typeof input === 'string' ? utf8ToBytes(input) : input;
  const bitLen = msg.length * 8;
  const padLen = ((56 - ((msg.length + 1) % 64)) + 64) % 64;
  const buf = new Uint8Array(msg.length + 1 + padLen + 8);
  buf.set(msg, 0);
  buf[msg.length] = 0x80;
  const dv = new DataView(buf.buffer);
  dv.setUint32(buf.length - 8, bitLen >>> 0, true);
  dv.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301;
  let b0 = 0xefcdab89;
  let c0 = 0x98badcfe;
  let d0 = 0x10325476;

  for (let off = 0; off < buf.length; off += 64) {
    const M = new Uint32Array(16);
    for (let j = 0; j < 16; j++) M[j] = dv.getUint32(off + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F, g;
      if (i < 16) { F = (B & C) | ((~B) & D); g = i; }
      else if (i < 32) { F = (D & B) | ((~D) & C); g = (5 * i + 1) % 16; }
      else if (i < 48) { F = B ^ C ^ D; g = (3 * i + 5) % 16; }
      else { F = C ^ (B | (~D)); g = (7 * i) % 16; }
      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      const rot = (sum << MD5_S[i]) | (sum >>> (32 - MD5_S[i]));
      A = D; D = C; C = B; B = (B + rot) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const odv = new DataView(out.buffer);
  odv.setUint32(0, a0, true);
  odv.setUint32(4, b0, true);
  odv.setUint32(8, c0, true);
  odv.setUint32(12, d0, true);
  return bytesToHex(out);
}

// NetEase 1024-bit RSA (no padding) using pure JS BigInt
const RSA_MODULUS = BigInt(
  '0x' +
    '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725' +
    '152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312' +
    'ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424' +
    'd813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7'
);
const RSA_EXPONENT = 0x10001n;

function modPow(base, exp, mod) {
  let result = 1n;
  let b = base % mod;
  let e = exp;
  while (e > 0n) {
    if (e & 1n) result = (result * b) % mod;
    e >>= 1n;
    b = (b * b) % mod;
  }
  return result;
}

export function rsaNoPaddingEncryptHex(str) {
  const raw = utf8ToBytes(str);
  if (raw.length > 128) {
    throw new RangeError('RSA input exceeds 128-byte modulus block');
  }
  const padded = new Uint8Array(128);
  padded.set(raw, 128 - raw.length);
  const num = BigInt('0x' + bytesToHex(padded));
  return modPow(num, RSA_EXPONENT, RSA_MODULUS).toString(16).padStart(256, '0');
}

const BASE62 = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
export function randomBase62(len = 16) {
  const buf = new Uint8Array(len);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(buf);
  } else {
    for (let i = 0; i < len; i++) buf[i] = Math.floor(Math.random() * 256);
  }
  let out = '';
  for (let i = 0; i < len; i++) out += BASE62[buf[i] % 62];
  return out;
}

// KuGou KRC XOR + Zlib inflate using standard Web DecompressionStream
const KRC_XOR_KEY = [64, 71, 97, 119, 94, 50, 116, 71, 81, 54, 49, 45, 206, 210, 110, 105];

export async function decryptKrcBase64(b64) {
  let buf;
  try {
    buf = base64ToBytes(b64);
  } catch {
    return '';
  }
  if (!buf || buf.length < 8) return '';
  const body = buf.subarray(4);
  const decoded = new Uint8Array(body.length);
  for (let i = 0; i < body.length; i++) {
    decoded[i] = body[i] ^ KRC_XOR_KEY[i % KRC_XOR_KEY.length];
  }
  if (typeof DecompressionStream !== 'function') return '';
  try {
    const ds = new DecompressionStream('deflate');
    const writer = ds.writable.getWriter();
    // Attach error handlers so corrupt/truncated zlib streams never leak unhandled rejections
    const writePromise = writer.write(decoded).catch(() => {});
    const closePromise = writer.close().catch(() => {});
    const chunks = [];
    const reader = ds.readable.getReader();
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
    }
    await Promise.all([writePromise, closePromise]);
    const totalLen = chunks.reduce((acc, c) => acc + c.length, 0);
    const out = new Uint8Array(totalLen);
    let pos = 0;
    for (const c of chunks) {
      out.set(c, pos);
      pos += c.length;
    }
    return bytesToUtf8(out);
  } catch {
    return '';
  }
}
