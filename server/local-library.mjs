// Aether Pulse Local Music Library Engine (Zero-Dependency Pure Node.js)
// Scans user-authorized folders recursively, parses ID3v2/ID3v1 (MP3), Vorbis/PICTURE (FLAC),
// MP4/M4A atoms, WAV headers, embedded album artwork, and sibling .lrc lyric files.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.m4a',
  '.wav',
  '.ogg',
  '.opus',
  '.aac',
  '.webm',
  '.mp4',
]);

const MIME_BY_EXT = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.aac': 'audio/aac',
  '.webm': 'audio/webm',
};

const MAX_SCAN_FILES = 5000;
const MAX_SCAN_DEPTH = 8;

// In-memory index keyed by deterministic track id
let indexedTracks = [];
let trackById = new Map();
let coverCacheById = new Map();
let lastScannedAt = 0;

export function decodeTextBufferAuto(buf) {
  if (!buf || !buf.length) return '';
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  // UTF-8 BOM
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder('utf-8').decode(bytes.subarray(3));
  }
  // UTF-16LE BOM
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return new TextDecoder('utf-16le').decode(bytes.subarray(2));
  }
  // UTF-16BE BOM
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    try {
      return new TextDecoder('utf-16be').decode(bytes.subarray(2));
    } catch {
      const swapped = Buffer.alloc(bytes.length - 2);
      for (let i = 2; i + 1 < bytes.length; i += 2) {
        swapped[i - 2] = bytes[i + 1];
        swapped[i - 1] = bytes[i];
      }
      return swapped.toString('utf16le');
    }
  }
  // Strict UTF-8 validation first; fall back to GB18030/GBK for Chinese local .lrc / ID3v1 files
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    try {
      return new TextDecoder('gb18030').decode(bytes);
    } catch {
      return Buffer.from(bytes).toString('latin1');
    }
  }
}

export function getAudioMime(filePath) {
  const ext = path.extname(filePath || '').toLowerCase();
  return MIME_BY_EXT[ext] || 'application/octet-stream';
}

export function makeTrackId(absPath) {
  return crypto.createHash('sha1').update(path.resolve(absPath)).digest('hex').slice(0, 16);
}

export function parseFilenameFallback(filePath) {
  const base = path.basename(filePath, path.extname(filePath)).trim();
  // Strip leading track numbers like "01 - ", "01. ", "1、"
  const cleaned = base.replace(/^\d{1,3}\s*[.\-、_]\s*/, '').trim() || base;
  // Prefer spaced separators so hyphenated artists ("Jay-Z - Empire State", "Lo-Fi - Rain") stay intact
  const spaced = cleaned.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (spaced) {
    return { artist: spaced[1].trim(), title: spaced[2].trim() };
  }
  const tight = cleaned.match(/^(.+?)\s*[-–—]\s*(.+)$/);
  if (tight) {
    return { artist: tight[1].trim(), title: tight[2].trim() };
  }
  return { artist: '本地歌手', title: cleaned || '未知曲目' };
}

function readSynchsafe32(buf, offset) {
  return (
    ((buf[offset] & 0x7f) << 21) |
    ((buf[offset + 1] & 0x7f) << 14) |
    ((buf[offset + 2] & 0x7f) << 7) |
    (buf[offset + 3] & 0x7f)
  );
}

