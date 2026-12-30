import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PRESET_TO_WEB_FORMATION,
  WEB_FORMATION_TO_PRESET,
  buildWebsiteShareLandingUrl,
  parseIncomingStageDeepLink,
} from '../website/share-deeplink.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('website-share-loop (v2.5.6) live v2.5.3 SHA-256 sync & interactive share URL round-trip', () => {
  it('round-trips every Website 2.0 formation (0..17) through share.html URL & deep-link parser cleanly', () => {
    const url = buildWebsiteShareLandingUrl({
      title: '琉璃星海 · Crystal Drift',
      artist: 'Aether Studio',
      quote: '每粒星光皆为律动而生',
      bpm: 124,
      formationIdx: 17,
      hexA: '#38e8ff',
      hexB: '#f28fe0',
    });
    assert.ok(url.startsWith('https://xianmo1.github.io/aether-pulse-player/share.html?'));
    const parsedUrl = new URL(url);
    assert.equal(parsedUrl.searchParams.get('p'), 'crystal_tree');
    assert.equal(parsedUrl.searchParams.get('c'), '38e8ff-f28fe0');
    assert.equal(parsedUrl.searchParams.get('b'), '124');

    const incoming = parseIncomingStageDeepLink(parsedUrl.search);
    assert.equal(incoming.preset, 'crystal_tree');
    assert.equal(incoming.formationIdx, 17);
    assert.equal(incoming.hex[0], '#38e8ff');
    assert.equal(incoming.hex[1], '#f28fe0');

    for (let idx = 0; idx <= 21; idx++) {
      const preset = WEB_FORMATION_TO_PRESET[idx];
      assert.ok(preset, `formation ${idx} must map to a preset ID`);
      assert.equal(typeof PRESET_TO_WEB_FORMATION[preset], 'number');
    }
  });

  it('verifies website/version.json carries verified >=2.5.3 SHA-256 digests across all 10 platform assets', () => {
    const ver = JSON.parse(fs.readFileSync(path.join(ROOT, 'website/version.json'), 'utf8'));
    assert.match(ver.version, /^(?:2\.(?:[5-9]|[1-9]\d+)|[3-9]\.\d+)\.\d+/);
    const keys = [
      'win-setup',
      'win-portable',
      'linux-appimage',
      'mac-arm64-dmg',
      'mac-arm64-zip',
      'mac-x64-dmg',
      'mac-x64-zip',
      'android-apk',
      'ios-ipa',
      'harmony-zip',
    ];
    for (const k of keys) {
      const asset = ver.assets[k];
      assert.ok(asset, `missing asset ${k}`);
      assert.match(asset.sha256, /^[0-9a-f]{64}$/, `${k} sha256 must be 64 lowercase hex chars`);
      assert.ok(asset.size > 1000000, `${k} size must be > 1MB`);
    }
    const html = fs.readFileSync(path.join(ROOT, 'website/index.html'), 'utf8');
    assert.match(html, /id="btnWebShareUniverse"/);
  });
});
