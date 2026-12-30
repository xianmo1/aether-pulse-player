// Aether Pulse Website 2.0 — Zero-Copyright Procedural WebAudio Synth & Synchronized Karaoke Lyrics
// Starts paused/muted by default; a single click wakes up real stereo synthesis + live FFT beat metrics!

export const DEMO_WORLDS = [
  {
    id: 'starlight-drift',
    title: '星云漂移 · Starlight Drift',
    artist: 'Aether Pulse Synth · 112 BPM',
    quality: 'Hi-Res · 实时合成',
    bpm: 112,
    duration: 48,
    rgb: [[0.32, 0.86, 1.0], [0.58, 0.45, 1.0], [0.96, 0.50, 0.86]],
    hex: ['#52dbff', '#9473ff', '#f580db'],
    coverGradient: ['#0c1c3e', '#2466a8', '#8d52f6', '#54e4ff'],
    chordMidi: [
      [50, 57, 60, 64], // Dm9
      [46, 53, 57, 60], // BbMaj7
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 57, 60], // Am7
    ],
    arpNotes: [62, 65, 69, 72, 74, 72, 69, 65],
    lyrics: [
      { t: 0, text: '打开星门的那一秒，光在指尖聚成海', sub: 'The moment the portal opens, starlight gathers at your fingertips' },
      { t: 6, text: '八万九千颗星芒，随每一次底鼓轻轻呼吸', sub: '89,000 GPU particles breathe with every single kick drum' },
      { t: 12, text: '液态玻璃折射夜空，把声音折成流动的镜', sub: 'Liquid glass refracts the night into a flowing sonic mirror' },
      { t: 18, text: '光标划过便成漩涡，停驻一刻即刻成环', sub: 'Trace a vortex with your cursor; pause to summon an orbital halo' },
      { t: 24, text: '逐字浮动的旋律，在三维星尘之间缓缓飘散', sub: 'Word-by-word karaoke lyrics drift gently across 3D stardust' },
      { t: 30, text: '换一张封面，就换一整片为你而亮的宇宙', sub: 'Tap any album cover and watch the whole universe repaint' },
      { t: 36, text: '把这片会发光的声场，一键带回你的桌面与口袋', sub: 'Bring this luminous stage home to your desktop and pocket' },
      { t: 42, text: '欢迎来到星云律动 · Aether Pulse', sub: 'Welcome to Aether Pulse — Open Source Liquid Glass Player' },
    ],
  },
  {
    id: 'liquid-horizon',
    title: '液态地平线 · Liquid Horizon',
    artist: 'Aether Pulse Chillstep · 94 BPM',
    quality: 'SQ 无损 · 暖金琉璃',
    bpm: 94,
    duration: 48,
    rgb: [[1.0, 0.74, 0.38], [0.96, 0.44, 0.62], [0.46, 0.56, 1.0]],
    hex: ['#ffbd61', '#f5709e', '#758fff'],
    coverGradient: ['#2c1220', '#a64454', '#f49b4a', '#ffd588'],
    chordMidi: [
      [53, 57, 60, 64], // FMaj7
      [52, 55, 59, 62], // Em7
      [50, 53, 57, 60], // Dm7
      [48, 55, 59, 64], // CMaj7
    ],
    arpNotes: [65, 69, 72, 76, 79, 76, 72, 69],
    lyrics: [
      { t: 0, text: '琥珀色的余晖漫过玻璃边缘，温柔落进耳畔', sub: 'Amber twilight spills across liquid glass rims into your ears' },
      { t: 6, text: '离线缓存把偏爱藏进发光的盒子，飞行模式也能听', sub: 'Offline cache seals your favorites in a glowing vault — playable anywhere' },
      { t: 12, text: '本地 FLAC 与线上歌单，在同一片星海无缝衔接', sub: 'Local FLAC folders and online queues blend seamlessly' },
      { t: 18, text: '午后暖金或是深夜极紫，光影随你此刻的时间流动', sub: 'Afternoon gold or midnight violet — light adapts to your local hour' },
      { t: 24, text: '点下导出按钮，九比十六的歌词影片即刻生成', sub: 'Tap export to capture a crisp 9:16 vertical lyric video' },
      { t: 30, text: '按下 W 键隐去一切边框，整块屏幕化作音乐壁纸', sub: 'Press W to hide every chrome — turn your display into a living wallpaper' },
      { t: 36, text: '没有复杂账户束缚，品味只留存在你的设备之中', sub: 'Zero cloud tracking — your daily taste stays strictly on your device' },
      { t: 42, text: '液态成镜，声随心动 · Liquid Horizon', sub: 'Where glass becomes liquid and sound becomes light' },
    ],
  },
  {
    id: 'prism-pulse',
    title: '棱镜脉冲 · Prism Pulse',
    artist: 'Aether Pulse Future · 122 BPM',
    quality: 'Master · 翡翠极光',
    bpm: 122,
    duration: 48,
    rgb: [[0.22, 0.96, 0.80], [0.30, 0.68, 1.0], [0.76, 0.48, 1.0]],
    hex: ['#38f5cc', '#4dadff', '#c27aff'],
    coverGradient: ['#06242a', '#137a82', '#38e8c6', '#6ca4ff'],
    chordMidi: [
      [45, 52, 57, 60], // Am7
      [41, 48, 53, 57], // FMaj7
      [48, 55, 60, 64], // C
      [43, 50, 55, 59], // G
    ],
    arpNotes: [69, 72, 76, 79, 81, 79, 76, 72],
    lyrics: [
      { t: 0, text: '极光穿过棱镜，把每一个节拍折成翡翠频谱', sub: 'Aurora pierces the prism, bending every beat into emerald light' },
      { t: 6, text: '局域网扫码双向同步，128 位令牌守护你的歌单', sub: '128-bit LAN QR sync merges playlists across devices with zero cloud' },
      { t: 12, text: 'M3U8 与 JSON 标准互通，喜欢的歌单永不被困住', sub: 'Open M3U8 & JSON import/export keeps your library forever yours' },
      { t: 18, text: 'Windows、macOS、Linux、Android、iOS、鸿蒙全端同行', sub: 'Built for Windows, macOS, Linux, Android, iOS & HarmonyOS' },
      { t: 24, text: '四百余项自动化测试护航，每一版都有 SHA-256 核验', sub: 'Backed by 400+ automated tests and cryptographic SHA-256 sums' },
      { t: 30, text: '国内多节点加速直连，点下即刻满速启程', sub: 'Direct China-accelerated mirrors deliver full-speed downloads' },
      { t: 36, text: '每一记鼓点都在重塑星轨，你就是这场演出的导演', sub: 'Every drum hit reshapes the cosmos — you conduct the stage' },
      { t: 42, text: 'Aether Pulse · 让好看真正被看见', sub: 'Aether Pulse — Making beauty seen and shared' },
    ],
  },
  {
    id: 'crimson-eclipse',
    title: '玫瑰蚀光 · Crimson Eclipse',
    artist: '视觉色板 · 封面换色演示',
    quality: 'Hi-Res · 玫瑰星云',
    bpm: 108,
    duration: 48,
    rgb: [[1.0, 0.38, 0.56], [0.98, 0.62, 0.36], [0.64, 0.42, 1.0]],
    hex: ['#ff618f', '#fa9e5c', '#a36bff'],
    coverGradient: ['#28091b', '#a82258', '#f55c7a', '#ffb468'],
    chordMidi: [
      [48, 55, 58, 62], // Cm9
      [44, 51, 55, 58], // AbMaj7
      [46, 53, 58, 62], // Bb
      [43, 50, 55, 58], // Gm7
    ],
    arpNotes: [60, 63, 67, 70, 74, 70, 67, 63],
    lyrics: [
      { t: 0, text: '玫瑰星云点亮暗夜，封面色彩瞬间接管整座舞台', sub: 'Crimson nebula ignites the night as cover hues command the stage' },
      { t: 8, text: '不必写一个字，点一下封面就能看见动态取色引擎', sub: 'No explanation needed — tap a cover to feel live color extraction' },
      { t: 16, text: '光晕、粒子、玻璃折射与歌词高光同步流转', sub: 'Halo, particles, glass tint and lyrics shift in perfect harmony' },
      { t: 24, text: '一键生成 1080×1520 液态玻璃金句卡片分享给好友', sub: 'Generate 1080×1520 Liquid Glass quote cards with one click' },
      { t: 32, text: '让每一首单曲循环，都拥有专属的电影级光影', sub: 'Give every favorite track its own cinema-grade atmosphere' },
      { t: 40, text: 'Crimson Eclipse · Aether Pulse', sub: 'Crimson Eclipse — Dynamic Cover World' },
    ],
  },
  {
    id: 'polar-aurora',
    title: '冰川极光 · Polar Aurora',
    artist: '视觉色板 · 清透冬雪',
    quality: 'Hi-Res · 冰晶清透',
    bpm: 102,
    duration: 48,
    rgb: [[0.52, 0.88, 1.0], [0.36, 0.58, 1.0], [0.88, 0.94, 1.0]],
    hex: ['#85e0ff', '#5c94ff', '#e0f0ff'],
    coverGradient: ['#071830', '#1d4d8f', '#5cc6ff', '#e4f6ff'],
    chordMidi: [
      [52, 59, 62, 66], // Em9
      [48, 55, 59, 64], // CMaj7
      [43, 50, 54, 59], // GMaj7
      [45, 52, 57, 62], // Asus4
    ],
    arpNotes: [64, 67, 71, 74, 76, 74, 71, 67],
    lyrics: [
      { t: 0, text: '冰川之上的冷冽星光，随冬日细雪轻轻飘落', sub: 'Glacial starlight drifts gently alongside winter snow' },
      { t: 8, text: '清透模式玻璃面板，让每一颗粒子毫无遮挡地呼吸', sub: 'Clear Liquid Glass lets every particle shine right through' },
      { t: 16, text: '桌面端透明穿透悬浮词，工作与音乐互不打扰', sub: 'Click-through floating lyrics blend seamlessly into your desktop' },
      { t: 24, text: '五段均衡器与响度均衡，让不同平台的歌同样悦耳', sub: '5-band EQ & loudness leveling unify every music source' },
      { t: 32, text: '开源免费、隐私本机加密，由热爱声音的人持续维护', sub: 'MIT open source with OS-encrypted local credentials' },
      { t: 40, text: 'Polar Aurora · Aether Pulse', sub: 'Polar Aurora — Clear Glass Stage' },
    ],
  },
];

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

