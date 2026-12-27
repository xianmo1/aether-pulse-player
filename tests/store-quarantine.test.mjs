import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadStore, quarantineCorruptStoreFile } from '../server/store.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('store-quarantine & safe-json (v2.9.5) corrupt session.json backup protection & global safe Response.json', () => {
  it('quarantines corrupted session.json into a .corrupt-*.bak recovery copy instead of silently overwriting it', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-q-'));
    const prevDir = process.env.AETHER_DATA_DIR;
    const prevMulti = process.env.AETHER_MULTI_USER;
    try {
      process.env.AETHER_DATA_DIR = tmpDir;
      delete process.env.AETHER_MULTI_USER;
      const storeFile = path.join(tmpDir, 'session.json');
      const brokenRaw = '{"customPlaylists":[{"name":"My Gold List"}],"truncated":';
      fs.writeFileSync(storeFile, brokenRaw, 'utf8');

      const state = loadStore();
      assert.ok(Array.isArray(state.customPlaylists));
      const baks = fs.readdirSync(tmpDir).filter((f) => f.startsWith('session.json.corrupt-') && f.endsWith('.bak'));
      assert.equal(baks.length, 1, 'Expected one quarantined .corrupt-*.bak backup file');
      assert.equal(fs.readFileSync(path.join(tmpDir, baks[0]), 'utf8'), brokenRaw);
    } finally {
      if (prevDir === undefined) delete process.env.AETHER_DATA_DIR;
      else process.env.AETHER_DATA_DIR = prevDir;
      if (prevMulti === undefined) delete process.env.AETHER_MULTI_USER;
      else process.env.AETHER_MULTI_USER = prevMulti;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('caps retained corrupt backup copies at 3 to avoid unbounded disk bloat', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aether-store-cap-'));
    try {
      const f = path.join(tmpDir, 'session.json');
      fs.writeFileSync(f, '{broken', 'utf8');
      for (let i = 0; i < 5; i++) {
        quarantineCorruptStoreFile(f, 1700000000000 + i * 1000);
      }
      const baks = fs.readdirSync(tmpDir).filter((n) => n.startsWith('session.json.corrupt-') && n.endsWith('.bak'));
      assert.ok(baks.length <= 3, `Expected <= 3 backup files, got ${baks.length}`);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('attaches global safe JSON parser to all /api/* fetch responses in public/js/app.js', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appJs, /function attachSafeJson\(resp\)/);
    assert.match(appJs, /return attachSafeJson\(/);
  });

  it('fixes website/share.html broken icon asset, adds OpenGraph tags, and pauses starfield when tab hidden', () => {
    const shareHtml = fs.readFileSync(path.join(ROOT, 'website/share.html'), 'utf8');
    assert.doesNotMatch(shareHtml, /\.\/assets\/icon\.png/, 'Broken ./assets/icon.png reference must be replaced with ./assets/app-icon.png');
    assert.match(shareHtml, /\.\/assets\/app-icon\.png/);
    assert.match(shareHtml, /property="og:image"/);
    assert.match(shareHtml, /visibilitychange/);
    assert.match(shareHtml, /prefers-reduced-motion/);
  });
});
