// Aether Pulse (v2.0.8) — Interactive Web MIDI Hardware Controller Particle Stage Bridge
// Maps MIDI Note-On, CC (Mod Wheel / Filter), and Pitch Bend to live 89K+ WebGL2 starbursts, palette shifts & camera cuts.

export function parseMidiMessage(raw) {
  if (!raw || raw.length < 2) return null;
  const status = raw[0] & 0xf0;
  const channel = (raw[0] & 0x0f) + 1;
  const d1 = raw[1] & 0x7f;
  const d2 = raw.length > 2 ? (raw[2] & 0x7f) : 0;

  if (status === 0x90 && d2 > 0) {
    return {
      type: 'note_on',
      channel,
      note: d1,
      velocity: d2,
      normVelocity: d2 / 127,
    };
  }
  if (status === 0x80 || (status === 0x90 && d2 === 0)) {
    return {
      type: 'note_off',
      channel,
      note: d1,
    };
  }
  if (status === 0xb0) {
    return {
      type: 'cc',
      channel,
      controller: d1,
      value: d2,
      normValue: d2 / 127,
    };
  }
  if (status === 0xe0) {
    const bend14 = d1 | (d2 << 7);
    return {
      type: 'pitch_bend',
      channel,
      value: bend14,
      normBend: Math.max(-1, Math.min(1, (bend14 - 8192) / 8192)),
    };
  }
  return null;
}

/**
 * Map a MIDI note (typically C2=36..C7=96) and velocity (1..127) onto normalized 2D stage coordinates,
 * burst intensity, and pitch-class chromatic hue (0..360).
 */
export function midiNoteToStageBurst(note = 60, velocity = 96) {
  const rawNote = Number(note);
  const rawVel = Number(velocity);
  const clampedNote = Math.max(0, Math.min(127, Math.round(Number.isFinite(rawNote) ? rawNote : 60)));
  const normVel = Math.max(0.05, Math.min(1, (Number.isFinite(rawVel) ? rawVel : 96) / 127));
  // Center active keyboard span across C2(36)..C7(96)
  const pitchNorm = Math.max(0, Math.min(1, (clampedNote - 36) / 60));
  const xNorm = 0.12 + pitchNorm * 0.76;
  const yNorm = 0.74 - Math.sin(pitchNorm * Math.PI) * 0.24 - normVel * 0.22;
  const power = Number((0.55 + normVel * 1.55).toFixed(3));
  const hueDeg = (clampedNote % 12) * 30;
  return {
    note: clampedNote,
    xNorm: Number(xNorm.toFixed(4)),
    yNorm: Number(Math.max(0.14, Math.min(0.86, yNorm)).toFixed(4)),
    power,
    hueDeg,
  };
}

export class WebMidiStageBridge {
  constructor({ onBurst, onCC, onPitchBend, onStatus } = {}) {
    this.onBurst = onBurst || (() => {});
    this.onCC = onCC || (() => {});
    this.onPitchBend = onPitchBend || (() => {});
    this.onStatus = onStatus || (() => {});
    this.access = null;
    this.active = false;
    this._startToken = 0;
    this._boundInputs = new Set();
    this._onMessage = (ev) => {
      if (!this.active) return;
      const msg = parseMidiMessage(ev?.data);
      if (!msg) return;
      if (msg.type === 'note_on') {
        this.onBurst(midiNoteToStageBurst(msg.note, msg.velocity), msg);
      } else if (msg.type === 'cc') {
        this.onCC(msg);
      } else if (msg.type === 'pitch_bend') {
        this.onPitchBend(msg);
      }
    };
  }

  async start() {
    if (typeof navigator === 'undefined' || typeof navigator.requestMIDIAccess !== 'function') {
      throw new Error('当前浏览器内核不支持 Web MIDI 接口');
    }
    const token = ++this._startToken;
    const access = await navigator.requestMIDIAccess({ sysex: false });
    if (token !== this._startToken) {
      return 0;
    }
    this.access = access;
    this.active = true;
    this._bindAllInputs();
    this.access.onstatechange = () => {
      if (this.active) this._bindAllInputs();
    };
    return this._boundInputs.size;
  }

  _bindAllInputs() {
    if (!this.access) return;
    const liveConnected = new Set();
    for (const input of this.access.inputs.values()) {
      if (input.state === 'disconnected') continue;
      liveConnected.add(input);
      if (!this._boundInputs.has(input)) {
        input.addEventListener('midimessage', this._onMessage);
        this._boundInputs.add(input);
      }
    }
    // Detach unplugged/stale MIDI inputs so listeners and deviceCount never leak on USB unplug/replug
    for (const bound of [...this._boundInputs]) {
      if (!liveConnected.has(bound)) {
        try {
          bound.removeEventListener('midimessage', this._onMessage);
        } catch {}
        this._boundInputs.delete(bound);
      }
    }
    this.onStatus({ active: this.active, deviceCount: this._boundInputs.size });
  }

  stop() {
    this._startToken++;
    this.active = false;
    for (const input of this._boundInputs) {
      try {
        input.removeEventListener('midimessage', this._onMessage);
      } catch {}
    }
    this._boundInputs.clear();
    if (this.access) this.access.onstatechange = null;
    this.onStatus({ active: false, deviceCount: 0 });
  }
}
