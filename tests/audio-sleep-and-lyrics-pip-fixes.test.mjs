import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { parseLrc, buildUnifiedLyrics } from '../public/js/lyrics-engine.js';
import { parseSimpleLrcForWeb } from '../website/local-audio-helper.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('AudioEngine sleep/NaN/palette-timeout & LyricsEngine [mm:ss:xx]/ytlrc/PiP fixes (v2.9.21)', () => {
  it('parses legacy colon-fraction [mm:ss:xx] LRC timestamps in both Player and Website 2.0', () => {
    const colonLrc = '[00:08:50]第一句歌词\n[01:12:25]第二句歌词\n[01:12:25]Second lyric line';
    const playerLines = parseLrc(colonLrc);
    assert.equal(playerLines.length, 2);
    assert.equal(playerLines[0].time, 8.5);
    assert.equal(playerLines[0].text, '第一句歌词');
    assert.equal(playerLines[1].time, 72.25);
    assert.equal(playerLines[1].text, '第二句歌词');
    assert.equal(playerLines[1].trans, 'Second lyric line');

    const webLines = parseSimpleLrcForWeb(colonLrc);
    assert.equal(webLines.length, 2);
    assert.equal(webLines[0].t, 8.5);
    assert.equal(webLines[1].t, 72.25);
    assert.equal(webLines[1].sub, 'Second lyric line');
  });

  it('aligns NetEase ytlrc translations when tlyric is empty', () => {
    const yrc = '[4000,3000](4000,1500,0)星海(5500,1500,0)脉动';
    const ytlrc = '[00:04.00]Starlight Pulse';
    const merged = buildUnifiedLyrics({ yrc, tlyric: '', ytlrc });
    assert.equal(merged.length, 1);
    assert.equal(merged[0].text, '星海脉动');
    assert.equal(merged[0].trans, 'Starlight Pulse');
  });

  it('guards AudioEngine setVolume against NaN, restores fadeGain cleanly in clearSleepTimer, bounds cover palette timeout, and clears PiP/desktop lyrics on instrumental tracks', () => {
    const audioSrc = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    assert.match(audioSrc, /setVolume\(v\)\s*\{\s*const parsed = Number\(v\);\s*if \(!Number\.isFinite\(parsed\)\) return;/);
    assert.match(audioSrc, /clearSleepTimer\(\)[\s\S]*cancelScheduledValues\(now\)/);
    assert.match(audioSrc, /extractPaletteFromCover[\s\S]*setTimeout\(\(\)\s*=>\s*\{[\s\S]*8000\)/);

    const lyricsSrc = fs.readFileSync(path.join(ROOT, 'public/js/lyrics-engine.js'), 'utf8');
    assert.match(lyricsSrc, /if \(!this\.lines\.length\)\s*\{\s*this\.updatePipWindow\(/);
    assert.match(lyricsSrc, /_clearPipRefs\(\)/);
    assert.match(lyricsSrc, /this\.pipTrackEl = null;/);
  });
});
