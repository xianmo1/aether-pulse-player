import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  STAGE_CHANNEL_NAME,
  buildStageSyncPacket,
  StageSyncBridge,
} from '../public/js/stage-sync-bridge.js';
import {
  spectrumBinsToChroma12,
  estimateMusicalKey,
} from '../public/js/key-estimator.js';
import { TapTempoTracker } from '../public/js/eq-profiles.js';
import { computeLocalListeningInsights } from '../public/js/listening-stats.js';

describe('v2.9.43 stage-sync zero-GC, cached key-estimator LUT & tap-tempo/insights guards', () => {
it('stage-sync-bridge: arithmetic 4-dp rounding, first broadcast at nowMs=0, and close() detaches onmessage', () => {
  const bins64 = new Float32Array(64);
  bins64[0] = 0.1234567;
  bins64[4] = 1.9;
  bins64[8] = NaN;
  const pkt = buildStageSyncPacket({
    presetId: 'aurora',
    lyricProgress: 0.67899,
    metrics: {
      bass: 0.987654,
      mid: -0.4,
      treble: 9.9,
      energy: NaN,
      beat: true,
      beatPulse: 1.54321,
      snare: false,
      snarePulse: 0.25,
      bins64,
    },
  });
  assert.equal(pkt.lyricProgress, 0.679);
  assert.equal(pkt.metrics.bass, 0.9877);
  assert.equal(pkt.metrics.mid, 0);
  assert.equal(pkt.metrics.treble, 1.5);
  assert.equal(pkt.metrics.energy, 0);
  assert.equal(pkt.metrics.beatPulse, 1.5432);
  assert.equal(pkt.metrics.bins16[0], 0.1235);
  assert.equal(pkt.metrics.bins16[1], 1);
  assert.equal(pkt.metrics.bins16[2], 0);

  // Stub BroadcastChannel to test initial nowMs=0 broadcast and close() listener cleanup
  const origBC = globalThis.BroadcastChannel;
  const created = [];
  class FakeBroadcastChannel {
    constructor(name) {
      this.name = name;
      this.onmessage = null;
      this.posted = [];
      this.closed = false;
      created.push(this);
    }
    postMessage(data) {
      this.posted.push(data);
    }
    close() {
      this.closed = true;
    }
  }
  globalThis.BroadcastChannel = FakeBroadcastChannel;
  try {
    const host = new StageSyncBridge({ role: 'host' });
    assert.equal(created[0].name, STAGE_CHANNEL_NAME);
    // Initial frame at nowMs = 0 must NOT be dropped by throttle
    assert.equal(host.broadcast({ presetId: 'supernova' }, 0), true);
    assert.equal(host.broadcast({ presetId: 'supernova' }, 16), false);
    assert.equal(host.broadcast({ presetId: 'supernova' }, 33), true);
    assert.equal(created[0].posted.length, 2);
    host.close();
    assert.equal(created[0].closed, true);

    const stage = new StageSyncBridge({ role: 'stage', onPacket: () => {} });
    assert.equal(typeof created[1].onmessage, 'function');
    stage.close();
    assert.equal(created[1].onmessage, null);
    assert.equal(created[1].closed, true);
  } finally {
    globalThis.BroadcastChannel = origBC;
  }
});

it('key-estimator: cached LUT matches exact pitch classes, reuses outChroma buffer, and tolerates NaN bins', () => {
  const sampleRate = 48000;
  const fftSize = 1024;
  const bins = new Float32Array(512);
  // A4 = 440 Hz -> bin ~ 440 / (48000/1024) = 9.386 -> bin 9 (421.875Hz -> G#), bin 10 (468.75Hz -> Bb)
  // C4 = 261.63 Hz -> bin ~ 5.58 -> bin 6 (281.25Hz), C5 = 523.25 Hz -> bin 11 (515.625Hz -> C)
  // E5 = 659.25 Hz -> bin 14 (656.25Hz -> E), G5 = 783.99 Hz -> bin 17 (796.875Hz -> G)
  bins[11] = 1.0; // C
  bins[14] = 0.9; // E
  bins[17] = 0.9; // G
  bins[20] = NaN;
  bins[21] = -5;

  const reused = new Float32Array(12);
  reused.fill(99);
  const c1 = spectrumBinsToChroma12(bins, sampleRate, fftSize, reused);
  assert.equal(c1, reused, 'should reuse caller outChroma buffer in place');
  assert.ok(c1[0] >= 0.99 && c1[4] >= 0.89 && c1[7] >= 0.89, 'C, E, G bins populated cleanly');
  assert.equal(c1[1], 0, 'previous garbage in outChroma must be zeroed');

  // Calling again with cached LUT yields identical vector
  const c2 = spectrumBinsToChroma12(bins, sampleRate, fftSize);
  for (let i = 0; i < 12; i++) assert.equal(c2[i], c1[i]);

  // NaN / negative entries inside chroma12 passed directly to estimateMusicalKey must not poison correlation
  const noisyChroma = [1.0, NaN, 0, -2, 0.9, 0, 0, 0.9, 0, 0, 0, 0];
  const est = estimateMusicalKey(noisyChroma);
  assert.equal(est.key, 'C');
  assert.equal(est.mode, 'major');
  assert.equal(est.camelot, '8B');
  assert.ok(Number.isFinite(est.confidence) && est.confidence > 0.5);
});

it('TapTempoTracker handles nowMs=0 & backward clock jumps; computeLocalListeningInsights deduplicates & filters placeholder artists', () => {
  const tracker = new TapTempoTracker();
  // Taps starting at nowMs = 0 (120 BPM = 500ms interval)
  const r1 = tracker.tap(0);
  assert.equal(r1.taps, 1);
  assert.equal(tracker.taps[0], 0);
  const r2 = tracker.tap(500);
  assert.equal(r2.bpm, 120);
  const r3 = tracker.tap(1000);
  assert.equal(r3.bpm, 120);
  assert.equal(r3.locked, true);

  // Backward clock jump must cleanly reset taps instead of poisoning intervals
  const rBack = tracker.tap(200);
  assert.equal(rBack.taps, 1);
  assert.equal(rBack.locked, false);
  const rRecover = tracker.tap(800); // 600ms = 100 BPM
  assert.equal(rRecover.bpm, 100);

  // Listening insights artist normalization & placeholder exclusion
  const insights = computeLocalListeningInsights({
    history: [
      { title: 'A', artist: '未知歌手', playCount: 10 },
      { title: 'B', artist: 'Unknown Artist', playCount: 8 },
      { title: 'C', artist: '本地歌手', playCount: 7 },
      { title: 'D', artist: 'Jay Chou', playCount: 3 },
      { title: 'E', artist: 'jay chou', playCount: 4 },
      { title: 'F', artist: 'Aether Pulse Studio', playCount: 20 },
    ],
    favorites: [
      { title: 'G', artist: 'JAY CHOU' },
      { title: 'H', artist: 'unknown' },
    ],
  });
  assert.equal(insights.topArtists.length, 1);
  assert.equal(insights.topArtists[0].name, 'Jay Chou');
  assert.equal(insights.topArtists[0].score, 9); // 3 + 4 + 2
});
});
