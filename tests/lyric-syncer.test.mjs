import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  formatLrcTimestamp,
  parsePlainLyricLines,
  LyricTapSyncSession,
} from '../public/js/lyric-syncer.js';

const ROOT = path.resolve(import.meta.dirname, '..');

test('lyric-syncer (v2.5.4): formatLrcTimestamp & parsePlainLyricLines handle rollovers and existing LRC tags', () => {
  assert.equal(formatLrcTimestamp(0), '[00:00.00]');
  assert.equal(formatLrcTimestamp(59.999), '[01:00.00]');
  assert.equal(formatLrcTimestamp(125.43), '[02:05.43]');
  assert.equal(formatLrcTimestamp(-5), '[00:00.00]');

  const raw = '[ti:Demo]\r\n[ar:Aether]\n\n[00:12.34]第一句星空\n  第二句脉动  \n[00:20.00][01:20.00]副歌重现\n';
  const lines = parsePlainLyricLines(raw);
  assert.deepEqual(lines, ['第一句星空', '第二句脉动', '副歌重现']);
});

test('lyric-syncer (v2.5.4): LyricTapSyncSession enforces monotonic stamps, supports undo & shiftAll, and exports valid LRC', () => {
  const session = new LyricTapSyncSession('第一句\n第二句\n第三句', {
    title: '星海脉动',
    artist: 'Aether Studio',
  });
  assert.equal(session.getProgress().total, 3);
  assert.equal(session.getProgress().stamped, 0);

  const s0 = session.stampNext(4.2);
  assert.equal(s0.index, 0);
  assert.equal(s0.time, 4.2);

  // If user seeks slightly backwards and stamps, monotonic guard prevents out-of-order LRC
  const s1 = session.stampNext(3.9);
  assert.equal(s1.index, 1);
  assert.equal(s1.time, 4.25);

  const undone = session.undoLast();
  assert.equal(undone.index, 1);
  assert.equal(session.getProgress().stamped, 1);

  session.stampNext(8.5);
  const s2 = session.stampNext(14.1);
  assert.equal(s2.done, true);

  session.shiftAll(-0.2);
  const lrc = session.toLrcString();
  assert.match(lrc, /\[ti:星海脉动\]/);
  assert.match(lrc, /\[ar:Aether Studio\]/);
  assert.match(lrc, /\[00:04\.00\]第一句/);
  assert.match(lrc, /\[00:08\.30\]第二句/);
  assert.match(lrc, /\[00:13\.90\]第三句/);
});

test('lyric-syncer (v2.5.4): UI wiring & static regression guard for app.js lyric/MIDI singletons', () => {
  const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
  assert.match(html, /id="btnOpenLyricSyncer"/);
  assert.match(html, /id="lyricSyncerModal"/);
  assert.match(html, /id="btnLyricSyncStamp"/);
  assert.match(html, /id="btnLyricSyncApply"/);

  // Regression guard for the 4 real ReferenceError bugs caught and fixed in v2.5.4
  assert.doesNotMatch(appJs, /\blyricsEngine\./, 'app.js must use `lyrics`, not undefined `lyricsEngine`');
  assert.doesNotMatch(appJs, /\bkinetic\./, 'app.js must use `vfx` or `applyPalette`, not undefined `kinetic`');
  assert.doesNotMatch(appJs, /lyricOffsets\.getOffset\b/, 'LyricOffsetManager exposes .get(), not .getOffset()');
});
