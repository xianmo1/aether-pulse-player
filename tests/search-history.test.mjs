import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  STARTER_SEARCH_CHIPS,
  sanitizeSearchKeyword,
  SearchHistoryStore,
} from '../public/js/search-history.js';

const ROOT = path.resolve(import.meta.dirname, '..');

describe('search-history (v2.7.3) zero-cloud recent search history & quick-discover chips', () => {
  it('sanitizes control characters, deduplicates case-insensitively, and enforces LRU maxItems bound', () => {
    assert.equal(sanitizeSearchKeyword('  Jay\nChou  '), 'Jay Chou');
    assert.ok(STARTER_SEARCH_CHIPS.length >= 4);

    const store = new SearchHistoryStore({ maxItems: 4 });
    store.record('周杰伦');
    store.record('Synthwave');
    store.record('赵雷');
    store.record('synthwave'); // bumps existing to front without duplicate
    assert.deepEqual(store.list(), ['synthwave', '赵雷', '周杰伦']);

    store.record('陈奕迅');
    store.record('毛不易'); // evicts oldest ('周杰伦')
    assert.equal(store.list().length, 4);
    assert.equal(store.list()[0], '毛不易');
    assert.equal(store.list().includes('周杰伦'), false);
  });

  it('supports single-chip deletion, full clear, and clean array persistence round-trip', () => {
    const store = new SearchHistoryStore({ maxItems: 8 });
    store.loadFromArray(['赵雷', '周杰伦', '赵雷', '', '陈奕迅']);
    assert.deepEqual(store.toArray(), ['赵雷', '周杰伦', '陈奕迅']);

    assert.equal(store.remove('周杰伦'), true);
    assert.deepEqual(store.toArray(), ['赵雷', '陈奕迅']);

    store.clear();
    assert.deepEqual(store.toArray(), []);
  });

  it('is wired into public/index.html (#searchHistoryRow) and public/js/app.js runSearch', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(html, /id="searchHistoryRow"/);
    assert.match(appJs, /SearchHistoryStore/);
    assert.match(appJs, /renderSearchHistoryRow/);
  });
});
