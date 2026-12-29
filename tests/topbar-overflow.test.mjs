import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  TOPBAR_ALWAYS_IN_MORE,
  TOPBAR_OVERFLOW_PRIORITY,
  computeTopbarLayoutPlan,
  pickNextOverflowCandidate,
} from '../public/js/topbar-overflow.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

describe('topbar-overflow (ui-revolution Batch 1) responsive collapse planner & DOM/CSS wiring', () => {
  it('always collapses version update button and progressively collapses low-to-high priority items across desktop widths', () => {
    const widths = [1920, 1440, 1280, 1024, 900, 860, 768, 430, 390, 360];
    let prevCollapsedCount = 0;

    for (const w of widths) {
      const plan = computeTopbarLayoutPlan(w);
      assert.ok(plan.collapsedIds.includes('btnUpdateCenter'), `width ${w} must keep btnUpdateCenter in More menu`);
      assert.deepEqual(TOPBAR_ALWAYS_IN_MORE, ['btnUpdateCenter']);
      if (!plan.isMobile) {
        assert.ok(
          plan.collapsedIds.length >= prevCollapsedCount,
          `narrower desktop width ${w} should never collapse fewer items than wider viewport`
        );
        prevCollapsedCount = plan.collapsedIds.length;
      }
    }

    const w1920 = computeTopbarLayoutPlan(1920);
    assert.deepEqual(w1920.collapsedIds, ['btnUpdateCenter']);
    assert.equal(w1920.collapseSearch, false);

    const w1440 = computeTopbarLayoutPlan(1440);
    assert.deepEqual(w1440.collapsedIds, [
      'btnUpdateCenter',
      'btnLocaleToggle',
      'btnPipLyrics',
      'btnOpenStageWindow',
      'btnInsightsModal',
    ]);
    assert.ok(w1440.visibleIds.includes('btnWallpaperMode'));
    assert.ok(w1440.visibleIds.includes('btnZenMode'));
    assert.ok(w1440.visibleIds.includes('btnOpenStudio'));
    assert.ok(w1440.visibleIds.includes('btnCommandPalette'));
    assert.ok(w1440.visibleIds.includes('btnAccounts'));
    assert.equal(w1440.collapseSearch, false);

    const w1280 = computeTopbarLayoutPlan(1280);
    assert.ok(w1280.collapsedIds.includes('btnLocaleToggle'));
    assert.ok(w1280.collapsedIds.includes('btnPipLyrics'));
    assert.ok(w1280.collapsedIds.includes('btnOpenStageWindow'));
    assert.ok(w1280.collapsedIds.includes('btnInsightsModal'));
    assert.ok(w1280.collapsedIds.includes('btnWallpaperMode'));
    assert.ok(w1280.visibleIds.includes('btnZenMode'));
    assert.ok(w1280.visibleIds.includes('btnOpenStudio'));
    assert.ok(w1280.visibleIds.includes('btnCommandPalette'));
    assert.ok(w1280.visibleIds.includes('btnAccounts'));
    assert.equal(w1280.collapseSearch, false);

    const w1024 = computeTopbarLayoutPlan(1024);
    assert.ok(w1024.collapsedIds.includes('btnWallpaperMode'));
    assert.ok(w1024.collapsedIds.includes('btnZenMode'));
    assert.ok(w1024.collapsedIds.includes('btnOpenStudio'));
    assert.ok(w1024.visibleIds.includes('btnCommandPalette'));
    assert.ok(w1024.visibleIds.includes('btnAccounts'));
    assert.equal(w1024.compactPlatformSwitch, true);

    const w860 = computeTopbarLayoutPlan(860);
    assert.equal(w860.collapseSearch, true);
    assert.ok(w860.collapsedIds.includes('btnAccounts'));
  });

  it('accounts for Electron window controls and macOS traffic-light padding when computing effectiveWidth', () => {
    const web = computeTopbarLayoutPlan(1280);
    const win = computeTopbarLayoutPlan(1280, { isDesktop: true, isMacos: false });
    const mac = computeTopbarLayoutPlan(1280, { isDesktop: true, isMacos: true });
    assert.equal(web.effectiveWidth, 1280);
    assert.equal(win.effectiveWidth, 1216);
    assert.equal(mac.effectiveWidth, 1208);
    // At 1280px web btnZenMode (min 1220) is visible; on Windows/macOS desktop (effective 1216/1208) it collapses cleanly
    assert.ok(web.visibleIds.includes('btnZenMode'));
    assert.ok(win.collapsedIds.includes('btnZenMode'));
    assert.ok(mac.collapsedIds.includes('btnZenMode'));
  });

  it('pickNextOverflowCandidate returns the lowest-priority visible control for ResizeObserver fallback', () => {
    const allIds = TOPBAR_OVERFLOW_PRIORITY.map((p) => p.id);
    assert.equal(pickNextOverflowCandidate(allIds), 'btnLocaleToggle');
    assert.equal(pickNextOverflowCandidate(['btnAccounts', 'btnCommandPalette']), 'btnCommandPalette');
    assert.equal(pickNextOverflowCandidate(['btnAccounts']), 'btnAccounts');
    assert.equal(pickNextOverflowCandidate([]), null);
  });

  it('wires #topBar, #btnTopbarMore, #topbarVersionDot, #topbarMorePopover & search toggle cleanly with zero dead #topbar refs', () => {
    const html = fs.readFileSync(path.join(ROOT, 'public/index.html'), 'utf8');
    const js = fs.readFileSync(path.join(ROOT, 'public/js/ui-revolution.js'), 'utf8');
    const css = fs.readFileSync(path.join(ROOT, 'public/ui-revolution.css'), 'utf8');

    for (const id of [
      'topBar',
      'btnTopbarMore',
      'topbarVersionDot',
      'topbarMorePopover',
      'btnTopbarSearchToggle',
      'btnTopbarSearchClose',
    ]) {
      assert.match(html, new RegExp(`id="${id}"`), `public/index.html missing #${id}`);
    }
    // Popover must be physically outside </header> to guarantee zero nested backdrop-filter glass
    const headerCloseIdx = html.indexOf('</header>');
    const popoverIdx = html.indexOf('id="topbarMorePopover"');
    assert.ok(popoverIdx > headerCloseIdx, '#topbarMorePopover must sit outside </header>');

    assert.match(html, /<script type="module" src="js\/ui-revolution\.js"><\/script>/);
    assert.doesNotMatch(js, /#topbar\b/, 'ui-revolution.js must not contain dead #topbar selector');
    assert.doesNotMatch(css, /#topbar\b(?!More)/, 'ui-revolution.css must not target dead #topbar selector');
    assert.match(js, /window\.__AETHER_TOPBAR_STATE__/);
    assert.match(js, /topbarClippedButtons/);
  });
});