function decodeId3Text(encoding, data) {
  if (!data || data.length === 0) return '';
  if (encoding === 0) {
    // Strip trailing NULs first; try strict UTF-8, then GB18030/GBK (common in Chinese MP3 ID3v2 tags),
    // and fall back cleanly to ISO-8859-1 for Western accented characters when GB18030 emits U+FFFD.
    let end = data.length;
    while (end > 0 && data[end - 1] === 0) end--;
    const slice = data.subarray(0, end);
    if (!slice.length) return '';
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(slice).trim();
    } catch {
      try {
        const gbk = new TextDecoder('gb18030').decode(slice);
        if (!gbk.includes('\uFFFD')) return gbk.trim();
      } catch {
        // ignore and fall back to latin1
      }
      return slice.toString('latin1').trim();
    }
  }
  if (encoding === 1) {
    // UTF-16 with BOM
    if (data.length >= 2) {
      const b0 = data[0];
      const b1 = data[1];
      if (b0 === 0xfe && b1 === 0xff) {
        const swapped = Buffer.alloc(data.length - 2);
        for (let i = 2; i + 1 < data.length; i += 2) {
          swapped[i - 2] = data[i + 1];
          swapped[i - 1] = data[i];
        }
        return swapped.toString('utf16le').replace(/\0+$/, '').trim();
      }
      const slice = b0 === 0xff && b1 === 0xfe ? data.subarray(2) : data;
      return slice.toString('utf16le').replace(/\0+$/, '').trim();
    }
    return '';
  }
  if (encoding === 2) {
    // UTF-16BE without BOM
    const swapped = Buffer.alloc(data.length);
    for (let i = 0; i + 1 < data.length; i += 2) {
      swapped[i] = data[i + 1];
      swapped[i + 1] = data[i];
    }
    return swapped.toString('utf16le').replace(/\0+$/, '').trim();
  }
  // encoding === 3: UTF-8
  return data.toString('utf8').replace(/\0+$/, '').trim();
}

function parseId3v2(buf, { includeCover = false } = {}) {
  const meta = { title: '', artist: '', album: '', trackNo: 0, cover: null, tagEnd: 0 };
  if (buf.length < 10 || buf.toString('ascii', 0, 3) !== 'ID3') return meta;
  const majorVer = buf[3];
  const flags = buf[5];
  const tagSize = readSynchsafe32(buf, 6);
  const tagEnd = Math.min(buf.length, 10 + tagSize);
  meta.tagEnd = 10 + tagSize;

  let pos = 10;
  // Skip extended header if present (bit 6)
  if ((flags & 0x40) !== 0 && pos + 4 <= tagEnd) {
    const extSize = majorVer === 4 ? readSynchsafe32(buf, pos) : buf.readUInt32BE(pos);
    if (extSize >= 4 && pos + extSize <= tagEnd) {
      pos += extSize;
    } else {
      return meta;
    }
  }

  let frameSteps = 0;
  while (pos + 10 <= tagEnd && frameSteps < 1024) {
    frameSteps += 1;
    const frameId = buf.toString('ascii', pos, pos + 4);
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
    const frameSize =
      majorVer === 4 ? readSynchsafe32(buf, pos + 4) : buf.readUInt32BE(pos + 4);
    if (!Number.isSafeInteger(frameSize) || frameSize <= 0 || frameSize > tagEnd - pos - 10) break;
    const body = buf.subarray(pos + 10, pos + 10 + frameSize);
    pos += 10 + frameSize;

    if (frameId === 'TIT2' && body.length > 1) {
      meta.title = decodeId3Text(body[0], body.subarray(1));
    } else if (frameId === 'TPE1' && body.length > 1) {
      meta.artist = decodeId3Text(body[0], body.subarray(1));
    } else if (frameId === 'TALB' && body.length > 1) {
      meta.album = decodeId3Text(body[0], body.subarray(1));
    } else if (frameId === 'TRCK' && body.length > 1) {
      const trk = decodeId3Text(body[0], body.subarray(1));
      const n = parseInt(trk, 10);
      if (Number.isFinite(n)) meta.trackNo = n;
    } else if (frameId === 'APIC' && body.length > 4) {
      const enc = body[0];
      const mimeEnd = body.indexOf(0, 1);
      if (mimeEnd > 1 && mimeEnd + 2 < body.length) {
        const mime = body.toString('ascii', 1, mimeEnd).trim() || 'image/jpeg';
        let descPos = mimeEnd + 2; // skip null + pictureType byte
        if (enc === 1 || enc === 2) {
          while (descPos + 1 < body.length) {
            if (body[descPos] === 0 && body[descPos + 1] === 0) {
              descPos += 2;
              break;
            }
            descPos += 2;
          }
        } else {
          const z = body.indexOf(0, descPos);
          descPos = z >= 0 ? z + 1 : descPos;
        }
        if (descPos < body.length) {
          meta.hasCover = true;
          if (includeCover) {
            meta.cover = { mime, data: Buffer.from(body.subarray(descPos)) };
          }
        }
      }
    }
  }
  return meta;
}

