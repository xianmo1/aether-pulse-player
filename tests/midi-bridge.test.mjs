import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  parseMidiMessage,
  midiNoteToStageBurst,
} from '../public/js/midi-bridge.js';

describe('midi-bridge (v2.0.8) Web MIDI interactive particle stage trigger', () => {
  it('parses Note-On, Note-Off (including vel=0), CC, and 14-bit Pitch Bend cleanly', () => {
    const on = parseMidiMessage(new Uint8Array([0x92, 60, 100]));
    assert.equal(on.type, 'note_on');
    assert.equal(on.channel, 3);
    assert.equal(on.note, 60);
    assert.equal(on.velocity, 100);
    assert.ok(on.normVelocity > 0.78 && on.normVelocity < 0.8);

    const offZero = parseMidiMessage(new Uint8Array([0x90, 60, 0]));
    assert.equal(offZero.type, 'note_off');

    const cc = parseMidiMessage(new Uint8Array([0xb0, 1, 127]));
    assert.equal(cc.type, 'cc');
    assert.equal(cc.controller, 1);
    assert.equal(cc.normValue, 1);

    const bend = parseMidiMessage(new Uint8Array([0xe0, 0, 64]));
    assert.equal(bend.type, 'pitch_bend');
    assert.equal(bend.normBend, 0);
  });

  it('maps MIDI notes smoothly across bounded stage coordinates with velocity-scaled power', () => {
    const low = midiNoteToStageBurst(36, 40);
    const high = midiNoteToStageBurst(96, 127);
    assert.ok(high.xNorm > low.xNorm, 'higher notes should sweep left-to-right across stage');
    assert.ok(high.power > low.power, 'stronger velocity should trigger stronger starburst');
    assert.ok(low.xNorm >= 0.1 && high.xNorm <= 0.9);
    assert.ok(low.yNorm >= 0.1 && high.yNorm <= 0.9);
    assert.equal(low.hueDeg % 30, 0);
  });
});
