import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { WebsiteAudioSynth, DEMO_WORLDS } from '../website/audio-synth.js';
import { blendAutoEqWithUserEq } from '../public/js/headphone-autoeq.js';
import { linearToDb, AudioTelemetryMeter } from '../public/js/audio-meter.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.37 WebsiteAudioSynth buffer cache/mic-race/dispose, AutoEQ NaN guard, zero-alloc meter & route-ping safety', () => {
  it('stops late-arriving getUserMedia stream if stopMicInput() or dispose() ran mid-prompt and reuses metrics object', async () => {
    const synth = new WebsiteAudioSynth();
    let resolveStream;
    const stoppedTracks = [];
    const fakeStream = {
      getTracks: () => [{ stop: () => stoppedTracks.push('stopped') }],
    };
    const origNav = globalThis.navigator;
    const origWin = globalThis.window;
    let closedCtx = false;
    try {
      Object.defineProperty(globalThis, 'window', {
        configurable: true,
        value: {
          AudioContext: class FakeAC {
            constructor() {
              this.sampleRate = 48000;
              this.currentTime = 0;
              this.state = 'running';
              this.destination = {};
            }
            createGain() { return { gain: { value: 1, setTargetAtTime() {} }, connect() {} }; }
            createAnalyser() { return { fftSize: 256, smoothingTimeConstant: 0.78, frequencyBinCount: 128, connect() {} }; }
            createDelay() { return { delayTime: { value: 0 }, connect() {} }; }
            createBuffer(_ch, len) { return { getChannelData: () => new Float32Array(len) }; }
            createConvolver() { return { buffer: null, connect() {} }; }
            createMediaStreamDestination() { return { stream: {} }; }
            createMediaStreamSource() { return { connect() {}, disconnect() {} }; }
            close() { closedCtx = true; return Promise.resolve(); }
          },
        },
      });
      Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: {
          mediaDevices: {
            getUserMedia: () => new Promise((r) => { resolveStream = r; }),
          },
        },
      });

      const pending = synth.toggleMicInput();
      assert.ok(synth._snareBuf && synth._hatBuf, 'snare & hi-hat noise buffers should be pre-allocated once');
      synth.stopMicInput();
      resolveStream(fakeStream);
      const started = await pending;
      assert.equal(started, false, 'cancelled mic prompt must not activate mic');
      assert.equal(stoppedTracks.length, 1, 'late-arriving mic track must be immediately stopped');

      const m1 = synth.sampleMetrics(0.016);
      const m2 = synth.sampleMetrics(0.016);
      assert.equal(m1, m2, 'sampleMetrics must reuse pre-allocated output object at 60 FPS');

      synth.dispose();
      assert.equal(closedCtx, true, 'dispose() must close AudioContext');
      assert.equal(synth.ctx, null);
    } finally {
      Object.defineProperty(globalThis, 'navigator', { configurable: true, value: origNav });
      Object.defineProperty(globalThis, 'window', { configurable: true, value: origWin });
    }
    assert.ok(DEMO_WORLDS[2].lyrics.some((l) => l.text.includes('四百余项')), 'website demo lyric reflects 400+ tests');
  });

  it('prevents NaN strength/userGains from corrupting EQ bands in blendAutoEqWithUserEq and avoids toFixed in audio-meter', () => {
    const safeNan = blendAutoEqWithUserEq([NaN, 1, 'bad', 0, -2], 'hd600', NaN);
    assert.equal(safeNan.every((v) => Number.isFinite(v)), true);
    assert.equal(safeNan[0], 4.0);
    assert.equal(blendAutoEqWithUserEq([0, 0, 0, 0, 0], 'hd600', 0)[0], 0);

    assert.equal(linearToDb(NaN), -60);
    assert.equal(linearToDb(1, NaN), 0);
    const meter = new AudioTelemetryMeter();
    const out = meter.update(0.016, { energy: 0.5, bass: 0.4, mid: 0.2, treble: 0.1 });
    assert.ok(Number.isFinite(out.rmsDb) && Number.isFinite(out.peakDb));
    const meterSrc = fs.readFileSync(path.join(ROOT, 'public/js/audio-meter.js'), 'utf8');
    assert.equal(meterSrc.includes('.toFixed('), false, 'audio-meter hot loop must not allocate .toFixed() strings');
  });

  it('guards btnPingRoutes against concurrent re-entrancy, syncs shaSumsLink from version.json tag, and closes DownloadCeremony on Escape', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');
    assert.match(mainSrc, /if \(routePingInFlight\) return;/);
    assert.match(mainSrc, /startManualSeq === routeManualOverrideSeq/);
    assert.match(mainSrc, /releases\/download\/\$\{data\.tag\}\/SHA256SUMS\.txt/);
    assert.match(mainSrc, /e\.key === 'Escape' && ceremony\?\.active/);
  });
});
