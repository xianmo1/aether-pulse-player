// Aether Pulse (v2.6.4) — Zero-Cloud DJ Energy-Arc & Late-Night Wind-Down Queue Flow Sorter
// Sequences upcoming queue tracks into a smooth musical intensity curve while keeping the
// currently playing track pinned safely at index 0.

const HIGH_ENERGY_RE = /\b(remix|dj|club|dance|edm|trance|techno|rock|metal|hyper|pulse|supernova|party|drop|fire|fast|nightcore)\b|电音|燃|蹦迪|舞曲|摇滚|狂欢|超新星/i;
const CALM_ENERGY_RE = /\b(acoustic|piano|lullaby|ambient|sleep|chill|ballad|slow|rain|moon|night|drift|dream|unplugged|soft)\b|钢琴|纯音乐|轻音乐|摇篮|深夜|晚安|民谣|治愈|慢|雨|梦/i;

function fnvJitter(str) {
  let h = 2166136261;
  const s = String(str || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

/**
 * Estimates a track's normalized acoustic energy score in [0.05, 0.98] without network calls.
 */
export function estimateTrackEnergy(track = {}) {
  const bpm = Number(track?.bpm || 0);
  if (bpm >= 50 && bpm <= 210) {
    const norm = Math.max(0.05, Math.min(0.98, (bpm - 60) / 115));
    return Number(norm.toFixed(3));
  }
  let score = 0.5;
  const text = `${track?.title || ''} ${track?.artist || ''} ${track?.album || ''}`;
  if (HIGH_ENERGY_RE.test(text)) score += 0.28;
  if (CALM_ENERGY_RE.test(text)) score -= 0.26;
  const dur = Number(track?.duration || 0);
  if (dur > 0 && dur < 190) score += 0.06;
  else if (dur > 330) score -= 0.08;
  score += (fnvJitter(track?.uid || text) - 0.5) * 0.14;
  return Number(Math.max(0.05, Math.min(0.98, score)).toFixed(3));
}

/**
 * Reorders queue tracks into a smooth DJ Setlist Flow while pinning the active track at index 0:
 * - 'arc': Warm-Up -> Build -> Climax Peak (~65% through set) -> Serene Cool-Down
 * - 'wind_down': Smooth descending Late-Night Relaxation curve (high -> low energy)
 */
export function sortQueueByDjFlow(queue = [], currentIndex = 0, mode = 'arc') {
  const normMode = mode === 'wind_down' ? 'wind_down' : 'arc';
  const list = Array.isArray(queue) ? [...queue] : [];
  const safeCur = list.length ? Math.max(0, Math.min(Number(currentIndex) || 0, list.length - 1)) : 0;
  if (list.length <= 2) {
    return { queue: list, currentIndex: safeCur, mode: normMode };
  }
  const activeTrack = list[safeCur];
  const rest = list
    .filter((_, idx) => idx !== safeCur)
    .map((track) => ({ track, energy: estimateTrackEnergy(track) }));

  // Sort ascending by energy
  rest.sort((a, b) => a.energy - b.energy);

  let orderedRest;
  if (mode === 'wind_down') {
    orderedRest = rest.reverse().map((x) => x.track);
  } else {
    // Live DJ Energy Arc: ~65% ascending warm-up to climax, ~35% descending cool-down
    const rising = [];
    const cooling = [];
    for (let i = 0; i < rest.length; i++) {
      if (i % 3 === 1 && i < rest.length - 1) cooling.push(rest[i].track);
      else rising.push(rest[i].track);
    }
    cooling.reverse();
    orderedRest = [...rising, ...cooling];
  }

  return {
    queue: [activeTrack, ...orderedRest],
    currentIndex: 0,
    mode: mode === 'wind_down' ? 'wind_down' : 'arc',
  };
}
