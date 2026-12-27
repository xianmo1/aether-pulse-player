// Aether Pulse (v2.0.9) — Calibrated Bilingual .LRC / .SRT Subtitle Exporter & Poetic Quote Auto-Highlighter
// Bakes user-calibrated ±0.25s lyric offset into standard .lrc & video-editor .srt files (CapCut / Jianying / Premiere).

const CREDIT_LINE_RE = /(?:作词|作曲|编曲|混音|母带|制作人|监制|录音|和声|吉他|贝斯|鼓|弦乐|出品|发行|版权|词\s*[:：]|曲\s*[:：]|Lyricist|Composer|Arranger|Producer|Mixed\s+by)/i;

export function formatLrcTimestamp(sec = 0) {
  const safe = Math.max(0, Number(sec) || 0);
  const totalCs = Math.round(safe * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
}

export function formatSrtTimestamp(sec = 0) {
  const safe = Math.max(0, Number(sec) || 0);
  const totalMs = Math.round(safe * 1000);
  const hrs = Math.floor(totalMs / 3600000);
  const mins = Math.floor((totalMs % 3600000) / 60000);
  const secs = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

function sanitizeLrcMeta(val = '') {
  return String(val || '').replace(/[\r\n\]]+/g, ' ').trim();
}

function sanitizeLrcLine(val = '') {
  return String(val || '').replace(/[\r\n]+/g, ' ').trim();
}

function sanitizeSrtLine(val = '') {
  return String(val || '')
    .replace(/\r\n?/g, '\n')
    .replace(/\n{2,}/g, '\n')
    .replace(/-->/g, '->')
    .trim();
}

function normalizeExportLines(lines = [], offsetSec = 0) {
  const shift = Number(offsetSec) || 0;
  return (Array.isArray(lines) ? lines : [])
    .filter((l) => l && typeof l.text === 'string' && l.text.trim())
    .map((l) => {
      const rawTrans = typeof l.translation === 'string' && l.translation.trim()
        ? l.translation
        : typeof l.trans === 'string'
          ? l.trans
          : '';
      return {
        time: Math.max(0, (Number(l.time) || 0) + shift),
        text: l.text.trim(),
        translation: rawTrans.trim(),
      };
    })
    .sort((a, b) => a.time - b.time);
}

export function exportLyricsToLrc(lines = [], {
  title = '',
  artist = '',
  album = '',
  offsetSec = 0,
  includeTranslation = true,
} = {}) {
  const rows = [];
  const safeTitle = sanitizeLrcMeta(title);
  const safeArtist = sanitizeLrcMeta(artist);
  const safeAlbum = sanitizeLrcMeta(album);
  if (safeTitle) rows.push(`[ti:${safeTitle}]`);
  if (safeArtist) rows.push(`[ar:${safeArtist}]`);
  if (safeAlbum) rows.push(`[al:${safeAlbum}]`);
  rows.push('[by:Aether Pulse]');

  const norm = normalizeExportLines(lines, offsetSec);
  for (const item of norm) {
    const tag = formatLrcTimestamp(item.time);
    const mainTxt = sanitizeLrcLine(item.text);
    if (mainTxt) rows.push(`${tag}${mainTxt}`);
    if (includeTranslation && item.translation) {
      const transTxt = sanitizeLrcLine(item.translation);
      if (transTxt) rows.push(`${tag}${transTxt}`);
    }
  }
  return rows.join('\n') + '\n';
}

export function exportLyricsToSrt(lines = [], {
  offsetSec = 0,
  defaultLineDurationSec = 4.0,
  includeTranslation = true,
} = {}) {
  const norm = normalizeExportLines(lines, offsetSec);
  const blocks = [];
  for (let i = 0; i < norm.length; i++) {
    const cur = norm[i];
    const next = norm[i + 1];
    const start = cur.time;
    const rawEnd = next ? Math.min(start + defaultLineDurationSec * 1.5, next.time - 0.04) : start + defaultLineDurationSec;
    const end = next
      ? Math.max(start + 0.12, Math.min(Math.max(start + 0.6, rawEnd), Math.max(start + 0.12, next.time - 0.02)))
      : Math.max(start + 0.6, rawEnd);
    const mainTxt = sanitizeSrtLine(cur.text);
    const transTxt = includeTranslation && cur.translation ? sanitizeSrtLine(cur.translation) : '';
    const body = transTxt ? `${mainTxt}\n${transTxt}` : mainTxt;
    blocks.push(`${i + 1}\n${formatSrtTimestamp(start)} --> ${formatSrtTimestamp(end)}\n${body}`);
  }
  return blocks.join('\n\n') + (blocks.length ? '\n' : '');
}

/**
 * Automatically pick the most poetic/memorable lyric lines (avoiding credit/metadata lines) for Share Cards.
 */
export function selectBestPoeticLyricQuote(lines = [], maxLines = 2) {
  const clean = (Array.isArray(lines) ? lines : [])
    .map((l, idx) => ({ idx, text: String(l?.text || '').trim() }))
    .filter((l) => l.text.length >= 4 && !CREDIT_LINE_RE.test(l.text));
  if (!clean.length) return [];

  const freq = new Map();
  for (const c of clean) {
    const k = c.text.toLowerCase();
    freq.set(k, (freq.get(k) || 0) + 1);
  }

  let bestIdx = 0;
  let bestScore = -Infinity;
  for (let i = 0; i < clean.length; i++) {
    const t = clean[i].text;
    const len = Array.from(t).length;
    const idealLenScore = Math.max(0, 12 - Math.abs(len - 14));
    const chorusBonus = Math.min(2, (freq.get(t.toLowerCase()) || 1) - 1) * 5;
    const posRatio = clean.length > 1 ? i / (clean.length - 1) : 0.5;
    // Slight preference for emotional middle/chorus section (25%..80%)
    const sectionBonus = posRatio >= 0.25 && posRatio <= 0.8 ? 4 : 0;
    const score = idealLenScore + chorusBonus + sectionBonus;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }
  return clean.slice(bestIdx, bestIdx + Math.max(1, maxLines)).map((x) => x.text);
}
