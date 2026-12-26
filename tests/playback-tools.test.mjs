import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { ABLoopController, LyricOffsetManager } from '../public/js/playback-tools.js';

describe('playback-tools (v1.9.2) A-B section loop & per-track lyric offset calibrator', () => {
  it('cycles cleanly through off -> A -> AB -> off and triggers seek back to A past B', () => {
    const ab = new ABLoopController();
    assert.equal(ab.checkSeekTarget(50), null);

    const s1 = ab.toggle(42.5, 240);
    assert.equal(s1.state, 'A');
    assert.equal(s1.pointA, 42.5);
    assert.equal(ab.checkSeekTarget(100), null);

    // Setting B at a point earlier than A enforces minimum +1.5s loop span
    const s2 = ab.toggle(40.0, 240);
    assert.equal(s2.state, 'AB');
    assert.equal(s2.pointB, 44.0);
    assert.equal(ab.checkSeekTarget(43.2), null);
    assert.equal(ab.checkSeekTarget(44.1), 42.5);
    assert.match(ab.getLabel(), /42s↔44s/);

    const s3 = ab.toggle(43.0, 240);
    assert.equal(s3.state, 'off');
    assert.equal(ab.checkSeekTarget(45.0), null);
  });

  it('calibrates per-track lyric offsets in 0.25s steps, clamps to [-6s, +6s], and serializes cleanly', () => {
    const mgr = new LyricOffsetManager();
    assert.equal(mgr.get('track:1'), 0);
    assert.equal(mgr.adjust('track:1', 0.25), 0.25);
    assert.equal(mgr.adjust('track:1', 0.5), 0.75);
    assert.equal(mgr.adjust('track:1', 99), 6.0);
    assert.equal(mgr.adjust('track:1', -99), -6.0);

    const dump = mgr.toObject();
    const mgr2 = new LyricOffsetManager();
    mgr2.loadFromObject(dump);
    assert.equal(mgr2.get('track:1'), -6.0);

    assert.equal(mgr2.resetTrack('track:1'), 0);
    assert.deepEqual(mgr2.toObject(), {});
  });
});
