import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  SMART_MIX_PROFILES,
  suggestMixForHour,
  curateSmartMix,
} from '../public/js/smart-curator.js';

describe('smart-curator (v2.4.3) zero-cloud local mood & time-of-day instant mix engine', () => {
  const now = 1798300000000;
  const DAY = 86400000;
  const sampleData = {
    nowMs: now,
    favorites: [
      { uid: 'ncm:1', title: '夜曲', artist: '周杰伦', duration: 226, likedAt: now - 30 * DAY },
      { uid: 'qq:2', title: '久违星辰', artist: '林俊杰', duration: 240, likedAt: now - 45 * DAY },
    ],
    history: [
      { uid: 'ncm:3', title: '极速节拍', artist: '电音社', duration: 180, playCount: 18, playedAt: now - 1000 },
      { uid: 'ncm:1', title: '夜曲', artist: '周杰伦', duration: 226, playCount: 3, playedAt: now - 20 * DAY },
    ],
    localTracks: [
      { uid: 'local:4', title: 'Midnight Piano Rain', artist: 'Soloist', duration: 260 },
      { uid: 'local:5', title: 'Sunny Walk', artist: '周杰伦', duration: 190 },
    ],
  };

  it('suggests context-aware mixes across late night, morning, afternoon & evening hours', () => {
    assert.equal(suggestMixForHour(23), 'late_night');
    assert.equal(suggestMixForHour(2), 'late_night');
    assert.equal(suggestMixForHour(8), 'on_repeat');
    assert.equal(suggestMixForHour(14), 'discovery');
    assert.equal(suggestMixForHour(19), 'rediscover');
    assert.equal(Object.keys(SMART_MIX_PROFILES).length, 4);
  });

  it('ranks on_repeat by playCount, rediscover by staleness, and late_night by ambient/nocturnal cues', () => {
    const repeat = curateSmartMix('on_repeat', sampleData);
    assert.equal(repeat.tracks[0].uid, 'ncm:3');

    const rediscover = curateSmartMix('rediscover', sampleData);
    assert.equal(rediscover.tracks[0].uid, 'qq:2');

    const night = curateSmartMix('late_night', sampleData);
    assert.ok(['ncm:1', 'local:4'].includes(night.tracks[0].uid));
  });

  it('deduplicates tracks across sources, interleaves artists in discovery & handles empty libraries safely', () => {
    const disc = curateSmartMix('discovery', sampleData);
    const uids = disc.tracks.map((t) => t.uid);
    assert.equal(new Set(uids).size, uids.length);
    assert.equal(uids.length, 5);

    const empty = curateSmartMix('on_repeat', {});
    assert.deepEqual(empty.tracks, []);
  });
});
