import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { PARTICLE_PRESETS } from '../public/js/particle-engine.js';
import { SCENE_PRESETS } from '../public/js/scene-presets.js';
import {
  buildCommandCatalog,
  scoreCommandMatch,
  searchCommands,
} from '../public/js/command-palette.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('command-palette (v2.6.2) Apple Spotlight Ctrl/Cmd+K quick launcher', () => {
  const catalog = buildCommandCatalog({
    presets: PARTICLE_PRESETS,
    scenes: Object.values(SCENE_PRESETS),
    eqIds: ['flat', 'pop', 'bass', 'vocal', 'classical'],
    spatialIds: ['off', 'intimate', 'theater', 'nebula_hall', 'orbit_8d'],
  });

  it('indexes all 25 GPU particle universes, scenes, audio modes, and core studio tools', () => {
    const presetItems = catalog.filter((c) => c.type === 'preset');
    assert.equal(presetItems.length, 25);
    assert.ok(catalog.some((c) => c.id === 'preset:star_mandala'));
    assert.ok(catalog.some((c) => c.id === 'preset:glass_fountain'));
    assert.ok(catalog.some((c) => c.id === 'preset:flux_torus'));
    assert.ok(catalog.some((c) => c.id === 'preset:coral_reef'));
    assert.ok(catalog.some((c) => c.id === 'tool:lyric_syncer'));
    assert.ok(catalog.some((c) => c.id === 'tool:lan_sync'));
  });

  it('ranks Chinese/English prefix, substring, and fuzzy subsequence queries accurately', () => {
    const reefRes = searchCommands(catalog, '珊瑚');
    assert.ok(reefRes.length > 0);
    assert.equal(reefRes[0].id, 'preset:coral_reef');

    const enRes = searchCommands(catalog, 'astrolabe');
    assert.ok(enRes.length > 0);
    assert.equal(enRes[0].id, 'preset:astrolabe');

    const lufsRes = searchCommands(catalog, 'lufs');
    assert.ok(lufsRes.length > 0);
    assert.equal(lufsRes[0].id, 'tool:telemetry');

    assert.equal(scoreCommandMatch(reefRes[0], 'zzzz_no_match'), 0);
  });

  it('is wired into public/index.html (#btnCommandPalette / #commandPaletteModal) and app.js Ctrl/Cmd+K handler', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="btnCommandPalette"/);
    assert.match(html, /id="commandPaletteModal"/);
    assert.match(html, /id="cmdPaletteInput"/);
    assert.match(appJs, /buildCommandCatalog/);
    assert.match(appJs, /ctrlKey\s*\|\|\s*e\.metaKey/);
  });
});
