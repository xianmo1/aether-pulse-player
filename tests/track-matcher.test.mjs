import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeTrackString,
  computeTrackSimilarity,
  mergeCrossPlatformTracks,
} from '../public/js/track-matcher.js';

describe('track-matcher (v2.2.6) cross-platform fuzzy track deduplicator & mirror aggregator', () => {
  it('strips edition noise, punctuation & full-width symbols cleanly during normalization', () => {
    assert.equal(normalizeTrackString('晴天（Live 现场版）'), '晴天');
    assert.equal(normalizeTrackString('Starlight Drift (feat. Nova) [Remix]'), 'starlightdrift');
  });

  it('scores identical cross-platform releases high and unrelated songs low', () => {
    const same = computeTrackSimilarity(
      { title: '晴天', artist: '周杰伦', duration: 269 },
      { title: '晴天 (Remaster)', artist: '周杰伦', duration: 270 }
    );
    const diff = computeTrackSimilarity(
      { title: '晴天', artist: '周杰伦', duration: 269 },
      { title: '夜曲', artist: '周杰伦', duration: 226 }
    );
    assert.ok(same >= 0.95, `expected near-1 similarity, got ${same}`);
    assert.ok(diff < 0.5, `expected low similarity for different songs, got ${diff}`);
  });

  it('merges cross-platform duplicates while preserving alternate failover sources', () => {
    const raw = [
      { uid: 'netease:1', platform: 'netease', id: '1', title: '稻香', artist: '周杰伦', duration: 223 },
      { uid: 'qq:2', platform: 'qq', id: '2', title: '稻香（完整版）', artist: '周杰伦', duration: 224 },
      { uid: 'kugou:3', platform: 'kugou', id: '3', title: '稻香', artist: '周杰伦', duration: 223 },
      { uid: 'netease:4', platform: 'netease', id: '4', title: '七里香', artist: '周杰伦', duration: 299 },
    ];
    const res = mergeCrossPlatformTracks(raw);
    assert.equal(res.length, 2);
    assert.equal(res[0].uid, 'netease:1');
    assert.equal(res[0].alternateSources.length, 2);
    assert.deepEqual(res[0].alternateSources.map((s) => s.platform), ['qq', 'kugou']);
  });
});
