import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatCueTimestamp,
  TrackBookmarkStore,
} from '../public/js/track-bookmarks.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('track-bookmarks (v2.7.2) zero-cloud timestamped track bookmarks & hot-cues', () => {
  it('adds sorted cues, deduplicates nearby timestamps, removes cues, and cycles nextCueAfter cleanly', () => {
    assert.equal(formatCueTimestamp(78), '01:18');
    const store = new TrackBookmarkStore({ maxTracks: 5, maxPerTrack: 4 });
    store.add('qq:101', 92.4, '吉他 Solo');
    store.add('qq:101', 34.1, '副歌进场');
    store.add('qq:101', 34.3, '副歌爆发'); // within 0.6s -> updates existing cue

    const cues = store.list('qq:101');
    assert.equal(cues.length, 2);
    assert.equal(cues[0].label, '副歌爆发');
    assert.equal(cues[1].label, '吉他 Solo');

    assert.equal(store.nextCueAfter('qq:101', 10).label, '副歌爆发');
    assert.equal(store.nextCueAfter('qq:101', 40).label, '吉他 Solo');
    assert.equal(store.nextCueAfter('qq:101', 120).label, '副歌爆发'); // wraps to first

    assert.equal(store.remove('qq:101', cues[0].id), true);
    assert.equal(store.list('qq:101').length, 1);
  });

  it('round-trips cleanly through toObject / loadFromObject and bounds total tracks', () => {
    const store = new TrackBookmarkStore({ maxTracks: 10, maxPerTrack: 5 });
    for (let i = 0; i < 14; i++) {
      store.add(`t:${i}`, 12 + i, `Cue ${i}`);
    }
    const serialized = store.toObject();
    assert.equal(Object.keys(serialized).length, 10);

    const restored = new TrackBookmarkStore();
    restored.loadFromObject(serialized);
    assert.equal(restored.list('t:13').length, 1);
    assert.equal(restored.list('t:0').length, 0);
  });

  it('is wired into public/index.html (#btnPinBookmark / #trackBookmarksRow) and app.js', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="btnPinBookmark"/);
    assert.match(html, /id="trackBookmarksRow"/);
    assert.match(appJs, /TrackBookmarkStore/);
  });
});
