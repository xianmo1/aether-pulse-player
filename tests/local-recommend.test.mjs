import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { extractLocalTasteProfile, buildDailyRecommendations } from '../server/local-recommend.mjs';

describe('local-recommend on-device daily taste & private FM engine', () => {
  it('ranks artists strictly from local favorites, play counts & playlists while ignoring demo tracks', () => {
    const profile = extractLocalTasteProfile({
      favorites: [
        { uid: 'kuwo:1', platform: 'kuwo', id: '1', title: '阿刁', artist: '赵雷' },
        { uid: 'demo:1', platform: 'demo', id: '1', title: 'Demo', artist: 'Aether Pulse Studio' },
      ],
      history: [
        { uid: 'netease:2', platform: 'netease', id: '2', title: '晴天', artist: '周杰伦', playCount: 4 },
        { uid: 'netease:3', platform: 'netease', id: '3', title: '稻香', artist: '周杰伦', playCount: 2 },
      ],
      customPlaylists: [
        { name: '民谣', tracks: [{ uid: 'kuwo:4', platform: 'kuwo', id: '4', title: '成都', artist: '赵雷' }] },
      ],
      dateKey: '2026-12-26',
    });

    assert.equal(profile.hasPersonalHistory, true);
    assert.equal(profile.topArtists[0].artist, '周杰伦');
    assert.equal(profile.topArtists[1].artist, '赵雷');
    assert.ok(!profile.topArtists.some((a) => a.artist === 'Aether Pulse Studio'));
    assert.ok(profile.knownUids.has('kuwo:1'));
  });

  it('provides deterministic daily fallback seeds when a new user has empty local history', () => {
    const p1 = extractLocalTasteProfile({ dateKey: '2026-12-26' });
    const p2 = extractLocalTasteProfile({ dateKey: '2026-12-26' });
    const p3 = extractLocalTasteProfile({ dateKey: '2026-12-27' });

    assert.equal(p1.hasPersonalHistory, false);
    assert.equal(p1.seedQueries.length, 3);
    assert.deepEqual(p1.seedQueries, p2.seedQueries);
    assert.notDeepEqual(p1.seedQueries, p3.seedQueries);
  });

  it('builds deduplicated recommendations prioritizing fresh tracks, local library & offline fallback', async () => {
    const mockSearch = async (q) => [
      { platform: 'kuwo', id: 'known-1', title: '阿刁', artist: q },
      { platform: 'kuwo', id: `fresh-${q}-1`, title: `${q}的新发现A`, artist: q },
      { platform: 'kuwo', id: `fresh-${q}-2`, title: `${q}的新发现B`, artist: q },
    ];

    const res = await buildDailyRecommendations({
      favorites: [{ uid: 'kuwo:known-1', platform: 'kuwo', id: 'known-1', title: '阿刁', artist: '赵雷' }],
      localTracks: [{ uid: 'local_lib:l1', platform: 'local_lib', id: 'l1', title: '无损本地轨', artist: '本地乐队' }],
      searchOnlineFn: mockSearch,
      dateKey: '2026-12-26',
      limit: 12,
    });

    assert.equal(res.ok, true);
    assert.equal(res.basedOnLocalHistory, true);
    assert.ok(res.tracks.some((t) => t.id === 'fresh-赵雷-1' && t.recommendReason.includes('本地偏好')));
    assert.ok(res.tracks.some((t) => t.id === 'l1' && t.recommendReason === '本地曲库漫游'));
    assert.ok(!res.tracks.some((t) => t.id === 'known-1'), 'prioritizes fresh tracks over already-known favorites');

    // Offline fallback still returns favorites when search fails
    const offline = await buildDailyRecommendations({
      favorites: [{ uid: 'kuwo:known-1', platform: 'kuwo', id: 'known-1', title: '阿刁', artist: '赵雷' }],
      searchOnlineFn: async () => {
        throw new Error('offline');
      },
      dateKey: '2026-12-26',
    });
    assert.equal(offline.tracks.length, 1);
    assert.equal(offline.tracks[0].recommendReason, '本机常听回忆');
  });
});
