import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { estimateTrackEnergy, sortQueueByDjFlow } from '../public/js/dj-flow.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('dj-flow (v2.6.4) zero-cloud DJ energy-arc queue sequencer & v2.6.0 SHA-256 sync', () => {
  const tracks = [
    { uid: '1', title: 'Midnight Piano Lullaby', artist: 'A', bpm: 68 },
    { uid: '2', title: 'Supernova Club Remix', artist: 'B', bpm: 142 },
    { uid: '3', title: 'Sunset Walk', artist: 'C', bpm: 102 },
    { uid: '4', title: 'Starlight Trance Drop', artist: 'D', bpm: 158 },
    { uid: '5', title: 'Rainy Acoustic Drift', artist: 'E', bpm: 84 },
    { uid: '6', title: 'Neon Pulse Drive', artist: 'F', bpm: 124 },
  ];

  it('scores high-BPM/remix tracks significantly higher energy than ambient/piano ballads', () => {
    const calm = estimateTrackEnergy({ title: 'Rainy Piano Lullaby', duration: 360 });
    const peak = estimateTrackEnergy({ title: 'Supernova Club Remix', duration: 175 });
    assert.ok(peak > calm + 0.35, `expected peak (${peak}) >> calm (${calm})`);
    assert.ok(estimateTrackEnergy({ bpm: 150 }) > estimateTrackEnergy({ bpm: 75 }));
  });

  it('pins the active track at index 0 and sequences remaining tracks into an energy arc or wind-down', () => {
    const arc = sortQueueByDjFlow(tracks, 2, 'arc');
    assert.equal(arc.queue.length, tracks.length);
    assert.equal(arc.currentIndex, 0);
    assert.equal(arc.queue[0].uid, '3');
    // Peak track (uid '4', 158 BPM) lands near the climax (middle-to-late arc), not at index 1 or last
    const peakIdx = arc.queue.findIndex((t) => t.uid === '4');
    assert.ok(peakIdx >= 3 && peakIdx <= 4, `expected climax near index 3-4, got ${peakIdx}`);

    const wind = sortQueueByDjFlow(tracks, 0, 'wind_down');
    assert.equal(wind.queue[0].uid, '1');
    const restBpms = wind.queue.slice(1).map((t) => t.bpm);
    for (let i = 1; i < restBpms.length; i++) {
      assert.ok(restBpms[i - 1] >= restBpms[i], 'wind_down must descend monotonically by energy');
    }
  });

  it('verifies website/version.json is synced to >=2.6.0 and #btnDjSortQueue is wired into Player UI', () => {
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    assert.match(ver.version, /^(?:2\.(?:[6-9]|[1-9]\d+)|[3-9]\.\d+)\.\d+/);
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="btnDjSortQueue"/);
    assert.match(appJs, /sortQueueByDjFlow/);
  });
});
