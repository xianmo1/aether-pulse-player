import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  VOCAL_MODES,
  resolveVocalMode,
  computeCombinedMsGains,
} from '../public/js/vocal-isolator.js';

describe('vocal-isolator (v2.0.2) real-time karaoke accompaniment & vocal focus DSP', () => {
  it('provides transparent unity bypass in off mode and falls back cleanly on unknown mode', () => {
    assert.equal(resolveVocalMode('invalid').id, 'off');
    const off = computeCombinedMsGains({ spatialMid: 1, spatialSide: 1, vocalMode: 'off' });
    assert.equal(off.midFullGain, 1);
    assert.equal(off.midBassKeepGain, 0);
    assert.equal(off.sideGain, 1);
    assert.equal(off.vocalPresenceDb, 0);
  });

  it('strongly suppresses center vocal band while preserving bass in karaoke mode, and boosts center in vocal_focus', () => {
    const k = computeCombinedMsGains({ spatialMid: 1, spatialSide: 1, vocalMode: 'karaoke' });
    assert.ok(k.midFullGain < 0.25, 'karaoke must strongly attenuate full-band center Mid');
    assert.ok(k.midBassKeepGain > 0.8, 'karaoke must preserve sub-165Hz bass punch');
    assert.ok(k.sideGain > 1.2, 'karaoke should boost stereo accompaniment Side');

    const v = computeCombinedMsGains({ spatialMid: 1, spatialSide: 1, vocalMode: 'vocal_focus' });
    assert.ok(v.midFullGain > 1.2 && v.sideGain < 0.5 && v.vocalPresenceDb > 3);
    assert.equal(Object.keys(VOCAL_MODES).length, 3);
  });
});
