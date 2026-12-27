// Aether Pulse (v2.7.4) — Perceptual Logarithmic S-Curve Sleep Timer Fade-Out
// Melts bedtime music smoothly down an equal-loudness perceptual curve over the final 45 seconds
// while dimming visual particle beat reactivity into tranquil starlight.

export const DEFAULT_SLEEP_FADE_SEC = 45;

export function computeSleepFadeCurve(remainingSec = 0, fadeWindowSec = DEFAULT_SLEEP_FADE_SEC) {
  const rem = Math.max(0, Number(remainingSec) || 0);
  const win = Math.max(5, Number(fadeWindowSec) || DEFAULT_SLEEP_FADE_SEC);
  if (rem >= win) {
    return { fading: false, progress: 0, audioGain: 1.0, visualDim: 1.0 };
  }
  const t = rem / win; // 1.0 -> 0.0
  const smooth = 0.5 - 0.5 * Math.cos(t * Math.PI); // Smooth S-curve 1 -> 0
  // Weber-Fechner perceptual curve (power 2.2 approximates linear dB attenuation)
  const audioGain = Number(Math.max(0.006, Math.min(1.0, Math.pow(smooth, 2.2))).toFixed(4));
  const visualDim = Number(Math.max(0.22, Math.min(1.0, 0.22 + 0.78 * smooth)).toFixed(4));
  return {
    fading: true,
    progress: Number((1 - t).toFixed(3)),
    audioGain,
    visualDim,
  };
}
