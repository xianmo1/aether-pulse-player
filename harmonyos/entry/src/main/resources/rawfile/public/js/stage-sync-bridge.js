// Aether Pulse (v2.0.0) — Dual-Monitor / Multi-Window BroadcastChannel Stage Sync Bridge
// Streams real-time audio metrics, active lyric, formation & palette from controller window
// to a frameless secondary-monitor visual stage (?stageOnly=1) with zero duplicate audio output.

export const STAGE_CHANNEL_NAME = 'aether_pulse_stage_v2';

function safeSyncNum(v, max = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return 0;
  const clamped = Math.max(0, Math.min(max, n));
  return Math.round(clamped * 10000) / 10000;
}

export function buildStageSyncPacket({
  presetId = 'supernova',
  cameraMode = 'drift',
  palette = null,
  track = null,
  lyricText = '',
  lyricSub = '',
  lyricProgress = 0.5,
  metrics = null,
} = {}) {
  const bins16 = [];
  if (metrics?.bins64) {
    for (let i = 0; i < 16; i++) {
      bins16.push(safeSyncNum(metrics.bins64[i * 4], 1));
    }
  }
  return {
    v: 2,
    ts: Date.now(),
    presetId: String(presetId || 'supernova'),
    cameraMode: String(cameraMode || 'drift'),
    palette: palette && Array.isArray(palette.rgb) && palette.rgb.length === 3 ? palette : null,
    track: track
      ? {
          uid: String(track.uid || ''),
          title: String(track.title || '').slice(0, 80),
          artist: String(track.artist || '').slice(0, 80),
          cover: String(track.cover || '').slice(0, 2048),
        }
      : null,
    lyricText: String(lyricText || '').slice(0, 120),
    lyricSub: String(lyricSub || '').slice(0, 160),
    lyricProgress: safeSyncNum(lyricProgress, 1),
    metrics: metrics
      ? {
          bass: safeSyncNum(metrics.bass, 1.5),
          mid: safeSyncNum(metrics.mid, 1.5),
          treble: safeSyncNum(metrics.treble, 1.5),
          energy: safeSyncNum(metrics.energy, 1.5),
          beat: Boolean(metrics.beat),
          beatPulse: safeSyncNum(metrics.beatPulse, 2.0),
          snare: Boolean(metrics.snare),
          snarePulse: safeSyncNum(metrics.snarePulse, 1.5),
          bins16,
        }
      : null,
  };
}

export function expandBins16To64(bins16 = [], targetBuf = null) {
  const out = targetBuf instanceof Float32Array && targetBuf.length >= 64 ? targetBuf : new Float32Array(64);
  if (!Array.isArray(bins16) || !bins16.length) {
    out.fill(0, 0, 64);
    return out;
  }
  for (let i = 0; i < 64; i++) {
    const pos = (i / 63) * (bins16.length - 1);
    const lo = Math.floor(pos);
    const hi = Math.min(bins16.length - 1, lo + 1);
    const frac = pos - lo;
    out[i] = (Number(bins16[lo]) || 0) * (1 - frac) + (Number(bins16[hi]) || 0) * frac;
  }
  return out;
}

export function parseStageSyncPacket(raw, scratchBins64 = null) {
  if (!raw || typeof raw !== 'object' || raw.v !== 2) return null;
  if (raw.metrics && Array.isArray(raw.metrics.bins16)) {
    return {
      ...raw,
      metrics: {
        ...raw.metrics,
        bins64: expandBins16To64(raw.metrics.bins16, scratchBins64),
      },
    };
  }
  return raw;
}

export class StageSyncBridge {
  constructor({ role = 'host', onPacket = null } = {}) {
    this.role = role;
    this.onPacket = onPacket;
    this.channel = null;
    this.lastSentAt = -Infinity;
    this.connected = false;
    this._recvBins64 = new Float32Array(64);
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        this.channel = new BroadcastChannel(STAGE_CHANNEL_NAME);
        this.connected = true;
        if (this.role === 'stage' && typeof this.onPacket === 'function') {
          this.channel.onmessage = (ev) => {
            const parsed = parseStageSyncPacket(ev.data, this._recvBins64);
            if (parsed) this.onPacket(parsed);
          };
        }
      } catch {
        this.connected = false;
      }
    }
  }

  broadcast(payload, nowMs = performance.now()) {
    if (!this.channel || this.role !== 'host') return false;
    // Throttle sync stream cleanly to ~30Hz (33ms) for zero overhead
    if (nowMs - this.lastSentAt < 33) return false;
    this.lastSentAt = nowMs;
    try {
      this.channel.postMessage(buildStageSyncPacket(payload));
      return true;
    } catch {
      return false;
    }
  }

  close() {
    if (this.channel) {
      try { this.channel.onmessage = null; } catch {}
      try { this.channel.close(); } catch {}
    }
    this.channel = null;
    this.connected = false;
  }
}
