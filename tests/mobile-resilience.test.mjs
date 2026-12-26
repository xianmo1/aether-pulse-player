import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeGatewayUrl } from '../public/js/runtime-config.js';
import { createMobileDirectEngine } from '../public/js/mobile-direct-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('mobile-resilience (v2.2.6) iOS native HTTP bridge, gateway safety & mobile UI guards', () => {
it('normalizeGatewayUrl rejects malformed / non-ASCII URLs that trigger WebKit pattern errors', () => {
  assert.equal(normalizeGatewayUrl(''), '');
  assert.equal(normalizeGatewayUrl('   '), '');
  assert.equal(normalizeGatewayUrl('https://无效中文网关.test'), '');
  assert.equal(normalizeGatewayUrl('http://bad host\nname'), '');
  assert.equal(normalizeGatewayUrl('ftp://example.com'), '');
  assert.equal(normalizeGatewayUrl('192.168.1.50:3899/'), 'http://192.168.1.50:3899');
  assert.equal(normalizeGatewayUrl('music.example.com/api/'), 'https://music.example.com/api');
});

it('mobile-direct-engine prefers iOS WKScriptMessageHandler bridge and handles malformed proxy JSON safely', async () => {
  const prevWin = globalThis.window;
  let capturedReq = null;
  try {
    globalThis.window = {
      __AetherIOSHttp: {
        async request(reqJson) {
          capturedReq = JSON.parse(reqJson);
          return {
            status: 200,
            headers: { 'content-type': 'application/json' },
            setCookies: [],
            text: JSON.stringify({ data: [] }),
            base64: '',
          };
        },
      },
    };
    const engine = createMobileDirectEngine({
      getLocalProxyBase: () => '',
      rawFetch: async () => {
        throw new Error('rawFetch should not be needed when __AetherIOSHttp succeeds');
      },
    });
    const resp = await engine.handleApiRequest('/api/search?q=test&platform=audius&limit=5', { method: 'GET' });
    const data = await resp.json();
    assert.equal(resp.status, 200);
    assert.ok(Array.isArray(data.tracks));
    assert.ok(capturedReq && capturedReq.url.includes('audius.co'));
  } finally {
    globalThis.window = prevWin;
  }

  // Fallback proxy returning HTML / malformed body must not throw raw WebKit "expected pattern" error
  const brokenProxyEngine = createMobileDirectEngine({
    getLocalProxyBase: () => 'http://127.0.0.1:3921',
    rawFetch: async () => new Response('<html>502 Bad Gateway</html>', { status: 502 }),
  });
  const resp2 = await brokenProxyEngine.handleApiRequest('/api/search?q=test&platform=audius&limit=3', { method: 'GET' });
  const data2 = await resp2.json();
  assert.equal(resp2.status, 200);
  assert.ok(Array.isArray(data2.tracks));
  assert.match(String(data2.errors?.audius || ''), /本地直连代理返回异常数据/);
});

it('iOS Swift native bridge, Android NoActionBar dark chrome & mobile player CSS guards stay intact', () => {
  const appDelegate = fs.readFileSync(path.join(ROOT, 'ios/App/App/AppDelegate.swift'), 'utf8');
  const capView = fs.readFileSync(path.join(ROOT, 'ios/App/App/CapacitorView.swift'), 'utf8');
  const mainAct = fs.readFileSync(path.join(ROOT, 'android/app/src/main/java/com/aetherpulse/android/MainActivity.java'), 'utf8');
  const nightStyles = fs.readFileSync(path.join(ROOT, 'android/app/src/main/res/values-night/styles.xml'), 'utf8');
  const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
  const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');

  assert.match(appDelegate, /func ensureRunning\(\)/);
  assert.doesNotMatch(appDelegate, /==\s*\.waiting\b/, 'NWListener.State.waiting has an associated NWError and must be matched via switch');
  assert.match(appDelegate, /willEnterForegroundNotification/);
  assert.match(appDelegate, /func performNativeHttp\(/);
  assert.match(capView, /window\.__AetherIOSHttp\s*=/);
  assert.match(capView, /getProxyBase:/);
  assert.match(capView, /case "httpRequest":/);

  assert.match(mainAct, /getActionBar\(\)/);
  assert.match(nightStyles, /Theme\.AppCompat\.NoActionBar/);

  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important;\s*\}/);
  assert.match(css, /#btnOpenStudio/);
  assert.match(css, /word-break:\s*keep-all/);
  assert.match(css, /\.quality-wrap\s*\{\s*position:\s*static;\s*\}/);
  assert.match(css, /bottom:\s*calc\(122px \+ var\(--safe-bottom\)\)/);

  assert.match(appJs, /formatReadableFetchError/);
  assert.match(appJs, /btnRetrySearch/);
  assert.match(appJs, /mergeCrossPlatformTracks/);
});
});
