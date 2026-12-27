import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { auditTrackCollection } from '../public/js/playlist-health.js';
import { filterQueueTracks } from '../public/js/queue-filter.js';
import { sanitizeSceneConfig, decodeSceneCode } from '../public/js/scene-presets.js';
import { TrackBookmarkStore } from '../public/js/track-bookmarks.js';

describe('v2.9.41 bucketed O(N) playlist-health audit, unknown pf: filter, scene-preset bounds & bookmark LRU/NaN guard', () => {
  it('audits 1,500+ tracks quickly via bucketed fuzzy lookup while still catching cross-platform duplicates', () => {
    const words = ['星海', '极光', '青花', '夜曲', '晴天', '浮夸', '追光', '稻香', '珊瑚', '落日', '鲸落', '晚风', '银河', '赤伶', '霓虹', '流年'];
    const tracks = [];
    for (let i = 0; i < 1500; i++) {
      const w1 = words[i % words.length];
      const w2 = words[Math.floor(i / words.length) % words.length];
      const tag = (i * 2654435761 >>> 0).toString(36).slice(0, 6);
      tracks.push({
        uid: `qq:${i}`,
        title: `${w1}${w2} ${tag}`,
        artist: `歌手${tag}`,
        platform: i % 2 === 0 ? 'qq' : 'netease',
        duration: 210,
        cover: 'https://example.test/c.jpg',
      });
    }
    tracks.push({
      uid: 'netease:dup',
      title: `${tracks[42].title} (Remaster)`,
      artist: tracks[42].artist,
      platform: 'netease',
      duration: 210,
      cover: 'https://example.test/c.jpg',
    });

    const t0 = performance.now();
    const res = auditTrackCollection(tracks);
    const elapsedMs = performance.now() - t0;
    assert.equal(res.fuzzyDuplicates, 1);
    assert.ok(elapsedMs < 200, `expected fast bucketed audit <200ms, got ${elapsedMs.toFixed(1)}ms`);
  });

  it('activates queue filter on unrecognized pf:<unknown> queries and rejects JSON array scene codes or density=0 fallback', () => {
    const q = [{ uid: 'qq:1', title: '晴天', artist: '周杰伦', platform: 'qq', duration: 240 }];
    const filtered = filterQueueTracks(q, 'pf:spotify');
    assert.equal(filtered.active, true);
    assert.equal(filtered.matched, 0);

    assert.equal(sanitizeSceneConfig({ density: 0 }).density, 0.3, 'density=0 should clamp to 0.3 instead of snapping to 0.85');
    // 'W10' is base64url for '[]'
    assert.equal(decodeSceneCode('AETHER1:W10'), null, 'JSON array payload must be rejected');
  });

  it('rejects NaN cue timestamps and refreshes LRU order on near-cue updates in TrackBookmarkStore', () => {
    const store = new TrackBookmarkStore({ maxTracks: 10, maxPerTrack: 4 });
    assert.equal(store.add('qq:1', NaN, 'bad'), null);
    for (let i = 0; i < 10; i++) {
      store.add(`t:${i}`, 15, `Cue ${i}`);
    }
    // Update near-cue on t:0 -> refreshes t:0 recency so t:1 becomes oldest and gets evicted
    store.add('t:0', 15.2, 'Updated 0');
    store.add('t:10', 20, 'New 10');
    assert.equal(store.list('t:0').length, 1, 'recently updated t:0 must not be evicted');
    assert.equal(store.list('t:1').length, 0, 'oldest untouched t:1 should be evicted');
  });
});
