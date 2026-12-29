import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('readme-growth (v2.4.0) animated hero banner, badges & bilingual onboarding', () => {
  it('provides a valid self-contained animated SVG hero banner with zero external requests', () => {
    const svg = fs.readFileSync(path.join(ROOT, 'docs/hero-banner.svg'), 'utf8');
    assert.match(svg, /<svg\b[^>]+viewBox="0 0 1200 320"/);
    assert.match(svg, /AETHER PULSE/);
    assert.match(svg, /<animateTransform\b/);
    assert.match(svg, /<animate\b/);
    assert.doesNotMatch(
      svg.replace('http://www.w3.org/2000/svg', ''),
      /https?:\/\//i,
      'Hero SVG must stay 100% self-contained with zero external URLs'
    );
  });

  it('embeds animated banner, shields badges, demo GIF, share landing link & English overview in README.md', () => {
    const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    assert.match(readme, /docs\/hero-banner\.svg/);
    assert.match(readme, /docs\/preview-lyric-video\.gif/);
    assert.match(readme, /docs\/demo-stage-worlds\.gif/);
    assert.match(readme, /img\.shields\.io/);
    assert.match(readme, /English Overview/);
    assert.match(readme, /share\.html/);

    const demoPath = path.join(ROOT, 'docs/demo-stage-worlds.gif');
    assert.ok(fs.existsSync(demoPath), 'docs/demo-stage-worlds.gif must exist');
    const demoBuf = fs.readFileSync(demoPath);
    assert.equal(demoBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
    assert.ok(demoBuf.readUInt16LE(6) >= 480, 'demo GIF width must be >= 480');
    assert.ok(demoBuf.readUInt16LE(8) >= 270, 'demo GIF height must be >= 270');
    assert.ok(demoBuf.length <= 2.5 * 1024 * 1024, 'demo GIF must stay <= 2.5 MB');
  });
});
