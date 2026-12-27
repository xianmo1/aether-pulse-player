import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createVisualStudio } from '../public/js/visual-studio.js';

function createStubCanvas() {
  const grad = { addColorStop() {} };
  const drawnTexts = [];
  const ctx = {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    clip() {},
    fill() {},
    stroke() {},
    fillRect() {},
    drawImage() {},
    measureText(s) { return { width: String(s || '').length * 16 }; },
    createRadialGradient() { return grad; },
    createLinearGradient() { return grad; },
    fillText(txt) { drawnTexts.push(String(txt || '')); },
  };
  return {
    width: 0,
    height: 0,
    getContext() { return ctx; },
    _drawnTexts: drawnTexts,
  };
}

describe('visual-studio-card (v2.9.7) renderShareCardToCanvas runtime ReferenceError regression test', () => {
  it('renders liquid, vinyl, and letter share cards cleanly without ReferenceError on title/artist/theme', () => {
    const prevDoc = globalThis.document;
    try {
      globalThis.document = {
        createElement() {
          return createStubCanvas();
        },
      };
      const studio = createVisualStudio({
        getTrack: () => ({ title: '我记得', artist: '赵雷', album: '署前街少年' }),
        getPaletteHex: () => ['#52dbff', '#9473ff', '#f28fe0'],
      });
      for (const themeId of ['liquid', 'vinyl', 'letter']) {
        const target = createStubCanvas();
        const out = studio.renderShareCardToCanvas(target, {
          quoteText: '我记得你在风里回头望了一眼',
          showWatermark: true,
          themeId,
          moodTag: '122 BPM · 晚风暖调',
        });
        assert.equal(out, target);
        assert.equal(target.width, 1080);
        assert.equal(target.height, 1520);
        assert.ok(target._drawnTexts.some((t) => t.includes('我记得')));
        assert.ok(target._drawnTexts.some((t) => t.includes('赵雷')));
      }
    } finally {
      globalThis.document = prevDoc;
    }
  });
});
