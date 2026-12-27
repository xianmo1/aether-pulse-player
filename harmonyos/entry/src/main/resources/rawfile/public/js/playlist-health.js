// Aether Pulse (v2.8.3) — Zero-Cloud Playlist & Playback Queue Health Auditor
// Detects exact & cross-platform fuzzy duplicates, missing covers/durations, platform diversity,
// and computes a 0-100 health score with an actionable one-line summary.
import { computeTrackSimilarity, normalizeTrackString } from './track-matcher.js';

export function auditTrackCollection(tracks = []) {
  const list = Array.isArray(tracks) ? tracks.filter(Boolean) : [];
  const total = list.length;
  if (!total) {
    return {
      total: 0,
      uniqueArtists: 0,
      exactDuplicates: 0,
      fuzzyDuplicates: 0,
      missingCover: 0,
      missingDuration: 0,
      totalDurationSec: 0,
      avgDurationSec: 0,
      platforms: {},
      healthScore: 100,
      summary: '当前列表为空，添加曲目后可一键体检',
    };
  }

  const seenUids = new Set();
  const seenExactKey = new Set();
  const byTitleStem = new Map();
  const byCompoundBucket = new Map();
  const artistSet = new Set();
  const platforms = {};
  let exactDuplicates = 0;
  let fuzzyDuplicates = 0;
  let missingCover = 0;
  let missingDuration = 0;
  let totalDurationSec = 0;

  for (const t of list) {
    const uid = t.uid
      ? String(t.uid).trim()
      : t.platform && t.id
        ? `${String(t.platform).trim()}:${String(t.id).trim()}`
        : '';
    if (uid && seenUids.has(uid)) {
      exactDuplicates += 1;
    } else {
      if (uid) seenUids.add(uid);
      const normT = normalizeTrackString(t.title);
      const normA = normalizeTrackString(t.artist);
      const exactKey = normT && normA ? `${normT}|${normA}` : '';
      let fuzzyDup = false;
      if (exactKey && seenExactKey.has(exactKey)) {
        fuzzyDup = true;
      } else {
        const stemKey = normT.slice(0, 4);
        const compKey = normT && normA ? `${normT.slice(0, 2)}|${normA.slice(0, 4)}` : '';
        const cands = new Set();
        if (stemKey && byTitleStem.has(stemKey)) {
          for (const prev of byTitleStem.get(stemKey)) cands.add(prev);
        }
        if (compKey && byCompoundBucket.has(compKey)) {
          for (const prev of byCompoundBucket.get(compKey)) cands.add(prev);
        }
        for (const prev of cands) {
          if (computeTrackSimilarity(prev, t) >= 0.88) {
            fuzzyDup = true;
            break;
          }
        }
        if (!fuzzyDup) {
          if (exactKey) seenExactKey.add(exactKey);
          if (stemKey) {
            if (!byTitleStem.has(stemKey)) byTitleStem.set(stemKey, []);
            byTitleStem.get(stemKey).push(t);
          }
          if (compKey) {
            if (!byCompoundBucket.has(compKey)) byCompoundBucket.set(compKey, []);
            byCompoundBucket.get(compKey).push(t);
          }
        }
      }
      if (fuzzyDup) fuzzyDuplicates += 1;
    }

    const ar = String(t.artist || '').trim().toLowerCase();
    if (ar) artistSet.add(ar);
    const pf = String(t.platform || 'other').toLowerCase();
    platforms[pf] = (platforms[pf] || 0) + 1;
    if (!t.cover) missingCover += 1;
    const dur = Number(t.duration) || 0;
    if (dur <= 0) missingDuration += 1;
    else totalDurationSec += dur;
  }

  const totalDupes = exactDuplicates + fuzzyDuplicates;
  const dupePenalty = Math.min(45, (totalDupes / total) * 110);
  const metaPenalty = Math.min(20, ((missingCover + missingDuration) / (total * 2)) * 30);
  const diversityBonus = Object.keys(platforms).length >= 2 ? 4 : 0;
  const healthScore = Math.max(15, Math.min(100, Math.round(100 - dupePenalty - metaPenalty + diversityBonus)));
  const avgDurationSec = Math.round(totalDurationSec / Math.max(1, total - missingDuration));

  const pfCount = Object.keys(platforms).length;
  const advice =
    totalDupes > 0
      ? `发现 ${totalDupes} 首重复曲目，建议点「去重」`
      : missingCover > 0
        ? `${missingCover} 首缺少封面`
        : '结构整洁无重复';

  return {
    total,
    uniqueArtists: artistSet.size,
    exactDuplicates,
    fuzzyDuplicates,
    missingCover,
    missingDuration,
    totalDurationSec: Math.round(totalDurationSec),
    avgDurationSec,
    platforms,
    healthScore,
    summary: `队列健康度 ${healthScore}/100 · ${total} 首 (${artistSet.size} 位歌手 · ${pfCount} 类音源) · ${advice}`,
  };
}
