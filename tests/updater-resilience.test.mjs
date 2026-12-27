import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readStreamWithIdleTimeout,
  cleanupStaleUpdateTemps,
} from '../server/updater-core.mjs';

describe('updater-core stalled-stream watchdog & stale temp reaper', () => {
  it('reads all chunks cleanly when stream progresses within idle timeout', async () => {
    const payloads = [Uint8Array.from([1, 2, 3]), Uint8Array.from([4, 5])];
    let idx = 0;
    const reader = {
      async read() {
        if (idx < payloads.length) return { done: false, value: payloads[idx++] };
        return { done: true, value: undefined };
      },
      async cancel() {},
    };
    const received = [];
    await readStreamWithIdleTimeout(reader, {
      idleTimeoutMs: 250,
      onChunk: (v) => received.push(Buffer.from(v)),
    });
    assert.deepEqual(Buffer.concat(received), Buffer.from([1, 2, 3, 4, 5]));
  });

  it('aborts stalled streams after idleTimeoutMs and triggers AbortController + reader.cancel', async () => {
    let cancelled = false;
    let calls = 0;
    const reader = {
      read() {
        calls += 1;
        if (calls === 1) return Promise.resolve({ done: false, value: Uint8Array.from([9]) });
        // Stall indefinitely on chunk #2
        return new Promise(() => {});
      },
      async cancel() {
        cancelled = true;
      },
    };
    const ctrl = new AbortController();
    const got = [];
    await assert.rejects(
      () =>
        readStreamWithIdleTimeout(reader, {
          idleTimeoutMs: 70,
          abortController: ctrl,
          onChunk: (v) => got.push(v[0]),
        }),
      /停滞超时/
    );
    assert.deepEqual(got, [9]);
    assert.equal(ctrl.signal.aborted, true);
    assert.equal(cancelled, true);
  });

  it('sweeps only stale .part / extract-* / apply-aether-* update artifacts', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-upd-clean-'));
    try {
      const now = Date.now();
      const oldSec = (now - 45 * 60 * 1000) / 1000;
      const freshSec = (now - 30 * 1000) / 1000;

      const oldPart = path.join(tmp, 'Aether-Pulse-Setup.exe.part');
      const freshPart = path.join(tmp, 'active-download.exe.part');
      const oldExtract = path.join(tmp, 'extract-123456');
      const oldHelper = path.join(tmp, 'apply-aether-update.cmd');
      const finishedExe = path.join(tmp, 'Aether-Pulse-Setup-2.9.8.exe');

      fs.writeFileSync(oldPart, 'partial');
      fs.writeFileSync(freshPart, 'active');
      fs.mkdirSync(oldExtract, { recursive: true });
      fs.writeFileSync(path.join(oldExtract, 'nested.txt'), 'x');
      fs.writeFileSync(oldHelper, '@echo off');
      fs.writeFileSync(finishedExe, 'MZ');

      fs.utimesSync(oldPart, oldSec, oldSec);
      fs.utimesSync(freshPart, freshSec, freshSec);
      fs.utimesSync(oldExtract, oldSec, oldSec);
      fs.utimesSync(oldHelper, oldSec, oldSec);
      fs.utimesSync(finishedExe, oldSec, oldSec);

      const res = cleanupStaleUpdateTemps(tmp, { maxAgeMs: 30 * 60 * 1000, now });
      assert.equal(fs.existsSync(oldPart), false);
      assert.equal(fs.existsSync(oldExtract), false);
      assert.equal(fs.existsSync(oldHelper), false);
      assert.equal(fs.existsSync(freshPart), true);
      assert.equal(fs.existsSync(finishedExe), true);
      assert.equal(res.removed.length, 3);
      assert.ok(res.kept.includes('active-download.exe.part'));
      assert.ok(res.kept.includes('Aether-Pulse-Setup-2.9.8.exe'));
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('keeps electron/updater.mjs free of nested linux-in-darwin block and uses monotonic cancellation guard', () => {
    const src = fs.readFileSync(path.resolve('electron/updater.mjs'), 'utf8');
    const linuxMatches = src.match(/if\s*\(\s*process\.platform\s*===\s*['"]linux['"]\s*\)/g) || [];
    assert.equal(linuxMatches.length, 1, 'Expected exactly one linux platform installer branch');
    assert.match(src, /cancelledRunId\s*===\s*runId/);
    assert.match(src, /readStreamWithIdleTimeout/);
    assert.match(src, /cleanupStaleUpdateTemps/);
  });
});
