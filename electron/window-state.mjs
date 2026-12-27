// Multi-monitor-safe Electron window bounds persistence (v2.9.3)
import fs from 'node:fs';
import path from 'node:path';

export function sanitizeWindowBounds(
  saved,
  displays = [],
  defaults = { width: 1380, height: 860, minWidth: 1020, minHeight: 660 }
) {
  const minW = Math.max(200, Number(defaults.minWidth) || 320);
  const minH = Math.max(80, Number(defaults.minHeight) || 120);
  const defW = Math.max(minW, Number(defaults.width) || 1380);
  const defH = Math.max(minH, Number(defaults.height) || 860);

  const areas = (Array.isArray(displays) ? displays : [])
    .map((d) => d?.workArea || d)
    .filter((a) => a && Number.isFinite(a.width) && Number.isFinite(a.height) && a.width > 0 && a.height > 0);
  const primary = areas[0] || { x: 0, y: 0, width: 1920, height: 1080 };

  const fallback = {
    width: Math.min(defW, primary.width),
    height: Math.min(defH, primary.height),
    x: Math.round(primary.x + Math.max(0, (primary.width - Math.min(defW, primary.width)) / 2)),
    y: Math.round(primary.y + Math.max(0, (primary.height - Math.min(defH, primary.height)) / 2)),
    isMaximized: false,
  };

  if (!saved || typeof saved !== 'object') return fallback;

  const maxDisplayW = areas.reduce((acc, a) => Math.max(acc, a.width), Math.max(primary.width, 4096));
  const maxDisplayH = areas.reduce((acc, a) => Math.max(acc, a.height), Math.max(primary.height, 2160));
  const w = Number.isFinite(Number(saved.width)) ? Math.round(Number(saved.width)) : fallback.width;
  const h = Number.isFinite(Number(saved.height)) ? Math.round(Number(saved.height)) : fallback.height;
  const clampedW = Math.max(minW, Math.min(w, maxDisplayW));
  const clampedH = Math.max(minH, Math.min(h, maxDisplayH));

  if (!Number.isFinite(Number(saved.x)) || !Number.isFinite(Number(saved.y))) {
    return {
      ...fallback,
      width: Math.min(clampedW, primary.width),
      height: Math.min(clampedH, primary.height),
      isMaximized: Boolean(saved.isMaximized),
    };
  }

  const x = Math.round(Number(saved.x));
  const y = Math.round(Number(saved.y));

  // Verify at least 80x60 px of the window intersects a currently connected monitor workArea
  const visibleOnAnyDisplay = areas.some((a) => {
    const overlapX = Math.min(x + clampedW, a.x + a.width) - Math.max(x, a.x);
    const overlapY = Math.min(y + clampedH, a.y + a.height) - Math.max(y, a.y);
    return overlapX >= 80 && overlapY >= 60;
  });

  if (!visibleOnAnyDisplay && areas.length > 0) {
    return {
      ...fallback,
      width: Math.min(clampedW, primary.width),
      height: Math.min(clampedH, primary.height),
      isMaximized: Boolean(saved.isMaximized),
    };
  }

  return {
    x,
    y,
    width: clampedW,
    height: clampedH,
    isMaximized: Boolean(saved.isMaximized),
  };
}

export function loadWindowState(filePath, displays, defaults) {
  try {
    if (!filePath || !fs.existsSync(filePath)) {
      return sanitizeWindowBounds(null, displays, defaults);
    }
    const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    return sanitizeWindowBounds(parsed, displays, defaults);
  } catch {
    return sanitizeWindowBounds(null, displays, defaults);
  }
}

export function saveWindowState(filePath, bounds) {
  if (!filePath || !bounds || typeof bounds !== 'object') return false;
  let tmpPath = '';
  try {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const payload = {
      x: Math.round(Number(bounds.x) || 0),
      y: Math.round(Number(bounds.y) || 0),
      width: Math.round(Number(bounds.width) || 1380),
      height: Math.round(Number(bounds.height) || 860),
      isMaximized: Boolean(bounds.isMaximized),
      updatedAt: Date.now(),
    };
    tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
    fs.renameSync(tmpPath, filePath);
    return true;
  } catch {
    if (tmpPath) {
      try { fs.unlinkSync(tmpPath); } catch {}
    }
    return false;
  }
}
