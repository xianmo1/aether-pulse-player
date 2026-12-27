// Aether Pulse (v2.2.6) — Cross-Platform Fuzzy Track Matcher & Alternate-Source Aggregator
// Normalizes NetEase / QQ / Kugou / Open-Audio titles & artists to merge duplicates and attach instant fallback mirrors.

const EDITION_TAG_RE = /[\(\[（【][^)\]）】]*(?:live|remaster|remix|feat\.?|ft\.?|ver\.?|version|伴奏|纯音乐|完整版|现场版|dj)[^)\]）】]*[\)\]）】]/gi;
const PUNCT_SPACE_RE = /[\s\-_·•,.，。!！?？'’"“”:：/\\&]+/g;

export function normalizeTrackString(str = '') {
  const base = String(str || '').normalize('NFKC');
  const stripped = base.replace(EDITION_TAG_RE, '').toLowerCase().replace(PUNCT_SPACE_RE, '').trim();
  if (stripped) return stripped;
  // Preserve stem when entire title consisted of an edition tag like "(Live)" or "[Remix]"
  return base.toLowerCase().replace(PUNCT_SPACE_RE, '').trim();
}

function bigramDice(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return a === b ? 1 : 0;
  const setA = new Map();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    setA.set(bg, (setA.get(bg) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const cnt = setA.get(bg) || 0;
    if (cnt > 0) {
      inter += 1;
      setA.set(bg, cnt - 1);
    }
  }
  return (2 * inter) / ((a.length - 1) + (b.length - 1));
}

/**
 * Compute [0..1] similarity between two multi-platform track objects based on normalized title, artist & duration.
 */
export function computeTrackSimilarity(a = {}, b = {}) {
  const tA = normalizeTrackString(a.title || a.name);
  const tB = normalizeTrackString(b.title || b.name);
  const arA = normalizeTrackString(a.artist);
  const arB = normalizeTrackString(b.artist);
  if (!tA || !tB) return 0;

  const titleSim = bigramDice(tA, tB);
  const artistSim = arA && arB ? bigramDice(arA, arB) : 0.5;
  let durFactor = 1.0;
  const dA = Number(a.duration) || 0;
  const dB = Number(b.duration) || 0;
  if (dA > 10 && dB > 10) {
    const diff = Math.abs(dA - dB);
    durFactor = diff <= 4 ? 1.0 : diff <= 12 ? 0.92 : 0.72;
  }
  return Number(Math.min(1, (titleSim * 0.68 + artistSim * 0.32) * durFactor).toFixed(4));
}

/**
 * Collapse duplicate tracks across NetEase / QQ / Kugou / Open-Audio while attaching alternate sources for instant failover.
 */
function sourceIdentity(t) {
  if (!t) return '';
  if (t.uid) return String(t.uid);
  if (t.platform && t.id) return `${t.platform}:${t.id}`;
  return '';
}

export function mergeCrossPlatformTracks(tracks = [], { threshold = 0.86 } = {}) {
  const merged = [];
  for (const raw of Array.isArray(tracks) ? tracks : []) {
    if (!raw || !(raw.title || raw.name)) continue;
    const match = merged.find((existing) => computeTrackSimilarity(existing, raw) >= threshold);
    if (!match) {
      merged.push({ ...raw, alternateSources: [] });
    } else {
      const key = sourceIdentity(raw);
      const sameSource = key && existingHasSource(match, key);
      if (!sameSource) {
        const alt = {
          uid: raw.uid || key,
          platform: raw.platform || '',
          id: raw.id || '',
          duration: raw.duration || 0,
        };
        if (raw.songId) alt.songId = raw.songId;
        if (raw.mediaMid) alt.mediaMid = raw.mediaMid;
        if (raw.hash) alt.hash = raw.hash;
        if (raw.albumId) alt.albumId = raw.albumId;
        match.alternateSources.push(alt);
      }
    }
  }
  return merged;
}

function existingHasSource(track, key) {
  if (sourceIdentity(track) === key) return true;
  return (track.alternateSources || []).some((s) => sourceIdentity(s) === key);
}
