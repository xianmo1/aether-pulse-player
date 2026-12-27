// Aether Pulse — Beat-Synced 3D Cinematic Camera Rig (v1.8.2)
// Pure zero-dependency camera choreography engine driving WebGL2 yaw, pitch & dolly zoom.

export const CAMERA_MODES = {
  drift: { id: 'drift', label: '微风漂移' },
  orbit: { id: 'orbit', label: '星轨环绕' },
  dolly: { id: 'dolly', label: '电影推轨' },
  beat_snap: { id: 'beat_snap', label: '鼓点切镜' },
};

function wrapAnglePi(rad) {
  const twoPi = Math.PI * 2;
  let a = ((rad + Math.PI) % twoPi + twoPi) % twoPi - Math.PI;
  if (a < -Math.PI) a += twoPi;
  return a;
}

export class CinematicCameraRig {
  constructor({ mode = 'drift' } = {}) {
    this.mode = CAMERA_MODES[mode] ? mode : 'drift';
    this.time = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.zoomOffset = 0;
    this.targetYaw = 0;
    this.targetPitch = 0;
    this.targetZoom = 0;
    this.beatCount = 0;
  }

  setMode(modeId) {
    const next = CAMERA_MODES[modeId] ? modeId : 'drift';
    if (next !== this.mode) {
      // Normalize yaw to [-pi, pi] on mode switch so leaving long orbit sweeps never whip-spins backwards
      this.yaw = wrapAnglePi(this.yaw);
      this.targetYaw = wrapAnglePi(this.targetYaw);
    }
    this.mode = next;
    return this.mode;
  }

  step(dt, { beat = false, beatPulse = 0, bass = 0, energy = 0, mouseX = 0.5, mouseY = 0.5, mouseActive = 0 } = {}) {
    const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
    this.time += safeDt;

    const rawMx = Number(mouseX);
    const rawMy = Number(mouseY);
    const rawActive = Number(mouseActive);
    const active = Number.isFinite(rawActive) ? rawActive : 0;
    const mx = ((Number.isFinite(rawMx) ? rawMx : 0.5) - 0.5) * active;
    const my = ((Number.isFinite(rawMy) ? rawMy : 0.5) - 0.5) * active;
    const b = Number(bass) || 0;
    const bp = Number(beatPulse) || 0;
    const e = Number(energy) || 0;

    if (this.mode === 'orbit') {
      // Continuous majestic 360° orbital sweep around the 3D particle universe
      this.targetYaw += safeDt * (0.36 + e * 0.25);
      // Periodically shift both yaw & targetYaw by -2pi together to keep float precision crisp with zero seam
      const twoPi = Math.PI * 2;
      if (this.yaw > twoPi * 2 && this.targetYaw > twoPi * 2) {
        this.yaw -= twoPi;
        this.targetYaw -= twoPi;
      }
      this.targetPitch = Math.sin(this.time * 0.28) * 0.24 + my * 0.30;
      this.targetZoom = Math.sin(this.time * 0.42) * 0.35 - bp * 0.28;
    } else if (this.mode === 'dolly') {
      // Dramatic cinematic dolly-in / dolly-out tracking energy swells
      this.targetYaw = Math.sin(this.time * 0.22) * 0.42 + mx * 0.48;
      this.targetPitch = Math.cos(this.time * 0.18) * 0.22 + my * 0.32;
      this.targetZoom = Math.sin(this.time * 0.55) * 0.72 - b * 0.45 - bp * 0.35;
    } else if (this.mode === 'beat_snap') {
      // Beat-choreographed damped camera angle cuts on kick drums
      if (beat) {
        this.beatCount += 1;
        const angles = [-0.58, 0.42, -0.24, 0.64, 0.0, -0.46];
        const pitches = [0.22, -0.18, 0.28, -0.12, 0.06, -0.24];
        this.targetYaw = angles[this.beatCount % angles.length];
        this.targetPitch = pitches[this.beatCount % pitches.length];
        this.targetZoom = (this.beatCount % 2 === 0 ? -0.48 : 0.28) - bp * 0.22;
      }
      this.targetYaw += mx * safeDt * 0.8;
    } else {
      // Default silky micro-drift
      this.targetYaw = Math.sin(this.time * 0.13) * 0.22 + mx * 0.44;
      this.targetPitch = Math.cos(this.time * 0.10) * 0.13 + my * 0.30;
      this.targetZoom = -b * 0.20 - bp * 0.24;
    }

    const damp = Math.min(1, safeDt * (this.mode === 'beat_snap' ? 5.2 : 4.0));
    this.yaw += (this.targetYaw - this.yaw) * damp;
    this.pitch += (this.targetPitch - this.pitch) * damp;
    this.zoomOffset += (this.targetZoom - this.zoomOffset) * damp;

    return {
      mode: this.mode,
      yaw: this.yaw,
      pitch: this.pitch,
      zoomOffset: Math.max(-1.1, Math.min(1.2, this.zoomOffset)),
    };
  }
}
