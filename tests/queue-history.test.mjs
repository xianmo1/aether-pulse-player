import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { QueueUndoStack, formatTracklistMarkdown } from '../public/js/queue-history.js';

describe('queue-history (v2.5.2) bounded undo stack & Markdown tracklist exporter', () => {
  it('stores immutable queue snapshots up to maxDepth and restores cleanly on undo()', () => {
    const stack = new QueueUndoStack({ maxDepth: 3 });
    assert.equal(stack.canUndo(), false);
    assert.equal(stack.undo(), null);

    const q1 = [{ uid: '1', title: 'A' }, { uid: '2', title: 'B' }];
    stack.push(q1, 1, '打乱前');
    q1.push({ uid: 'mutated', title: 'X' }); // external mutation must not corrupt snapshot
    stack.push([{ uid: '3', title: 'C' }], 0, '去重前');
    stack.push([{ uid: '4', title: 'D' }], 0, '第3次');
    stack.push([{ uid: '5', title: 'E' }], 0, '第4次');
    assert.equal(stack.past.length, 3);

    const top = stack.undo();
    assert.equal(top.label, '第4次');
    assert.equal(top.queue[0].uid, '5');
    stack.undo();
    const prev = stack.undo();
    assert.equal(prev.label, '去重前');
    assert.equal(stack.canUndo(), false);
  });

  it('formats numbered Markdown tracklists with durations & platform badges cleanly', () => {
    const md = formatTracklistMarkdown(
      [
        { title: '星海脉动', artist: 'Aether Pulse', duration: 96, platform: 'demo' },
        { title: '晴天', artist: '周杰伦', duration: 269, platform: 'netease' },
      ],
      { title: '深夜巡游歌单' }
    );
    assert.match(md, /### 深夜巡游歌单 \(2 首\)/);
    assert.match(md, /1\. \*\*星海脉动\*\* — Aether Pulse \(01:36\) `demo`/);
    assert.match(md, /2\. \*\*晴天\*\* — 周杰伦 \(04:29\) `netease`/);
    assert.match(formatTracklistMarkdown([]), /暂无曲目/);
  });
});
