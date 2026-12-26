import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  searchLyricLines,
  findChorusAnchor,
} from '../public/js/lyric-search.js';

describe('lyric-search (v2.2.2) in-song chorus anchor jump & bilingual lyric search', () => {
  const trackLines = [
    { time: 1.0, text: '作词：星海', translation: '' },
    { time: 8.0, text: '夜风吹过窗沿', translation: 'Night breeze brushes the window' },
    { time: 24.5, text: '打开星门光在指尖聚成海', translation: 'Open the portal as starlight gathers' },
    { time: 45.0, text: '穿过寂静奔向黎明', translation: 'Through silence toward dawn' },
    { time: 68.5, text: '打开星门光在指尖聚成海', translation: 'Open the portal as starlight gathers' },
  ];

  it('finds matching lines across both primary Chinese lyrics and English translations', () => {
    const zh = searchLyricLines(trackLines, '星门');
    assert.equal(zh.length, 2);
    assert.equal(zh[0].time, 24.5);

    const en = searchLyricLines(trackLines, 'dawn');
    assert.equal(en.length, 1);
    assert.equal(en[0].time, 45.0);
  });

  it('detects the first repeated chorus hook anchor cleanly while skipping metadata credits', () => {
    const hook = findChorusAnchor(trackLines, 120);
    assert.equal(hook.repeated, true);
    assert.equal(hook.time, 24.5);
    assert.equal(hook.occurrences, 2);
    assert.equal(hook.text, '打开星门光在指尖聚成海');

    // Empty lyrics gracefully fall back to 35% duration mark
    const fallback = findChorusAnchor([], 200);
    assert.equal(fallback.time, 70);
    assert.equal(fallback.repeated, false);
  });
});
