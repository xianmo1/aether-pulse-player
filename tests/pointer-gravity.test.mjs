import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { PointerGravityField } from '../public/js/pointer-gravity.js';

describe('pointer-gravity (v1.7.5) vortex velocity, dwell orbit & singularity charge burst', () => {
  it('ramps dwell orbit after stillness and decays smoothly when pointer moves', () => {
    const field = new PointerGravityField({ dwellDelayMs: 300 });
    field.move(0.5, 0.5, 1000);
    // Still moving/just moved -> dwell stays 0
    let st = field.step(0.016, 1100);
    assert.equal(st.dwell, 0);

    // Pause > 300ms -> dwell orbit ramps up cleanly
    for (let i = 0; i < 30; i++) {
      st = field.step(0.02, 1350 + i * 20);
    }
    assert.ok(st.dwell > 0.65, `expected dwell orbit > 0.65, got ${st.dwell}`);

    // Sudden movement breaks dwell smoothly and registers swirl velocity
    field.move(0.75, 0.4, 2100);
    assert.ok(Math.abs(field.vx) > 0.05);
  });

  it('builds singularity charge on hold and releases amplified starburst power', () => {
    const field = new PointerGravityField({ maxChargeSec: 1.0 });
    // Quick tap burst
    field.beginCharge(0.3, 0.4, 1000);
    field.step(0.016, 1016);
    const tap = field.releaseCharge();
    assert.ok(tap.burstPower >= 1.05 && tap.burstPower < 1.2);

    // Full 1-second hold singularity charge
    field.beginCharge(0.6, 0.3, 2000);
    for (let i = 0; i < 65; i++) {
      field.step(0.016, 2000 + i * 16);
    }
    assert.ok(field.charge > 0.95, `expected full charge, got ${field.charge}`);
    const superBurst = field.releaseCharge();
    assert.ok(superBurst.burstPower > 2.35, `expected amplified burst > 2.35, got ${superBurst.burstPower}`);
    assert.equal(field.charge, 0);
  });
});