// Procedurally paint a high-res square generative album cover onto a data URL
export function createCoverDataUrl(world, size = 240) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const [c0, c1, c2, c3] = world.coverGradient;

  const bg = ctx.createLinearGradient(0, 0, size, size);
  bg.addColorStop(0, c0);
  bg.addColorStop(0.55, c1);
  bg.addColorStop(1, c2);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Volumetric luminous orb inside cover
  const rg = ctx.createRadialGradient(size * 0.52, size * 0.44, size * 0.04, size * 0.5, size * 0.5, size * 0.52);
  rg.addColorStop(0, '#ffffff');
  rg.addColorStop(0.26, c3);
  rg.addColorStop(0.62, c2 + '88');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(0, 0, size, size);

  // Orbital rings
  ctx.save();
  ctx.translate(size / 2, size / 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.ellipse(0, 0, size * 0.36, size * 0.16, -0.42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(0, 0, size * 0.28, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Subtle starlight speckles
  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  let s = world.id.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  for (let i = 0; i < 48; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const x = (s / 4294967296) * size;
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    const y = (s / 4294967296) * size;
    ctx.beginPath();
    ctx.arc(x, y, (i % 5 === 0 ? 1.8 : 0.9), 0, Math.PI * 2);
    ctx.fill();
  }
  return c.toDataURL('image/png');
}

export class WebsiteAudioSynth {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.analyser = null;
    this.freqBuf = null;
    this.isPlaying = false;
    this.muted = false;
    this.volume = 0.68;
    this.trackIndex = 0;
    this.elapsed = 0;
    this._step = 0;
    this._timer = null;
    this._lastTick = performance.now();
    this._beatDecay = 0;
    this._prevBass = 0;
    this.localAudioMode = false;
    this.localAudioEl = null;
    this.localSource = null;
    this.localObjectUrl = null;
    this.localTrackMeta = null;
    this.micActive = false;
    this.micStream = null;
    this.micSource = null;
    this.micAnalyser = null;
    this.micBuf = null;
    this._micToken = 0;
    this._snareBuf = null;
    this._hatBuf = null;
    this.bins32 = new Float32Array(32);
    this._metricsOut = { bass: 0, mid: 0, treble: 0, beatPulse: 0, energy: 0, bins32: this.bins32 };
    this.onTrackChange = null;
    this.onPlayStateChange = null;
    this.onLocalAudioError = null;
    this._localErrorSeq = 0;
  }

  get currentTrack() {
    if (this.localAudioMode && this.localTrackMeta) return this.localTrackMeta;
    return DEMO_WORLDS[this.trackIndex] || DEMO_WORLDS[0];
  }

  _ensureCtx() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : this.volume;

    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.78;
    this.freqBuf = new Uint8Array(this.analyser.frequencyBinCount);

    // Subtle stereo shimmer delay for lush liquid-glass acoustic space
    const delay = this.ctx.createDelay(0.5);
    delay.delayTime.value = 0.26;
    const fb = this.ctx.createGain();
    fb.gain.value = 0.26;
    const wet = this.ctx.createGain();
    wet.gain.value = 0.22;
    delay.connect(fb);
    fb.connect(delay);
    delay.connect(wet);
    wet.connect(this.master);

    this.dryBus = this.ctx.createGain();
    this.dryBus.connect(this.master);
    this.dryBus.connect(delay);

    // v1.8.3: Algorithmic Nebula Hall Stereo Reverb Convolver
    this.spatialEnabled = false;
    this.reverbWet = this.ctx.createGain();
    this.reverbWet.gain.value = 0;
    try {
      const sr = this.ctx.sampleRate || 48000;
      const len = Math.floor(sr * 2.2);
      const ir = this.ctx.createBuffer(2, len, sr);
      const chL = ir.getChannelData(0);
      const chR = ir.getChannelData(1);
      let sL = 1337, sR = 7331, lpL = 0, lpR = 0;
      for (let i = 0; i < len; i++) {
        sL = (Math.imul(sL, 1664525) + 1013904223) >>> 0;
        sR = (Math.imul(sR, 1664525) + 1013904223) >>> 0;
        const env = Math.pow(1 - i / len, 2.35) * (i < 600 ? i / 600 : 1);
        lpL = lpL * 0.45 + ((sL / 2147483648 - 1) * env) * 0.55;
        lpR = lpR * 0.45 + ((sR / 2147483648 - 1) * env) * 0.55;
        chL[i] = lpL * 0.55;
        chR[i] = lpR * 0.55;
      }
      const conv = this.ctx.createConvolver();
      conv.buffer = ir;
      this.dryBus.connect(conv);
      conv.connect(this.reverbWet);
      this.reverbWet.connect(this.master);
    } catch {
      // ignore if convolver unsupported
    }

    this.master.connect(this.analyser);
    this.analyser.connect(this.ctx.destination);
    // Pre-allocate procedural snare & hi-hat noise buffers once (zero per-beat AudioBuffer churn)
    const sr = this.ctx.sampleRate || 48000;
    const snareLen = Math.max(64, Math.floor(sr * 0.14));
    this._snareBuf = this.ctx.createBuffer(1, snareLen, sr);
    const sd = this._snareBuf.getChannelData(0);
    for (let i = 0; i < snareLen; i++) sd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (snareLen * 0.28));
    const hatLen = Math.max(32, Math.floor(sr * 0.045));
    this._hatBuf = this.ctx.createBuffer(1, hatLen, sr);
    const hd = this._hatBuf.getChannelData(0);
    for (let i = 0; i < hatLen; i++) hd[i] = (Math.random() * 2 - 1) * Math.exp(-i / (hatLen * 0.25));
    try {
      this._recDest = this.ctx.createMediaStreamDestination();
      this.master.connect(this._recDest);
    } catch {
      this._recDest = null;
    }
  }

  setSpatialHall(enabled) {
    this.spatialEnabled = Boolean(enabled);
    if (this.reverbWet && this.ctx) {
      this.reverbWet.gain.setTargetAtTime(this.spatialEnabled ? 0.46 : 0.0, this.ctx.currentTime, 0.06);
    }
    return this.spatialEnabled;
  }

  getRecordableAudioStream() {
    this._ensureCtx();
    return this._recDest ? this._recDest.stream : null;
  }

  _playKick(t) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(142, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.13);
    g.gain.setValueAtTime(0.68, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.3);
    this._beatDecay = 1.0;
  }

  _playSnare(t) {
    if (!this.ctx || !this._snareBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._snareBuf;
    const flt = this.ctx.createBiquadFilter();
    flt.type = 'bandpass';
    flt.frequency.value = 1800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.24, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    src.connect(flt);
    flt.connect(g);
    g.connect(this.dryBus);
    src.start(t);
  }

  _playHat(t, accent = 0.08) {
    if (!this.ctx || !this._hatBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this._hatBuf;
    const hp = this.ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6800;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(accent, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
    src.connect(hp);
    hp.connect(g);
    g.connect(this.master);
    src.start(t);
  }

  _playPad(chord, dur, t) {
    if (!this.ctx) return;
    for (const m of chord) {
      const osc = this.ctx.createOscillator();
      const flt = this.ctx.createBiquadFilter();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(midiToFreq(m), t);
      flt.type = 'lowpass';
      flt.frequency.setValueAtTime(920, t);
      flt.frequency.linearRampToValueAtTime(1650, t + dur * 0.5);
      flt.frequency.linearRampToValueAtTime(740, t + dur);
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.065, t + 0.22);
      g.gain.setValueAtTime(0.058, t + dur - 0.25);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.connect(flt);
      flt.connect(g);
      g.connect(this.dryBus);
      osc.start(t);
      osc.stop(t + dur + 0.05);
    }
  }

  _playBass(rootMidi, dur, t) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const flt = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(midiToFreq(rootMidi - 12), t);
    flt.type = 'lowpass';
    flt.frequency.value = 340;
    g.gain.setValueAtTime(0.28, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(flt);
    flt.connect(g);
    g.connect(this.master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _playArp(midi, dur, t) {
    if (!this.ctx) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(midiToFreq(midi), t);
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(0.095, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g);
    g.connect(this.dryBus);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  _scheduleStep() {
    if (!this.isPlaying || !this.ctx) return;
    const tr = this.currentTrack;
    const stepDur = 60 / tr.bpm / 4; // 16th note
    const now = this.ctx.currentTime + 0.02;
    const stepInBar = this._step % 16;
    const barIdx = Math.floor(this._step / 16) % tr.chordMidi.length;
    const chord = tr.chordMidi[barIdx];

    if (stepInBar === 0) {
      this._playPad(chord, stepDur * 16, now);
    }
    if (stepInBar === 0 || stepInBar === 8 || (tr.bpm >= 115 && (stepInBar === 4 || stepInBar === 12))) {
      this._playKick(now);
    }
    if (stepInBar === 4 || stepInBar === 12) {
      if (tr.bpm < 115) this._playSnare(now);
      else if (stepInBar === 12) this._playSnare(now);
    }
    if (stepInBar % 2 === 1) {
      this._playHat(now, stepInBar % 4 === 3 ? 0.075 : 0.042);
    }
    if (stepInBar === 0 || stepInBar === 6 || stepInBar === 10) {
      this._playBass(chord[0], stepDur * 3.5, now);
    }
    if (stepInBar % 2 === 0) {
      const note = tr.arpNotes[(this._step / 2) % tr.arpNotes.length];
      this._playArp(note, stepDur * 2.2, now);
    }
    this._step++;
  }

  async loadLocalAudioFile(file, { title = '', artist = '', lyrics = [] } = {}) {
    this._ensureCtx();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    clearInterval(this._timer);
    this._timer = null;

    if (!this.localAudioEl) {
      this.localAudioEl = new Audio();
      this.localAudioEl.crossOrigin = 'anonymous';
      this.localAudioEl.loop = true;
      this.localAudioEl.preload = 'auto';
      if (this.ctx && this.dryBus) {
        this.localSource = this.ctx.createMediaElementSource(this.localAudioEl);
        this.localSource.connect(this.dryBus);
      }
      this.localAudioEl.addEventListener('ended', () => {
        this.isPlaying = false;
        this.onPlayStateChange?.(false);
      });
      this.localAudioEl.addEventListener('error', () => {
        if (!this.localAudioMode) return;
        const errSeq = this._localErrorSeq;
        this.localAudioMode = false;
        this.isPlaying = false;
        if (this.localObjectUrl) {
          try { URL.revokeObjectURL(this.localObjectUrl); } catch {}
          this.localObjectUrl = null;
        }
        try {
          this.localAudioEl.pause();
          this.localAudioEl.removeAttribute('src');
        } catch {}
        this.onPlayStateChange?.(false);
        if (errSeq === this._localErrorSeq) {
          this._localErrorSeq += 1;
          this.onLocalAudioError?.(new Error('本地音频解码失败，文件可能已损坏或浏览器不支持该格式'));
        }
      });
    }

    if (this.localObjectUrl) {
      try { URL.revokeObjectURL(this.localObjectUrl); } catch {}
    }
    this._localErrorSeq += 1;
    this.localObjectUrl = URL.createObjectURL(file);
    this.localAudioEl.src = this.localObjectUrl;
    this.localAudioEl.currentTime = 0;
    this.localAudioMode = true;

    const baseWorld = DEMO_WORLDS[this.trackIndex] || DEMO_WORLDS[0];
    this.localTrackMeta = {
      id: 'local-user-audio',
      title: title || file.name || '本地音频',
      artist: artist || '本地直读 · 零上传 WebAudio',
      quality: 'LOCAL FFT',
      bpm: 116,
      duration: 180,
      hex: baseWorld.hex,
      rgb: baseWorld.rgb,
      lyrics: lyrics.length
        ? lyrics
        : [
            { t: 0, text: title || '本地音频实时声场', sub: 'Zero-Upload Browser WebAudio FFT · 89K+ GPU Particles' },
            { t: 10, text: '拖入同名 .lrc 歌词文件即可同步汉字粒子成形', sub: 'Drop a matching .lrc file anytime for live lyric sculpting' },
          ],
    };
    this.localAudioEl.onloadedmetadata = () => {
      if (Number.isFinite(this.localAudioEl.duration) && this.localAudioEl.duration > 1) {
        this.localTrackMeta.duration = this.localAudioEl.duration;
      }
    };
    this.elapsed = 0;
    try {
      await this.localAudioEl.play();
      this.isPlaying = true;
      this.onPlayStateChange?.(true);
    } catch {
      this.isPlaying = false;
      this.onPlayStateChange?.(false);
    }
    return this.localTrackMeta;
  }

  setLocalLyrics(parsedLines = []) {
    if (!parsedLines || !parsedLines.length) return false;
    if (this.localAudioMode && this.localTrackMeta) {
      this.localTrackMeta.lyrics = parsedLines;
      return true;
    }
    return false;
  }

  async toggleMicInput() {
    if (this.micActive) {
      this.stopMicInput();
      return false;
    }
    const token = ++this._micToken;
    this._ensureCtx();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (token !== this._micToken) return false;
    if (!navigator?.mediaDevices?.getUserMedia) {
      throw new Error('当前浏览器不支持麦克风声场捕获');
    }
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false },
      video: false,
    });
    if (token !== this._micToken || !this.ctx) {
      for (const t of stream.getTracks()) {
        try { t.stop(); } catch {}
      }
      return false;
    }
    this.pause();
    this.micStream = stream;
    this.micSource = this.ctx.createMediaStreamSource(stream);
    this.micAnalyser = this.ctx.createAnalyser();
    this.micAnalyser.fftSize = 256;
    this.micAnalyser.smoothingTimeConstant = 0.7;
    // Strictly NOT connected to destination to prevent acoustic howl
    this.micSource.connect(this.micAnalyser);
    this.micBuf = new Uint8Array(this.micAnalyser.frequencyBinCount);
    this.micActive = true;
    return true;
  }

  stopMicInput() {
    this._micToken += 1;
    this.micActive = false;
    try { this.micSource?.disconnect(); } catch {}
    try { this.micAnalyser?.disconnect(); } catch {}
    if (this.micStream) {
      for (const t of this.micStream.getTracks()) {
        try { t.stop(); } catch {}
      }
    }
    this.micStream = null;
    this.micSource = null;
    this.micAnalyser = null;
    this.micBuf = null;
  }

  exitLocalAudioMode() {
    if (!this.localAudioMode) return;
    this.localAudioMode = false;
    if (this.localAudioEl) {
      this.localAudioEl.pause();
    }
  }

  dispose() {
    this.pause();
    this.stopMicInput();
    this.exitLocalAudioMode();
    if (this.localAudioEl) {
      try {
        this.localAudioEl.pause();
        this.localAudioEl.removeAttribute('src');
        this.localAudioEl.load?.();
      } catch { /* ignore */ }
    }
    if (this.localObjectUrl) {
      try { URL.revokeObjectURL(this.localObjectUrl); } catch { /* ignore */ }
      this.localObjectUrl = null;
    }
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      this._snareBuf = null;
      this._hatBuf = null;
      try { ctx.close?.().catch?.(() => {}); } catch { /* ignore */ }
    }
  }

  async play() {
    this._ensureCtx();
    if (this.ctx && this.ctx.state === 'suspended') {
      await this.ctx.resume().catch(() => {});
    }
    if (this.localAudioMode && this.localAudioEl) {
      try {
        await this.localAudioEl.play();
        this.isPlaying = true;
        this.onPlayStateChange?.(true);
      } catch {}
      return;
    }
    if (this.isPlaying) return;
    this.isPlaying = true;
    this._lastTick = performance.now();
    this._restartSequencer();
    this.onPlayStateChange?.(true);
  }

  pause() {
    this.isPlaying = false;
    clearInterval(this._timer);
    this._timer = null;
    if (this.localAudioEl) {
      this.localAudioEl.pause();
    }
    this.onPlayStateChange?.(false);
  }

  async toggle() {
    if (this.isPlaying) this.pause();
    else await this.play();
    return this.isPlaying;
  }

  setMuted(flag) {
    this.muted = Boolean(flag);
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.muted ? 0 : this.volume, this.ctx.currentTime, 0.03);
    }
  }

  selectTrack(index, { autoplay = false } = {}) {
    this.exitLocalAudioMode();
    const safe = ((index % DEMO_WORLDS.length) + DEMO_WORLDS.length) % DEMO_WORLDS.length;
    this.trackIndex = safe;
    this.elapsed = 0;
    this._step = 0;
    if (this.isPlaying) {
      this._restartSequencer();
    } else if (autoplay) {
      this.play();
    }
    this.onTrackChange?.(this.currentTrack, safe);
  }

  seek(ratio) {
    const dur = this.currentTrack.duration || 48;
    const target = Math.max(0, Math.min(dur, ratio * dur));
    this.elapsed = target;
    if (this.localAudioMode && this.localAudioEl && Number.isFinite(this.localAudioEl.duration)) {
      this.localAudioEl.currentTime = Math.min(this.localAudioEl.duration - 0.1, target);
    }
  }

  _restartSequencer() {
    clearInterval(this._timer);
    const stepMs = Math.round((60 / this.currentTrack.bpm / 4) * 1000);
    this._scheduleStep();
    this._timer = setInterval(() => this._scheduleStep(), stepMs);
  }

  getLyricsState() {
    const tr = this.currentTrack;
    const lines = tr.lyrics || [];
    if (!lines.length) return { prev: '', active: '', sub: '', next: '', progress: 0 };
    const t = this.elapsed % tr.duration;
    let idx = 0;
    for (let i = 0; i < lines.length; i++) {
      if (t >= lines[i].t) idx = i;
    }
    const curStart = lines[idx].t;
    const nextStart = idx + 1 < lines.length ? lines[idx + 1].t : tr.duration;
    const progress = Math.max(0, Math.min(1, (t - curStart) / Math.max(1, nextStart - curStart)));
    return {
      index: idx,
      prev: idx > 0 ? lines[idx - 1].text : '',
      active: lines[idx].text,
      sub: lines[idx].sub || '',
      next: idx + 1 < lines.length ? lines[idx + 1].text : lines[0].text,
      progress,
    };
  }

  sampleMetrics(dt) {
    const now = performance.now();
    const stepDt = Math.min(0.1, (now - this._lastTick) / 1000);
    this._lastTick = now;

    if (this.localAudioMode && this.localAudioEl) {
      if (Number.isFinite(this.localAudioEl.currentTime)) {
        this.elapsed = this.localAudioEl.currentTime;
      }
      if (Number.isFinite(this.localAudioEl.duration) && this.localAudioEl.duration > 1 && this.localTrackMeta) {
        this.localTrackMeta.duration = this.localAudioEl.duration;
      }
    } else if (this.isPlaying) {
      this.elapsed = (this.elapsed + stepDt) % this.currentTrack.duration;
    } else {
      // Gentle ambient lyric showcase advance even before user unmutes (0.45x calm drift)
      this.elapsed = (this.elapsed + stepDt * 0.45) % this.currentTrack.duration;
    }

    this._beatDecay = Math.max(0, this._beatDecay - dt * 3.4);

    if (this.micActive && this.micAnalyser && this.micBuf) {
      this.micAnalyser.getByteFrequencyData(this.micBuf);
      let bass = 0, mid = 0, treble = 0;
      for (let i = 0; i < 6; i++) bass += this.micBuf[i];
      for (let i = 6; i < 24; i++) mid += this.micBuf[i];
      for (let i = 24; i < 64; i++) treble += this.micBuf[i];
      bass = Math.min(1, (bass / (6 * 255)) * 1.45);
      mid = Math.min(1, (mid / (18 * 255)) * 1.35);
      treble = Math.min(1, (treble / (40 * 255)) * 1.35);
      const flux = bass - this._prevBass;
      if (flux > 0.1 && bass > 0.28) {
        this._beatDecay = Math.max(this._beatDecay, Math.min(1.0, bass * 1.2 + flux * 0.6));
      }
      this._prevBass = this._prevBass * 0.72 + bass * 0.28;
      for (let i = 0; i < 32; i++) {
        this.bins32[i] = Math.min(1, (this.micBuf[i * 2] / 255) * 1.35);
      }
      const out = this._metricsOut;
      out.bass = bass;
      out.mid = mid;
      out.treble = treble;
      out.beatPulse = Math.max(this._beatDecay, bass * 0.8);
      out.energy = Math.min(1, bass * 0.55 + mid * 0.35 + treble * 0.25);
      return out;
    }

    if (this.isPlaying && this.analyser && this.freqBuf && !this.muted) {
      this.analyser.getByteFrequencyData(this.freqBuf);
      let bass = 0, mid = 0, treble = 0;
      for (let i = 0; i < 6; i++) bass += this.freqBuf[i];
      for (let i = 6; i < 24; i++) mid += this.freqBuf[i];
      for (let i = 24; i < 64; i++) treble += this.freqBuf[i];
      bass /= 6 * 255;
      mid /= 18 * 255;
      treble /= 40 * 255;
      if (this.localAudioMode) {
        const flux = bass - this._prevBass;
        if (flux > 0.11 && bass > 0.32) {
          this._beatDecay = Math.max(this._beatDecay, Math.min(1.0, bass * 1.15 + flux * 0.6));
        }
        this._prevBass = this._prevBass * 0.72 + bass * 0.28;
      }
      for (let i = 0; i < 32; i++) {
        this.bins32[i] = this.freqBuf[i * 2] / 255;
      }
      const out = this._metricsOut;
      out.bass = bass;
      out.mid = mid;
      out.treble = treble;
      out.beatPulse = Math.max(this._beatDecay, bass * 0.9);
      out.energy = Math.min(1, bass * 0.55 + mid * 0.35 + treble * 0.25);
      return out;
    }

    // Calm ambient idle wave when paused/muted so the Hero Stage already breathes beautifully
    const t = now * 0.001;
    const idlePulse = 0.14 + 0.08 * Math.sin(t * 1.9);
    for (let i = 0; i < 32; i++) {
      this.bins32[i] = 0.08 + 0.10 * Math.abs(Math.sin(t * 1.5 + i * 0.28));
    }
    const out = this._metricsOut;
    out.bass = idlePulse;
    out.mid = 0.12 + 0.06 * Math.cos(t * 1.3);
    out.treble = 0.10 + 0.05 * Math.sin(t * 2.1);
    out.beatPulse = idlePulse * 0.65;
    out.energy = 0.18;
    return out;
  }
}
