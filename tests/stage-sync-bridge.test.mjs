import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  STAGE_CHANNEL_NAME,
  buildStageSyncPacket,
  expandBins16To64,
  parseStageSyncPacket,
} from '../public/js/stage-sync-bridge.js';

describe('stage-sync-bridge (v2.0.0) dual-monitor BroadcastChannel visual sync', () => {
  it('builds bounded, sanitized stage packets and interpolates bins16 cleanly back to bins64', () => {
    const bins64 = new Float32Array(64);
    for (let i = 0; i < 64; i++) bins64[i] = i / 63;

    const pkt = buildStageSyncPacket({
      presetId: 'jellyfish',
      cameraMode: 'orbit',
      track: { uid: 't1', title: '星海脉动', artist: 'Aether' },
      lyricText: '此刻宇宙与你同频共振',
      lyricProgress: 0.62,
      metrics: { bass: 0.85, mid: 0.44, treble: 0.31, energy: 0.72, beat: true, beatPulse: 1.1, bins64 },
    });

    assert.equal(pkt.v, 2);
    assert.equal(pkt.presetId, 'jellyfish');
    assert.equal(pkt.metrics.bins16.length, 16);
    assert.equal(STAGE_CHANNEL_NAME, 'aether_pulse_stage_v2');

    const parsed = parseStageSyncPacket(pkt);
    assert.ok(parsed.metrics.bins64 instanceof Float32Array);
    assert.equal(parsed.metrics.bins64.length, 64);
    assert.ok(parsed.metrics.bins64[63] > parsed.metrics.bins64[0]);
  });

  it('rejects malformed or wrong-version packets safely without throwing', () => {
    assert.equal(parseStageSyncPacket(null), null);
    assert.equal(parseStageSyncPacket({ v: 1 }), null);
    assert.equal(expandBins16To64([]).length, 64);
  });
});
