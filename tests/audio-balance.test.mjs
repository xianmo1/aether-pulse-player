import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  clampBalancePan,
  computeStereoBalanceGains,
  normalizeOutputDevices,
} from '../public/js/audio-balance.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('audio-balance (v2.6.3) constant-headroom L/R stereo balance & output sink switcher', () => {
  it('provides exact unity bypass at center and smooth clipping-free cosine attenuation on L/R pan', () => {
    const center = computeStereoBalanceGains(0.01); // inside deadzone -> snaps to 0
    assert.equal(center.pan, 0);
    assert.equal(center.left, 1);
    assert.equal(center.right, 1);
    assert.equal(center.label, '居中 C');

    const hardLeft = computeStereoBalanceGains(-1.5);
    assert.equal(hardLeft.pan, -1);
    assert.equal(hardLeft.left, 1);
    assert.equal(hardLeft.right, 0);
    assert.equal(hardLeft.label, '左 L100%');

    const midRight = computeStereoBalanceGains(0.5);
    assert.equal(midRight.right, 1);
    assert.ok(midRight.left > 0.70 && midRight.left < 0.72, `cos(pi/4) ~ 0.7071, got ${midRight.left}`);
    assert.equal(midRight.label, '右 R50%');

    assert.equal(clampBalancePan(NaN), 0);
  });

  it('normalizes and deduplicates Web Audio output devices with a clean system-default fallback', () => {
    const normalized = normalizeOutputDevices([
      { kind: 'audioinput', deviceId: 'mic1', label: 'Built-in Mic' },
      { kind: 'audiooutput', deviceId: 'default', label: 'Default' },
      { kind: 'audiooutput', deviceId: 'dac-1', label: 'USB Hi-Fi DAC' },
      { kind: 'audiooutput', deviceId: 'dac-1', label: 'Duplicate DAC' },
      { kind: 'audiooutput', deviceId: 'bt-2', label: '' },
    ]);
    assert.equal(normalized.length, 3);
    assert.equal(normalized[0].deviceId, '');
    assert.equal(normalized[1].deviceId, 'dac-1');
    assert.equal(normalized[1].label, 'USB Hi-Fi DAC');
    assert.equal(normalized[2].label, '音频输出设备 #1');
  });

  it('is wired into audio-engine.js, public/index.html, and app.js', () => {
    const eng = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(eng, /setChannelBalance\(/);
    assert.match(eng, /setOutputSinkId\(/);
    assert.match(html, /id="balanceSlider"/);
    assert.match(html, /id="audioOutputSelect"/);
    assert.match(appJs, /setChannelBalance/);
  });
});
