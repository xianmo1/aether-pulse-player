import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ProviderCircuitBreaker } from '../server/circuit-breaker.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('circuit-breaker (v2.7.2) 3-state upstream music provider resilience & exponential cooldown', () => {
  it('opens circuit after N consecutive failures, fail-fasts during cooldown, and recovers in HALF_OPEN', async () => {
    let clock = 10_000;
    const cb = new ProviderCircuitBreaker({
      failureThreshold: 2,
      baseCooldownMs: 30_000,
      maxCooldownMs: 120_000,
      nowFn: () => clock,
    });

    const failFn = async () => {
      throw new Error('ETIMEDOUT');
    };
    await assert.rejects(() => cb.execute('audius', failFn), /ETIMEDOUT/);
    assert.equal(cb.getSnapshot().audius.state, 'CLOSED');

    await assert.rejects(() => cb.execute('audius', failFn), /ETIMEDOUT/);
    assert.equal(cb.getSnapshot().audius.state, 'OPEN');

    // Immediate call short-circuits in 0ms without invoking fn
    let invoked = false;
    await assert.rejects(
      () =>
        cb.execute('audius', async () => {
          invoked = true;
          return [];
        }),
      (err) => err.circuitOpen === true
    );
    assert.equal(invoked, false);
    assert.equal(cb.getSnapshot().audius.totalShortCircuits, 1);

    // Advance past cooldown -> HALF_OPEN probe succeeds -> returns to CLOSED
    clock += 31_000;
    const res = await cb.execute('audius', async () => ['ok']);
    assert.deepEqual(res, ['ok']);
    assert.equal(cb.getSnapshot().audius.state, 'CLOSED');
    assert.equal(cb.getSnapshot().audius.consecutiveFailures, 0);
  });

  it('doubles cooldown exponentially on repeated HALF_OPEN probe failures up to maxCooldownMs', async () => {
    let clock = 0;
    const cb = new ProviderCircuitBreaker({
      failureThreshold: 1,
      baseCooldownMs: 10_000,
      maxCooldownMs: 25_000,
      nowFn: () => clock,
    });

    await assert.rejects(() => cb.execute('kugou', async () => { throw new Error('503'); }));
    assert.equal(cb.getSnapshot().kugou.cooldownRemainSec, 10);

    clock += 10_000;
    await assert.rejects(() => cb.execute('kugou', async () => { throw new Error('503'); }));
    assert.equal(cb.getSnapshot().kugou.cooldownRemainSec, 20);

    clock += 20_000;
    await assert.rejects(() => cb.execute('kugou', async () => { throw new Error('503'); }));
    assert.equal(cb.getSnapshot().kugou.cooldownRemainSec, 25); // capped at maxCooldownMs
  });

  it('is wired into server/index.mjs search fan-out and /api/health snapshot', () => {
    const srv = fs.readFileSync(path.join(ROOT, 'server/index.mjs'), 'utf8');
    assert.match(srv, /import\s*\{\s*ProviderCircuitBreaker\s*\}\s*from\s*'\.\/circuit-breaker\.mjs'/);
    assert.match(srv, /providerBreaker\.execute/);
    assert.match(srv, /providerBreaker\.getSnapshot/);
  });
});