function estimateMp3Duration(buf, fileSize, startOffset) {
  const BITRATES_V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 0];
  const SAMPLE_RATES_V1 = [44100, 48000, 32000, 0];
  const scanEnd = Math.min(buf.length - 4, startOffset + 16384);
  for (let i = Math.max(0, startOffset); i < scanEnd; i++) {
    if (buf[i] === 0xff && (buf[i + 1] & 0xe0) === 0xe0) {
      const verBits = (buf[i + 1] >> 3) & 0x03;
      const layerBits = (buf[i + 1] >> 1) & 0x03;
      if (verBits === 3 && layerBits === 1) {
        // MPEG1 Layer III
        const brIdx = (buf[i + 2] >> 4) & 0x0f;
        const srIdx = (buf[i + 2] >> 2) & 0x03;
        const kbps = BITRATES_V1_L3[brIdx] || 0;
        const sr = SAMPLE_RATES_V1[srIdx] || 0;
        if (kbps > 0 && sr > 0) {
          const audioBytes = Math.max(0, fileSize - startOffset);
          return Math.round((audioBytes * 8) / (kbps * 1000));
        }
      }
    }
  }
  return 0;
}

function parseFlac(buf, { includeCover = false } = {}) {
  const meta = { title: '', artist: '', album: '', trackNo: 0, duration: 0, hasCover: false, cover: null };
  if (buf.length < 8 || buf.toString('ascii', 0, 4) !== 'fLaC') return meta;
  let pos = 4;
  let blocks = 0;
  while (pos + 4 <= buf.length && blocks < 512) {
    blocks += 1;
    const header = buf[pos];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const blockLen = (buf[pos + 1] << 16) | (buf[pos + 2] << 8) | buf[pos + 3];
    pos += 4;
    if (blockLen < 0 || blockLen > buf.length - pos) break;
    const body = buf.subarray(pos, pos + blockLen);
    pos += blockLen;

    if (blockType === 0 && body.length >= 18) {
      // STREAMINFO: bytes 10..17 hold sampleRate (20 bits), channels (3), bps (5), totalSamples (36)
      const sr = (body[10] << 12) | (body[11] << 4) | (body[12] >> 4);
      const totalHi = body[13] & 0x0f;
      const totalLo = body.readUInt32BE(14);
      const totalSamples = totalHi * 4294967296 + totalLo;
      if (sr > 0 && totalSamples > 0) {
        const dur = Math.round(totalSamples / sr);
        if (Number.isFinite(dur) && dur >= 0 && dur < 86400 * 7) meta.duration = dur;
      }
    } else if (blockType === 4 && body.length >= 8) {
      // VORBIS_COMMENT
      let cPos = 0;
      const vendorLen = body.readUInt32LE(cPos);
      if (vendorLen > body.length - 4) continue;
      cPos += 4 + vendorLen;
      if (cPos + 4 <= body.length) {
        const count = Math.min(body.readUInt32LE(cPos), 4096);
        cPos += 4;
        for (let i = 0; i < count && cPos + 4 <= body.length; i++) {
          const len = body.readUInt32LE(cPos);
          cPos += 4;
          if (len > body.length - cPos) break;
          const kv = body.toString('utf8', cPos, cPos + len);
          cPos += len;
          const eq = kv.indexOf('=');
          if (eq <= 0) continue;
          const k = kv.slice(0, eq).toUpperCase();
          const v = kv.slice(eq + 1).trim();
          if (k === 'TITLE' && !meta.title) meta.title = v;
          else if ((k === 'ARTIST' || k === 'ALBUMARTIST') && !meta.artist) meta.artist = v;
          else if (k === 'ALBUM' && !meta.album) meta.album = v;
          else if (k === 'TRACKNUMBER' && !meta.trackNo) meta.trackNo = parseInt(v, 10) || 0;
        }
      }
    } else if (blockType === 6 && body.length > 32) {
      // PICTURE block
      let p = 4; // skip pictureType
      const mimeLen = body.readUInt32BE(p);
      p += 4;
      if (mimeLen <= 256 && mimeLen + 4 <= body.length - p) {
        const mime = body.toString('ascii', p, p + mimeLen) || 'image/jpeg';
        p += mimeLen;
        const descLen = body.readUInt32BE(p);
        if (descLen <= body.length - p - 4 - 16) {
          p += 4 + descLen + 16; // skip width/height/depth/colors (16 bytes)
          if (p + 4 <= body.length) {
            const picLen = body.readUInt32BE(p);
            p += 4;
            if (picLen > 0 && picLen <= 16 * 1024 * 1024 && picLen <= body.length - p) {
              meta.hasCover = true;
              if (includeCover && !meta.cover) {
                meta.cover = { mime, data: Buffer.from(body.subarray(p, p + picLen)) };
              }
            }
          }
        }
      }
    }
    if (isLast) break;
  }
  return meta;
}

