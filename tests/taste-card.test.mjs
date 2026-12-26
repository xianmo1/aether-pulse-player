import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONA_ARCHETYPES,
  buildListeningPersona,
  formatPersonaShareText,
} from '../public/js/taste-card.js';

describe('taste-card (v2.5.3) zero-cloud listening wrapped persona card generator', () => {
  it('classifies nocturnal, repeat-devotee, cross-platform hunter & curator archetypes accurately', () => {
    assert.equal(Object.keys(PERSONA_ARCHETYPES).length, 4);

    const night = buildListeningPersona({ peakPeriod: '深夜', history: [{ artist: 'A', playCount: 2 }] });
    assert.equal(night.archetype.id, 'nocturnal_voyager');

    const repeat = buildListeningPersona({ peakPeriod: '午后', history: [{ artist: 'Jay', playCount: 12 }] });
    assert.equal(repeat.archetype.id, 'repeat_devotee');

    const omni = buildListeningPersona({
      peakPeriod: '午后',
      history: [
        { artist: 'A', platform: 'netease', playCount: 2 },
        { artist: 'B', platform: 'qq', playCount: 2 },
        { artist: 'C', platform: 'kugou', playCount: 2 },
      ],
    });
    assert.equal(omni.archetype.id, 'cross_hunter');
    assert.equal(omni.platformCount, 3);
    assert.ok(omni.diversityScore > 0 && omni.diversityScore <= 100);
  });

  it('formats clean zero-cloud shareable persona summary text with top artist & official site link', () => {
    const p = buildListeningPersona({
      peakPeriod: '深夜',
      history: [{ artist: '周杰伦', platform: 'netease', playCount: 6 }],
      favorites: [{ artist: '林俊杰', platform: 'qq' }],
    });
    const text = formatPersonaShareText(p, { topArtist: '周杰伦' });
    assert.match(text, /深夜星海漫游者/);
    assert.match(text, /最常循环歌手：周杰伦/);
    assert.match(text, /xianmo1\.github\.io\/aether-pulse-player/);
  });
});
