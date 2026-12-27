import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { auditTrackCollection } from '../public/js/playlist-health.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('playlist-health (v2.8.3) zero-cloud queue & playlist duplicate/metadata health auditor', () => {
  it('scores clean multi-platform collections high with zero duplicates', () => {
    const clean = [
      { uid: 'qq:1', title: '晴天', artist: '周杰伦', platform: 'qq', duration: 269, cover: 'https://a.jpg' },
      { uid: 'netease:2', title: '阿刁', artist: '赵雷', platform: 'netease', duration: 244, cover: 'https://b.jpg' },
      { uid: 'local:3', title: 'Starlight Drift', artist: 'Aether', platform: 'local', duration: 195, cover: 'https://c.jpg' },
    ];
    const r = auditTrackCollection(clean);
    assert.equal(r.total, 3);
    assert.equal(r.exactDuplicates, 0);
    assert.equal(r.fuzzyDuplicates, 0);
    assert.equal(r.uniqueArtists, 3);
    assert.equal(r.healthScore, 100);
    assert.match(r.summary, /无重复/);
  });

  it('detects both exact UID duplicates and cross-platform fuzzy duplicates and lowers health score', () => {
    const messy = [
      { uid: 'qq:1', title: '晴天', artist: '周杰伦', platform: 'qq', duration: 269, cover: 'https://a.jpg' },
      { uid: 'qq:1', title: '晴天', artist: '周杰伦', platform: 'qq', duration: 269, cover: 'https://a.jpg' },
      { uid: 'netease:99', title: '晴天 (Remaster)', artist: '周杰伦', platform: 'netease', duration: 270, cover: '' },
      { uid: 'kugou:5', title: '七里香', artist: '周杰伦', platform: 'kugou', duration: 0, cover: '' },
    ];
    const r = auditTrackCollection(messy);
    assert.equal(r.exactDuplicates, 1);
    assert.equal(r.fuzzyDuplicates, 1);
    assert.equal(r.missingCover, 2);
    assert.equal(r.missingDuration, 1);
    assert.ok(r.healthScore < 70, `expected penalized health score < 70, got ${r.healthScore}`);
    assert.match(r.summary, /发现 2 首重复/);
  });

  it('is wired into public/index.html (#btnAuditQueue) and public/js/app.js', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="btnAuditQueue"/);
    assert.match(appJs, /auditTrackCollection/);
  });
});
