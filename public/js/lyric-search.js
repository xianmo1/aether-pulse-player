// Aether Pulse (v2.2.2) — Smart In-Song Chorus Jump & Bilingual Lyric Keyword Search
// Detects the song's main repeated chorus anchor timestamp for 1-click jump (ideal for 9:16 video recording & A-B looping).

const META_CREDIT_RE = /(?:作词|作曲|编曲|混音|制作人|录音|出品|发行|Lyricist|Composer|Arranger|Producer)/i;

/**
 * Search bilingual lyric lines (case-insensitive substring match against primary text & translation).
 */
export function searchLyricLines(lines = [], query = '') {
  const q = String(query || '').trim().toLowerCase();
  if (!q || !Array.isArray(lines)) return [];
  const hits = [];
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (!l) continue;
    const text = String(l.text || '');
    const trans = String(l.translation || l.trans || '');
    if (text.toLowerCase().includes(q) || trans.toLowerCase().includes(q)) {
      hits.push({
        index: i,
        time: Math.max(0, Number(l.time) || 0),
        text: text.trim(),
        translation: trans.trim(),
      });
    }
  }
  return hits;
}

/**
 * Locate the first appearance of the song's most-repeated non-credit lyric line (chorus hook),
 * falling back cleanly to the emotional 35% golden-section mark when lyrics have no repeated hook.
 */
export function findChorusAnchor(lines = [], durationSec = 0) {
  const valid = (Array.isArray(lines) ? lines : [])
    .map((l, idx) => ({
      index: idx,
      time: Math.max(0, Number(l?.time) || 0),
      text: String(l?.text || '').trim(),
    }))
    .filter((l) => l.text.length >= 4 && !META_CREDIT_RE.test(l.text));

  if (!valid.length) {
    const fallback = Math.max(0, Number((Math.max(0, Number(durationSec) || 0) * 0.35).toFixed(2)));
    return { time: fallback, text: '', repeated: false, index: -1 };
  }

  const groups = new Map();
  for (const item of valid) {
    const key = item.text.toLowerCase().replace(/[\s,，.。!！?？]/g, '');
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  let bestGroup = null;
  let bestScore = -1;
  for (const arr of groups.values()) {
    if (arr.length < 2) continue;
    // Prefer repeated lines that appear past intro (>12s) and have rich lyrical length
    const first = arr[0];
    const score = arr.length * 10 + Math.min(12, Array.from(first.text).length * 0.6) + (first.time >= 12 ? 6 : 0);
    if (score > bestScore) {
      bestScore = score;
      bestGroup = arr;
    }
  }

  if (bestGroup) {
    const first = bestGroup[0];
    return {
      time: first.time,
      text: first.text,
      repeated: true,
      occurrences: bestGroup.length,
      index: first.index,
    };
  }

  // Fallback to lyric line nearest the 35% emotional midpoint
  const targetIdx = Math.min(valid.length - 1, Math.floor(valid.length * 0.35));
  const pick = valid[targetIdx];
  return {
    time: pick.time,
    text: pick.text,
    repeated: false,
    occurrences: 1,
    index: pick.index,
  };
}
