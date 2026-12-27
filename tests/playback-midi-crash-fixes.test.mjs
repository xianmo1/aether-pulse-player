import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { ABLoopController } from '../public/js/playback-tools.js';
import { WebMidiStageBridge } from '../public/js/midi-bridge.js';
import { sanitizeCrashText } from '../public/js/crash-diagnostics.js';

describe('A-B waveform state, MIDI unplug cleanup & crash-report redaction (v2.9.17)', () => {
  it('exposes ABLoopController.getState() for waveform highlights and clamps A safely before EOF', () => {
    const ab = new ABLoopController();
    assert.deepEqual(ab.getState(), { active: false, hasA: false, a: 0, b: 0 });

    ab.toggle(40, 200);
    assert.equal(ab.getState().active, false);
    assert.equal(ab.getState().hasA, true);
    const res = ab.toggle(90, 200);
    assert.equal(res.state, 'AB');
    assert.deepEqual(ab.getState(), { active: true, hasA: true, a: 40, b: 90 });

    // Setting A near EOF (179.5s of 180s track) must clamp A so B <= duration - 0.1
    ab.reset();
    const nearA = ab.toggle(179.5, 180);
    const nearB = ab.toggle(179.9, 180);
    assert.ok(nearA.pointA < nearB.pointB);
    assert.ok(nearB.pointB <= 179.9, `Expected pointB <= 179.9, got ${nearB.pointB}`);
  });

  it('detaches disconnected MIDI inputs and decrements deviceCount cleanly on USB unplug', () => {
    const removed = [];
    const inputA = {
      state: 'connected',
      addEventListener() {},
      removeEventListener(ev) { removed.push(ev); },
    };
    const inputsMap = new Map([['dev-1', inputA]]);
    let lastStatus = null;
    const bridge = new WebMidiStageBridge({ onStatus: (st) => { lastStatus = st; } });
    bridge.access = { inputs: inputsMap };
    bridge.active = true;

    bridge._bindAllInputs();
    assert.equal(lastStatus.deviceCount, 1);

    // Simulate USB MIDI unplug
    inputA.state = 'disconnected';
    bridge._bindAllInputs();
    assert.equal(lastStatus.deviceCount, 0);
    assert.deepEqual(removed, ['midimessage']);
  });

  it('redacts JSON cookies/tokens, Bearer headers, and 32-hex LAN sync tokens in crash diagnostics', () => {
    const raw =
      'Error at C:\\Users\\alice\\app.js: {"cookie":"MUSIC_U=secret123","token":"tok_abc"} Bearer eyJhbGciOi.123456 https://192.168.1.5:4321/sync/0123456789abcdef0123456789abcdef';
    const clean = sanitizeCrashText(raw);
    assert.doesNotMatch(clean, /alice|secret123|tok_abc|eyJhbGciOi|0123456789abcdef/);
    assert.match(clean, /<USER_HOME>/);
    assert.match(clean, /<REDACTED>/);
    assert.match(clean, /\/sync\/<REDACTED>/);
  });
});
