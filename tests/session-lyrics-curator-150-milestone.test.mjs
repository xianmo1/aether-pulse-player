import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  MAX_SAVED_QUEUE_TRACKS,
  sanitizeTrackForSession,
  serializePlaybackSession,
  deserializePlaybackSession,
} from '../public/js/session-resume.js';
import {
  parseQrc,
  buildUnifiedLyrics,
  FloatingLyricsEngine,
} from '../public/js/lyrics-engine.js';
import { curateSmartMix } from '../public/js/smart-curator.js';

describe('v2.9.44 — 150th Test Suite Milestone: session-resume windowing/XSS, QRC parentheses & binary-search trans, smart-curator NaN/clock guard', () => {
  it('session-resume blocks javascript: covers, centers >120-track persistence window around active track, and remaps index on filtered deserialize', () => {
    const evil = sanitizeTrackForSession({
      platform: 'netease',
      id: '99',
      title: 'XSS Test',
      cover: 'javascript:alert(1)',
    });
    assert.equal(evil.cover, '');

    const goodRel = sanitizeTrackForSession({
      platform: 'netease',
      id: '100',
      title: 'Rel Cover',
      cover: '/covers/album.jpg',
    });
    assert.equal(goodRel.cover, '/covers/album.jpg');
    assert.equal(
      sanitizeTrackForSession({ platform: 'netease', id: '101', title: 'ProtoRel', cover: '//evil.com/x.png' }).cover,
      ''
    );

    // Queue of 180 tracks where active track is index 155 (> MAX_SAVED_QUEUE_TRACKS=120)
    const bigQueue = Array.from({ length: 180 }, (_, i) => ({
      uid: `qq:${i}`,
      platform: 'qq',
      id: String(i),
      title: `Track #${i}`,
      duration: 210,
    }));
    const snap = serializePlaybackSession({ queue: bigQueue, currentIndex: 155, currentTime: 65 });
    assert.ok(snap);
    assert.equal(snap.queue.length, MAX_SAVED_QUEUE_TRACKS);
    assert.equal(snap.queue[snap.currentIndex].id, '155', 'active track at index 155 must survive windowed persistence');

    // Deserialize when leading demo tracks are absent from demoTracks -> currentIndex must remap cleanly
    const rawWithMissingDemos = {
      v: 1,
      currentIndex: 3,
      currentTime: 42,
      queue: [
        { platform: 'demo', id: 'deleted-demo-1', title: 'Gone 1' },
        { platform: 'demo', id: 'deleted-demo-2', title: 'Gone 2' },
        { platform: 'qq', id: 'a', title: 'Song A', duration: 200 },
        { platform: 'qq', id: 'b', title: 'Song B', duration: 200 },
      ],
    };
    const restored = deserializePlaybackSession(rawWithMissingDemos, []);
    assert.ok(restored);
    assert.equal(restored.queue.length, 2);
    assert.equal(restored.currentIndex, 1, 'remapped currentIndex should point to Song B, not shift out of bounds');
    assert.equal(restored.queue[restored.currentIndex].id, 'b');
  });

  it('lyrics-engine preserves literal parentheses in QRC, aligns bilingual translations via O(N log M) binary search, and deduplicates PiP textContent writes', () => {
    const qrc = '[1000,2000]我(1000,300)爱(1300,300)(你)(1600,400)';
    const parsed = parseQrc(qrc);
    assert.equal(parsed.length, 1);
    assert.equal(parsed[0].text, '我爱(你)');
    assert.equal(parsed[0].words.length, 3);
    assert.equal(parsed[0].words[2].text, '(你)');

    // 200-line translation alignment via binary search
    const lrcLines = [];
    const transLines = [];
    for (let i = 0; i < 200; i++) {
      const mm = String(Math.floor((i * 3) / 60)).padStart(2, '0');
      const ss = String((i * 3) % 60).padStart(2, '0');
      lrcLines.push(`[${mm}:${ss}.00]Line ${i}`);
      transLines.push(`[${mm}:${ss}.10]翻译 ${i}`);
    }
    const unified = buildUnifiedLyrics({ lrc: lrcLines.join('\n'), tlyric: transLines.join('\n') });
    assert.equal(unified.length, 200);
    assert.equal(unified[0].trans, '翻译 0');
    assert.equal(unified[199].trans, '翻译 199');

    // FloatingLyricsEngine PiP textContent write deduplication
    const fakeStage = { dataset: {}, classList: { toggle() {} }, innerHTML: '', appendChild() {} };
    const engine = new FloatingLyricsEngine(fakeStage);
    let mainWrites = 0;
    let subWrites = 0;
    engine.pipWindow = { closed: false };
    engine.pipMainEl = {
      _txt: '',
      set textContent(v) {
        mainWrites += 1;
        this._txt = v;
      },
      get textContent() {
        return this._txt;
      },
      style: { setProperty() {} },
    };
    engine.pipSubEl = {
      _txt: '',
      set textContent(v) {
        subWrites += 1;
        this._txt = v;
      },
      get textContent() {
        return this._txt;
      },
    };
    const sampleLine = { text: '星河滚烫', trans: 'Starlight burns' };
    for (let f = 0; f < 30; f++) {
      engine.updatePipWindow(sampleLine, f * 3);
    }
    assert.equal(mainWrites, 1, 'textContent should only be written once per line change across 30 frames');
    assert.equal(subWrites, 1);
  });

  it('smart-curator clamps future clock-skewed playedAt, ignores NaN metadata, and splits feat. duets in O(N) interleave', () => {
    const now = 1800000000000;
    const DAY = 86400000;
    const mix = curateSmartMix('on_repeat', {
      nowMs: now,
      history: [
        { uid: 'a:1', title: 'Real Top Hit', artist: 'Artist A', playCount: 25, playedAt: now - DAY },
        // Clock-skewed 500 days into the future with only 1 play must NOT outrank a 25-play track!
        { uid: 'a:2', title: 'Future Clock Glitch', artist: 'Artist B', playCount: 1, playedAt: now + 500 * DAY },
        { uid: 'a:3', title: 'NaN PlayCount', artist: 'Artist C', playCount: 'corrupt', playedAt: 'bad' },
      ],
    });
    assert.equal(mix.tracks[0].uid, 'a:1', 'future playedAt must not receive unbounded recency bonus');

    // Duet feat. interleaving
    const disc = curateSmartMix('discovery', {
      localTracks: [
        { uid: 'd:1', title: 'T1', artist: 'Jay Chou feat. A-Mei' },
        { uid: 'd:2', title: 'T2', artist: 'Jay Chou' },
        { uid: 'd:3', title: 'T3', artist: 'JJ Lin' },
      ],
    });
    assert.equal(disc.tracks[0].uid, 'd:1');
    assert.equal(disc.tracks[1].uid, 'd:3', 'Jay Chou feat. A-Mei and Jay Chou must share the same artist bucket so JJ Lin interleaves second');
    assert.equal(disc.tracks[2].uid, 'd:2');
  });
});
