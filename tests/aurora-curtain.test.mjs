import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { sampleAuroraCurtainPoint } from '../public/js/aurora-curtain.js';

describe('aurora-curtain (v2.1.4) 17th particle universe Auroral Solar Curtain Ribbon', () => {
  it('stretches magnetic aurora filaments vertically upward as altitude v increases from 0 to 1', () => {
    const low = sampleAuroraCurtainPoint(1, 0.5, 0.05, { time: 1.2, bass: 0.2, specVal: 0.3 });
    const high = sampleAuroraCurtainPoint(1, 0.5, 0.95, { time: 1.2, bass: 0.2, specVal: 0.3 });
    assert.ok(high.pos[1] > low.pos[1] + 1.2, `expected vertical curtain height > 1.2 (${low.pos[1]} -> ${high.pos[1]})`);
    assert.ok(high.pos.every(Number.isFinite));
  });

  it('expands curtain crown altitude dynamically under FFT spectrum energy across all 3 sheets', () => {
    for (let sheet = 0; sheet < 3; sheet++) {
      const calm = sampleAuroraCurtainPoint(sheet, 0.35, 1.0, { time: 2.0, bass: 0, specVal: 0 });
      const peak = sampleAuroraCurtainPoint(sheet, 0.35, 1.0, { time: 2.0, bass: 0.6, specVal: 0.9 });
      assert.ok(peak.pos[1] > calm.pos[1] + 0.8, `sheet ${sheet} should flare higher on FFT peaks`);
    }
  });
});
