// Shared offline & failure-state resilience primitives (zero external dependencies)
// Covers safe storage, capped exponential retry/backoff, single-shot image fallback,
// network offline/online monitor, persistent Liquid Glass status banner, and list state cards.

export const FALLBACK_COVER_DATA_URL =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">' +
      '<defs>' +
        '<radialGradient id="rg" cx="35%" cy="30%" r="75%">' +
          '<stop offset="0%" stop-color="#52dbff" stop-opacity="0.9"/>' +
          '<stop offset="48%" stop-color="#7c5cff" stop-opacity="0.72"/>' +
          '<stop offset="100%" stop-color="#070a18"/>' +
        '</radialGradient>' +
      '</defs>' +
      '<rect width="240" height="240" fill="#070a18"/>' +
      '<rect width="240" height="240" fill="url(#rg)"/>' +
      '<circle cx="120" cy="120" r="56" fill="none" stroke="rgba(255,255,255,0.48)" stroke-width="2"/>' +
      '<circle cx="120" cy="120" r="22" fill="rgba(255,255,255,0.22)" stroke="rgba(255,255,255,0.65)" stroke-width="1.5"/>' +
    '</svg>'
  );

export const resilienceStats = {
  storageFallbackUsed: 0,
  imgFallbacks: 0,
};

function resolveStorage(explicitStorage) {
  if (explicitStorage) return explicitStorage;
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return null;
  }
}

export function safeStorageGet(key, fallback = '', { storage = null } = {}) {
  try {
    const kv = resolveStorage(storage);
    if (!kv) return fallback;
    const val = kv.getItem(key);
    return val === null || val === undefined ? fallback : val;
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return fallback;
  }
}

export function safeStorageSet(key, value, { storage = null } = {}) {
  try {
    const kv = resolveStorage(storage);
    if (!kv) return false;
    kv.setItem(key, String(value));
    return true;
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return false;
  }
}

export function safeStorageRemove(key, { storage = null } = {}) {
  try {
    const kv = resolveStorage(storage);
    if (!kv) return false;
    kv.removeItem(key);
    return true;
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return false;
  }
}

export function safeStorageReadJson(
  key,
  fallback,
  { storage = null, validate = null, sanitize = null } = {}
) {
  const raw = safeStorageGet(key, null, { storage });
  if (raw === null || raw === '') return fallback;
  try {
    const parsed = JSON.parse(raw);
    if (typeof sanitize === 'function') {
      return sanitize(parsed, fallback);
    }
    if (typeof validate === 'function' && !validate(parsed)) {
      resilienceStats.storageFallbackUsed += 1;
      return fallback;
    }
    return parsed === null || parsed === undefined ? fallback : parsed;
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return fallback;
  }
}

export function safeStorageWriteJson(key, value, { storage = null } = {}) {
  try {
    return safeStorageSet(key, JSON.stringify(value), { storage });
  } catch {
    resilienceStats.storageFallbackUsed += 1;
    return false;
  }
}

export function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function sanitizeCustomEqProfiles(raw) {
  if (!Array.isArray(raw)) {
    if (raw !== null && raw !== undefined) resilienceStats.storageFallbackUsed += 1;
    return [];
  }
  const out = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      !Array.isArray(item) &&
      typeof item.id === 'string' &&
      item.id.trim() &&
      typeof item.name === 'string' &&
      item.name.trim() &&
      Array.isArray(item.gains) &&
      item.gains.length === 5 &&
      item.gains.every((g) => typeof g === 'number' && Number.isFinite(g))
    ) {
      out.push({
        id: item.id.trim(),
        name: item.name.trim().slice(0, 32),
        gains: item.gains.map((g) => Math.max(-12, Math.min(12, g))),
      });
    } else {
      resilienceStats.storageFallbackUsed += 1;
    }
  }
  return out;
}