function parseMp4Atoms(buf, start, end, meta, includeCover, depth = 0) {
  if (depth > 16 || start < 0 || end > buf.length || start >= end) return;
  let pos = start;
  let atoms = 0;
  while (pos + 8 <= end && atoms < 512) {
    atoms += 1;
    let size = buf.readUInt32BE(pos);
    // Use latin1 (NOT ascii) so 0xA9 ('©') in ©nam / ©ART / ©alb atoms keeps its high bit!
    const type = buf.toString('latin1', pos + 4, pos + 8);
    let headerSize = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      const big = buf.readBigUInt64BE(pos + 8);
      if (big > BigInt(end - pos)) break;
      size = Number(big);
      headerSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (!Number.isSafeInteger(size) || size < headerSize || size > end - pos) break;
    const bodyStart = pos + headerSize;
    const bodyEnd = pos + size;

    if (type === 'moov' || type === 'udta' || type === 'ilst') {
      parseMp4Atoms(buf, bodyStart, bodyEnd, meta, includeCover, depth + 1);
    } else if (type === 'meta' && bodyStart + 4 <= bodyEnd) {
      parseMp4Atoms(buf, bodyStart + 4, bodyEnd, meta, includeCover, depth + 1);
    } else if (type === 'mvhd' && bodyStart + 20 <= bodyEnd) {
      const ver = buf[bodyStart];
      if (ver === 0 && bodyStart + 20 <= bodyEnd) {
        const timescale = buf.readUInt32BE(bodyStart + 12);
        const dur = buf.readUInt32BE(bodyStart + 16);
        if (timescale > 0) meta.duration = Math.round(dur / timescale);
      } else if (ver === 1 && bodyStart + 32 <= bodyEnd) {
        const timescale = buf.readUInt32BE(bodyStart + 20);
        const dur = Number(buf.readBigUInt64BE(bodyStart + 24));
        if (timescale > 0 && Number.isFinite(dur)) meta.duration = Math.round(dur / timescale);
      }
    } else if (['\u00a9nam', '\u00a9ART', '\u00a9alb', 'covr'].includes(type)) {
      // Find nested 'data' atom
      let dPos = bodyStart;
      let dSteps = 0;
      while (dPos + 16 <= bodyEnd && dSteps < 64) {
        dSteps += 1;
        const dSize = buf.readUInt32BE(dPos);
        const dType = buf.toString('latin1', dPos + 4, dPos + 8);
        if (dSize < 16 || dSize > bodyEnd - dPos) break;
        if (dType === 'data') {
          const dataFlag = buf.readUInt32BE(dPos + 8);
          const payload = buf.subarray(dPos + 16, dPos + dSize);
          if (type === '\u00a9nam') meta.title = payload.toString('utf8').trim();
          else if (type === '\u00a9ART') meta.artist = payload.toString('utf8').trim();
          else if (type === '\u00a9alb') meta.album = payload.toString('utf8').trim();
          else if (type === 'covr' && payload.length > 16 && payload.length <= 16 * 1024 * 1024) {
            meta.hasCover = true;
            if (includeCover && !meta.cover) {
              const mime = dataFlag === 14 ? 'image/png' : 'image/jpeg';
              meta.cover = { mime, data: Buffer.from(payload) };
            }
          }
          break;
        }
        dPos += dSize;
      }
    }
    pos += size;
  }
}

