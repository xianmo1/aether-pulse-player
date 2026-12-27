// Aether Pulse Website 2.0 (v1.8.5) — Pure Local Audio / LRC / Cover Drop Classifier & Parser
// Zero server upload: every audio, cover, and .lrc file stays 100% inside the visitor's browser.

const AUDIO_EXT_RE = /\.(mp3|wav|flac|ogg|m4a|aac|opus|webm)$/i;
const IMAGE_EXT_RE = /\.(png|jpe?g|webp|gif|avif|bmp)$/i;
const LYRIC_EXT_RE = /\.(lrc|txt)$/i;

export function classifyDroppedFiles(files = []) {
  const list = Array.from(files || []);
  let audio = null;
  let image = null;
  let lyric = null;
  for (const f of list) {
    if (!f) continue;
    const name = String(f.name || '');
    const type = String(f.type || '').toLowerCase();
    if (!audio && (type.startsWith('audio/') || AUDIO_EXT_RE.test(name))) {
      audio = f;
    } else if (!image && (type.startsWith('image/') || IMAGE_EXT_RE.test(name))) {
      image = f;
    } else if (!lyric && (LYRIC_EXT_RE.test(name) || type === 'text/plain')) {
      lyric = f;
    }
  }
  return { audio, image, lyric };
}

export function parseTrackFilenameMeta(filename = '') {
  const base = String(filename || '')
    .replace(/^.*[\\/]/, '')
    .replace(/\.[^.]+$/, '')
    .replace(/_/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base) {
    return { title: '本地音频 · Local Track', artist: 'Local WebAudio FFT' };
  }
  const sepMatch = base.match(/\s+[-–—]\s+/);
  if (sepMatch && sepMatch.index > 0 && sepMatch.index + sepMatch[0].length < base.length) {
    return {
      artist: base.slice(0, sepMatch.index).trim(),
      title: base.slice(sepMatch.index + sepMatch[0].length).trim(),
    };
  }
  return { title: base, artist: '本地直播 · 零上传 WebAudio' };
}

const LRC_TAG_RE = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g;

export function parseSimpleLrcForWeb(lrcText = '') {
  const rows = [];
  const rawLines = String(lrcText || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  let offsetMs = 0;
  for (const raw of rawLines) {
    const om = raw.trim().match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (om) {
      const val = Number(om[1]);
      if (Number.isFinite(val)) offsetMs = Math.max(-60000, Math.min(60000, val));
      break;
    }
  }
  const offsetSec = offsetMs / 1000;
  for (const raw of rawLines) {
    const matches = [...raw.matchAll(LRC_TAG_RE)];
    if (!matches.length) continue;
    const text = raw.replace(LRC_TAG_RE, '').trim();
    if (!text) continue;
    for (const m of matches) {
      const min = Number(m[1]) || 0;
      const sec = Number(m[2]) || 0;
      const fracStr = m[3] || '0';
      const frac = Number(fracStr) / Math.pow(10, fracStr.length);
      const t = Math.max(0, Number((min * 60 + sec + frac - offsetSec).toFixed(3)));
      rows.push({ t, text, sub: '' });
    }
  }
  rows.sort((a, b) => a.t - b.t);
  // Merge identical timestamps into primary + bilingual translation subtitle
  const merged = [];
  for (const r of rows) {
    const prev = merged[merged.length - 1];
    if (prev && Math.abs(prev.t - r.t) < 0.08 && !prev.sub && prev.text !== r.text) {
      prev.sub = r.text;
    } else {
      merged.push(r);
    }
  }
  return merged;
}
