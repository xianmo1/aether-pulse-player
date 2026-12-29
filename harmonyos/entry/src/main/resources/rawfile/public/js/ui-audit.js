/* ==========================================================================
   Aether Pulse Player — Generic Visibility-Aware UI Audit Helper
   Filters out genuinely hidden/collapsed elements using computed style and
   layout geometry without hardcoding any element ID or class exclusions.
   ========================================================================== */

function isOpaqueEnough(value) {
  if (value === undefined || value === null || value === '') return true;
  const num = Number.parseFloat(value);
  return !Number.isFinite(num) || num > 0.01;
}

/**
 * Determines whether a DOM element is actually visible to users for HIG auditing.
 * Checks getClientRects(), bounding box size, and ancestor hidden/inert/display/
 * visibility/contentVisibility/opacity states — never hardcodes element IDs.
 */
export function isElementVisibleForAudit(el, getStyle) {
  if (!el || typeof el !== 'object') return false;

  const rects = typeof el.getClientRects === 'function' ? el.getClientRects() : null;
  if (!rects || rects.length === 0) return false;

  const rect = typeof el.getBoundingClientRect === 'function' ? el.getBoundingClientRect() : null;
  if (!rect || rect.width <= 0.5 || rect.height <= 0.5) return false;

  let cur = el;
  while (cur && cur.nodeType === 1) {
    if (cur.hidden === true || cur.inert === true) return false;
    const cs = typeof getStyle === 'function' ? getStyle(cur) : null;
    if (cs) {
      if (cs.display === 'none') return false;
      if (cs.visibility === 'hidden' || cs.visibility === 'collapse') return false;
      if (cs.contentVisibility === 'hidden') return false;
      if (!isOpaqueEnough(cs.opacity)) return false;
    }
    cur = cur.parentElement;
  }

  return true;
}

/**
 * Scans candidate DOM elements and reports typography, hit-target, and nested
 * backdrop-filter glass metrics strictly over currently visible elements.
 */
export function auditVisibleDomElements(elements, { minHit = 28, getStyle, documentBody = null } = {}) {
  const fontSizes = new Set();
  let sub11Count = 0;
  let undersizedHitCount = 0;
  let nestedGlassCount = 0;
  let auditedCount = 0;

  for (const el of elements || []) {
    if (!isElementVisibleForAudit(el, getStyle)) continue;
    auditedCount += 1;

    const cs = getStyle(el) || {};
    const fs = Math.round(Number.parseFloat(cs.fontSize) * 10) / 10;
    if (Number.isFinite(fs) && fs > 0) {
      fontSizes.add(fs);
      if (fs < 11) sub11Count += 1;
    }

    if (typeof el.matches === 'function' && el.matches('button, [role="button"], a.btn')) {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (rect.width < minHit || rect.height < minHit)) {
        undersizedHitCount += 1;
      }
    }

    if (cs.backdropFilter && cs.backdropFilter !== 'none') {
      let parent = el.parentElement;
      while (parent && parent !== documentBody && parent.nodeType === 1) {
        if (isElementVisibleForAudit(parent, getStyle)) {
          const pcs = getStyle(parent) || {};
          if (pcs.backdropFilter && pcs.backdropFilter !== 'none') {
            nestedGlassCount += 1;
            break;
          }
        }
        parent = parent.parentElement;
      }
    }
  }

  return {
    auditedCount,
    fontSizes,
    sub11Count,
    undersizedHitCount,
    nestedGlassCount,
  };
}
