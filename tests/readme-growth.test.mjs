import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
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

    // Step 24 anti-regression: no historical V1.7 watermark & no 140ms cross-fade frames
    const genSrc = fs.readFileSync(path.join(ROOT, 'scripts/generate-readme-gif.mjs'), 'utf8');
    assert.doesNotMatch(genSrc, /V1\.7/i, 'generate-readme-gif.mjs must not emit V1.7 watermark');

    const sha16 = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 16);
    const lyricBuf = fs.readFileSync(path.join(ROOT, 'docs/preview-lyric-video.gif'));
    const webLyricBuf = fs.readFileSync(path.join(ROOT, 'website/assets/preview-lyric-video.gif'));
    assert.equal(lyricBuf.subarray(0, 6).toString('ascii'), 'GIF89a');
    assert.equal(lyricBuf.readUInt16LE(6), 320);
    assert.equal(lyricBuf.readUInt16LE(8), 568);
    assert.ok(lyricBuf.length <= 2.0 * 1024 * 1024, 'preview-lyric-video.gif must stay <= 2.0 MB');
    assert.ok(lyricBuf.equals(webLyricBuf), 'docs/ and website/assets/ preview-lyric-video.gif must match');
    assert.notEqual(sha16(lyricBuf), '783067ca2e9b444d', 'old V1.7 watermarked preview-lyric-video.gif must not return');

    const webDemoBuf = fs.readFileSync(path.join(ROOT, 'website/assets/demo-stage-worlds.gif'));
    assert.equal(demoBuf.readUInt16LE(6), 640);
    assert.equal(demoBuf.readUInt16LE(8), 360);
    assert.ok(demoBuf.length <= 2.0 * 1024 * 1024, 'demo-stage-worlds.gif must stay <= 2.0 MB');
    assert.ok(demoBuf.equals(webDemoBuf), 'docs/ and website/assets/ demo-stage-worlds.gif must match');
    assert.notEqual(sha16(demoBuf), 'bc73a2851e48a2f5', 'old cross-fade demo-stage-worlds.gif must not return');
    const demoDelaysMs = [];
    for (let i = 0; i < demoBuf.length - 7; i++) {
      if (demoBuf[i] === 0x21 && demoBuf[i + 1] === 0xf9 && demoBuf[i + 2] === 0x04) {
        demoDelaysMs.push(demoBuf.readUInt16LE(i + 4) * 10);
      }
    }
    assert.equal(demoDelaysMs.length, 6, 'demo-stage-worlds.gif must contain exactly 6 crisp frames');
    assert.ok(demoDelaysMs.every((d) => d >= 500), `demo-stage-worlds.gif must not contain short cross-fade frames: ${demoDelaysMs.join(',')}`);
  });
});
