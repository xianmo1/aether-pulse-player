import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  formatLrcTimestamp,
  formatSrtTimestamp,
  exportLyricsToLrc,
  exportLyricsToSrt,
  selectBestPoeticLyricQuote,
} from '../public/js/lyric-exporter.js';

describe('lyric-exporter (v2.0.9) calibrated bilingual .LRC/.SRT export & poetic quote picker', () => {
  const sampleLines = [
    { time: 0.0, text: '作词：星河旅人', translation: '' },
    { time: 4.5, text: '微光在静谧的夜色里缓缓苏醒', translation: 'Soft starlight awakens in the quiet night' },
    { time: 9.25, text: '音乐不再只是被听见而是被看见', translation: 'Music is no longer just heard but seen' },
    { time: 14.0, text: '微光在静谧的夜色里缓缓苏醒', translation: 'Soft starlight awakens in the quiet night' },
  ];

  it('formats LRC and SRT timestamps accurately and bakes ±offset cleanly without negative drift', () => {
    assert.equal(formatLrcTimestamp(65.43), '[01:05.43]');
    assert.equal(formatSrtTimestamp(3661.25), '01:01:01,250');

    const lrc = exportLyricsToLrc(sampleLines, { title: '星海脉动', artist: 'Aether', offsetSec: 0.5 });
    assert.ok(lrc.includes('[ti:星海脉动]'));
    assert.ok(lrc.includes('[00:05.00]微光在静谧的夜色里缓缓苏醒'));
    assert.ok(lrc.includes('[00:05.00]Soft starlight awakens in the quiet night'));

    const srt = exportLyricsToSrt(sampleLines, { offsetSec: -1.0 });
    assert.ok(srt.includes('1\n00:00:00,000 --> '));
    assert.ok(srt.includes('00:00:03,500 --> 00:00:08,210\n微光在静谧的夜色里缓缓苏醒\nSoft starlight awakens in the quiet night'));
  });

  it('filters out composer/lyricist credit lines and highlights memorable chorus quotes', () => {
    const picked = selectBestPoeticLyricQuote(sampleLines, 2);
    assert.equal(picked.length, 2);
    assert.ok(!picked[0].includes('作词'), 'must skip metadata credit lines');
    assert.equal(picked[0], '微光在静谧的夜色里缓缓苏醒');
  });
});
