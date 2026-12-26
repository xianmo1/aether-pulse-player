// Zero-Cloud Local Smart Mood & Time-of-Day Instant Mix Curator (v2.4.3)
// Synthesizes 4 instant mixes strictly from the user's on-device favorites, history, custom playlists & local library.

export const SMART_MIX_PROFILES = Object.freeze({
  on_repeat: Object.freeze({ id: 'on_repeat', label: '🔁 高频循环', desc: '按本机播放次数与近期热度排序' }),
  rediscover: Object.freeze({ id: 'rediscover', label: '💎 尘封宝藏', desc: '你收藏过却很久没重听的遗珠' }),
  late_night: Object.freeze({ id: 'late_night', label: '🌙 深夜静听', desc: '舒缓抒情、纯音与长篇氛围佳作' }),
  discovery: Object.freeze({ id: 'discovery', label: '🎲 跨库漫游', desc: '按歌手打散合并全本地曲库随机连播' }),
});

const NIGHT_HINT_RE = /(夜|晚|眠|梦|星|月|雨|风|海|慢|钢琴|纯音|guitar|piano|lofi|lo-fi|ambient|night|moon|rain|sleep|acoustic|ballad)/i;

function trackIdentity(t) {
  if (!t) return '';
  if (t.uid) return String(t.uid);
  return `${t.platform || 'local'}:${t.id || `${t.title || ''}_${t.artist || ''}`}`;
}

function collectUnifiedPool({ favorites = [], history = [], customPlaylists = [], localTracks = [] } = {}) {
  const byKey = new Map();
  const add = (raw, meta = {}) => {
    if (!raw || !(raw.title || raw.name)) return;
    const key = trackIdentity(raw);
    if (!key) return;
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, {
        track: raw,
        isFavorite: Boolean(meta.isFavorite),
        playCount: Number(raw.playCount || meta.playCount || 0),
        playedAt: Number(raw.playedAt || meta.playedAt || 0),
        likedAt: Number(raw.likedAt || meta.likedAt || 0),
      });
    } else {
      if (meta.isFavorite) existing.isFavorite = true;
      existing.playCount = Math.max(existing.playCount, Number(raw.playCount || meta.playCount || 0));
      existing.playedAt = Math.max(existing.playedAt, Number(raw.playedAt || meta.playedAt || 0));
      existing.likedAt = Math.max(existing.likedAt, Number(raw.likedAt || meta.likedAt || 0));
    }
  };

  for (const t of favorites || []) add(t, { isFavorite: true });
  for (const t of history || []) add(t, { playCount: Math.max(1, Number(t?.playCount || 1)) });
  for (const pl of customPlaylists || []) {
    for (const t of pl?.tracks || []) add(t);
  }
  for (const t of localTracks || []) add(t);

  return Array.from(byKey.values());
}

function interleaveByArtist(items, limit = 30) {
  const buckets = new Map();
  for (const item of items) {
    const artist = String(item.track?.artist || 'unknown').split(/[/,&、，]+/)[0].trim().toLowerCase() || 'unknown';
    if (!buckets.has(artist)) buckets.set(artist, []);
    buckets.get(artist).push(item.track);
  }
  const queues = Array.from(buckets.values());
  const out = [];
  while (out.length < limit && queues.some((q) => q.length > 0)) {
    for (const q of queues) {
      if (q.length > 0 && out.length < limit) out.push(q.shift());
    }
  }
  return out;
}

export function suggestMixForHour(hour = new Date().getHours()) {
  const h = ((Number(hour) || 0) % 24 + 24) % 24;
  if (h >= 22 || h < 6) return 'late_night';
  if (h >= 6 && h < 11) return 'on_repeat';
  if (h >= 11 && h < 17) return 'discovery';
  return 'rediscover';
}

export function curateSmartMix(
  mixId = 'on_repeat',
  { favorites = [], history = [], customPlaylists = [], localTracks = [], nowMs = Date.now(), limit = 25 } = {}
) {
  const profile = SMART_MIX_PROFILES[mixId] || SMART_MIX_PROFILES.on_repeat;
  const pool = collectUnifiedPool({ favorites, history, customPlaylists, localTracks });
  const maxItems = Math.max(1, Math.min(100, Number(limit) || 25));

  if (!pool.length) {
    return { id: profile.id, label: profile.label, desc: profile.desc, tracks: [] };
  }

  let ranked = [...pool];
  if (profile.id === 'on_repeat') {
    ranked.sort((a, b) => {
      const scoreA = a.playCount * 10 + (a.isFavorite ? 4 : 0) + (a.playedAt > 0 ? Math.max(0, 5 - (nowMs - a.playedAt) / 86400000) : 0);
      const scoreB = b.playCount * 10 + (b.isFavorite ? 4 : 0) + (b.playedAt > 0 ? Math.max(0, 5 - (nowMs - b.playedAt) / 86400000) : 0);
      return scoreB - scoreA;
    });
    return { id: profile.id, label: profile.label, desc: profile.desc, tracks: ranked.slice(0, maxItems).map((x) => x.track) };
  }

  if (profile.id === 'rediscover') {
    ranked.sort((a, b) => {
      const staleA = a.playedAt > 0 ? (nowMs - a.playedAt) / 86400000 : 30;
      const staleB = b.playedAt > 0 ? (nowMs - b.playedAt) / 86400000 : 30;
      const scoreA = (a.isFavorite ? 20 : 6) + Math.min(60, staleA) - Math.min(15, a.playCount);
      const scoreB = (b.isFavorite ? 20 : 6) + Math.min(60, staleB) - Math.min(15, b.playCount);
      return scoreB - scoreA;
    });
    return { id: profile.id, label: profile.label, desc: profile.desc, tracks: ranked.slice(0, maxItems).map((x) => x.track) };
  }

  if (profile.id === 'late_night') {
    ranked.sort((a, b) => {
      const hintA = NIGHT_HINT_RE.test(`${a.track.title || ''} ${a.track.album || ''}`) ? 25 : 0;
      const hintB = NIGHT_HINT_RE.test(`${b.track.title || ''} ${b.track.album || ''}`) ? 25 : 0;
      const durA = Number(a.track.duration || 0) >= 210 ? 6 : 0;
      const durB = Number(b.track.duration || 0) >= 210 ? 6 : 0;
      return (hintB + durB + (b.isFavorite ? 8 : 0)) - (hintA + durA + (a.isFavorite ? 8 : 0));
    });
    return { id: profile.id, label: profile.label, desc: profile.desc, tracks: interleaveByArtist(ranked, maxItems) };
  }

  // discovery: artist-interleaved deduplicated mix across entire local vault
  return { id: profile.id, label: profile.label, desc: profile.desc, tracks: interleaveByArtist(ranked, maxItems) };
}
