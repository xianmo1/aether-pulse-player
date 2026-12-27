// Aether Pulse (v2.6.5) — Studio Lissajous Stereo Phase Goniometer & Correlation Meter
// Rotates (L, R) by 45 degrees into Mid (vertical) / Side (horizontal) coordinates and
// computes Pearson stereo phase correlation r in [-1, +1].

const INV_SQRT2 = Math.SQRT1_2;

/**
 * Computes stereo phase correlation r in [-1, +1] and stereo width ratio (0 = pure mono, 1 = pure anti-phase).
 */
export function computePhaseCorrelation(leftSamples, rightSamples) {
  const n = Math.min(leftSamples?.length || 0, rightSamples?.length || 0);
  if (n <= 0) {
    return { correlation: 1, widthRatio: 0, status: '静默' };
  }
  let sumLR = 0;
  let sumLL = 0;
  let sumRR = 0;
  let sumMid2 = 0;
  let sumSide2 = 0;

  for (let i = 0; i < n; i++) {
    const l = Number(leftSamples[i]) || 0;
    const r = Number(rightSamples[i]) || 0;
    sumLR += l * r;
    sumLL += l * l;
    sumRR += r * r;
    const mid = (l + r) * INV_SQRT2;
    const side = (l - r) * INV_SQRT2;
    sumMid2 += mid * mid;
    sumSide2 += side * side;
  }

  const denom = Math.sqrt(sumLL * sumRR);
  if (denom < 1e-8) {
    return { correlation: 1, widthRatio: 0, status: '静默' };
  }
  const corr = Math.max(-1, Math.min(1, sumLR / denom));
  const totalEnergy = sumMid2 + sumSide2;
  const widthRatio = totalEnergy > 1e-8 ? Math.min(1, sumSide2 / totalEnergy) : 0;

  let status = '立体声均衡';
  if (corr >= 0.96) status = '单声道居中';
  else if (corr < 0) status = '反相预警';
  else if (corr < 0.35) status = '超宽环绕';

  return {
    correlation: Number(corr.toFixed(3)),
    widthRatio: Number(widthRatio.toFixed(3)),
    status,
  };
}

/**
 * Projects a single (L, R) sample pair into 45-degree rotated Goniometer coordinates:
 * x = (L - R) / sqrt(2) (horizontal Side spread, +x right / -x left)
 * y = (L + R) / sqrt(2) (vertical Mid axis)
 */
export function projectGoniometerPoint(l = 0, r = 0) {
  const safeL = Number.isFinite(Number(l)) ? Number(l) : 0;
  const safeR = Number.isFinite(Number(r)) ? Number(r) : 0;
  return {
    x: Number(((safeR - safeL) * INV_SQRT2).toFixed(4)),
    y: Number(((safeL + safeR) * INV_SQRT2).toFixed(4)),
  };
}

/**
 * Renders the luminous Liquid Glass Lissajous Goniometer & Phase Correlation Bar onto a Canvas2D context.
 */
export function renderGoniometerOverlay(ctx, leftSamples, rightSamples, {
  cx = 92,
  cy = 92,
  radius = 66,
  colorA = '#52dbff',
  colorB = '#f28fe0',
} = {}) {
  if (!ctx) return { correlation: 1, widthRatio: 0, status: '静默' };
  const stats = computePhaseCorrelation(leftSamples, rightSamples);

  ctx.save();
  // Translucent Liquid Glass circular bezel
  ctx.beginPath();
  ctx.arc(cx, cy, radius + 8, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 13, 30, 0.56)';
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  ctx.stroke();

  // Reference Mid (vertical), Side (horizontal), and L/R ±45° axes
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx, cy + radius);
  ctx.moveTo(cx - radius, cy);
  ctx.lineTo(cx + radius, cy);
  const d = radius * INV_SQRT2;
  ctx.moveTo(cx - d, cy - d);
  ctx.lineTo(cx + d, cy + d);
  ctx.moveTo(cx + d, cy - d);
  ctx.lineTo(cx - d, cy + d);
  ctx.stroke();

  // Luminous Lissajous stereo vector cloud
  const n = Math.min(leftSamples?.length || 0, rightSamples?.length || 0, 256);
  if (n > 1) {
    const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
    grad.addColorStop(0, colorA);
    grad.addColorStop(1, colorB);
    ctx.strokeStyle = grad;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.88;
    ctx.beginPath();
    for (let i = 0; i < n; i++) {
      const l = leftSamples[i] || 0;
      const r = rightSamples[i] || 0;
      const gx = (r - l) * INV_SQRT2;
      const gy = (l + r) * INV_SQRT2;
      const px = cx + Math.max(-1, Math.min(1, gx * 1.45)) * radius;
      const py = cy - Math.max(-1, Math.min(1, gy * 1.45)) * radius;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Labels & Correlation bar below scope
  ctx.globalAlpha = 0.82;
  ctx.fillStyle = '#d8f3ff';
  ctx.font = '600 9px ui-monospace, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillText('M', cx, cy - radius + 9);
  ctx.fillText('L', cx - d - 5, cy - d + 3);
  ctx.fillText('R', cx + d + 5, cy - d + 3);

  const barW = radius * 1.65;
  const barX = cx - barW * 0.5;
  const barY = cy + radius + 16;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(barX, barY, barW, 4);
  const markerX = barX + ((stats.correlation + 1) * 0.5) * barW;
  ctx.fillStyle = stats.correlation < 0 ? '#ff6b8b' : colorA;
  ctx.fillRect(markerX - 3, barY - 1.5, 6, 7);

  ctx.fillStyle = 'rgba(226,245,255,0.9)';
  ctx.fillText(`Φ ${stats.correlation >= 0 ? '+' : ''}${stats.correlation.toFixed(2)} · ${stats.status}`, cx, barY + 15);
  ctx.restore();

  return stats;
}
