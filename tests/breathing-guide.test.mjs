import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  evaluateBreathingState,
  BreathingCoachController,
} from '../public/js/breathing-guide.js';

describe('breathing-guide (v2.1.2) mindful breathing coach & particle expansion sync', () => {
  it('transitions smoothly across box 4-4-4-4 phases and counts completed breath cycles', () => {
    const inhaleMid = evaluateBreathingState('box4444', 2.0);
    assert.equal(inhaleMid.phase, 'inhale');
    assert.ok(Math.abs(inhaleMid.expansion - 0.5) < 1e-3);

    const holdIn = evaluateBreathingState('box4444', 5.5);
    assert.equal(holdIn.phase, 'hold_in');
    assert.equal(holdIn.expansion, 1);

    const exhaleMid = evaluateBreathingState('box4444', 10.0);
    assert.equal(exhaleMid.phase, 'exhale');
    assert.ok(Math.abs(exhaleMid.expansion - 0.5) < 1e-3);

    const holdOut = evaluateBreathingState('box4444', 14.0);
    assert.equal(holdOut.phase, 'hold_out');
    assert.equal(holdOut.expansion, 0);

    const cycle2 = evaluateBreathingState('box4444', 18.0);
    assert.equal(cycle2.completedCycles, 1);
    assert.equal(cycle2.phase, 'inhale');
  });

  it('tracks 4-7-8 deep sleep timing via BreathingCoachController and resets cleanly on stop', () => {
    const coach = new BreathingCoachController();
    coach.start('relax478');
    let last = null;
    for (let i = 0; i < 60; i++) last = coach.tick(0.1); // 6.0s -> inside 7s hold_in
    assert.equal(last.phase, 'hold_in');
    assert.equal(last.expansion, 1);

    for (let i = 0; i < 90; i++) last = coach.tick(0.1); // 15.0s -> inside 8s exhale
    assert.equal(last.phase, 'exhale');
    assert.ok(last.expansion > 0 && last.expansion < 1);

    coach.stop();
    assert.equal(coach.tick(0.1), null);
  });
});
