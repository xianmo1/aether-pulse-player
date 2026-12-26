import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import {
  HARMONY_MODES,
  generateHarmoniousPalette,
  buildCustomPaletteFromHex,
  relativeLuminance,
} from '../public/js/palette-studio.js';

describe('palette-studio (v2.0.1) harmonious 3-stop nebula palette generator', () => {
  it('generates luminous, distinct 3-color palettes across all 4 color-theory harmony modes', () => {
    for (const mode of HARMONY_MODES) {
      const p = generateHarmoniousPalette(205, mode);
      assert.equal(p.rgb.length, 3);
      assert.equal(p.hex.length, 3);
      for (let i = 0; i < 3; i++) {
        assert.match(p.hex[i], /^#[0-9a-f]{6}$/);
        // Must have sufficient luminance to glow crisply on deep #040712 cosmic canvas
        assert.ok(relativeLuminance(p.rgb[i]) > 0.12, `${mode}[${i}] too dark`);
      }
      assert.notEqual(p.hex[0], p.hex[1]);
      assert.notEqual(p.hex[1], p.hex[2]);
    }
  });

  it('parses valid 3-stop hex strings into normalized RGB arrays and rejects malformed input', () => {
    const ok = buildCustomPaletteFromHex('#52dbff', '#9473ff', '#f28fe0');
    assert.ok(ok);
    assert.equal(ok.hex[0], '#52dbff');
    assert.ok(ok.rgb[0][2] === 1);
    assert.equal(buildCustomPaletteFromHex('not-a-color', '#112233', '#445566'), null);
  });
});
