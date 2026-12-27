import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PointerGravityField } from '../public/js/pointer-gravity.js';
import { MoodPaletteTracker, estimateSpectralMode } from '../public/js/mood-palette.js';
import { AdaptivePerfGovernor } from '../public/js/perf-governor.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.33 WebGL FBO VRAM reclaim, pointer edge-zero fix & mood/perf-governor hygiene', () => {
  it('honors normX=0 / normY=0 screen edges in PointerGravityField and clears stuck state via cancelCharge()', () => {
    const pf = new PointerGravityField();
    pf.move(0, 0, 100);
    assert.equal(pf.tx, 0, 'normX=0 must stay at left edge 0, not snap to 0.5');
    assert.equal(pf.ty, 1, 'normY=0 must map to WebGL top edge 1, not 0.5');

    pf.beginCharge(0, 1, 200);
    pf.step(0.05, 250);
    assert.equal(pf.charging, true);
    assert.ok(pf.charge > 0);
    pf.cancelCharge();
    assert.equal(pf.charging, false);
    assert.equal(pf.charge, 0);
  });

  it('allows immediate initial mood switch at startup (nowMs < cooldown) and clears streaks during throttledMode', () => {
    const tracker = new MoodPaletteTracker({ switchCooldownMs: 2400 });
    // High-BPM bright input at nowMs = 500 (< 2400ms cooldown) should switch immediately on first activation
    const brightBins = new Float32Array(64);
    for (let i = 40; i < 64; i++) brightBins[i] = 0.9;
    const spec = estimateSpectralMode(brightBins);
    assert.equal(spec.mode, 'major');
    const res = tracker.update(500, { bins64: brightBins, energy: 0.85, bpmHint: 132 });
    assert.equal(res.changed, true);
    assert.equal(res.mood.id, 'euphoric');

    // AdaptivePerfGovernor must reset partial lowStreak when throttledMode occurs so tab wake-up doesn't false-downshift
    const gov = new AdaptivePerfGovernor({ initialTier: 'ultra', downshiftFps: 36, downshiftStreakNeeded: 3 });
    gov.sample(28, 1000);
    gov.sample(28, 1500);
    assert.equal(gov.lowStreak, 2);
    gov.sample(10, 2000, { throttledMode: true });
    assert.equal(gov.lowStreak, 0);
    const afterWake = gov.sample(28, 2500);
    assert.equal(afterWake.changed, false);
    assert.equal(afterWake.tier, 'ultra');
  });

  it('reclaims Ping-Pong FBO VRAM on setFluidTrailsEnabled(false) and disposes WebGL resources on pagehide', () => {
    const peSrc = fs.readFileSync(path.join(ROOT, 'public/js/particle-engine.js'), 'utf8');
    assert.match(peSrc, /_releaseTrailBuffers\(\)/);
    assert.match(peSrc, /setFluidTrailsEnabled\(flag\)[\s\S]{0,450}this\._releaseTrailBuffers\(\)/);
    assert.match(peSrc, /dispose\(\)[\s\S]{0,800}gl\.deleteBuffer[\s\S]{0,400}gl\.deleteProgram/);

    const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appSrc, /pagehide[\s\S]{0,1100}particles\?\.dispose\?\.\(\)/);
  });
});
