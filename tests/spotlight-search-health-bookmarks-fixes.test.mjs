import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { SCENE_PRESETS } from '../public/js/scene-presets.js';
import { buildCommandCatalog, searchCommands } from '../public/js/command-palette.js';
import { searchLyricLines } from '../public/js/lyric-search.js';
import { auditTrackCollection } from '../public/js/playlist-health.js';
import { TrackBookmarkStore } from '../public/js/track-bookmarks.js';
import { playFocusCrystalChime } from '../public/js/focus-timer.js';

describe('Spotlight scene labels, bilingual lyric search, health auditor & bookmark bounds (v2.9.20)', () => {
  it('displays Chinese SCENE_PRESETS labels in Command Palette and finds them by Chinese query', () => {
    const catalog = buildCommandCatalog({ scenes: Object.values(SCENE_PRESETS) });
    const cinema = catalog.find((c) => c.id === 'scene:nebula_cinema');
    assert.ok(cinema);
    assert.equal(cinema.title, '深空影院');

    const hits = searchCommands(catalog, '赛博山脉');
    assert.ok(hits.length > 0);
    assert.equal(hits[0].id, 'scene:cyber_terrain');
  });

  it('matches bilingual lyrics via FloatingLyricsEngine `trans` field and avoids false exact-duplicate flags on untagged local tracks', () => {
    const lines = [
      { time: 4.0, text: '星河在夜空中缓缓流淌', trans: 'Starlight flows gently across the midnight sky' },
      { time: 9.0, text: '另一句', translation: 'Another translation' },
    ];
    const hits = searchLyricLines(lines, 'midnight sky');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].time, 4.0);
    assert.equal(hits[0].translation, 'Starlight flows gently across the midnight sky');

    // Untagged local tracks without uid/id must NOT collide on ":" as exact duplicates
    const audit = auditTrackCollection([
      { title: 'Alpha Piano', artist: 'Composer A', duration: 200, cover: 'a.jpg' },
      { title: 'Beta Strings', artist: 'Composer B', duration: 220, cover: 'b.jpg' },
      { title: 'Gamma Synth', artist: 'Composer C', duration: 190, cover: 'c.jpg' },
    ]);
    assert.equal(audit.exactDuplicates, 0);
    assert.equal(audit.fuzzyDuplicates, 0);
    assert.equal(audit.healthScore, 100);
  });

  it('enforces maxTracks on loadFromObject, refuses phantom cues past maxPerTrack, and disconnects crystal chime AudioNodes on ended', () => {
    const store = new TrackBookmarkStore({ maxTracks: 10, maxPerTrack: 2 });
    assert.ok(store.add('qq:1', 10, 'Intro'));
    assert.ok(store.add('qq:1', 30, 'Chorus'));
    // 3rd cue later than both existing cues gets sliced out -> must return null instead of phantom cue
    assert.equal(store.add('qq:1', 90, 'Outro'), null);
    assert.equal(store.list('qq:1').length, 2);

    const bulk = {};
    for (let i = 0; i < 20; i++) bulk[`t:${i}`] = [{ id: `c${i}`, time: 5, label: `L${i}` }];
    store.loadFromObject(bulk);
    assert.equal(Object.keys(store.toObject()).length, 10);

    // Mock WebAudio context verifying osc/gain disconnect onended
    let oscDisconnected = 0;
    let gainDisconnected = 0;
    const endedHooks = [];
    const mockCtx = {
      currentTime: 0,
      createOscillator() {
        const node = {
          type: 'sine',
          frequency: { setValueAtTime() {} },
          connect() {},
          start() {},
          stop() {},
          disconnect() { oscDisconnected += 1; },
          set onended(fn) { endedHooks.push(fn); },
        };
        return node;
      },
      createGain() {
        return {
          gain: { setValueAtTime() {}, linearRampToValueAtTime() {}, exponentialRampToValueAtTime() {} },
          connect() {},
          disconnect() { gainDisconnected += 1; },
        };
      },
    };
    playFocusCrystalChime(mockCtx, {}, 'focus_complete');
    assert.equal(endedHooks.length, 4);
    endedHooks.forEach((fn) => fn());
    assert.equal(oscDisconnected, 4);
    assert.equal(gainDisconnected, 4);
  });
});