function parseWav(buf) {
  const meta = { duration: 0 };
  if (buf.length < 44 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') {
    return meta;
  }
  let pos = 12;
  let byteRate = 0;
  let dataSize = 0;
  let chunks = 0;
  while (pos + 8 <= buf.length && chunks < 512) {
    chunks += 1;
    const id = buf.toString('ascii', pos, pos + 4);
    const sz = buf.readUInt32LE(pos + 4);
    pos += 8;
    if (id === 'fmt ' && pos + 16 <= buf.length) {
      byteRate = buf.readUInt32LE(pos + 8);
    } else if (id === 'data') {
      dataSize = sz;
      break;
    }
    if (sz > buf.length - pos) break;
    pos += sz + (sz % 2);
  }
  if (byteRate > 0 && dataSize > 0) {
    const dur = Math.round(dataSize / byteRate);
    if (Number.isFinite(dur) && dur >= 0 && dur < 86400 * 7) meta.duration = dur;
  }
  return meta;
}

export function parseAudioBufferMetadata(buf, ext = '.mp3', fileSize = buf?.length || 0, { includeCover = false } = {}) {
  const cleanExt = String(ext || '').toLowerCase();
  const parsed = { title: '', artist: '', album: '', trackNo: 0, duration: 0, hasCover: false, cover: null };
  if (!Buffer.isBuffer(buf) || buf.length === 0) return parsed;
  if (cleanExt === '.mp3') {
    const id3 = parseId3v2(buf, { includeCover });
    Object.assign(parsed, id3);
    parsed.duration = estimateMp3Duration(buf, fileSize || buf.length, id3.tagEnd || 0);
  } else if (cleanExt === '.flac') {
    Object.assign(parsed, parseFlac(buf, { includeCover }));
  } else if (cleanExt === '.m4a' || cleanExt === '.mp4') {
    parseMp4Atoms(buf, 0, buf.length, parsed, includeCover, 0);
  } else if (cleanExt === '.wav') {
    parsed.duration = parseWav(buf).duration;
  }
  return parsed;
}

/**
 * Parses audio metadata (title, artist, album, duration, cover presence) from a local audio file.
 * Reads at most 1.5 MB header slice (or 3 MB when extracting embedded artwork) so scanning stays fast & low-RAM.
 */
