import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { KEYBOARD_SHORTCUTS, computeLocalListeningInsights } from '../public/js/listening-stats.js';

describe('listening-stats & shortcut cheatsheet (v1.9.3)', () => {
  it('computes on-device listening insights, top artists & nocturnal peak period accurately', () => {
    const lateNight = new Date('2026-12-26T23:30:00').getTime();
    const insights = computeLocalListeningInsights({
      history: [
        { title: '晴天', artist: '周杰伦', platform: 'netease', playCount: 5, duration: 269, playedAt: lateNight },
        { title: '七里香', artist: '周杰伦', platform: 'qq', playCount: 3, duration: 299, playedAt: lateNight },
        { title: '阿刁', artist: '赵雷', platform: 'kugou', playCount: 2, duration: 374, playedAt: lateNight },
      ],
      favorites: [{ title: '阿刁', artist: '赵雷' }],
      customPlaylists: [{ id: 'p1', name: '深夜' }],
    });

    assert.equal(insights.uniqueTracks, 3);
    assert.equal(insights.totalPlays, 10);
    assert.ok(insights.estimatedMinutes >= 45 && insights.estimatedMinutes <= 55);
    assert.equal(insights.favoriteCount, 1);
    assert.equal(insights.playlistCount, 1);
    assert.equal(insights.topArtists[0].name, '周杰伦');
    assert.equal(insights.topArtists[0].score, 8);
    assert.equal(insights.peakPeriod, '深夜星河党');
  });

  it('handles empty listening history gracefully and exposes complete keyboard shortcut reference', () => {
    const empty = computeLocalListeningInsights({});
    assert.equal(empty.totalPlays, 0);
    assert.equal(empty.peakPeriod, '刚刚启程');
    assert.deepEqual(empty.topArtists, []);
    assert.ok(KEYBOARD_SHORTCUTS.length >= 10);
    assert.ok(KEYBOARD_SHORTCUTS.some((s) => s.key === '?'));
  });
});
