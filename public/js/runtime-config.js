// Default public cloud gateway URL baked into native iOS builds by GitHub Actions
// when repository variable AETHER_PUBLIC_GATEWAY is set (e.g. https://aether-pulse.onrender.com).
// Leave empty for same-origin web / local desktop mode.
export const DEFAULT_PUBLIC_GATEWAY = '';

export const GATEWAY_STORAGE_KEY = 'aether_gateway_base';

export function isNativeCapacitorApp() {
  try {
    return (
      window.location.protocol === 'capacitor:' ||
      window.location.protocol === 'ionic:' ||
      Boolean(window.Capacitor?.isNativePlatform?.())
    );
  } catch {
    return false;
  }
}

export function resolveGatewayBase() {
  try {
    const custom = (localStorage.getItem(GATEWAY_STORAGE_KEY) || '').trim().replace(/\/+$/, '');
    if (custom) return custom;
  } catch {
    // ignore storage errors
  }
  if (isNativeCapacitorApp() && DEFAULT_PUBLIC_GATEWAY) {
    return DEFAULT_PUBLIC_GATEWAY.trim().replace(/\/+$/, '');
  }
  return '';
}