export function parseAudioFileMetadata(filePath, { includeCover = false } = {}) {
  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const maxRead = includeCover ? Math.min(stat.size, 4 * 1024 * 1024) : Math.min(stat.size, 1024 * 1024);
  const buf = Buffer.alloc(maxRead);
  const fd = fs.openSync(filePath, 'r');
  try {
    fs.readSync(fd, buf, 0, maxRead, 0);
  } finally {
    fs.closeSync(fd);
  }

  let parsed = { title: '', artist: '', album: '', trackNo: 0, duration: 0, hasCover: false, cover: null };

  if (ext === '.mp3') {
    const id3 = parseId3v2(buf, { includeCover });
    parsed = { ...parsed, ...id3 };
    parsed.duration = estimateMp3Duration(buf, stat.size, id3.tagEnd || 0);
    // ID3v1 fallback at last 128 bytes
    if ((!parsed.title || !parsed.artist) && stat.size >= 128) {
      const tail = Buffer.alloc(128);
      const fd2 = fs.openSync(filePath, 'r');
      try {
        fs.readSync(fd2, tail, 0, 128, stat.size - 128);
      } finally {
        fs.closeSync(fd2);
      }
      if (tail.toString('ascii', 0, 3) === 'TAG') {
        const cleanV1 = (start, end) =>
          decodeTextBufferAuto(tail.subarray(start, end)).replace(/\0+$/g, '').trim();
        if (!parsed.title) parsed.title = cleanV1(3, 33);
        if (!parsed.artist) parsed.artist = cleanV1(33, 63);
        if (!parsed.album) parsed.album = cleanV1(63, 93);
      }
    }
  } else if (ext === '.flac') {
    parsed = { ...parsed, ...parseFlac(buf, { includeCover }) };
  } else if (ext === '.m4a' || ext === '.mp4') {
    parseMp4Atoms(buf, 0, buf.length, parsed, includeCover);
  } else if (ext === '.wav') {
    parsed.duration = parseWav(buf).duration;
  }

  const fallback = parseFilenameFallback(filePath);
  const folderName = path.basename(path.dirname(filePath)) || '本地曲库';
  return {
    title: parsed.title || fallback.title,
    artist: parsed.artist || fallback.artist,
    album: parsed.album || folderName,
    trackNo: parsed.trackNo || 0,
    duration: parsed.duration || 0,
    hasCover: Boolean(parsed.hasCover),
    cover: parsed.cover || null,
    ext: ext.slice(1).toUpperCase(),
    size: stat.size,
    mtimeMs: stat.mtimeMs,
  };
}

function collectAudioFiles(dir, out, depth = 0, visitedRealDirs = new Set()) {
  if (depth > MAX_SCAN_DEPTH || out.length >= MAX_SCAN_FILES) return;
  let realDir = dir;
  try {
    realDir = fs.realpathSync(dir);
  } catch {
    return;
  }
  if (visitedRealDirs.has(realDir)) return;
  visitedRealDirs.add(realDir);
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const ent of entries) {
    if (out.length >= MAX_SCAN_FILES) break;
    if (ent.name.startsWith('.')) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      collectAudioFiles(full, out, depth + 1, visitedRealDirs);
    } else if (ent.isSymbolicLink()) {
      try {
        const st = fs.statSync(full);
        if (st.isDirectory()) {
          collectAudioFiles(full, out, depth + 1, visitedRealDirs);
        } else if (st.isFile() && AUDIO_EXTENSIONS.has(path.extname(ent.name).toLowerCase())) {
          out.push(full);
        }
      } catch {
        // ignore broken symlink
      }
    } else if (ent.isFile() && AUDIO_EXTENSIONS.has(path.extname(ent.name).toLowerCase())) {
      out.push(full);
    }
  }
}

export function scanLocalFolders(folders = []) {
  const validFolders = [];
  const seenFolders = new Set();
  for (const raw of folders || []) {
    const clean = String(raw || '').trim();
    if (!clean) continue;
    const resolved = path.resolve(clean);
    if (seenFolders.has(resolved)) continue;
    try {
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        seenFolders.add(resolved);
        validFolders.push(resolved);
      }
    } catch {
      // ignore inaccessible folder
    }
  }

  const files = [];
  const visitedRealDirs = new Set();
  for (const dir of validFolders) {
    collectAudioFiles(dir, files, 0, visitedRealDirs);
  }

  const nextTracks = [];
  const nextById = new Map();
  coverCacheById = new Map();

  for (const filePath of files) {
    try {
      const id = makeTrackId(filePath);
      if (nextById.has(id)) continue;
      const meta = parseAudioFileMetadata(filePath, { includeCover: false });
      const hasLrc = Boolean(resolveSiblingLrcPath(filePath));
      const track = {
        uid: `local_lib:${id}`,
        id,
        platform: 'local_lib',
        title: meta.title,
        artist: meta.artist,
        album: meta.album,
        albumId: `local_alb_${crypto.createHash('sha1').update(meta.album).digest('hex').slice(0, 10)}`,
        duration: meta.duration,
        cover: meta.hasCover ? `/api/local/cover/${id}` : '',
        format: meta.ext,
        size: meta.size,
        hasLrc,
        folder: path.dirname(filePath),
        filePath,
      };
      nextTracks.push(track);
      nextById.set(id, track);
    } catch {
      // skip unreadable file
    }
  }

  nextTracks.sort((a, b) => a.artist.localeCompare(b.artist, 'zh-CN') || a.album.localeCompare(b.album, 'zh-CN') || a.title.localeCompare(b.title, 'zh-CN'));

  indexedTracks = nextTracks;
  trackById = nextById;
  lastScannedAt = Date.now();
  return getLocalLibrarySummary(validFolders);
}