export function createRetryLimiter({
  maxAttempts = 2,
  baseDelayMs = 600,
  maxDelayMs = 8000,
  windowMs = 60_000,
  now = () => Date.now(),
} = {}) {
  const entries = new Map();
  const limit = Math.max(1, Math.floor(Number(maxAttempts) || 2));
  const base = Math.max(0, Number(baseDelayMs) || 600);
  const cap = Math.max(base, Number(maxDelayMs) || 8000);
  const win = Math.max(1000, Number(windowMs) || 60_000);

  function getEntry(key) {
    const k = String(key || '__default__');
    const cur = entries.get(k);
    const ts = now();
    if (!cur || ts - cur.firstAt > win) {
      return { key: k, count: 0, firstAt: ts, lastAt: ts };
    }
    return cur;
  }

  return {
    canAttempt(key) {
      return getEntry(key).count < limit;
    },
    getAttempts(key) {
      return getEntry(key).count;
    },
    recordFailure(key) {
      const e = getEntry(key);
      e.count += 1;
      e.lastAt = now();
      entries.set(e.key, e);
      const allowed = e.count <= limit;
      const delayMs = allowed ? Math.min(cap, Math.round(base * Math.pow(2, e.count - 1))) : 0;
      return {
        allowed,
        exhausted: !allowed,
        attempts: e.count,
        maxAttempts: limit,
        delayMs,
      };
    },
    reset(key) {
      if (key === undefined) entries.clear();
      else entries.delete(String(key || '__default__'));
    },
  };
}

export function createPollerBackoff({
  baseMs = 600,
  maxMs = 15_000,
  maxConsecutiveFailures = 5,
} = {}) {
  const base = Math.max(100, Number(baseMs) || 600);
  const cap = Math.max(base, Number(maxMs) || 15_000);
  const maxFail = Math.max(1, Math.floor(Number(maxConsecutiveFailures) || 5));
  let failures = 0;

  return {
    recordFailure() {
      failures += 1;
      const exhausted = failures >= maxFail;
      const delayMs = Math.min(cap, Math.round(base * Math.pow(2, Math.min(failures, 10))));
      return { failures, exhausted, delayMs };
    },
    recordSuccess() {
      failures = 0;
      return { failures: 0, exhausted: false, delayMs: base };
    },
    nextDelayMs() {
      if (failures === 0) return base;
      return Math.min(cap, Math.round(base * Math.pow(2, Math.min(failures, 10))));
    },
    isExhausted() {
      return failures >= maxFail;
    },
    getFailures() {
      return failures;
    },
    reset() {
      failures = 0;
    },
  };
}

export function installGlobalImageFallback(
  doc,
  { fallbackUrl = FALLBACK_COVER_DATA_URL, onFallback = null } = {}
) {
  if (!doc || typeof doc.addEventListener !== 'function') return () => {};
  const handler = (ev) => {
    const target = ev?.target;
    if (!target || String(target.tagName || '').toUpperCase() !== 'IMG') return;
    if (target.dataset?.apFallbackApplied === '1') return;
    const curSrc = String(target.getAttribute?.('src') || target.src || '');
    if (!curSrc || curSrc === fallbackUrl) return;
    try {
      if (target.dataset) target.dataset.apFallbackApplied = '1';
      target.src = fallbackUrl;
      resilienceStats.imgFallbacks += 1;
      if (typeof onFallback === 'function') onFallback(target, curSrc);
    } catch {
      // ignore read-only image error
    }
  };
  doc.addEventListener('error', handler, true);
  return () => {
    if (typeof doc.removeEventListener === 'function') {
      doc.removeEventListener('error', handler, true);
    }
  };
}

export function installNetworkMonitor({
  win = typeof window !== 'undefined' ? window : null,
  onOffline = null,
  onOnline = null,
} = {}) {
  if (!win || typeof win.addEventListener !== 'function') {
    return { isOnline: () => true, dispose: () => {} };
  }
  const handleOffline = () => {
    if (typeof onOffline === 'function') onOffline();
  };
  const handleOnline = () => {
    if (typeof onOnline === 'function') onOnline();
  };
  win.addEventListener('offline', handleOffline);
  win.addEventListener('online', handleOnline);
  const isOnline = () => {
    try {
      return win.navigator?.onLine !== false;
    } catch {
      return true;
    }
  };
  if (!isOnline() && typeof onOffline === 'function') {
    onOffline();
  }
  return {
    isOnline,
    dispose() {
      if (typeof win.removeEventListener === 'function') {
        win.removeEventListener('offline', handleOffline);
        win.removeEventListener('online', handleOnline);
      }
    },
  };
}

