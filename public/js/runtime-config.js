// Default public cloud gateway URL optionally baked into native builds by CI
// when repository variable AETHER_PUBLIC_GATEWAY is set.
// Leave empty to use built-in Standalone Direct Mobile Engine on Android / iOS / HarmonyOS!
export const DEFAULT_PUBLIC_GATEWAY = '';

export const GATEWAY_STORAGE_KEY = 'aether_gateway_base';

let detectedLocalProxyBase = '';

export function normalizeGatewayUrl(raw) {
  let s = String(raw || '')
    .trim()
    .replace(/：/g, ':')
    .replace(/／/g, '/')
    .replace(/\s+/g, '')
    .replace(/\/+$/, '');
  if (!s) return '';
  if (!/^https?:\/\//i.test(s)) {
    const isLocalOrIp =
      /^(localhost|\d{1,3}(?:\.\d{1,3}){3}|\[::1\]|[^/]+\.local)(:\d+)?(\/|$)/i.test(s);
    s = `${isLocalOrIp ? 'http://' : 'https://'}${s}`;
  }
  return s.replace(/\/+$/, '');
}

export function isNativeCapacitorApp() {
  try {
    const proto = window.location.protocol;
    return (
      proto === 'capacitor:' ||
      proto === 'ionic:' ||
      proto === 'resource:' ||
      proto === 'file:' ||
      Boolean(window.__AETHER_HARMONY__) ||
      Boolean(window.AetherNative?.getProxyBase) ||
      Boolean(window.Capacitor?.isNativePlatform?.())
    );
  } catch {
    return false;
  }
}

export function resolveGatewayBase() {
  try {
    const custom = normalizeGatewayUrl(localStorage.getItem(GATEWAY_STORAGE_KEY) || '');
    if (custom) return custom;
  } catch {
    // ignore storage errors
  }
  if (isNativeCapacitorApp() && DEFAULT_PUBLIC_GATEWAY) {
    return normalizeGatewayUrl(DEFAULT_PUBLIC_GATEWAY);
  }
  return '';
}

export function shouldUseMobileDirectMode() {
  return isNativeCapacitorApp() && !resolveGatewayBase();
}

export function getNativeLocalProxyBase() {
  if (detectedLocalProxyBase) return detectedLocalProxyBase;
  try {
    const androidBase = window.AetherNative?.getProxyBase?.();
    if (androidBase) {
      detectedLocalProxyBase = String(androidBase).replace(/\/+$/, '');
      return detectedLocalProxyBase;
    }
    if (window.__AETHER_LOCAL_PROXY__) {
      detectedLocalProxyBase = String(window.__AETHER_LOCAL_PROXY__).replace(/\/+$/, '');
      return detectedLocalProxyBase;
    }
    // iOS native LocalMediaProxy binds 127.0.0.1:3921 in AppDelegate
    if (isNativeCapacitorApp() && !window.__AETHER_HARMONY__ && !window.__AetherHarmonyHttp) {
      return 'http://127.0.0.1:3921';
    }
  } catch {
    // ignore
  }
  return '';
}

export async function ensureLocalProxyReady(rawFetch = (...a) => globalThis.fetch(...a)) {
  if (!shouldUseMobileDirectMode()) return '';
  if (window.__AetherHarmonyHttp?.request) return '';
  const initial = getNativeLocalProxyBase();
  const candidates = initial ? [initial] : [];
  for (let p = 3921; p <= 3925; p++) {
    const u = `http://127.0.0.1:${p}`;
    if (!candidates.includes(u)) candidates.push(u);
  }
  const deadline = Date.now() + 1400;
  while (Date.now() < deadline) {
    for (const base of candidates) {
      try {
        const r = await rawFetch(`${base}/api/health`);
        if (r.ok) {
          detectedLocalProxyBase = base;
          try { window.__AETHER_LOCAL_PROXY__ = base; } catch {}
          return base;
        }
      } catch {
        // retry shortly while NWListener/ServerSocket binds on cold launch
      }
    }
    await new Promise((r) => setTimeout(r, 90));
  }
  return getNativeLocalProxyBase();
}

export function resolveMediaBase() {
  const remote = resolveGatewayBase();
  if (remote) return remote;
  if (shouldUseMobileDirectMode()) return getNativeLocalProxyBase();
  return '';
}
