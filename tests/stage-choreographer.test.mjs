import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { StageChoreographer, SECTION_PROFILES } from '../public/js/stage-choreographer.js';

describe('stage-choreographer (v1.8.8) real-time musical section auto-director', () => {
  it('transitions from calm verse to chorus drop on sustained energy spike + kick and respects cooldown', () => {
    const dir = new StageChoreographer({ switchCooldownMs: 5000 });
    let now = 1000;

    // 4 seconds of quiet verse establishes low long-term baseline
    for (let i = 0; i < 80; i++) {
      now += 50;
      dir.update(now, 0.05, { energy: 0.18, bass: 0.14, beat: false, snare: false });
    }
    assert.equal(dir.section, 'calm');

    // Sudden chorus drop with strong energy & bass kick
    let dropEvent = null;
    for (let i = 0; i < 30; i++) {
      now += 50;
      const res = dir.update(now, 0.05, { energy: 0.78, bass: 0.65, beat: i % 4 === 0, snare: false });
      if (res.changed && res.section === 'drop') {
        dropEvent = res;
        break;
      }
    }
    assert.ok(dropEvent, 'should detect chorus drop section');
    assert.ok(SECTION_PROFILES.drop.presets.includes(dropEvent.recommendedPreset));
    assert.equal(dropEvent.recommendedCamera, 'beat_snap');
    assert.ok(dropEvent.burstIntensity >= 1.5);

    // Immediately dropping energy within cooldown must NOT thrash back to calm
    const duringCooldown = dir.update(now + 1000, 0.05, { energy: 0.05, bass: 0.02, beat: false, snare: false });
    assert.equal(duringCooldown.changed, false);
    assert.equal(duringCooldown.section, 'drop');
  });

  it('detects snare-driven buildup sections and recommends orbital camera & portal/blackhole formations', () => {
    const dir = new StageChoreographer({ switchCooldownMs: 3000 });
    let now = 5000;
    let buildupHit = null;
    for (let i = 0; i < 20; i++) {
      now += 100;
      const res = dir.update(now, 0.1, { energy: 0.4, bass: 0.25, beat: false, snare: i % 2 === 0 });
      if (res.changed && res.section === 'buildup') {
        buildupHit = res;
        break;
      }
    }
    assert.ok(buildupHit, 'should trigger buildup on dense snare roll');
    assert.ok(SECTION_PROFILES.buildup.presets.includes(buildupHit.recommendedPreset));
    assert.equal(buildupHit.recommendedCamera, 'orbit');
  });
});