export function getPublicTrack(track) {
  if (!track) return null;
  const { filePath, ...pub } = track;
  return pub;
}

export function getLocalLibrarySummary(folders = []) {
  const artistMap = new Map();
  const albumMap = new Map();
  for (const t of indexedTracks) {
    const aKey = t.artist || '本地歌手';
    if (!artistMap.has(aKey)) artistMap.set(aKey, { name: aKey, count: 0, cover: t.cover || '' });
    const aItem = artistMap.get(aKey);
    aItem.count += 1;
    if (!aItem.cover && t.cover) aItem.cover = t.cover;

    const albKey = `${t.album || '本地曲库'}__${aKey}`;
    if (!albumMap.has(albKey)) {
      albumMap.set(albKey, { id: t.albumId, name: t.album || '本地曲库', artist: aKey, count: 0, cover: t.cover || '' });
    }
    const albItem = albumMap.get(albKey);
    albItem.count += 1;
    if (!albItem.cover && t.cover) albItem.cover = t.cover;
  }

  return {
    ok: true,
    folders,
    totalTracks: indexedTracks.length,
    scannedAt: lastScannedAt,
    tracks: indexedTracks.map(getPublicTrack),
    artists: [...artistMap.values()].sort((a, b) => b.count - a.count),
    albums: [...albumMap.values()].sort((a, b) => b.count - a.count),
  };
}

function resolveSiblingLrcPath(audioFilePath) {
  const base = String(audioFilePath || '').replace(/\.[^.]+$/, '');
  for (const ext of ['.lrc', '.LRC', '.Lrc']) {
    const candidate = `${base}${ext}`;
    if (fs.existsSync(candidate)) return candidate;
  }
  return '';
}
export function getLocalTrackRecord(id) {
  const clean = String(id || '').trim();
  const rec = trackById.get(clean);
  if (!rec || !rec.filePath || !fs.existsSync(rec.filePath)) return null;
  return rec;
}

export function readLocalTrackCover(id) {
  const rec = getLocalTrackRecord(id);
  if (!rec) return null;
  if (coverCacheById.has(id)) return coverCacheById.get(id);
  try {
    const meta = parseAudioFileMetadata(rec.filePath, { includeCover: true });
    if (meta.cover?.data?.length) {
      if (coverCacheById.size > 120) {
        const firstKey = coverCacheById.keys().next().value;
        coverCacheById.delete(firstKey);
      }
      coverCacheById.set(id, meta.cover);
      return meta.cover;
    }
  } catch {
    // ignore corrupt tag
  }
  return null;
}

export function readLocalTrackLyric(id) {
  const rec = getLocalTrackRecord(id);
  if (!rec) return { lrc: '', tlyric: '' };
  const lrcPath = resolveSiblingLrcPath(rec.filePath);
  try {
    if (lrcPath) {
      return { lrc: decodeTextBufferAuto(fs.readFileSync(lrcPath)), tlyric: '' };
    }
  } catch {
    // ignore
  }
  return { lrc: '', tlyric: '' };
}
