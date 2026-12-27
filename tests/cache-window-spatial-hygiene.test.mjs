import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { TtlLruCache } from '../server/ttl-cache.mjs';
import { sanitizeWindowBounds, saveWindowState, loadWindowState } from '../electron/window-state.mjs';
import { computeOrbitPanAngle, generateRoomImpulseData } from '../public/js/spatial-audio.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('v2.9.36 TtlLruCache clear-race guard, 5K/6K atomic window-state, zero-alloc spatial & desktop-lyrics teardown', () => {
  it('prevents pre-clear in-flight getOrCompute from repopulating cache or evicting a newer in-flight key', async () => {
    const cache = new TtlLruCache({ maxEntries: 16, defaultTtlMs: 30_000 });
    let resolveStale;
    const stalePromise = new Promise((r) => { resolveStale = r; });

    const p1 = cache.getOrCompute('search:jay', () => stalePromise);
    cache.clear();

    let resolveFresh;
    const freshPromise = new Promise((r) => { resolveFresh = r; });
    const p2 = cache.getOrCompute('search:jay', () => freshPromise);

    // Older promise finishes after clear() and while p2 is in flight
    resolveStale({ tracks: ['stale-anon'] });
    await p1;

    assert.equal(cache.get('search:jay'), undefined, 'stale pre-clear result must not repopulate cache');
    assert.equal(cache.inFlight.size, 1, 'stale finally() must not delete newer in-flight promise');

    resolveFresh({ tracks: ['fresh-authed'] });
    await p2;
    assert.deepEqual(cache.get('search:jay'), { tracks: ['fresh-authed'] });
  });

  it('preserves 5K/6K secondary monitor dimensions and writes window state atomically via .tmp rename', () => {
    const displays = [
      { workArea: { x: 0, y: 0, width: 1920, height: 1080 } },
      { workArea: { x: 1920, y: 0, width: 5120, height: 2880 } },
    ];
    const bounds = sanitizeWindowBounds({ x: 2000, y: 100, width: 4800, height: 2600 }, displays);
    assert.equal(bounds.width, 4800);
    assert.equal(bounds.height, 2600);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-winstate-'));
    try {
      const target = path.join(tmpDir, 'win-state.json');
      assert.equal(saveWindowState(target, bounds), true);
      const files = fs.readdirSync(tmpDir);
      assert.deepEqual(files, ['win-state.json'], 'no orphan .tmp file should remain');
      const reloaded = loadWindowState(target, displays);
      assert.equal(reloaded.width, 4800);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('honors depth=0 & airDamping=0 in spatial-audio.js and cleans up IPC listeners on pagehide in desktop-lyrics.html', () => {
    assert.equal(computeOrbitPanAngle(1.23, 0.14, 0), 0);
    assert.equal(computeOrbitPanAngle(NaN, 0.14, 0.76), 0);

    const brightIr = generateRoomImpulseData(8000, { durationSec: 0.3, decay: 2.0, airDamping: 0, seed: 42 });
    const darkIr = generateRoomImpulseData(8000, { durationSec: 0.3, decay: 2.0, airDamping: 0.9, seed: 42 });
    // Undamped (airDamping=0 -> clamped 0.05) differs meaningfully from heavily damped (0.9)
    let diffEnergy = 0;
    for (let i = 0; i < brightIr.length; i++) {
      const d = brightIr.left[i] - darkIr.left[i];
      diffEnergy += d * d;
    }
    assert.ok(diffEnergy > 0.5, `expected airDamping=0 to diverge from dark damping, got diffEnergy=${diffEnergy}`);

    const html = fs.readFileSync(path.join(ROOT, 'electron/desktop-lyrics.html'), 'utf8');
    assert.match(html, /const offState = window\.lyricsBridge\?\.onState/);
    assert.match(html, /addEventListener\('pagehide'/);
    assert.match(html, /aria-pressed/);
  });
});