export function createStatusBannerController({
  id = 'apResilienceBanner',
  root = typeof document !== 'undefined' ? document.body : null,
} = {}) {
  let el = null;
  let hideTimer = 0;
  let currentState = { visible: false, state: 'idle', message: '' };

  function ensureEl() {
    if (el) return el;
    if (!root || typeof root.ownerDocument?.createElement !== 'function') return null;
    const doc = root.ownerDocument;
    el = doc.getElementById(id);
    if (!el) {
      el = doc.createElement('div');
      el.id = id;
      el.className = 'ap-resilience-banner';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      el.setAttribute('aria-atomic', 'true');
      el.hidden = true;
      root.appendChild(el);
    }
    return el;
  }

  function clearHideTimer() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = 0;
    }
  }

  function hide() {
    clearHideTimer();
    currentState = { visible: false, state: 'idle', message: '' };
    if (el) {
      el.hidden = true;
      el.removeAttribute('data-state');
      el.innerHTML = '';
    }
  }

  function show({
    state = 'error',
    message = '',
    actions = [],
    dismissible = true,
    autoHideMs = 0,
  } = {}) {
    const node = ensureEl();
    if (!node) return;
    clearHideTimer();
    const doc = node.ownerDocument;
    node.innerHTML = '';
    node.dataset.state = state;
    node.hidden = false;

    const msgWrap = doc.createElement('span');
    msgWrap.className = 'ap-resilience-msg';
    msgWrap.textContent = String(message || '');
    node.appendChild(msgWrap);

    if ((Array.isArray(actions) && actions.length > 0) || dismissible) {
      const actWrap = doc.createElement('div');
      actWrap.className = 'ap-resilience-actions';
      for (const act of actions || []) {
        if (!act || !act.label) continue;
        const btn = doc.createElement('button');
        btn.type = 'button';
        btn.className = `ap-resilience-btn${act.primary ? ' is-primary' : ''}`;
        if (act.id) btn.id = act.id;
        btn.textContent = act.label;
        btn.addEventListener('click', () => {
          if (typeof act.onClick === 'function') act.onClick();
        });
        actWrap.appendChild(btn);
      }
      if (dismissible) {
        const closeBtn = doc.createElement('button');
        closeBtn.type = 'button';
        closeBtn.className = 'ap-resilience-btn ap-resilience-close';
        closeBtn.setAttribute('aria-label', '关闭提示');
        closeBtn.textContent = '✕';
        closeBtn.addEventListener('click', () => hide());
        actWrap.appendChild(closeBtn);
      }
      node.appendChild(actWrap);
    }

    currentState = { visible: true, state, message: String(message || '') };
    if (autoHideMs > 0) {
      hideTimer = setTimeout(() => hide(), autoHideMs);
    }
  }

  return {
    show,
    hide,
    getState: () => ({ ...currentState }),
    getElement: () => el,
  };
}

