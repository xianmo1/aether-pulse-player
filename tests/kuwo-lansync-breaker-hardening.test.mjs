import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

import { ProviderCircuitBreaker } from '../server/circuit-breaker.mjs';
import { isPrivateLanIpv4, lanSyncRequest, startLanSyncSession, stopLanSyncSession } from '../server/lan-sync.mjs';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('KuWo safe-JSON/compliance, LAN Sync security & circuit-breaker probe gate (v2.9.19)', () => {
  it('uses parseJsonResponseSafe, valid headers.Referer, and zero compliance violations in server/providers/kuwo.mjs', () => {
    const src = fs.readFileSync(path.join(ROOT, 'server/providers/kuwo.mjs'), 'utf8');
    assert.ok(src.includes("from './http-json.mjs'"));
    assert.ok(!/await\s+res\.json\s*\(/.test(src), 'kuwo.mjs must not call raw res.json()');
    assert.ok(src.includes("{ headers: { Referer: 'https://m.kuwo.cn/' } }"));
    assert.ok(!/免VIP|VIP解锁/i.test(src), 'kuwo.mjs must contain zero prohibited promotional strings');
  });

  it('rejects out-of-range IPv4 octets, caps client LAN sync responses at 5MB, and neutralizes Host-header XSS in helper HTML', async () => {
    assert.equal(isPrivateLanIpv4('192.168.1.255'), true);
    assert.equal(isPrivateLanIpv4('192.168.999.1'), false);
    assert.equal(isPrivateLanIpv4('10.256.0.1'), false);
    assert.equal(isPrivateLanIpv4('172.16.0.300'), false);

    // Oversized >5MB LAN response must abort cleanly instead of OOM
    const bigServer = http.createServer((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      const chunk = Buffer.alloc(1024 * 1024, 0x61); // 1MB
      for (let i = 0; i < 6; i++) res.write(chunk);
      res.end();
    });
    await new Promise((r) => bigServer.listen(0, '127.0.0.1', r));
    const port = bigServer.address().port;
    try {
      await assert.rejects(
        () => lanSyncRequest(`http://127.0.0.1:${port}/sync/0123456789abcdef0123456789abcdef`),
        /exceeds 5MB limit/i
      );
    } finally {
      bigServer.close();
    }

    // Malicious Host header must be sanitized out of rendered helper HTML
    const session = await startLanSyncSession({
      ttlMs: 15000,
      getExportData: () => ({ customPlaylists: [], favorites: [], history: [] }),
    });
    try {
      const resp = await lanSyncRequest(`http://127.0.0.1:${session.port}/sync/${session.token}`, {
        headers: { Host: "evil'alert(1)'", Accept: 'text/html' },
      });
      assert.equal(resp.status, 200);
      assert.ok(!resp.text.includes("evil'alert(1)'"), 'malicious Host header must not be reflected');
      assert.ok(resp.text.includes("document.getElementById('syncUrlBox').textContent"));
    } finally {
      await stopLanSyncSession();
    }
  });

  it('enforces strictly single-probe HALF_OPEN execution to prevent thundering-herd retries', async () => {
    let clock = 1000;
    const cb = new ProviderCircuitBreaker({
      failureThreshold: 1,
      baseCooldownMs: 10_000,
      nowFn: () => clock,
    });
    await assert.rejects(() => cb.execute('kuwo', async () => { throw new Error('502'); }));
    assert.equal(cb.getSnapshot().kuwo.state, 'OPEN');

    clock += 10_500; // Cooldown elapsed -> enters HALF_OPEN on first call
    let releaseProbe;
    let calls = 0;
    const firstProbe = cb.execute('kuwo', () => new Promise((resolve) => {
      calls += 1;
      releaseProbe = () => resolve('ok');
    }));

    // Concurrent second caller during active HALF_OPEN probe must short-circuit immediately
    await assert.rejects(
      () => cb.execute('kuwo', async () => { calls += 1; return 'dup'; }),
      (err) => err.circuitOpen === true
    );
    assert.equal(calls, 1, 'only 1 HALF_OPEN probe should execute concurrently');

    releaseProbe();
    assert.equal(await firstProbe, 'ok');
    assert.equal(cb.getSnapshot().kuwo.state, 'CLOSED');
  });

  it('returns clean IPC unsubscribe functions from electron/desktop-lyrics-preload.cjs', () => {
    const preload = fs.readFileSync(path.join(ROOT, 'electron/desktop-lyrics-preload.cjs'), 'utf8');
    assert.match(preload, /removeListener\('lyrics:state',\s*handler\)/);
    assert.match(preload, /removeListener\('lyrics:lockState',\s*handler\)/);
  });
});
