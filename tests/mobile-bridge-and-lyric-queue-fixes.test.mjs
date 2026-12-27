import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { createMobileDirectEngine } from '../public/js/mobile-direct-engine.js';
import { exportLyricsToLrc, exportLyricsToSrt } from '../public/js/lyric-exporter.js';
import { filterQueueTracks } from '../public/js/queue-filter.js';
import { LyricTapSyncSession } from '../public/js/lyric-syncer.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('mobile bridge hardening, layout guards & lyric/queue fixes (v2.9.18)', () => {
  it('propagates real iOS URLSession bridge errors without double-faulting to localhost proxy, and sanitizes raw Safari fetch errors', async () => {
    const prevWindow = globalThis.window;
    try {
      let proxyFetchCalls = 0;
      globalThis.window = {
        __AetherIOSHttp: {
          async request() {
            return JSON.stringify({ error: 'Upstream TLS timeout' });
          },
        },
      };
      const engine = createMobileDirectEngine({
        getLocalProxyBase: () => 'http://127.0.0.1:3921',
        rawFetch: async () => {
          proxyFetchCalls += 1;
          throw new TypeError('The string did not match the expected pattern.');
        },
      });
      const resp = await engine.handleApiRequest('/api/search?q=test&platform=netease');
      const data = await resp.json();
      assert.equal(proxyFetchCalls, 0, 'must not fall through to loopback TCP proxy after __AetherIOSHttp returned an explicit response');
      assert.match(String(data.errors?.netease || ''), /Upstream TLS timeout/);

      // When bridge is absent and loopback proxy throws Safari pattern error, translate cleanly
      globalThis.window = {};
      const fallbackEngine = createMobileDirectEngine({
        getLocalProxyBase: () => 'http://127.0.0.1:3921',
        rawFetch: async () => {
          throw new TypeError('The string did not match the expected pattern.');
        },
      });
      const resp2 = await fallbackEngine.handleApiRequest('/api/search?q=test&platform=netease');
      const data2 = await resp2.json();
      assert.ok(
        !/expected pattern/i.test(String(data2.errors?.netease || '')),
        'must translate raw WebKit pattern error into readable message'
      );
      assert.match(String(data2.errors?.netease || ''), /手机内置直连代理暂时不可用/);
    } finally {
      if (prevWindow === undefined) delete globalThis.window;
      else globalThis.window = prevWindow;
    }
  });

  it('keeps CapacitorView bootstrapJS idempotent, quality-popover above player-dock, mobile toast max-content, and runSearch sequence-guarded', () => {
    const swift = fs.readFileSync(path.join(ROOT, 'ios/App/App/CapacitorView.swift'), 'utf8');
    assert.ok(swift.includes('if (window.__AetherIOSHttp && window.AetherIOS) return;'));
    assert.ok(swift.includes('wv.evaluateJavaScript(bootstrapJS, completionHandler: nil)'));

    const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    assert.match(css, /\.quality-wrap\s*\{\s*position:\s*static;\s*\}/);
    assert.match(css, /\.toast\s*\{[^}]*width:\s*max-content;/s);

    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.ok(appJs.includes('searchRequestSeq'));
    assert.ok(appJs.includes('providerErrEntries.length > 0'));
  });

  it('exports bilingual translations from FloatingLyricsEngine `trans` field, prevents dense SRT overlaps, and sanitizes LRC headers', () => {
    const lines = [
      { time: 1.0, text: '第一句', trans: 'First line' },
      { time: 1.35, text: '紧接第二句', trans: 'Rapid second line' },
      { time: 5.0, text: '第三句', translation: 'Third line' },
    ];
    const lrc = exportLyricsToLrc(lines, {
      title: '测试]\n注入',
      artist: '歌手\r\n名',
      album: '专辑]名',
    });
    assert.ok(lrc.includes('[ti:测试 注入]'));
    assert.ok(lrc.includes('[ar:歌手 名]'));
    assert.ok(lrc.includes('[al:专辑 名]'));
    assert.ok(lrc.includes('[00:01.00]第一句\n[00:01.00]First line'));
    assert.ok(lrc.includes('[00:01.35]紧接第二句\n[00:01.35]Rapid second line'));
    assert.ok(lrc.includes('[00:05.00]第三句\n[00:05.00]Third line'));

    const srt = exportLyricsToSrt(lines);
    assert.ok(srt.includes('00:00:01,000 --> 00:00:01,330\n第一句\nFirst line'));
    assert.ok(srt.includes('00:00:01,350 --> 00:00:04,960\n紧接第二句\nRapid second line'));
  });

  it('matches desktop scanned local_lib tracks under pf:local and sorts manual tap-sync timestamps monotonically', () => {
    const queue = [
      { title: 'Drag File', platform: 'local', duration: 200 },
      { title: 'Scanned FLAC', platform: 'local_lib', duration: 245 },
      { title: 'QQ Song', platform: 'qq', duration: 210 },
    ];
    const resLocal = filterQueueTracks(queue, 'pf:local');
    assert.equal(resLocal.matched, 2);
    assert.deepEqual(resLocal.tracks.map((t) => t.title), ['Drag File', 'Scanned FLAC']);

    const resAlias = filterQueueTracks(queue, 'pf:local_lib');
    assert.equal(resAlias.matched, 2);

    const session = new LyricTapSyncSession(['第一句', '第二句', '第三句'], { title: 'Test', artist: 'Artist' });
    session.setLineTime(0, 12.5);
    session.setLineTime(1, 5.0);
    session.setLineTime(2, 18.25);
    const out = session.toLrcString();
    const bodyLines = out.split('\n').filter((l) => /^\[\d\d:\d\d\.\d\d\]/.test(l));
    assert.deepEqual(bodyLines, ['[00:05.00]第二句', '[00:12.50]第一句', '[00:18.25]第三句']);
  });
});
