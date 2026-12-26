import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  classifyDroppedFiles,
  parseTrackFilenameMeta,
  parseSimpleLrcForWeb,
} from '../website/local-audio-helper.js';

describe('web-local-audio (v1.8.5) Website 2.0 drop-to-play audio/LRC/cover helper', () => {
  it('classifies mixed dropped audio, cover image, and .lrc lyric files accurately', () => {
    const res = classifyDroppedFiles([
      { name: 'cover.webp', type: 'image/webp' },
      { name: '周杰伦 - 晴天.flac', type: '' },
      { name: '晴天.lrc', type: 'text/plain' },
    ]);
    assert.equal(res.audio?.name, '周杰伦 - 晴天.flac');
    assert.equal(res.image?.name, 'cover.webp');
    assert.equal(res.lyric?.name, '晴天.lrc');
  });

  it('extracts artist and title cleanly from standard filenames', () => {
    const meta1 = parseTrackFilenameMeta('C:\\Music\\Aimer - Polaris.mp3');
    assert.equal(meta1.artist, 'Aimer');
    assert.equal(meta1.title, 'Polaris');

    const meta2 = parseTrackFilenameMeta('Starlight_Symphony.wav');
    assert.equal(meta2.title, 'Starlight Symphony');
    assert.ok(meta2.artist.includes('本地直播'));
  });

  it('parses multi-timestamp & bilingual LRC lines into sorted timeline entries', () => {
    const lrc = `\uFEFF[00:10.50][00:30.00]星芒在夜空中盛放\n[00:10.50]Starlight blooms in the night\n[00:02.00]前奏缓缓亮起`;
    const parsed = parseSimpleLrcForWeb(lrc);
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].t, 2);
    assert.equal(parsed[0].text, '前奏缓缓亮起');
    assert.equal(parsed[1].t, 10.5);
    assert.equal(parsed[1].text, '星芒在夜空中盛放');
    assert.equal(parsed[1].sub, 'Starlight blooms in the night');
    assert.equal(parsed[2].t, 30);
  });
});
