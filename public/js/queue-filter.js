// Aether Pulse (v2.6.1) — Smart Queue Instant Filter & Multi-Syntax Query Engine
// Supports free-text (title/artist/album), platform tags (pf:qq, pf:ncm, pf:local, pf:free),
// duration bounds (<4m, >3m, <200s), and exclusion tokens (-live, -dj).

const PLATFORM_ALIASES = Object.freeze({
  ncm: 'netease',
  netease: 'netease',
  wy: 'netease',
  qq: 'qq',
  kg: 'kugou',
  kugou: 'kugou',
  kuwo: 'kuwo',
  kw: 'kuwo',
  audius: 'audius',
  free: 'free',
  open: 'free',
  local: 'local',
  local_lib: 'local',
  demo: 'demo',
});

function parseDurationToken(raw) {
  const m = String(raw || '').match(/^([<>])(\d+(?:\.\d+)?)(m|min|s|sec)?$/i);
  if (!m) return null;
  const op = m[1];
  const val = Number(m[2]);
  if (!Number.isFinite(val) || val < 0) return null;
  const unit = (m[3] || 's').toLowerCase();
  const sec = unit.startsWith('m') ? val * 60 : val;
  return { op, sec };
}

export function parseQueueFilterQuery(rawQuery = '') {
  const trimmed = String(rawQuery || '').trim();
  if (!trimmed) {
    return { active: false, platforms: [], includes: [], excludes: [], minSec: null, maxSec: null };
  }
  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const platforms = [];
  const includes = [];
  const excludes = [];
  let minSec = null;
  let maxSec = null;

  for (const tok of tokens) {
    const low = tok.toLowerCase();
    if (low.startsWith('pf:') || low.startsWith('platform:') || low.startsWith('source:')) {
      const val = (low.split(':')[1] || '').trim();
      if (val) {
        const mapped = PLATFORM_ALIASES[val] || val;
        if (!platforms.includes(mapped)) platforms.push(mapped);
      }
      continue;
    }
    const dur = parseDurationToken(low);
    if (dur) {
      if (dur.op === '<') maxSec = maxSec === null ? dur.sec : Math.min(maxSec, dur.sec);
      else minSec = minSec === null ? dur.sec : Math.max(minSec, dur.sec);
      continue;
    }
    if (low.startsWith('-') && low.length > 1) {
      excludes.push(low.slice(1));
      continue;
    }
    includes.push(low);
  }

  return {
    active: platforms.length > 0 || includes.length > 0 || excludes.length > 0 || minSec !== null || maxSec !== null,
    platforms,
    includes,
    excludes,
    minSec,
    maxSec,
  };
}

function matchesPlatformFilter(trackPlatform, allowed) {
  if (!allowed.length) return true;
  const pf = String(trackPlatform || '').toLowerCase();
  for (const target of allowed) {
    if (target === 'free' && (pf === 'kuwo' || pf === 'audius' || pf === 'free')) return true;
    if (target === 'local' && (pf === 'local' || pf === 'local_lib')) return true;
    if (pf === target) return true;
  }
  return false;
}

export function filterQueueTracks(queue = [], rawQuery = '') {
  const list = Array.isArray(queue) ? queue : [];
  const parsed = parseQueueFilterQuery(rawQuery);
  const matched = parsed.active
    ? list.filter((t) => {
        if (!t) return false;
        if (!matchesPlatformFilter(t.platform, parsed.platforms)) return false;
        const dur = Number(t.duration) || 0;
        if (parsed.minSec !== null && dur < parsed.minSec) return false;
        if (parsed.maxSec !== null && (dur <= 0 || dur > parsed.maxSec)) return false;
        const hay = `${t.title || ''} ${t.artist || ''} ${t.album || ''} ${t.platform || ''}`.toLowerCase();
        for (const inc of parsed.includes) {
          if (!hay.includes(inc)) return false;
        }
        for (const exc of parsed.excludes) {
          if (hay.includes(exc)) return false;
        }
        return true;
      })
    : list;

  const totalDurationSec = matched.reduce((acc, t) => acc + Math.max(0, Number(t?.duration) || 0), 0);
  return {
    tracks: matched,
    total: list.length,
    matched: matched.length,
    active: parsed.active,
    totalDurationSec: Math.round(totalDurationSec),
  };
}
