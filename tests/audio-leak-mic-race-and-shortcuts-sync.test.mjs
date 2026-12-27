import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { AmbientSoundscapeMixer } from '../public/js/ambient-mixer.js';
import { BinauralBeatEngine } from '../public/js/binaural-beats.js';
import { LiveMicAudioInput } from '../public/js/live-mic-input.js';
import { KEYBOARD_SHORTCUTS } from '../public/js/listening-stats.js';
import { sanitizeTrackForSession } from '../public/js/session-resume.js';

function createMockAudioCtx() {
  let stopped = 0;
  let disconnected = 0;
  const param = () => ({
    value: 0,
    setValueAtTime() {},
    setTargetAtTime() {},
    cancelScheduledValues() {},
  });
  return {
    sampleRate: 4800,
    currentTime: 1,
    get counts() { return { stopped, disconnected }; },
    createBuffer(ch, len) {
      const chans = Array.from({ length: ch }, () => new Float32Array(len));
      return { getChannelData: (i) => chans[i] };
    },
    createBufferSource() {
      return {
        buffer: null,
        loop: false,
        connect() {},
        start() {},
        stop() { stopped += 1; },
        disconnect() { disconnected += 1; },
      };
    },
    createBiquadFilter() {
      return { type: 'lowpass', frequency: param(), Q: param(), connect() {}, disconnect() { disconnected += 1; } };
    },
    createGain() {
      return { gain: param(), connect() {}, disconnect() { disconnected += 1; } };
    },
    createChannelMerger() {
      return { connect() {}, disconnect() { disconnected += 1; } };
    },
    createOscillator() {
      return { type: 'sine', frequency: param(), connect() {}, start() {}, stop() { stopped += 1; }, disconnect() { disconnected += 1; } };
    },
  };
}

describe('Ambient/Binaural teardown, LiveMic race guard, shortcuts & session blob-cover strip (v2.9.22)', () => {
  it('tears down muted ambient channels instead of looping idle buffers forever, and supports dispose()', async () => {
    const ctx = createMockAudioCtx();
    const mixer = new AmbientSoundscapeMixer();
    mixer.attach(ctx, {});
    mixer.setLevel('rain', 0.25);
    assert.equal(mixer.channels.has('rain'), true);

    mixer.setLevel('rain', 0);
    await new Promise((r) => setTimeout(r, 310));
    assert.equal(mixer.channels.has('rain'), false);
    assert.equal(ctx.counts.stopped, 1);
    assert.ok(ctx.counts.disconnected >= 3);

    mixer.setLevel('vinyl', 0.2);
    mixer.dispose();
    assert.equal(mixer.channels.size, 0);
  });

  it('disconnects binaural merger & oscillators cleanly on off/dispose without leaking AudioNodes', () => {
    const ctx = createMockAudioCtx();
    const bin = new BinauralBeatEngine();
    bin.attach(ctx, {});
    bin.setMode('alpha');
    assert.ok(bin.merger);
    bin.dispose();
    assert.equal(bin.oscL, null);
    assert.equal(bin.oscR, null);
    assert.equal(bin.merger, null);
    assert.equal(ctx.counts.stopped, 2);
    assert.ok(ctx.counts.disconnected >= 4);
  });

  it('immediately stops late-arriving getUserMedia tracks if LiveMicAudioInput.stop() ran during permission prompt', async () => {
    const prevNav = globalThis.navigator;
    let resolveMedia;
    let trackStopped = 0;
    try {
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          mediaDevices: {
            getUserMedia: () => new Promise((resolve) => { resolveMedia = resolve; }),
          },
        },
      });
      const mic = new LiveMicAudioInput();
      const startPromise = mic.start({});
      mic.stop(); // user cancels before browser grants mic
      resolveMedia({
        getTracks: () => [{ stop() { trackStopped += 1; } }],
      });
      const started = await startPromise;
      assert.equal(started, false);
      assert.equal(mic.active, false);
      assert.equal(trackStopped, 1, 'late-arriving mic track must be stopped immediately');
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: prevNav });
    }
  });

  it('keeps KEYBOARD_SHORTCUTS synced with universes 21-25 & Ctrl/Cmd+K and strips blob: covers in session-resume', () => {
    const keys = KEYBOARD_SHORTCUTS.map((s) => s.key);
    for (const k of ['Y', 'R', 'V', 'F', 'M']) {
      assert.ok(keys.includes(k), `missing universe shortcut ${k}`);
    }
    assert.ok(keys.some((k) => /K/i.test(k) && /Ctrl/i.test(k)), 'missing Ctrl/Cmd+K shortcut');

    const clean = sanitizeTrackForSession({
      platform: 'local_lib',
      id: 'f1',
      title: 'FLAC Track',
      cover: 'blob:http://127.0.0.1:3920/dead-uuid',
    });
    assert.ok(clean);
    assert.equal(clean.cover, '', 'ephemeral blob: cover URLs must not persist across restarts');
  });
});
