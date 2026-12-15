// Default public cloud gateway URL baked into native iOS / Android / HarmonyOS builds by CI
// when repository variable AETHER_PUBLIC_GATEWAY is set (e.g. https://aether-pulse.onrender.com).
// Leave empty for same-origin web / local desktop mode.
export const DEFAULT_PUBLIC_GATEWAY = '';

export const GATEWAY_STORAGE_KEY = 'aether_gateway_base';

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
