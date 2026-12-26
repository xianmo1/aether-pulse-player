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
    .replace(/\/+$/, '');
  if (!s) return '';
  // Reject whitespace, control chars, or non-ASCII characters so Safari/WKWebView fetch() never throws "The string did not match the expected pattern."
  if (/[\s\r\n]|[^\x21-\x7E]/.test(s)) return '';
  if (!/^https?:\/\//i.test(s)) {
    const isLocalOrIp =
      /^(localhost|\d{1,3}(?:\.\d{1,3}){3}|\[::1\]|[^/]+\.local)(:\d+)?(\/|$)/i.test(s);
    s = `${isLocalOrIp ? 'http://' : 'https://'}${s}`;
  }
  try {
    const parsed = new URL(s);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    if (!parsed.hostname || !/^[a-z0-9.\-:\[\]]+$/i.test(parsed.hostname)) return '';
    if (parsed.hostname !== 'localhost' && !parsed.hostname.includes('.') && !parsed.hostname.startsWith('[')) return '';
    return parsed.origin + parsed.pathname.replace(/\/+$/, '');
  } catch {
    return '';
  }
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
      Boolean(window.__AETHER_IOS_NATIVE__) ||
      Boolean(window.__AetherIOSHttp?.request) ||
      Boolean(window.AetherIOS) ||
      Boolean(window.webkit?.messageHandlers?.aetherIOS) ||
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
    const iosBase = window.AetherIOS?.getProxyBase?.();
    if (iosBase) {
      detectedLocalProxyBase = String(iosBase).replace(/\/+$/, '');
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
  // When iOS WKScriptMessageHandler bridge is already present, probe audio proxy quickly in background without blocking API startup
  const probeLoop = async (timeoutMs) => {
    const deadline = Date.now() + timeoutMs;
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
  };
  if (typeof window !== 'undefined' && window.__AetherIOSHttp?.request) {
    probeLoop(2400).catch(() => {});
    return initial || 'http://127.0.0.1:3921';
  }
  return probeLoop(1400);
}

export function resolveMediaBase() {
  const remote = resolveGatewayBase();
  if (remote) return remote;
  if (shouldUseMobileDirectMode()) return getNativeLocalProxyBase();
  return '';
}
