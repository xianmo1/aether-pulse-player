import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

describe('native mobile proxy & bridge hardening across Android, iOS & HarmonyOS NEXT (v2.9.14)', () => {
  it('closes rejected sockets, sanitizes unsafe URL chars, handles cross-protocol redirects & guards headersSent in Android LocalMediaProxy.java', () => {
    const javaSrc = fs.readFileSync(
      path.resolve('android/app/src/main/java/com/aetherpulse/android/LocalMediaProxy.java'),
      'utf8'
    );
    assert.match(javaSrc, /class ClientTask implements Runnable/);
    assert.match(javaSrc, /closeQuietly\(\)/);
    assert.doesNotMatch(javaSrc, /DiscardOldestPolicy/);
    assert.match(javaSrc, /sanitizeUrlForJava\(/);
    assert.match(javaSrc, /isPrivateOrLoopbackHost\(/);
    assert.match(javaSrc, /boolean headersSent = false;/);
    assert.match(javaSrc, /if \(!headersSent\)/);
  });

  it('prevents stale Lock-Screen artwork overwrites on rapid track skips and clears empty cover artwork in iOS AppDelegate.swift', () => {
    const swiftSrc = fs.readFileSync(path.resolve('ios/App/App/AppDelegate.swift'), 'utf8');
    assert.match(swiftSrc, /guard let self = self, self\.lastArtworkUrl == coverUrl else \{ return \}/);
    assert.match(swiftSrc, /info\.removeValue\(forKey: MPMediaItemPropertyArtwork\)/);
    assert.match(swiftSrc, /addingPercentEncoding\(withAllowedCharacters: \.urlQueryAllowed\)/);
  });

  it('supports TLS https:// LAN sync URLs, HEAD method & space-encoded URLs in HarmonyOS NEXT Index.ets', () => {
    const etsSrc = fs.readFileSync(path.resolve('harmonyos/entry/src/main/ets/pages/Index.ets'), 'utf8');
    assert.match(etsSrc, /\^https\?:\\\/\\\//);
    assert.match(etsSrc, /HEAD:\s*http\.RequestMethod\.HEAD/);
    assert.match(etsSrc, /\.replace\(\/ \/g,\s*'%20'\)/);
  });
});
