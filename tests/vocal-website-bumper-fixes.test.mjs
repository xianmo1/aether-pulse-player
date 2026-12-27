import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeCombinedMsGains } from '../public/js/vocal-isolator.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.38 vocal-isolator mono-zero fix, website deep-link/charge/gradient fixes & iOS Swift bumper coverage', () => {
  it('preserves explicit zero spatialSide (mono mode) and spatialMid in computeCombinedMsGains', () => {
    const monoOff = computeCombinedMsGains({ spatialMid: 1.4142, spatialSide: 0, vocalMode: 'off' });
    assert.equal(monoOff.sideGain, 0, 'mono spatialSide=0 must not fall back to 1');
    assert.equal(monoOff.midFullGain, 1.4142);

    const monoKaraoke = computeCombinedMsGains({ spatialMid: 1.0, spatialSide: 0, vocalMode: 'karaoke' });
    assert.equal(monoKaraoke.sideGain, 0);

    const zeroMid = computeCombinedMsGains({ spatialMid: 0, spatialSide: 1.0, vocalMode: 'vocal_focus' });
    assert.equal(zeroMid.midFullGain, 0);
  });

  it('removes duplicate deep-link handler from featured wall card, cancels charge on pointercancel/blur, caches video wall gradients, and updates LAN TLS FAQ', () => {
    const mainSrc = fs.readFileSync(path.join(ROOT, 'website/main.js'), 'utf8');
    const deepLinkCalls = mainSrc.match(/parseIncomingStageDeepLink\(/g) || [];
    assert.equal(deepLinkCalls.length, 1, 'parseIncomingStageDeepLink should run once on page load, not inside wall-card-featured click');
    assert.match(mainSrc, /addEventListener\('pointercancel',\s*cancelStageCharge/);
    assert.match(mainSrc, /addEventListener\('blur',\s*cancelStageCharge/);

    const stageSrc = fs.readFileSync(path.join(ROOT, 'website/webgl-stage.js'), 'utf8');
    assert.match(stageSrc, /cancelCharge\(\)\s*\{[\s\S]{0,120}this\.mouse\.charging\s*=\s*false/);

    const widgetsSrc = fs.readFileSync(path.join(ROOT, 'website/widgets.js'), 'utf8');
    assert.match(widgetsSrc, /this\._welcomeAnnounced = false;/);
    assert.match(widgetsSrc, /const bgGrad = ctx\.createLinearGradient/);
    assert.match(widgetsSrc, /ctx\.fillStyle = bgGrad;/);
    assert.match(widgetsSrc, /HTTPS TLS/);
  });

  it('keeps scripts/bump-version.mjs syncing iOS CapacitorView.swift and AppDelegate.swift fallback versions', () => {
    const bumper = fs.readFileSync(path.join(ROOT, 'scripts/bump-version.mjs'), 'utf8');
    assert.match(bumper, /ios\/App\/App\/CapacitorView\.swift/);
    assert.match(bumper, /ios\/App\/App\/AppDelegate\.swift/);
  });
});
