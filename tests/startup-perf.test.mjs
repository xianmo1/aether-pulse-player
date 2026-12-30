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
    assert.match(appSrc, /new WebGLParticleEngine\(glCanvas,\s*\{[^}]*deferInit:\s*true/);
    assert.match(bootBody, /setTimeout\(startParticlesDeferred,\s*\d+\)/);
    assert.match(appSrc, /function schedulePacedFrame\(/);
    assert.match(appSrc, /particles\.queueCoverPointCloud\(/);
    assert.match(appSrc, /const IDLE_STOP_MS = 3500;/);
    assert.match(appSrc, /window\.addEventListener\('blur'/);
    assert.match(appSrc, /function stopRenderLoop\(/);
    assert.match(appSrc, /const activeTargetFps =/);

    const peSrc = fs.readFileSync(path.join(ROOT, 'public/js/particle-engine.js'), 'utf8');
    assert.match(peSrc, /KHR_parallel_shader_compile/);
    assert.match(peSrc, /COMPLETION_STATUS_KHR/);
    assert.match(peSrc, /uniform float uStartupFade;/);
    assert.doesNotMatch(peSrc, /for \(int pass = 0; pass < 2; pass\+\+\)/);

    const stylesSrc = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    const blurMatch = stylesSrc.match(/--glass-blur:\s*(\d+)px/);
    assert.ok(blurMatch && Number(blurMatch[1]) <= 20, 'Default --glass-blur must stay <= 20px');
    assert.match(stylesSrc, /body\[data-perf-tier="battery_guard"\][\s\S]*backdrop-filter:\s*none\s*!important/);
  });
});
