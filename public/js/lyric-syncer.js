// Aether Pulse (v2.5.4) — Interactive Plain-Text Lyric Editor & Timestamp Tap-Sync Studio
// Zero external dependencies; turns untimed lyrics into precision-synced .lrc timelines for 3D floating lyrics.

const LRC_TAG_PREFIX_RE = /^\s*(?:\[\d{1,3}:\d{2}(?:[.:]\d{1,3})?\]\s*)+/;
const LRC_META_LINE_RE = /^\s*\[(?:ti|ar|al|by|offset|length|re|ve):[^\]]*\]\s*$/i;

export function formatLrcTimestamp(seconds = 0) {
  const safe = Math.max(0, Number.isFinite(Number(seconds)) ? Number(seconds) : 0);
  const totalCs = Math.round(safe * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `[${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(cs).padStart(2, '0')}]`;
}

export function parsePlainLyricLines(rawText = '', maxLines = 400) {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  const out = [];
  for (const rawLine of normalized.split('\n')) {
    if (out.length >= maxLines) break;
    const trimmed = rawLine.trim();
    if (!trimmed || LRC_META_LINE_RE.test(trimmed)) continue;
    const cleaned = trimmed.replace(LRC_TAG_PREFIX_RE, '').trim();
    if (cleaned) out.push(cleaned);
  }
  return out;
}

export class LyricTapSyncSession {
  constructor(rawOrLines = [], { title = '', artist = '' } = {}) {
    const texts = Array.isArray(rawOrLines)
      ? rawOrLines.map((x) => String(x || '').trim()).filter(Boolean)
      : parsePlainLyricLines(rawOrLines);
    this.title = String(title || '').trim();
    this.artist = String(artist || '').trim();
    this.lines = texts.map((text) => ({ text, time: null }));
    this.cursor = 0;
  }

  stampNext(currentSec = 0) {
    if (this.cursor >= this.lines.length) {
      return { index: -1, time: null, text: '', done: true };
    }
    let t = Math.max(0, Number.isFinite(Number(currentSec)) ? Number(currentSec) : 0);
    if (this.cursor > 0) {
      const prevTime = this.lines[this.cursor - 1]?.time;
      if (typeof prevTime === 'number' && t < prevTime) {
        t = prevTime + 0.05;
      }
    }
    t = Math.round(t * 100) / 100;
    const idx = this.cursor;
    this.lines[idx].time = t;
    this.cursor += 1;
    return {
      index: idx,
      time: t,
      text: this.lines[idx].text,
      done: this.cursor >= this.lines.length,
    };
  }

  undoLast() {
    if (this.cursor <= 0) return null;
    this.cursor -= 1;
    const item = this.lines[this.cursor];
    item.time = null;
    return { index: this.cursor, text: item.text };
  }

  shiftAll(deltaSec = 0) {
    const delta = Number.isFinite(Number(deltaSec)) ? Number(deltaSec) : 0;
    if (!delta) return this.lines;
    for (const line of this.lines) {
      if (typeof line.time === 'number') {
        line.time = Math.max(0, Math.round((line.time + delta) * 100) / 100);
      }
    }
    return this.lines;
  }

  setLineTime(index, seconds) {
    const idx = Math.floor(Number(index));
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.lines.length) return false;
    const rawSec = Number(seconds);
    if (!Number.isFinite(rawSec)) return false;
    const t = Math.max(0, Math.round(rawSec * 100) / 100);
    this.lines[idx].time = t;
    if (idx >= this.cursor) {
      this.cursor = idx + 1;
    }
    return true;
  }

  getProgress() {
    const total = this.lines.length;
    const stamped = this.lines.filter((l) => typeof l.time === 'number').length;
    return {
      stamped,
      total,
      cursor: this.cursor,
      percent: total > 0 ? Math.round((stamped / total) * 100) : 0,
      done: total > 0 && this.cursor >= total,
    };
  }

  toLrcString({ title = this.title, artist = this.artist } = {}) {
    const header = [];
    if (title) header.push(`[ti:${String(title).replace(/[\r\n\]]+/g, ' ').trim()}]`);
    if (artist) header.push(`[ar:${String(artist).replace(/[\r\n\]]+/g, ' ').trim()}]`);
    header.push('[by:Aether Pulse Tap-Sync Studio]');
    const body = this.lines
      .map((l, idx) => ({ l, idx }))
      .filter(({ l }) => typeof l.time === 'number')
      .sort((a, b) => a.l.time - b.l.time || a.idx - b.idx)
      .map(({ l }) => `${formatLrcTimestamp(l.time)}${l.text}`);
    return [...header, ...body].join('\n');
  }
}
