import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  FOCUS_PRESETS,
  FocusPomodoroTimer,
  formatCountdownMMSS,
} from '../public/js/focus-timer.js';

describe('focus-timer (v1.9.6) Pomodoro study/focus cycles & countdown formatting', () => {
  it('formats MM:SS countdowns cleanly across edge values', () => {
    assert.equal(formatCountdownMMSS(0), '00:00');
    assert.equal(formatCountdownMMSS(65), '01:05');
    assert.equal(formatCountdownMMSS(25 * 60), '25:00');
  });

  it('transitions smoothly focus -> break -> focus and counts completed focus cycles', () => {
    const timer = new FocusPomodoroTimer();
    const s0 = timer.start('sprint15');
    assert.equal(s0.phase, 'focus');
    assert.equal(s0.formatted, '15:00');

    const mid = timer.tick(450);
    assert.equal(mid.transitioned, false);
    assert.equal(mid.progress, 0.5);

    const endFocus = timer.tick(450);
    assert.equal(endFocus.transitioned, true);
    assert.equal(endFocus.event, 'focus_complete');
    assert.equal(endFocus.phase, 'break');
    assert.equal(endFocus.completedFocusCycles, 1);
    assert.equal(endFocus.formatted, '03:00');

    const endBreak = timer.tick(FOCUS_PRESETS.sprint15.breakSec);
    assert.equal(endBreak.transitioned, true);
    assert.equal(endBreak.event, 'break_complete');
    assert.equal(endBreak.phase, 'focus');

    const stopped = timer.stop();
    assert.equal(stopped.phase, 'idle');
  });
});
