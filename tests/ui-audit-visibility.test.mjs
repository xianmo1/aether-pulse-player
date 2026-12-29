import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  isElementVisibleForAudit,
  auditVisibleDomElements,
} from '../public/js/ui-audit.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function makeNode({
  tag = 'div',
  parent = null,
  hidden = false,
  inert = false,
  width = 100,
  height = 44,
  rectCount = 1,
  style = {},
} = {}) {
  return {
    nodeType: 1,
    tagName: tag.toUpperCase(),
    parentElement: parent,
    hidden,
    inert,
    offsetParent: null, // simulates position: fixed descendants
    style: {
      display: 'flex',
      visibility: 'visible',
      opacity: '1',
      fontSize: '13px',
      backdropFilter: 'none',
      ...style,
    },
    matches(selector) {
      if (tag === 'button') return selector.includes('button');
      if (tag === 'a') return selector.includes('a.btn');
      return false;
    },
    getClientRects() {
      return Array.from({ length: rectCount }, () => ({ width, height }));
    },
    getBoundingClientRect() {
      return { width, height };
    },
  };
}

describe('ui-audit visibility filtering (Step 19)', () => {
  it('excludes elements hidden via visibility:hidden, opacity:0, display:none, [hidden], or empty getClientRects() and counts them once shown', () => {
    const body = makeNode({ tag: 'body', width: 1440, height: 900 });
    const getStyle = (el) => el.style;

    // Simulate a closed fixed banner containing 3 scaled-down buttons
    const banner = makeNode({
      tag: 'div',
      parent: body,
      width: 326,
      height: 110,
      style: { visibility: 'hidden', opacity: '0', pointerEvents: 'none' },
    });
    const btns = [
      makeNode({ tag: 'button', parent: banner, width: 26, height: 24 }),
      makeNode({ tag: 'button', parent: banner, width: 26, height: 24 }),
      makeNode({ tag: 'button', parent: banner, width: 26, height: 24 }),
    ];

    // Hidden state: excluded completely
    for (const b of btns) {
      assert.equal(isElementVisibleForAudit(b, getStyle), false);
    }
    const hiddenRes = auditVisibleDomElements([banner, ...btns], {
      minHit: 28,
      getStyle,
      documentBody: body,
    });
    assert.equal(hiddenRes.auditedCount, 0);
    assert.equal(hiddenRes.undersizedHitCount, 0);

    // Shown state with undersized buttons: all 3 are counted
    banner.style.visibility = 'visible';
    banner.style.opacity = '1';
    for (const b of btns) {
      assert.equal(isElementVisibleForAudit(b, getStyle), true);
    }
    const shownUndersized = auditVisibleDomElements([banner, ...btns], {
      minHit: 28,
      getStyle,
      documentBody: body,
    });
    assert.equal(shownUndersized.auditedCount, 4);
    assert.equal(shownUndersized.undersizedHitCount, 3);

    // Shown state with compliant 44x44 buttons: auditedCount stays 4, undersized drops to 0
    for (const b of btns) {
      b.getBoundingClientRect = () => ({ width: 44, height: 44 });
      b.getClientRects = () => [{ width: 44, height: 44 }];
    }
    const shownCompliant = auditVisibleDomElements([banner, ...btns], {
      minHit: 44,
      getStyle,
      documentBody: body,
    });
    assert.equal(shownCompliant.auditedCount, 4);
    assert.equal(shownCompliant.undersizedHitCount, 0);

    // Additional generic hidden conditions
    const displayNone = makeNode({ tag: 'button', parent: body, style: { display: 'none' } });
    const hiddenAttr = makeNode({ tag: 'button', parent: body, hidden: true });
    const noRects = makeNode({ tag: 'button', parent: body, rectCount: 0 });
    const zeroSize = makeNode({ tag: 'button', parent: body, width: 0, height: 0 });
    const transparentParent = makeNode({ tag: 'div', parent: body, style: { opacity: '0' } });
    const childOfTransparent = makeNode({ tag: 'button', parent: transparentParent, width: 20, height: 20 });
    const visibleFixedBtn = makeNode({ tag: 'button', parent: body, width: 44, height: 44 }); // offsetParent is null

    assert.equal(isElementVisibleForAudit(displayNone, getStyle), false);
    assert.equal(isElementVisibleForAudit(hiddenAttr, getStyle), false);
    assert.equal(isElementVisibleForAudit(noRects, getStyle), false);
    assert.equal(isElementVisibleForAudit(zeroSize, getStyle), false);
    assert.equal(isElementVisibleForAudit(childOfTransparent, getStyle), false);
    assert.equal(isElementVisibleForAudit(visibleFixedBtn, getStyle), true);
  });

  it('wires generic visibility filtering into window.__AETHER_UI_AUDIT__ without hardcoding #updateBanner exclusion', () => {
    const helperSrc = fs.readFileSync(path.join(ROOT, 'public/js/ui-audit.js'), 'utf8');
    const revSrc = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');

    assert.match(helperSrc, /getClientRects/);
    assert.match(helperSrc, /visibility/);
    assert.match(helperSrc, /opacity/);
    assert.match(helperSrc, /display/);
    assert.doesNotMatch(helperSrc, /updateBanner/i);

    assert.match(revSrc, /import\s*\{[^}]*auditVisibleDomElements[^}]*\}\s*from\s*'\.\/ui-audit\.js'/);
    const auditStart = revSrc.indexOf('window.__AETHER_UI_AUDIT__');
    const auditEnd = revSrc.indexOf('function setupZenTouchControls()');
    assert.ok(auditStart > 0 && auditEnd > auditStart);
    const auditFnBody = revSrc.slice(auditStart, auditEnd);
    assert.match(auditFnBody, /auditVisibleDomElements\(/);
    assert.match(auditFnBody, /isElementVisibleForAudit\(/);
    assert.doesNotMatch(auditFnBody, /updateBanner/i);
  });

  it('guarantees mobile #morphDrawer toolbar buttons and expanded #topBar search controls meet >=44x44px hit targets', () => {
    const css = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');

    assert.match(css, /#topBar\.ap-search-expanded\s+#searchForm\s*\{[^}]*flex-wrap:\s*wrap;/);
    assert.match(css, /#topBar\.ap-search-expanded\s+#searchInput\s*\{[^}]*height:\s*44px;[^}]*min-height:\s*44px;/);
    assert.match(css, /#topBar\.ap-search-expanded\s+\.icon-btn\s*\{[^}]*min-height:\s*44px;[^}]*height:\s*44px;/);
    assert.match(css, /#topBar\.ap-search-expanded\s+#btnTopbarSearchClose\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;/);
    assert.match(css, /#topBar\.ap-search-expanded\s+\.pf-chip\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;[^}]*height:\s*44px;/);
    assert.match(css, /#morphDrawer\s+\.ap-morph-search-input\s*\{[^}]*min-height:\s*44px;[^}]*height:\s*44px;/);
    assert.match(css, /#morphDrawer\s+\.ap-morph-tool-btn\s*\{[^}]*min-width:\s*44px;[^}]*min-height:\s*44px;[^}]*height:\s*44px;/);
    assert.match(css, /#morphDrawer\s+\.ap-morph-close-btn\s*\{[^}]*width:\s*44px;[^}]*height:\s*44px;/);

    // Step 23: expanded mobile #topBar opacity/frosting & #morphDrawer scene bar right-edge scroll fade
    assert.match(
      css,
      /#topBar\.ap-search-expanded\s*\{[^}]*background:\s*rgba\(10,\s*13,\s*24,\s*0\.96\);[^}]*backdrop-filter:\s*saturate\(180%\)\s*blur\(28px\);/
    );
    assert.match(css, /\.ap-morph-scene-wrap::after\s*\{[^}]*pointer-events:\s*none;[^}]*opacity:\s*1;/);
    assert.match(css, /\.ap-morph-scene-wrap\.ap-scenes-scroll-end::after\s*\{[^}]*opacity:\s*0;/);
    assert.match(css, /\.ap-morph-scene-bar\[data-scroll-state="start"\]\s*\{[^}]*mask-image:\s*linear-gradient\(/);
    assert.match(css, /\.ap-morph-scene-bar\[data-scroll-state="middle"\]\s*\{[^}]*mask-image:\s*linear-gradient\(/);
    assert.match(css, /\.ap-morph-scene-bar\[data-scroll-state="end"\]\s*\{[^}]*mask-image:\s*linear-gradient\(/);
    assert.match(css, /\.ap-morph-scene-bar\[data-scroll-state="none"\]\s*\{[^}]*mask-image:\s*none;/);

    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    assert.match(
      html,
      /<div class="ap-morph-scene-wrap" id="morphDrawerScenesWrap">\s*<div class="ap-morph-scene-bar" id="morphDrawerScenes"/
    );

    const revSrc = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');
    assert.match(revSrc, /function syncSceneBarScrollFade\(\)/);
    assert.match(revSrc, /drawerScenes\.dataset\.scrollState\s*=\s*state;/);
    assert.match(revSrc, /ap-scenes-scroll-end/);
  });
});
