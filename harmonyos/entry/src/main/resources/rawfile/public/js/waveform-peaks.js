// Luminous Liquid Glass Audio Waveform Scrubber Engine (v2.4.4)
// Supports real PCM peak extraction for local/cached AudioBuffers and deterministic
// musical-phrase waveform envelopes for zero-bandwidth online stream previews.

function fnv1aHash(str = '') {
  let h = 2166136261 >>> 0;
  const s = String(str || 'aether');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

export function extractPcmWaveformPeaks(channelData, barCount = 72) {
  const count = Math.max(8, Math.min(256, Math.floor(Number(barCount) || 72)));
  const out = new Float32Array(count);
  if (!channelData || !channelData.length) {
    out.fill(0.2);
    return out;
  }
  const blockSize = Math.max(1, Math.floor(channelData.length / count));
  let globalMax = 1e-6;
  for (let b = 0; b < count; b++) {
    const start = b * blockSize;
    const end = Math.min(channelData.length, start + blockSize);
    let sumSq = 0;
    let peak = 0;
    const step = Math.max(1, Math.floor((end - start) / 128));
    let n = 0;
    for (let i = start; i < end; i += step) {
      const a = Math.abs(channelData[i] || 0);
      if (a > peak) peak = a;
      sumSq += a * a;
      n += 1;
    }
    const rms = n > 0 ? Math.sqrt(sumSq / n) : 0;
    const val = rms * 0.65 + peak * 0.35;
    out[b] = val;
    if (val > globalMax) globalMax = val;
  }
  for (let b = 0; b < count; b++) {
    out[b] = Number(Math.max(0.12, Math.min(1.0, out[b] / globalMax)).toFixed(4));
  }
  return out;
}

export function synthesizeMusicalWaveform(seedStr = '', barCount = 72) {
  const count = Math.max(8, Math.min(256, Math.floor(Number(barCount) || 72)));
  let state = fnv1aHash(seedStr) || 0x9e3779b9;
  const nextRand = () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };

  const out = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    // Natural song arc: gentle intro -> verse -> 1st chorus -> bridge -> final climax -> fade outro
    const intro = Math.min(1, t / 0.12);
    const outro = Math.min(1, (1 - t) / 0.1);
    const chorus1 = Math.exp(-Math.pow((t - 0.36) / 0.16, 2)) * 0.45;
    const chorus2 = Math.exp(-Math.pow((t - 0.72) / 0.18, 2)) * 0.52;
    const micro = Math.sin(t * 26 + nextRand() * 1.4) * 0.14 + nextRand() * 0.24;
    const raw = (0.28 + chorus1 + chorus2 + micro) * (0.45 + 0.55 * intro * outro);
    out[i] = Number(Math.max(0.14, Math.min(1.0, raw)).toFixed(4));
  }
  return out;
}

export function renderWaveformCanvas(
  canvas,
  peaks,
  { progress = 0, loopStartRatio = null, loopEndRatio = null, accentA = '#52dbff', accentB = '#9473ff' } = {}
) {
  if (!canvas || !peaks || !peaks.length) return;
  const ctx = canvas.getContext?.('2d');
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  const p = Math.max(0, Math.min(1, Number(progress) || 0));
  const hasStart = Number.isFinite(loopStartRatio);
  const hasLoop =
    hasStart &&
    Number.isFinite(loopEndRatio) &&
    loopEndRatio > loopStartRatio;

  if (hasLoop) {
    const lx = Math.max(0, Math.min(1, loopStartRatio)) * w;
    const rx = Math.max(0, Math.min(1, loopEndRatio)) * w;
    ctx.fillStyle = 'rgba(82, 219, 255, 0.20)';
    ctx.fillRect(lx, 0, Math.max(2, rx - lx), h);
  } else if (hasStart) {
    const lx = Math.max(0, Math.min(1, loopStartRatio)) * w;
    ctx.fillStyle = 'rgba(82, 219, 255, 0.85)';
    ctx.fillRect(Math.max(0, lx - 1), 0, 2, h);
  }

  const gradKey = `${w}:${accentA}:${accentB}`;
  let grad = canvas._wfGradKey === gradKey ? canvas._wfGrad : null;
  if (!grad) {
    grad = ctx.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, accentA);
    grad.addColorStop(1, accentB);
    canvas._wfGrad = grad;
    canvas._wfGradKey = gradKey;
  }

  const n = peaks.length;
  const slotW = w / n;
  const barW = Math.max(1.5, slotW * 0.62);

  for (let i = 0; i < n; i++) {
    const ratio = (i + 0.5) / n;
    const amp = Math.max(0.12, Math.min(1.0, peaks[i]));
    const bh = Math.max(2, amp * (h - 2));
    const x = i * slotW + (slotW - barW) * 0.5;
    const y = (h - bh) * 0.5;
    ctx.fillStyle = ratio <= p ? grad : 'rgba(218, 234, 255, 0.26)';
    ctx.fillRect(x, y, barW, bh);
  }
}
