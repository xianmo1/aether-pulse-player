import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseLrc,
  parseYrc,
  parseQrc,
  parseKrc,
  buildUnifiedLyrics,
} from '../public/js/lyrics-engine.js';

describe('lyrics-engine parsers', () => {
  it('parses standard LRC with multiple timestamps and computes line durations', () => {
    const lrc = [
      '[ti:Test Song]',
      '[00:10.50][01:02.00]星海脉动在耳边',
      '[00:14.00]液态玻璃折射星光',
    ].join('\n');
    const lines = parseLrc(lrc);
    assert.equal(lines.length, 3);
    assert.equal(lines[0].time, 10.5);
    assert.equal(lines[0].text, '星海脉动在耳边');
    assert.equal(lines[0].duration, 3.5);
    assert.equal(lines[1].time, 14.0);
    assert.equal(lines[2].time, 62.0);
  });

  it('parses NetEase YRC word-by-word timing', () => {
    const yrc = '[12000,3200](12000,800,0)星(12800,900,0)云(13700,1500,0)律动';
    const lines = parseYrc(yrc);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].time, 12);
    assert.equal(lines[0].text, '星云律动');
    assert.equal(lines[0].words.length, 3);
    assert.equal(lines[0].words[1].start, 12.8);
    assert.equal(lines[0].words[1].text, '云');
  });

  it('parses QQ Music QRC word-by-word timing', () => {
    const qrc = '[5000,2500]夜(5000,500)空(5500,600)星河(6100,1400)';
    const lines = parseQrc(qrc);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].text, '夜空星河');
    assert.equal(lines[0].words.length, 3);
    assert.equal(lines[0].words[2].text, '星河');
  });

  it('parses KuGou KRC relative word offsets accurately', () => {
    const krc = '[20000,4000]<0,600,0>听<600,800,0>见<1400,1200,0>心跳';
    const lines = parseKrc(krc);
    assert.equal(lines.length, 1);
    assert.equal(lines[0].time, 20);
    assert.equal(lines[0].text, '听见心跳');
    assert.equal(lines[0].words[0].start, 20);
    assert.equal(lines[0].words[2].start, 21.4);
  });

  it('aligns bilingual translation lines onto unified primary lyrics', () => {
    const unified = buildUnifiedLyrics({
      yrc: '[10000,3000](10000,1000,0)Hello (11000,1000,0)World',
      tlyric: '[00:10.12]你好世界',
    });
    assert.equal(unified.length, 1);
    assert.equal(unified[0].text, 'Hello World');
    assert.equal(unified[0].trans, '你好世界');
    assert.ok(Array.isArray(unified[0].words) && unified[0].words.length === 2);
  });
});
