import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  insertTrackPlayNext,
  moveQueueItem,
  dedupeQueue,
  smartShuffleQueue,
} from '../public/js/queue-ops.js';

describe('queue-ops (v1.9.4) Play Next, reorder, dedupe & artist-spread smart shuffle', () => {
  it('inserts a track as Play Next cleanly and avoids duplicating existing entries', () => {
    const q = [
      { uid: 'a', title: 'A', artist: 'X' },
      { uid: 'b', title: 'B', artist: 'Y' },
      { uid: 'c', title: 'C', artist: 'Z' },
    ];
    const r1 = insertTrackPlayNext(q, 0, { uid: 'd', title: 'D', artist: 'W' });
    assert.deepEqual(r1.queue.map((t) => t.uid), ['a', 'd', 'b', 'c']);
    assert.equal(r1.currentIndex, 0);

    // Moving existing 'c' to play next after 'd' (index 1)
    const r2 = insertTrackPlayNext(r1.queue, 1, { uid: 'c', title: 'C', artist: 'Z' });
    assert.deepEqual(r2.queue.map((t) => t.uid), ['a', 'd', 'c', 'b']);
    assert.equal(r2.currentIndex, 1);
  });

  it('reorders queue items and deduplicates while accurately tracking currentIndex', () => {
    const q = [
      { uid: '1', title: '1' },
      { uid: '2', title: '2' },
      { uid: '3', title: '3' },
      { uid: '2', title: '2-dup' },
    ];
    const moved = moveQueueItem(q, 1, 2, 0);
    assert.deepEqual(moved.queue.map((t) => t.uid), ['3', '1', '2', '2']);
    assert.equal(moved.currentIndex, 2);

    const clean = dedupeQueue(moved.queue, moved.currentIndex);
    assert.deepEqual(clean.queue.map((t) => t.uid), ['3', '1', '2']);
    assert.equal(clean.removedCount, 1);
    assert.equal(clean.currentIndex, 2);
  });

  it('spreads repeated artists apart during smartShuffleQueue while pinning active track at 0', () => {
    const q = [
      { uid: '1', artist: 'Jay' },
      { uid: '2', artist: 'Jay' },
      { uid: '3', artist: 'Jay' },
      { uid: '4', artist: 'Eason' },
      { uid: '5', artist: 'Eason' },
      { uid: '6', artist: 'Aimer' },
      { uid: '7', artist: 'Aimer' },
    ];
    const res = smartShuffleQueue(q, 0, () => 0.25);
    assert.equal(res.currentIndex, 0);
    assert.equal(res.queue[0].uid, '1');
    assert.equal(res.queue.length, q.length);
    let adjacentRepeats = 0;
    for (let i = 1; i < res.queue.length; i++) {
      if (res.queue[i].artist === res.queue[i - 1].artist) adjacentRepeats++;
    }
    assert.equal(adjacentRepeats, 0, `expected zero back-to-back artist repeats, got ${adjacentRepeats}`);
  });
});
