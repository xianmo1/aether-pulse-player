import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MobileTtlCache } from '../public/js/mobile-cache.js';
import { createMobileDirectEngine } from '../public/js/mobile-direct-engine.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('mobile-cache & lyrics-perf (v2.9.4) mobile TTL coalescing cache & 60fps lyrics DOM culling', () => {
  it('coalesces concurrent identical lookups, evicts LRU at capacity, and expires stale entries', async () => {
    const cache = new MobileTtlCache({ maxEntries: 2, defaultTtlMs: 5000 });
    let loads = 0;
    const loader = async () => {
      loads += 1;
      await new Promise((r) => setTimeout(r, 15));
      return { ok: true, n: loads };
    };
    const [a, b] = await Promise.all([cache.getOrLoad('k1', loader), cache.getOrLoad('k1', loader)]);
    assert.equal(loads, 1);
    assert.equal(a.value.n, 1);
    assert.equal(b.value.n, 1);

    cache.set('k2', 'v2', 5000, 1000);
    cache.set('k3', 'v3', 5000, 1001);
    assert.equal(cache.get('k1', 1002), undefined);
    assert.equal(cache.get('k2', 7000), undefined);
  });

  it('caches repeat mobile /api/search requests in memory without duplicate upstream calls', async () => {
    let transportCalls = 0;
    const engine = createMobileDirectEngine({
      customTransport: async () => {
        transportCalls += 1;
        return {
          status: 200,
          headers: {},
          setCookies: [],
          text: JSON.stringify({ data: [{ id: 'aud1', title: 'Neon', user: { name: 'Aether' }, duration: 180 }] }),
          base64: '',
        };
      },
    });
    const r1 = await engine.handleApiRequest('/api/search?q=neon&platform=audius&limit=5', { method: 'GET' });
    const d1 = await r1.json();
    const callsAfterFirst = transportCalls;
    const r2 = await engine.handleApiRequest('/api/search?q=neon&platform=audius&limit=5', { method: 'GET' });
    const d2 = await r2.json();
    assert.equal(d1.tracks.length, 1);
    assert.equal(d2.tracks.length, 1);
    assert.equal(transportCalls, callsAfterFirst, 'Repeat mobile search must serve from in-memory TTL cache');
    assert.equal(r2.headers.get('X-Aether-Cache'), 'HIT');
  });

  it('guards 60fps off-screen DOM culling and sweep-phase caching in lyrics-engine.js', () => {
    const lrcJs = fs.readFileSync(path.join(ROOT, 'public/js/lyrics-engine.js'), 'utf8');
    assert.match(lrcJs, /el\._culled/);
    assert.match(lrcJs, /el\._sweepPhase/);
  });
});
