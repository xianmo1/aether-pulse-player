import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeWindowBounds, loadWindowState, saveWindowState } from '../electron/window-state.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('window-state & runtime-recovery (v2.9.3) Electron multi-monitor persistence, WebGL FBO & iOS AudioContext recovery', () => {
  it('preserves valid multi-monitor bounds and rescues off-screen windows after monitor unplug', () => {
    const displays = [
      { workArea: { x: 0, y: 0, width: 1920, height: 1040 } },
      { workArea: { x: 1920, y: 0, width: 2560, height: 1400 } },
    ];
    const onSecond = sanitizeWindowBounds({ x: 2100, y: 120, width: 1440, height: 900, isMaximized: false }, displays);
    assert.equal(onSecond.x, 2100);
    assert.equal(onSecond.width, 1440);

    // Unplug second monitor -> window at x=2100 must snap safely back onto primary display!
    const singleDisplay = [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }];
    const rescued = sanitizeWindowBounds({ x: 2100, y: 120, width: 1440, height: 900, isMaximized: true }, singleDisplay);
    assert.ok(rescued.x >= 0 && rescued.x < 1920);
    assert.ok(rescued.y >= 0 && rescued.y < 1040);
    assert.equal(rescued.isMaximized, true);
  });

  it('persists and reloads window bounds atomically on disk', () => {
    const tmpFile = path.join(os.tmpdir(), `aether-winstate-${Date.now()}.json`);
    try {
      const ok = saveWindowState(tmpFile, { x: 140, y: 80, width: 1400, height: 880, isMaximized: false });
      assert.equal(ok, true);
      const loaded = loadWindowState(tmpFile, [{ workArea: { x: 0, y: 0, width: 1920, height: 1040 } }]);
      assert.equal(loaded.x, 140);
      assert.equal(loaded.y, 80);
      assert.equal(loaded.width, 1400);
      assert.equal(loaded.height, 880);
    } finally {
      try { fs.unlinkSync(tmpFile); } catch {}
    }
  });

  it('wires Electron crash recovery + window state, WebGL2 FBO reset, and iOS AudioContext interrupted resume', () => {
    const electronMain = fs.readFileSync(path.join(ROOT, 'electron/main.mjs'), 'utf8');
    const particleJs = fs.readFileSync(path.join(ROOT, 'public/js/particle-engine.js'), 'utf8');
    const audioJs = fs.readFileSync(path.join(ROOT, 'public/js/audio-engine.js'), 'utf8');

    assert.match(electronMain, /loadWindowState/);
    assert.match(electronMain, /saveWindowState/);
    assert.match(electronMain, /render-process-gone/);
    assert.match(electronMain, /mainWindow\.on\('minimize'/);
    assert.match(electronMain, /mainWindow\.on\('hide'/);
    assert.match(electronMain, /mainWindow\.on\('restore'/);
    assert.match(electronMain, /mainWindow\.on\('show'/);
    assert.match(particleJs, /this\.trailReady = false;/);
    assert.match(particleJs, /this\.trailFbos = \[null, null\];/);
    assert.match(audioJs, /resumeContextSafe\(/);
    assert.match(audioJs, /state === 'interrupted'/);
  });
});
