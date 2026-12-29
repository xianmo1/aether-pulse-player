// Aether Pulse Local-First Daily Recommendations & Private FM (Zero Account / Zero Cloud Tracking)
// Computes listening taste strictly on-device from local history, favorites, custom playlists & local library.

const FALLBACK_SEEDS = [
  '周杰伦',
  '陈奕迅',
  '林俊杰',
  '毛不易',
  '告五人',
  '赵雷',
  '邓紫棋',
  '久石让',
  'RADWIMPS',
  'Aimer',
];

function dailySeedIndex(dateKey = '') {
  const str = dateKey || new Date().toISOString().slice(0, 10);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

const PLACEHOLDER_ARTISTS_LOWER = new Set([
  '未知歌手',
  '未知艺术家',
  '本地歌手',
  'unknown',
  'unknown artist',
  'various artists',
  'aether pulse studio',
  'neon horizon',
  'solaris drift',
]);

function cleanArtistTokens(artist = '') {
  return String(artist || '')
    .split(/\s*(?:[/,&、，]|feat\.?|ft\.?)\s*/i)
    .map((s) => s.trim())
    .filter((s) => s.length >= 1 && !PLACEHOLDER_ARTISTS_LOWER.has(s.toLowerCase()));
}

function gcd(a, b) {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

function pickCoprimeStride(len) {
  if (len <= 1) return 1;
  for (const step of [7, 5, 3, 2, 1]) {
    if (gcd(step, len) === 1) return step;
  }
  return 1;
}

export function extractLocalTasteProfile({
  history = [],
  favorites = [],
  customPlaylists = [],
  localTracks = [],
  dateKey = '',
} = {}) {
  const artistScores = new Map();
  const artistDisplay = new Map();
  const knownUids = new Set();

  const bump = (track, weight) => {
    if (!track || track.platform === 'demo') return;
    if (track.uid) knownUids.add(track.uid);
    if (track.platform && track.id) knownUids.add(`${track.platform}:${track.id}`);
    for (const name of cleanArtistTokens(track.artist)) {
      const key = name.toLowerCase();
      if (!artistDisplay.has(key)) artistDisplay.set(key, name);
      artistScores.set(key, (artistScores.get(key) || 0) + weight);
    }
  };

  for (const t of Array.isArray(favorites) ? favorites : []) bump(t, 3.0);
  for (const t of Array.isArray(history) ? history : []) {
    const plays = Math.min(5, Math.max(1, Number(t.playCount || 1)));
    bump(t, 1.5 + plays * 0.6);
  }
  for (const pl of Array.isArray(customPlaylists) ? customPlaylists : []) {
    for (const t of Array.isArray(pl?.tracks) ? pl.tracks : []) bump(t, 1.2);
  }
  for (const t of Array.isArray(localTracks) ? localTracks.slice(0, 120) : []) bump(t, 0.5);

  const ranked = [...artistScores.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([key, score]) => ({ artist: artistDisplay.get(key) || key, score: Math.round(score * 100) / 100 }));

  const hasPersonalHistory = ranked.length > 0;
  const seedBase = dailySeedIndex(dateKey);
  let seedQueries = ranked.slice(0, 4).map((r) => r.artist);
  if (seedQueries.length < 3) {
    for (let i = 0; i < FALLBACK_SEEDS.length && seedQueries.length < 3; i++) {
      const pick = FALLBACK_SEEDS[(seedBase + i) % FALLBACK_SEEDS.length];
      if (!seedQueries.includes(pick)) seedQueries.push(pick);
    }
  }

  return {
    hasPersonalHistory,
    topArtists: ranked.slice(0, 8),
    seedQueries,
    knownUids,
    dateKey: dateKey || new Date().toISOString().slice(0, 10),
  };
}

export async function buildDailyRecommendations({
  history = [],
  favorites = [],
  customPlaylists = [],
  localTracks = [],
  searchOnlineFn,
  dateKey = '',
  limit = 20,
} = {}) {
  const profile = extractLocalTasteProfile({ history, favorites, customPlaylists, localTracks, dateKey });
  const results = [];
  const seenKey = new Set();

  const pushUnique = (track, reason) => {
    if (!track?.title) return;
    const key = `${String(track.title).toLowerCase()}__${String(track.artist || '').toLowerCase()}`;
    if (seenKey.has(key)) return;
    seenKey.add(key);
    results.push({ ...track, recommendReason: reason });
  };

  // 1. Query open/online catalog for top local taste seeds
  if (typeof searchOnlineFn === 'function') {
    const batches = await Promise.all(
      profile.seedQueries.slice(0, 4).map(async (q) => {
        try {
          const items = await searchOnlineFn(q, 8);
          return { q, items: Array.isArray(items) ? items : [] };
        } catch {
          return { q, items: [] };
        }
      })
    );
    // Round-robin interleave across seed artists (A1, B1, C1, D1, A2, B2...) so Daily Recommend / Private FM
    // never clumps 5 consecutive songs by the same artist back-to-back!
    const prepared = batches.map(({ q, items }) => {
      const fresh = items.filter((t) => !profile.knownUids.has(`${t.platform}:${t.id}`));
      return {
        q,
        picked: (fresh.length >= 2 ? fresh : items).slice(0, 6),
        reason: profile.hasPersonalHistory ? `本地偏好 · ${q}` : `今日精选 · ${q}`,
      };
    });
    const maxPerSeed = Math.max(0, ...prepared.map((b) => b.picked.length));
    for (let slot = 0; slot < maxPerSeed; slot++) {
      for (const batch of prepared) {
        const track = batch.picked[slot];
        if (track) pushUnique(track, batch.reason);
      }
    }
  }

  // 2. Interleave rediscovered local library tracks using a stride coprime to localTracks.length
  // so track counts divisible by 7 (7, 14, 21...) still yield 4 distinct tracks instead of repeating index 0!
  const seed = dailySeedIndex(profile.dateKey);
  if (Array.isArray(localTracks) && localTracks.length > 0) {
    const stride = pickCoprimeStride(localTracks.length);
    for (let i = 0; i < Math.min(4, localTracks.length); i++) {
      const t = localTracks[(seed + i * stride) % localTracks.length];
      pushUnique(t, '本地曲库漫游');
    }
  }

  // 3. Fallback to user favorites/history if completely offline
  if (results.length < 5) {
    for (const t of [...(favorites || []), ...(history || [])].slice(0, 12)) {
      pushUnique(t, '本机常听回忆');
    }
  }

  return {
    ok: true,
    dateKey: profile.dateKey,
    basedOnLocalHistory: profile.hasPersonalHistory,
    topArtists: profile.topArtists.slice(0, 5).map((a) => a.artist),
    tracks: results.slice(0, limit),
  };
}
