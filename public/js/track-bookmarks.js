// Aether Pulse (v2.7.3) — Zero-Cloud Timestamped Track Bookmarks & DJ Hot-Cue Points
// Lets audiophiles, musicians, and short-video creators pin named time markers inside any song
// and jump straight to them with 1 click (bounded localStorage serialization).

export const BOOKMARKS_STORAGE_KEY = 'aether_track_bookmarks_v1';

export function formatCueTimestamp(sec = 0) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export class TrackBookmarkStore {
  constructor({ maxTracks = 150, maxPerTrack = 12 } = {}) {
    this.maxTracks = Math.max(10, Number(maxTracks) || 150);
    this.maxPerTrack = Math.max(2, Number(maxPerTrack) || 12);
    this.map = new Map();
  }

  loadFromObject(obj) {
    this.map.clear();
    if (!obj || typeof obj !== 'object') return;
    for (const [uid, items] of Object.entries(obj)) {
      if (!uid || !Array.isArray(items)) continue;
      const clean = items
        .filter((x) => x && Number.isFinite(Number(x.time)))
        .map((x) => ({
          id: String(x.id || `cue_${Math.round(Number(x.time) * 100)}`),
          time: Math.max(0, Number(Number(x.time).toFixed(2))),
          label: String(x.label || '').trim().slice(0, 32) || `标记 ${formatCueTimestamp(x.time)}`,
        }))
        .sort((a, b) => a.time - b.time)
        .slice(0, this.maxPerTrack);
      if (clean.length) {
        this.map.set(uid, clean);
        if (this.map.size >= this.maxTracks) break;
      }
    }
  }

  toObject() {
    const out = {};
    for (const [uid, items] of this.map.entries()) {
      if (items.length) out[uid] = items;
    }
    return out;
  }

  list(trackUid) {
    if (!trackUid) return [];
    return [...(this.map.get(String(trackUid)) || [])];
  }

  add(trackUid, timeSec, label = '') {
    const uid = String(trackUid || '').trim();
    const rawTime = Number(timeSec);
    if (!uid || !Number.isFinite(rawTime)) return null;
    const t = Math.max(0, Math.round(rawTime * 100) / 100);
    const existing = this.map.get(uid) || [];
    // Deduplicate cues within 0.6s by updating label and refreshing track LRU recency
    const near = existing.find((x) => Math.abs(x.time - t) < 0.6);
    const cleanLabel = String(label || '').trim().slice(0, 32) || `亮点 ${formatCueTimestamp(t)}`;
    if (near) {
      near.time = t;
      near.label = cleanLabel;
      existing.sort((a, b) => a.time - b.time);
      this.map.delete(uid);
      this.map.set(uid, existing);
      return near;
    }
    const cue = { id: `cue_${Date.now().toString(36)}_${Math.round(t * 10)}`, time: t, label: cleanLabel };
    const next = [...existing, cue].sort((a, b) => a.time - b.time).slice(0, this.maxPerTrack);
    if (!next.some((x) => x.id === cue.id)) {
      return null;
    }
    // Refresh recency order & bound total tracks
    this.map.delete(uid);
    this.map.set(uid, next);
    while (this.map.size > this.maxTracks) {
      const oldest = this.map.keys().next().value;
      if (oldest !== undefined) this.map.delete(oldest);
      else break;
    }
    return cue;
  }

  remove(trackUid, cueId) {
    const uid = String(trackUid || '').trim();
    const existing = this.map.get(uid);
    if (!existing) return false;
    const next = existing.filter((x) => x.id !== cueId);
    if (next.length === existing.length) return false;
    if (next.length) this.map.set(uid, next);
    else this.map.delete(uid);
    return true;
  }

  nextCueAfter(trackUid, currentTimeSec = 0) {
    const cues = this.list(trackUid);
    if (!cues.length) return null;
    const cur = Number(currentTimeSec) || 0;
    return cues.find((c) => c.time > cur + 0.4) || cues[0];
  }
}
