import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { selectMosaicCoverUrls, renderMosaicCoverHtml } from '../public/js/mosaic-cover.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('mosaic-cover (v2.9.5) custom playlist 2x2 Liquid Glass album-art collage', () => {
  it('deduplicates http/https & query variants and picks up to 4 unique artwork URLs', () => {
    const tracks = [
      { cover: 'http://p1.music.126.net/a.jpg?param=200y200' },
      { cover: 'https://p1.music.126.net/a.jpg?param=500y500' }, // duplicate
      { cover: 'https://y.gtimg.cn/b.jpg' },
      { cover: 'https://img.kugou.com/c.jpg' },
      { cover: 'https://img.kuwo.cn/d.jpg' },
      { cover: 'https://img.kuwo.cn/e.jpg' },
    ];
    const picked = selectMosaicCoverUrls(tracks, '', 4);
    assert.equal(picked.length, 4);
    assert.ok(picked[0].includes('a.jpg'));
    assert.ok(picked[3].includes('d.jpg'));
  });

  it('renders a 4-tile 2x2 mosaic when >= 2 unique covers exist and single img otherwise', () => {
    const html2 = renderMosaicCoverHtml({
      tracks: [{ cover: 'https://a.test/1.jpg' }, { cover: 'https://a.test/2.jpg' }],
      resolveSrc: (u) => `/proxy?u=${u}`,
      fallbackSrc: '/fallback.png',
    });
    assert.match(html2, /is-mosaic/);
    assert.equal((html2.match(/class="mosaic-tile"/g) || []).length, 4);

    const html1 = renderMosaicCoverHtml({
      tracks: [{ cover: 'https://a.test/1.jpg' }],
      fallbackSrc: '/fallback.png',
    });
    assert.match(html1, /is-single/);
    assert.doesNotMatch(html1, /is-mosaic/);
  });

  it('is wired into public/js/app.js custom playlist cards & banner and public/styles.css', () => {
    const appJs = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'public/styles.css'), 'utf8');
    assert.match(appJs, /renderMosaicCoverHtml/);
    assert.match(css, /\.mosaic-cover-box\.is-mosaic/);
  });
});
