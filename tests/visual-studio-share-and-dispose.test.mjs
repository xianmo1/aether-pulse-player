import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeShareLandingUrl, decodeShareLandingParams } from '../public/js/share-link.js';
import { createVisualStudio } from '../public/js/visual-studio.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

describe('v2.9.31 full Chinese QR share cards (preset + BPM), CORS-clean cover probe & dispose guard', () => {
  it('round-trips full Chinese song title, artist, lyric quote, active 3D universe & BPM within V15 QR budget', () => {
    const url = encodeShareLandingUrl(
      {
        title: '告白气球 · 星云现场版',
        artist: '周杰伦',
        quote: '亲爱的爱上你从那天起甜蜜的很轻易',
        theme: 'vinyl',
        accentA: '#52dbff',
        accentB: '#f28fe0',
        preset: 'star_mandala',
        bpm: 118,
      },
      { maxUrlChars: 440 }
    );
    assert.ok(url.length <= 440, `expected <=440 chars, got ${url.length}`);
    const decoded = decodeShareLandingParams(url);
    assert.equal(decoded.title, '告白气球 · 星云现场版');
    assert.equal(decoded.artist, '周杰伦');
    assert.equal(decoded.quote, '亲爱的爱上你从那天起甜蜜的很轻易');
    assert.equal(decoded.preset, 'star_mandala');
    assert.equal(decoded.bpm, 118);
    assert.equal(decoded.theme, 'vinyl');
  });

  it('probes cross-origin covers before drawing onto shareCardCanvas so toDataURL export never taints', () => {
    const prevDoc = globalThis.document;
    let mainCanvasTainted = false;
    const makeCtx = (isMain) => ({
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      textAlign: '',
      textBaseline: '',
      shadowColor: '',
      shadowBlur: 0,
      shadowOffsetY: 0,
      save() {},
      restore() {},
      beginPath() {},
      closePath() {},
      moveTo() {},
      lineTo() {},
      arcTo() {},
      arc() {},
      clip() {},
      fill() {},
      stroke() {},
      fillRect() {},
      clearRect() {},
      fillText() {},
      measureText: () => ({ width: 120 }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createLinearGradient: () => ({ addColorStop() {} }),
      drawImage(img) {
        if (img?.crossOriginTainted) {
          if (isMain) mainCanvasTainted = true;
          this._tainted = true;
        }
      },
      getImageData() {
        if (this._tainted) throw new Error('SecurityError: tainted');
        return { data: new Uint8ClampedArray(4) };
      },
    });
    globalThis.document = {
      createElement: () => ({ width: 0, height: 0, getContext: () => makeCtx(false) }),
    };
    try {
      const studio = createVisualStudio({
        getTrack: () => ({ title: '测试歌曲', artist: '歌手' }),
        getCoverElement: () => ({ complete: true, naturalWidth: 400, naturalHeight: 400, crossOriginTainted: true }),
        getPaletteHex: () => ['#52dbff', '#9473ff', '#f28fe0'],
      });
      const mainCanvas = { width: 0, height: 0, getContext: () => makeCtx(true) };
      studio.renderShareCardToCanvas(mainCanvas, {
        quoteText: '星海入耳',
        preset: 'blackhole',
        bpm: 126,
      });
      assert.equal(mainCanvasTainted, false, 'tainted cross-origin cover must be rejected before drawing to export canvas');
      studio.dispose();
    } finally {
      globalThis.document = prevDoc;
    }
  });

  it('wires preset & bpm from app.js into Share Card preview and uses minSide for 16:9 video watermark', () => {
    const appSrc = fs.readFileSync(path.join(ROOT, 'public/js/app.js'), 'utf8');
    assert.match(appSrc, /renderShareCardToCanvas\(canvas,[\s\S]{0,220}preset:\s*state\.particlePreset/);
    assert.match(appSrc, /renderShareCardToCanvas\(canvas,[\s\S]{0,260}bpm:\s*moodTracker\?\.bpm/);

    const vsSrc = fs.readFileSync(path.join(ROOT, 'public/js/visual-studio.js'), 'utf8');
    assert.match(vsSrc, /const wmFont = Math\.round\(minSide \* 0\.023\)/);
    assert.match(vsSrc, /if \(disposed\) return;/);
  });
});
