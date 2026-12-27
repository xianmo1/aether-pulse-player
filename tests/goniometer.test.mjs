import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computePhaseCorrelation,
  projectGoniometerPoint,
} from '../public/js/goniometer.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('goniometer (v2.6.5) studio Lissajous stereo vectorscope & phase correlation', () => {
  it('computes +1 correlation for pure mono, -1 for inverted anti-phase, and 0 for uncorrelated quadrature stereo', () => {
    const N = 256;
    const sine = new Float32Array(N);
    const cos = new Float32Array(N);
    const negSine = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const a = (2 * Math.PI * i * 4) / N;
      sine[i] = Math.sin(a) * 0.6;
      cos[i] = Math.cos(a) * 0.6;
      negSine[i] = -sine[i];
    }

    const mono = computePhaseCorrelation(sine, sine);
    assert.equal(mono.correlation, 1);
    assert.equal(mono.widthRatio, 0);
    assert.equal(mono.status, '单声道居中');

    const anti = computePhaseCorrelation(sine, negSine);
    assert.equal(anti.correlation, -1);
    assert.equal(anti.widthRatio, 1);
    assert.equal(anti.status, '反相预警');

    const wide = computePhaseCorrelation(sine, cos);
    assert.ok(Math.abs(wide.correlation) < 0.05, `quadrature L/R should have ~0 correlation, got ${wide.correlation}`);
    assert.ok(wide.widthRatio > 0.45 && wide.widthRatio < 0.55);
  });

  it('projects pure mono onto the vertical Mid axis (x=0) and anti-phase onto horizontal Side axis (y=0)', () => {
    const monoPt = projectGoniometerPoint(0.7, 0.7);
    assert.equal(monoPt.x, 0);
    assert.ok(monoPt.y > 0.98);

    const sidePt = projectGoniometerPoint(-0.7, 0.7);
    assert.equal(sidePt.y, 0);
    assert.ok(sidePt.x > 0.98);
  });

  it('is wired into audio-engine.js, kinetic-overlay.js, public/index.html (#chkGoniometer), and app.js', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const eng = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    const vfx = fs.readFileSync(path.join(ROOT, 'public/js/kinetic-overlay.js'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="chkGoniometer"/);
    assert.match(eng, /getStereoScopeFrames\(/);
    assert.match(vfx, /renderGoniometerOverlay/);
    assert.match(appJs, /chkGoniometer/);
  });
});
