// Aether Pulse (v2.6.3) — Audiophile Constant-Headroom Stereo L/R Balance & Output Sink Helper
// Zero external dependencies; never boosts above unity (0 dB) so asymmetric hearing or room
// speaker calibration stays 100% clipping-free.

export function clampBalancePan(pan = 0) {
  const n = Number(pan);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(-1, Math.min(1, n));
  return Math.abs(clamped) < 0.02 ? 0 : Number(clamped.toFixed(3));
}

export function computeStereoBalanceGains(pan = 0) {
  const p = clampBalancePan(pan);
  const left = p > 0 ? Math.cos((p * Math.PI) / 2) : 1.0;
  const right = p < 0 ? Math.cos((-p * Math.PI) / 2) : 1.0;
  const pct = Math.round(Math.abs(p) * 100);
  const label = p === 0 ? '居中 C' : p < 0 ? `左 L${pct}%` : `右 R${pct}%`;
  return {
    pan: p,
    left: Number(Math.max(0, left).toFixed(4)),
    right: Number(Math.max(0, right).toFixed(4)),
    label,
  };
}

export function normalizeOutputDevices(devices = []) {
  const list = Array.isArray(devices) ? devices : [];
  const seen = new Set();
  const out = [{ deviceId: '', label: '系统默认音频输出' }];
  seen.add('');
  seen.add('default');

  let unnamedIdx = 1;
  for (const d of list) {
    if (!d || d.kind !== 'audiooutput') continue;
    const id = String(d.deviceId || '').trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const rawLabel = String(d.label || '').trim();
    out.push({
      deviceId: id,
      label: rawLabel || `音频输出设备 #${unnamedIdx++}`,
    });
  }
  return out;
}
