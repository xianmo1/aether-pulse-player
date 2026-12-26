import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  SHARE_LANDING_BASE,
  encodeShareLandingUrl,
  decodeShareLandingParams,
} from '../public/js/share-link.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('share-landing (v2.3.2) QR share card landing page & compact URL codec', () => {
  it('encodes and decodes track metadata, quote, theme & palette cleanly within QR byte budget', () => {
    const url = encodeShareLandingUrl({
      title: '星海脉动',
      artist: 'Aether',
      quote: '光在指尖聚成海',
      theme: 'vinyl',
      accentA: '#38dbff',
      accentB: '#f28fe0',
      preset: 'astrolabe',
    });
    assert.ok(url.startsWith(`${SHARE_LANDING_BASE}?`));
    assert.ok(url.length <= 160);

    const decoded = decodeShareLandingParams(url);
    assert.equal(decoded.title, '星海脉动');
    assert.equal(decoded.artist, 'Aether');
    assert.equal(decoded.accentA, '#38dbff');
    assert.equal(decoded.accentB, '#f28fe0');
    assert.equal(decoded.preset, 'astrolabe');
  });

  it('strips HTML/XSS payloads, rejects invalid hex colors & trims oversized inputs safely', () => {
    const url = encodeShareLandingUrl({
      title: '<script>alert(1)</script>Very Long Track Title '.repeat(5),
      artist: 'Evil<img src=x>',
      quote: 'A'.repeat(200),
      theme: 'bogus',
      accentA: 'javascript:evil',
      accentB: '#123456',
      preset: 'saturn;drop table',
    });
    assert.ok(url.length <= 160);
    const decoded = decodeShareLandingParams(url);
    assert.doesNotMatch(decoded.title, /[<>]/);
    assert.equal(decoded.accentA, '#52dbff');
    assert.equal(decoded.accentB, '#123456');
    assert.equal(decoded.theme, 'liquid');
  });

  it('verifies website/share.html exists with required interactive landing hooks & >=44px mobile buttons', () => {
    const html = fs.readFileSync(path.join(ROOT, 'website/share.html'), 'utf8');
    for (const id of ['shareAuraCanvas', 'shareTitle', 'shareArtist', 'shareQuote', 'btnLaunchStage', 'btnDownloadApp', 'btnCopyShareUrl', 'btnShareLocale']) {
      assert.match(html, new RegExp(`id="${id}"`));
    }
    assert.match(html, /min-height:\s*48px/);
    assert.match(html, /min-height:\s*44px/);
  });
});
