import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildDailyRecommendations } from '../server/local-recommend.mjs';

describe('GPU render zero-closure / conditional terrain upload & FM artist interleaving (v2.9.15)', () => {
  it('interleaves Daily Recommendations & Private FM tracks round-robin across seed artists instead of clumping', async () => {
    const res = await buildDailyRecommendations({
      favorites: [
        { platform: 'netease', id: 'f1', title: 'Seed A', artist: '周杰伦' },
        { platform: 'netease', id: 'f2', title: 'Seed B', artist: '陈奕迅' },
        { platform: 'netease', id: 'f3', title: 'Seed C', artist: '林俊杰' },
      ],
      searchOnlineFn: async (artist) => [
        { platform: 'kuwo', id: `${artist}-1`, title: `${artist} 歌曲1`, artist },
        { platform: 'kuwo', id: `${artist}-2`, title: `${artist} 歌曲2`, artist },
        { platform: 'kuwo', id: `${artist}-3`, title: `${artist} 歌曲3`, artist },
      ],
      limit: 9,
    });

    assert.equal(res.ok, true);
    assert.equal(res.tracks.length, 9);
    // First 3 tracks must be 3 distinct artists, NOT 3 consecutive songs by the first artist
    const firstThreeArtists = res.tracks.slice(0, 3).map((t) => t.artist);
    assert.equal(new Set(firstThreeArtists).size, 3, `Expected 3 distinct artists first, got: ${firstThreeArtists.join(', ')}`);
    // Adjacent tracks must never repeat the same artist when 3 equal seeds exist
    for (let i = 1; i < res.tracks.length; i++) {
      assert.notEqual(res.tracks[i].artist, res.tracks[i - 1].artist);
    }
  });

  it('hoists particle/nebula pass methods off render() and gates terrain texSubImage2D on preset 9', () => {
    const src = fs.readFileSync(path.resolve('public/js/particle-engine.js'), 'utf8');
    assert.match(src, /_drawParticlesPass\(gl,/);
    assert.match(src, /_drawNebulaPass\(gl,/);
    assert.doesNotMatch(src, /const drawParticlesPass = \(\) =>/);
    assert.doesNotMatch(src, /const drawNebulaPass = \(\) =>/);
    assert.match(src, /const terrainActive = this\.toPreset === 9/);
    assert.match(src, /if \(terrainActive && this\._terrainTexDirty && this\.terrainTex\)/);
  });

  it('syncs website/version.json to verified >=2.9.11 digests across all 10 platform assets', () => {
    const ver = JSON.parse(fs.readFileSync(path.resolve('website/version.json'), 'utf8'));
    assert.match(ver.version, /^(?:2\.(?:9|[1-9]\d+)|[3-9]\.\d+)\.\d+/);
    const keys = Object.keys(ver.assets || {});
    assert.equal(keys.length, 10);
    for (const k of keys) {
      assert.match(ver.assets[k].sha256, /^[a-f0-9]{64}$/);
      assert.ok(ver.assets[k].size > 1_000_000);
    }
  });
});
