// Aether Pulse (v1.9.4) — Intelligent Queue Operations (Play Next, Reorder, Dedupe, Artist-Spread Shuffle)

export function trackKey(t) {
  if (!t) return '';
  if (t.uid) return String(t.uid);
  return `${t.platform || 'local'}:${t.id || t.title || ''}`;
}

/**
 * Insert a track immediately after currentIndex (Play Next).
 * If it already exists elsewhere in the queue, moves it cleanly to currentIndex + 1 without duplicating.
 */
export function insertTrackPlayNext(queue = [], currentIndex = 0, track = null) {
  if (!track) return { queue: [...queue], currentIndex };
  const list = [...queue];
  const key = trackKey(track);
  let cur = Math.max(0, Math.min(list.length - 1, Number(currentIndex) || 0));

  if (list.length === 0) {
    return { queue: [track], currentIndex: 0 };
  }

  const existingIdx = list.findIndex((t) => trackKey(t) === key);
  if (existingIdx === cur) {
    return { queue: list, currentIndex: cur };
  }
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
    if (existingIdx < cur) cur -= 1;
  }
  const insertAt = Math.min(list.length, cur + 1);
  list.splice(insertAt, 0, track);
  return { queue: list, currentIndex: cur };
}

/**
 * Move an item from fromIdx to toIdx while tracking currentIndex accurately.
 */
export function moveQueueItem(queue = [], currentIndex = 0, fromIdx = 0, toIdx = 0) {
  const list = [...queue];
  const n = list.length;
  if (
    !Number.isInteger(fromIdx) ||
    !Number.isInteger(toIdx) ||
    fromIdx < 0 ||
    fromIdx >= n ||
    toIdx < 0 ||
    toIdx >= n ||
    fromIdx === toIdx
  ) {
    return { queue: list, currentIndex };
  }
  const [item] = list.splice(fromIdx, 1);
  list.splice(toIdx, 0, item);

  let cur = currentIndex;
  if (currentIndex === fromIdx) {
    cur = toIdx;
  } else if (fromIdx < currentIndex && toIdx >= currentIndex) {
    cur = currentIndex - 1;
  } else if (fromIdx > currentIndex && toIdx <= currentIndex) {
    cur = currentIndex + 1;
  }
  return { queue: list, currentIndex: cur };
}

/**
 * Remove duplicate tracks from queue while strictly keeping the active playing item intact.
 */
export function dedupeQueue(queue = [], currentIndex = 0) {
  const seen = new Set();
  const out = [];
  let cur = 0;
  const activeKey = queue[currentIndex] ? trackKey(queue[currentIndex]) : '';

  for (let i = 0; i < queue.length; i++) {
    const t = queue[i];
    if (!t) continue;
    const k = trackKey(t);
    if (seen.has(k)) continue;
    seen.add(k);
    if (k === activeKey) cur = out.length;
    out.push(t);
  }
  return {
    queue: out,
    currentIndex: out.length ? cur : 0,
    removedCount: Math.max(0, queue.length - out.length),
  };
}

/**
 * Artist-Spread Smart Shuffle:
 * Pins the currently playing track at index 0, groups remaining tracks by normalized artist,
 * and interleaves them so the same artist rarely plays back-to-back.
 */
function primaryArtistKey(artist) {
  return String(artist || 'unknown').split(/[/,&、，]+/)[0].trim().toLowerCase() || 'unknown';
}

export function smartShuffleQueue(queue = [], currentIndex = 0, rand = Math.random) {
  const safeQueue = Array.isArray(queue) ? [...queue] : [];
  if (safeQueue.length <= 2) {
    const clamped = safeQueue.length ? Math.max(0, Math.min(safeQueue.length - 1, Number(currentIndex) || 0)) : 0;
    return { queue: safeQueue, currentIndex: clamped };
  }
  const cur = Math.max(0, Math.min(safeQueue.length - 1, Number(currentIndex) || 0));
  const active = safeQueue[cur];
  const rest = safeQueue.filter((_, i) => i !== cur);

  // Group by primary artist so duets ("周杰伦 / 费玉清") spread away from solo tracks ("周杰伦")
  const buckets = new Map();
  for (const t of rest) {
    const a = primaryArtistKey(t?.artist);
    if (!buckets.has(a)) buckets.set(a, []);
    buckets.get(a).push(t);
  }

  // Shuffle within each artist bucket
  for (const arr of buckets.values()) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
  }

  // Greedy max-remaining round-robin spread avoiding previous artist
  const result = [active];
  let lastArtist = primaryArtistKey(active?.artist);

  while (result.length < queue.length) {
    const available = [...buckets.entries()]
      .filter(([, arr]) => arr.length > 0)
      .sort((a, b) => b[1].length - a[1].length);
    if (!available.length) break;
    let pick = available.find(([artist]) => artist !== lastArtist) || available[0];
    // Add controlled randomness among top equal-sized non-repeating artists
    const topLen = pick[1].length;
    const tied = available.filter(([artist, arr]) => artist !== lastArtist && arr.length === topLen);
    if (tied.length > 1) {
      pick = tied[Math.floor(rand() * tied.length)];
    }
    const nextTrack = pick[1].pop();
    result.push(nextTrack);
    lastArtist = pick[0];
  }

  return { queue: result, currentIndex: 0 };
}
