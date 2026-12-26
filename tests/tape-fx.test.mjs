import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  TAPE_MODES,
  resolveTapeMode,
  computeSemitoneShiftFromRate,
} from '../public/js/tape-fx.js';

describe('tape-fx (v2.0.3) Slowed+Reverb, Vaporwave 8D & Nightcore varispeed DSP', () => {
  it('computes exact musical semitone pitch shift from playback rate', () => {
    assert.equal(computeSemitoneShiftFromRate(1.0), 0);
    assert.equal(computeSemitoneShiftFromRate(2.0), 12);
    assert.equal(computeSemitoneShiftFromRate(0.5), -12);
    assert.ok(computeSemitoneShiftFromRate(0.85) < -2.5 && computeSemitoneShiftFromRate(0.85) > -3.0);
    assert.ok(computeSemitoneShiftFromRate(1.22) > 3.0 && computeSemitoneShiftFromRate(1.22) < 3.6);
  });

  it('configures varispeed preservesPitch=false, warm tape lowpass & spatial pairing across all 4 modes', () => {
    assert.equal(Object.keys(TAPE_MODES).length, 4);
    assert.equal(resolveTapeMode('unknown').id, 'normal');
    assert.equal(TAPE_MODES.normal.preservesPitch, true);
    assert.equal(TAPE_MODES.slowed_reverb.preservesPitch, false);
    assert.equal(TAPE_MODES.slowed_reverb.spatialMode, 'nebula_hall');
    assert.equal(TAPE_MODES.vaporwave.spatialMode, 'orbit_8d');
    assert.ok(TAPE_MODES.vaporwave.warmLowpassHz < TAPE_MODES.slowed_reverb.warmLowpassHz);
    assert.ok(TAPE_MODES.nightcore.rate > 1.15);
  });
});
