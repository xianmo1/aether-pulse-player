import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractPcmWaveformPeaks,
  synthesizeMusicalWaveform,
} from '../public/js/waveform-peaks.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('waveform-a11y (v2.4.4) Liquid Glass waveform scrubber & keyboard accessibility audit', () => {
  it('extracts normalized bounded peaks from real PCM Float32Array buffers accurately', () => {
    const pcm = new Float32Array(4096);
    for (let i = 0; i < pcm.length; i++) {
      // Quiet first half, loud second half
      const gain = i < 2048 ? 0.1 : 0.9;
      pcm[i] = Math.sin(i * 0.15) * gain;
    }
    const peaks = extractPcmWaveformPeaks(pcm, 32);
    assert.equal(peaks.length, 32);
    for (const v of peaks) {
      assert.ok(Number.isFinite(v) && v >= 0.1199 && v <= 1.0001);
    }
    assert.ok(peaks[24] > peaks[4] * 2, 'Loud second half should peak clearly above quiet first half');
  });

  it('synthesizes deterministic musical-phrase waveform envelopes per track seed', () => {
    const a1 = synthesizeMusicalWaveform('netease:12345', 64);
    const a2 = synthesizeMusicalWaveform('netease:12345', 64);
    const b = synthesizeMusicalWaveform('qq:99999', 64);
    assert.equal(a1.length, 64);
    assert.deepEqual(Array.from(a1), Array.from(a2));
    assert.notDeepEqual(Array.from(a1), Array.from(b));
    for (const v of a1) assert.ok(v >= 0.14 && v <= 1.0);
  });

  it('enforces keyboard :focus-visible rings and ARIA live/slider semantics across player & website', () => {
    const playerHtml = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const playerCss = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    const webCss = fs.readFileSync(path.join(ROOT, 'website/styles.css'), 'utf8');

    assert.match(playerHtml, /id="waveformCanvas"/);
    assert.match(playerHtml, /id="progressTrack"[^>]*role="slider"/);
    assert.match(playerHtml, /id="toast"[^>]*role="status"[^>]*aria-live="polite"/);
    assert.match(playerCss, /:focus-visible/);
    assert.match(webCss, /:focus-visible/);
  });
});
