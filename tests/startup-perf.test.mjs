import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BootProfiler, scheduleIdleBootTask } from '../public/js/boot-profiler.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('startup-perf (v2.2.8) non-blocking first-frame boot profiler & idle deferral', () => {
  it('records monotonically ordered startup milestones accurately', () => {
    let t = 100;
    const profiler = new BootProfiler(() => t);
    t = 112.5;
    profiler.mark('first_frame');
    t = 165.0;
    profiler.mark('state_hydrated');
    const s = profiler.summary();
    assert.equal(s.firstFrameMs, 12.5);
    assert.equal(s.stateHydratedMs, 65);
    assert.ok(s.firstFrameMs < s.stateHydratedMs);
  });

  it('uses requestIdleCallback when available and supports clean cancellation', () => {
    let scheduled = null;
    let cancelledId = null;
    const fakeScheduler = {
      requestIdleCallback(fn, opts) {
        scheduled = { fn, opts };
        return 77;
      },
      cancelIdleCallback(id) {
        cancelledId = id;
      },
    };
    let ran = 0;
    const cancel = scheduleIdleBootTask(() => { ran += 1; }, { timeoutMs: 900, scheduler: fakeScheduler });
    assert.ok(scheduled);
    assert.equal(scheduled.opts.timeout, 900);
    cancel();
    assert.equal(cancelledId, 77);
    scheduled.fn();
    assert.equal(ran, 0);
  });

  it('verifies public/js/app.js paints first frame before awaiting remote state hydration', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    const bootIdx = appSrc.indexOf('async function boot()');
    assert.ok(bootIdx > 0);
    const bootBody = appSrc.slice(bootIdx);
    const rafIdx = bootBody.indexOf('scheduleNextFrame()');
    const fetchStateIdx = bootBody.indexOf('fetchInitialState()');
    assert.ok(rafIdx > 0 && fetchStateIdx > 0);
    assert.ok(rafIdx < fetchStateIdx, 'First render frame must be scheduled BEFORE awaiting fetchInitialState()');
    assert.match(bootBody, /scheduleIdleBootTask\(/);
    assert.match(bootBody, /probeWebGpuCapability\(/);
  });
});