function escapeHtmlBasic(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildEmptyOrErrorStateHtml({ state = 'empty', message = '', actions = [] } = {}) {
  const safeState = ['loading', 'empty', 'error'].includes(state) ? state : 'empty';
  const buttonsHtml = (actions || [])
    .filter((a) => a && a.label)
    .map(
      (a) =>
        `<button type="button" class="mini-btn${a.primary ? ' accent' : ''}"${
          a.id ? ` id="${escapeHtmlBasic(a.id)}"` : ''
        }${a.action ? ` data-state-action="${escapeHtmlBasic(a.action)}"` : ''}>${escapeHtmlBasic(
          a.label
        )}</button>`
    )
    .join('');
  return `<div class="pane-hint ap-state-card" data-state="${safeState}"><div class="ap-state-msg">${escapeHtmlBasic(
    message
  )}</div>${buttonsHtml ? `<div class="ap-state-actions">${buttonsHtml}</div>` : ''}</div>`;
}


export function setTextWithTooltip(el, text, { prefix = '' } = {}) {
  if (!el) return '';
  const raw = String(text ?? '');
  const clean = raw.trim();
  el.textContent = raw;
  if (clean) {
    const tip = prefix ? `${prefix}${clean}` : clean;
    if (typeof el.setAttribute === 'function') el.setAttribute('title', tip);
    else el.title = tip;
  } else if (typeof el.removeAttribute === 'function') {
    el.removeAttribute('title');
  } else {
    el.title = '';
  }
  return clean;
}


export function isImeComposingEvent(ev, composingSet = null) {
  if (!ev) return false;
  if (Boolean(ev.isComposing) || ev.keyCode === 229 || ev.which === 229 || ev.key === 'Process') {
    return true;
  }
  const target = ev.target;
  if (target) {
    if (composingSet && composingSet.has(target)) return true;
    if (target.dataset?.imeComposing === 'true') return true;
  }
  try {
    if (typeof document !== 'undefined' && document.activeElement?.dataset?.imeComposing === 'true') {
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function installImeFormGuard(win = typeof window !== 'undefined' ? window : null) {
  if (!win || typeof win.addEventListener !== 'function') {
    return { isComposing: () => false, dispose: () => {} };
  }
  if (win.__AETHER_IME_GUARD__) return win.__AETHER_IME_GUARD__;

  const composingSet = new Set();

  const markStart = (ev) => {
    const el = ev?.target;
    if (!el) return;
    composingSet.add(el);
    if (el.dataset) el.dataset.imeComposing = 'true';
  };

  const markEnd = (ev) => {
    const el = ev?.target;
    if (!el) return;
    composingSet.delete(el);
    if (el.dataset) delete el.dataset.imeComposing;
  };

  const onKeyDown = (ev) => {
    if (!isImeComposingEvent(ev, composingSet)) return;
    if (
      ev.key === 'Enter' ||
      ev.key === 'Escape' ||
      ev.key === 'Process' ||
      ev.keyCode === 229 ||
      ev.which === 229
    ) {
      ev.preventDefault?.();
      ev.stopImmediatePropagation?.();
    }
  };

  const onSubmit = (ev) => {
    if (!composingSet.size) return;
    const form = ev?.target;
    for (const el of composingSet) {
      if (!form || typeof form.contains !== 'function' || form.contains(el)) {
        ev.preventDefault?.();
        ev.stopImmediatePropagation?.();
        return;
      }
    }
  };

  win.addEventListener('compositionstart', markStart, true);
  win.addEventListener('compositionend', markEnd, true);
  win.addEventListener('blur', markEnd, true);
  win.addEventListener('keydown', onKeyDown, true);
  win.addEventListener('submit', onSubmit, true);

  const api = {
    isComposing: (ev) => (ev ? isImeComposingEvent(ev, composingSet) : composingSet.size > 0),
    dispose() {
      if (typeof win.removeEventListener === 'function') {
        win.removeEventListener('compositionstart', markStart, true);
        win.removeEventListener('compositionend', markEnd, true);
        win.removeEventListener('blur', markEnd, true);
        win.removeEventListener('keydown', onKeyDown, true);
        win.removeEventListener('submit', onSubmit, true);
      }
      composingSet.clear();
      if (win.__AETHER_IME_GUARD__ === api) delete win.__AETHER_IME_GUARD__;
    },
  };

  try {
    win.__AETHER_IME_GUARD__ = api;
  } catch {
    // ignore readonly window
  }
  return api;
}

const NON_TEXT_INPUT_TYPES = new Set([
  'checkbox',
  'radio',
  'range',
  'color',
  'file',
  'button',
  'submit',
  'reset',
  'image',
  'hidden',
]);

function isEditableTextControl(el) {
  if (!el) return false;
  const tag = String(el.tagName || '').toUpperCase();
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag === 'INPUT') {
    const t = String(el.type || el.getAttribute?.('type') || 'text').toLowerCase();
    return !NON_TEXT_INPUT_TYPES.has(t);
  }
  return Boolean(el.isContentEditable);
}

export function installViewportKeyboardGuard(
  win = typeof window !== 'undefined' ? window : null,
  { prefix = 'ap', keyboardThresholdPx = 120 } = {}
) {
  if (!win || typeof win.addEventListener !== 'function') {
    return {
      update: () => {},
      getState: () => ({ vvh: 0, vvTop: 0, kbOffset: 0, kbOpen: false, prefix }),
      dispose: () => {},
    };
  }
  if (win.__AETHER_VIEWPORT_GUARD__) return win.__AETHER_VIEWPORT_GUARD__;

  const doc = win.document || (typeof document !== 'undefined' ? document : null);
  const vv = win.visualViewport || null;
  let state = { vvh: 0, vvTop: 0, kbOffset: 0, kbOpen: false, prefix };

  const ensureFocusedInputVisible = () => {
    const active = doc?.activeElement;
    if (!isEditableTextControl(active)) return;
    if (typeof active.getBoundingClientRect !== 'function') return;
    const rect = active.getBoundingClientRect();
    const vvTop = state.vvTop;
    const vvBot = vvTop + state.vvh;
    if (state.vvh > 0 && (rect.bottom > vvBot - 8 || rect.top < vvTop + 8)) {
      active.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    }
  };

  const update = () => {
    const docEl = doc?.documentElement;
    const layoutHeight = Math.max(Number(win.innerHeight) || 0, Number(docEl?.clientHeight) || 0);
    const vvHeight = Math.max(120, Math.round(Number(vv?.height) || layoutHeight || 0));
    const vvOffsetTop = Math.max(0, Math.round(Number(vv?.offsetTop) || 0));
    const scale = Number(vv?.scale || 1);
    const rawDiff = Math.max(0, Math.round(layoutHeight - vvHeight - vvOffsetTop));
    const kbOpen = scale <= 1.05 && rawDiff >= keyboardThresholdPx;
    const kbOffset = kbOpen ? rawDiff : 0;

    state = { vvh: vvHeight, vvTop: vvOffsetTop, kbOffset, kbOpen, prefix };

    if (docEl?.style?.setProperty) {
      docEl.style.setProperty(`--${prefix}-vvh`, `${vvHeight}px`);
      docEl.style.setProperty(`--${prefix}-vv-top`, `${vvOffsetTop}px`);
      docEl.style.setProperty(`--${prefix}-kb-offset`, `${kbOffset}px`);
    }
    if (docEl?.dataset) {
      docEl.dataset.kbOpen = kbOpen ? 'true' : 'false';
    }
    doc?.body?.classList?.toggle?.('ap-kb-open', kbOpen);

    if (kbOpen) {
      ensureFocusedInputVisible();
    }
  };

  const onFocusIn = (ev) => {
    if (!isEditableTextControl(ev?.target)) return;
    update();
    ensureFocusedInputVisible();
  };

  const onFocusOut = () => {
    update();
  };

  vv?.addEventListener?.('resize', update);
  vv?.addEventListener?.('scroll', update);
  win.addEventListener('resize', update);
  win.addEventListener('orientationchange', update);
  doc?.addEventListener?.('focusin', onFocusIn, true);
  doc?.addEventListener?.('focusout', onFocusOut, true);

  update();

  const api = {
    update,
    getState: () => ({ ...state }),
    dispose() {
      vv?.removeEventListener?.('resize', update);
      vv?.removeEventListener?.('scroll', update);
      if (typeof win.removeEventListener === 'function') {
        win.removeEventListener('resize', update);
        win.removeEventListener('orientationchange', update);
      }
      doc?.removeEventListener?.('focusin', onFocusIn, true);
      doc?.removeEventListener?.('focusout', onFocusOut, true);
      doc?.body?.classList?.remove?.('ap-kb-open');
      if (doc?.documentElement?.dataset) {
        doc.documentElement.dataset.kbOpen = 'false';
      }
      if (win.__AETHER_VIEWPORT_GUARD__ === api) delete win.__AETHER_VIEWPORT_GUARD__;
    },
  };

  try {
    win.__AETHER_VIEWPORT_GUARD__ = api;
  } catch {
    // ignore readonly window
  }
  return api;
}
