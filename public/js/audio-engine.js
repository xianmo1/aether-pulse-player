// Aether Pulse — Unified Web Audio Engine
// (Real Stream + Local Files + Built-in Demo Synth + High-Art Procedural Covers + Spectral-Flux Kick & Snare Beat Detector)

// Gallery-grade atmospheric generative artwork (Apple Music Spatial editorial style)
function makeEditorialCoverSvg(variant) {
  const presets = {
    supernova: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
      <defs>
        <radialGradient id="g1" cx="28%" cy="24%" r="78%">
          <stop offset="0%" stop-color="#3ce8ff" stop-opacity="0.92"/>
          <stop offset="38%" stop-color="#5d42ff" stop-opacity="0.72"/>
          <stop offset="76%" stop-color="#19103d"/>
          <stop offset="100%" stop-color="#070816"/>
        </radialGradient>
        <radialGradient id="g2" cx="76%" cy="68%" r="62%">
          <stop offset="0%" stop-color="#ff5ea8" stop-opacity="0.88"/>
          <stop offset="45%" stop-color="#7c2ae8" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#070816" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="glassArc" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.75"/>
          <stop offset="45%" stop-color="#7ceeff" stop-opacity="0.28"/>
          <stop offset="100%" stop-color="#ff7ad9" stop-opacity="0.06"/>
        </linearGradient>
        <radialGradient id="sphere" cx="35%" cy="30%" r="65%">
          <stop offset="0%" stop-color="#ffffff" stop-opacity="0.96"/>
          <stop offset="22%" stop-color="#8cf4ff" stop-opacity="0.88"/>
          <stop offset="56%" stop-color="#6b4dff" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#150d3a" stop-opacity="0.25"/>
        </radialGradient>
        <filter id="blurLg" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="28"/></filter>
        <filter id="blurSm" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="6"/></filter>
      </defs>
      <rect width="600" height="600" fill="#070816"/>
      <rect width="600" height="600" fill="url(#g1)"/>
      <rect width="600" height="600" fill="url(#g2)"/>
      <!-- Flowing sculpted translucent glass ribbons -->
      <path d="M-80 390 C 90 170, 310 510, 680 180 L 680 320 C 330 600, 120 280, -80 490 Z" fill="url(#glassArc)" opacity="0.55" filter="url(#blurSm)"/>
      <path d="M-60 220 C 160 60, 410 350, 660 90" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="2.2"/>
      <path d="M-40 460 C 200 310, 380 480, 650 260" fill="none" stroke="rgba(140,244,255,0.34)" stroke-width="1.6"/>
      <!-- Sculpted refractive crystal pearl -->
      <circle cx="310" cy="255" r="142" fill="#46c8ff" opacity="0.24" filter="url(#blurLg)"/>
      <circle cx="300" cy="248" r="118" fill="url(#sphere)"/>
      <circle cx="300" cy="248" r="118" fill="none" stroke="rgba(255,255,255,0.52)" stroke-width="1.6"/>
      <ellipse cx="264" cy="204" rx="46" ry="22" transform="rotate(-28 264 204)" fill="rgba(255,255,255,0.42)" filter="url(#blurSm)"/>
      <!-- Fine editorial starlight dust -->
      <g fill="#ffffff" opacity="0.72">
        <circle cx="96" cy="112" r="2.2"/><circle cx="484" cy="96" r="2.8"/><circle cx="432" cy="176" r="1.6"/>
        <circle cx="136" cy="368" r="1.8"/><circle cx="516" cy="312" r="2.1"/><circle cx="212" cy="84" r="1.5"/>
      </g>
    </svg>`,
    aurora: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
      <defs>
        <linearGradient id="sky" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#041524"/><stop offset="55%" stop-color="#0b1838"/><stop offset="100%" stop-color="#1d0d36"/>
        </linearGradient>
        <linearGradient id="curtain1" x1="0%" y1="0%" x2="100%" y2="80%">
          <stop offset="0%" stop-color="#19ffd0" stop-opacity="0.88"/>
          <stop offset="50%" stop-color="#3898ff" stop-opacity="0.65"/>
          <stop offset="100%" stop-color="#d45cff" stop-opacity="0.1"/>
        </linearGradient>
        <linearGradient id="curtain2" x1="100%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#e86bff" stop-opacity="0.75"/>
          <stop offset="55%" stop-color="#2ee8ff" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#041524" stop-opacity="0"/>
        </linearGradient>
        <filter id="b1" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="24"/></filter>
      </defs>
      <rect width="600" height="600" fill="url(#sky)"/>
      <path d="M-40 120 Q 170 280 340 130 T 660 220 L 660 440 Q 410 310 240 420 T -40 340 Z" fill="url(#curtain1)" filter="url(#b1)"/>
      <path d="M-60 280 Q 190 90 420 260 T 680 140 L 680 340 Q 430 460 190 320 T -60 440 Z" fill="url(#curtain2)" filter="url(#b1)"/>
      <circle cx="300" cy="252" r="106" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.45)" stroke-width="1.5"/>
      <circle cx="300" cy="252" r="64" fill="rgba(25,255,208,0.22)" stroke="rgba(255,255,255,0.65)" stroke-width="1.2"/>
    </svg>`,
    solaris: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600">
      <defs>
        <radialGradient id="sunBg" cx="50%" cy="42%" r="72%">
          <stop offset="0%" stop-color="#ffb85c" stop-opacity="0.92"/>
          <stop offset="32%" stop-color="#ff4980" stop-opacity="0.72"/>
          <stop offset="68%" stop-color="#2a164c"/>
          <stop offset="100%" stop-color="#080814"/>
        </radialGradient>
        <radialGradient id="eclipse" cx="46%" cy="44%" r="54%">
          <stop offset="0%" stop-color="#120c22"/>
          <stop offset="84%" stop-color="#190f2e"/>
          <stop offset="100%" stop-color="#ffb86c" stop-opacity="0.85"/>
        </radialGradient>
        <filter id="glowS" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="20"/></filter>
      </defs>
      <rect width="600" height="600" fill="url(#sunBg)"/>
      <circle cx="300" cy="245" r="132" fill="#ffbe6b" opacity="0.65" filter="url(#glowS)"/>
      <circle cx="300" cy="245" r="104" fill="url(#eclipse)" stroke="rgba(255,232,190,0.85)" stroke-width="2"/>
      <ellipse cx="300" cy="435" rx="220" ry="26" fill="rgba(255,175,95,0.28)" filter="url(#glowS)"/>
    </svg>`,
  };
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(presets[variant] || presets.supernova)}`;
}

import { resolveMediaBase, shouldUseMobileDirectMode } from './runtime-config.js';
import {
  SPATIAL_PRESETS,
  resolveSpatialPreset,
  computeMidSideGains,
  computeOrbitPanAngle,
  createRoomImpulseBuffer,
} from './spatial-audio.js';
import { LiveMicAudioInput } from './live-mic-input.js';
import { AMBIENT_CHANNELS, AmbientSoundscapeMixer } from './ambient-mixer.js';
import { VOCAL_MODES, resolveVocalMode, computeCombinedMsGains } from './vocal-isolator.js';
import { TAPE_MODES, resolveTapeMode, computeSemitoneShiftFromRate } from './tape-fx.js';
import { BASS_EXCITER_DEFAULTS, buildSubHarmonicCurve, buildMasteringSoftClipCurve } from './bass-exciter.js';
import { BINAURAL_MODES, BinauralBeatEngine } from './binaural-beats.js';
import { CROSSFEED_PRESETS, resolveCrossfeedPreset, computeCrossfeedMetrics } from './crossfeed-dsp.js';
import { computeReplayGainLinear } from './replaygain.js';
import { resolveStereoWidthPreset, computeMidSideMatrix } from './stereo-width.js';
import { computeStereoBalanceGains } from './audio-balance.js';
import { computeSleepFadeCurve } from './sleep-fader.js';
import { computeBaxandallTiltParams } from './master-tone.js';

export { SPATIAL_PRESETS, AMBIENT_CHANNELS, VOCAL_MODES, TAPE_MODES };

export const DEMO_TRACKS = [
  {
    uid: 'demo:supernova-pulse',
    platform: 'demo',
    id: 'supernova-pulse',
    title: '星海脉动 (Supernova Pulse)',
    artist: 'Aether Pulse Studio',
    album: 'Nebula Resonance',
    cover: makeEditorialCoverSvg('supernova'),
    duration: 96,
    bpm: 122,
    palette: {
      rgb: [[0.14, 0.88, 1.0], [0.68, 0.25, 1.0], [1.0, 0.34, 0.72]],
      hex: ['#24e0ff', '#ad40ff', '#ff57b8'],
    },
    synthConfig: {
      bpm: 122,
      rootMidi: 57,
      chords: [
        [57, 60, 64, 69],
        [53, 57, 60, 65],
        [60, 64, 67, 72],
        [55, 59, 62, 67],
      ],
      arpPattern: [0, 1, 2, 3, 2, 1, 3, 2],
      style: 'synthwave',
    },
    lyric: {
      lrc: `[00:00.00]星海脉动 · Supernova Pulse
[00:03.90]微光在静谧的夜色里缓缓苏醒
[00:07.80]每一次心跳都化作远方的潮汐
[00:11.80]星尘穿过寂静 落在你的耳畔
[00:15.70]词句在无垠夜空里轻盈漂移
[00:19.60]当旋律响起 深空与极光悄然绽放
[00:23.60]流动的音符编织成光年的回声
[00:27.50]越过群山与海面 在同一片夜色汇聚
[00:31.50]闭上眼睛 任清澈声线自由回响
[00:35.40]风从星河彼端吹来 拂过玻璃窗沿
[00:39.30]时间在此刻慢下来 只余光影摇曳
[00:43.30]每一段低吟浅唱 都有星光回应
[00:47.20]让思绪沿着旋律 漂向更远的黎明
[00:51.20]在这片没有重力的静谧星海里
[00:55.10]音乐不再只是被听见 而是被看见
[00:59.00]跟随节拍 跃入下一段光影旅途
[01:03.00]此刻 宇宙与你同频共振
[01:07.00]光尘散落之处 皆是回声
[01:12.00]在静谧深空里 遇见下一首心动旋律
[01:18.00]Aether Pulse · 星云律动`,
      tlyric: `[00:00.00]Supernova Pulse · Nebula Resonance
[00:03.90]Soft starlight awakens across the quiet night
[00:07.80]Every heartbeat turns into a distant tide
[00:11.80]Stardust drifts through silence to meet your ears
[00:15.70]Lyrics float weightlessly across the endless sky
[00:19.60]As the melody rises, distant auroras quietly bloom
[00:23.60]Flowing notes weave echoes across light-years
[00:27.50]Beyond hills and oceans, meeting under one horizon
[00:31.50]Close your eyes and let clear harmonies resonate
[00:35.40]A breeze from the milky way brushes the glass
[00:39.30]Time slows down until only light and shadow sway
[00:43.30]Every quiet refrain finds an answer in the stars
[00:47.20]Let your thoughts drift along the melody toward dawn
[00:51.20]Inside this weightless, serene sea of stars
[00:55.10]Music is no longer just heard — it becomes visible
[00:59.00]Follow the rhythm into the next voyage of light
[01:03.00]At this moment, the cosmos resonates in phase with you
[01:07.00]Wherever stardust settles, melodies echo back
[01:12.00]Find your next favorite song in the quiet cosmos
[01:18.00]Aether Pulse · Nebula Resonance`,
    },
  },
  {
    uid: 'demo:cyber-aurora',
    platform: 'demo',
    id: 'cyber-aurora',
    title: '赛博极光 (Cyber Aurora)',
    artist: 'Neon Horizon',
    album: 'Quantum Drift',
    cover: makeEditorialCoverSvg('aurora'),
    duration: 88,
    bpm: 128,
    palette: {
      rgb: [[0.08, 0.96, 0.74], [0.18, 0.58, 1.0], [0.91, 0.36, 1.0]],
      hex: ['#14f5bd', '#2e94ff', '#e85cff'],
    },
    synthConfig: {
      bpm: 128,
      rootMidi: 62,
      chords: [
        [62, 65, 69, 74],
        [58, 62, 65, 70],
        [60, 64, 67, 72],
        [57, 60, 64, 69],
      ],
      arpPattern: [0, 2, 1, 3, 2, 3, 1, 0],
      style: 'trance',
    },
    lyric: {
      lrc: `[00:00.00]赛博极光 · Cyber Aurora
[00:03.75]穿过霓虹雨幕 驶向午夜频率
[00:07.50]晚风与电光在海平线上缓缓交织
[00:11.25]翡翠与微紫在天穹折射出清澈倒影
[00:15.00]每段副歌都是一次向星空的奔赴
[00:18.75]星火化作流星 掠过安静的夜幕
[00:22.50]在午夜的心跳里失重漂浮
[00:26.25]穿过无尽霓虹 抵达云层之上的微光
[00:30.00]极光与星潮在天际悄然舒展
[00:33.75]即使在静默时刻 旋律依然永不熄灭
[00:37.50]让夜色里的每一束光 都为你停留`,
      tlyric: `[00:00.00]Cyber Aurora · Quantum Drift
[00:03.75]Drifting through neon rain into midnight frequencies
[00:07.50]Evening breeze and starlight weave along the horizon
[00:11.25]Emerald and soft violet refract across the night sky
[00:15.00]Every chorus lifts us closer to the stars
[00:18.75]Sparks turn into meteors gliding across the dark
[00:22.50]Weightless inside a midnight cosmic heartbeat
[00:26.25]Through endless neon toward the glow above the clouds
[00:30.00]Auroras and starlight tides unfold along the sky
[00:33.75]Even in quiet hours, the melody never fades
[00:37.50]Let every beam of midnight light linger for you`,
    },
  },
  {
    uid: 'demo:midnight-solaris',
    platform: 'demo',
    id: 'midnight-solaris',
    title: '午夜索拉里斯 (Midnight Solaris)',
    artist: 'Velvet Cosmos',
    album: 'Orbital Lullaby',
    cover: makeEditorialCoverSvg('solaris'),
    duration: 92,
    bpm: 96,
    palette: {
      rgb: [[1.0, 0.65, 0.18], [1.0, 0.24, 0.45], [0.42, 0.38, 1.0]],
      hex: ['#ffa62e', '#ff3d73', '#6b61ff'],
    },
    synthConfig: {
      bpm: 96,
      rootMidi: 53,
      chords: [
        [53, 57, 60, 64],
        [55, 59, 62, 67],
        [52, 55, 59, 64],
        [57, 60, 64, 67],
      ],
      arpPattern: [0, 1, 2, 3, 2, 1, 0, 2],
      style: 'ambient',
    },
    lyric: {
      lrc: `[00:00.00]午夜索拉里斯 · Midnight Solaris
[00:05.00]琥珀色的星尘缓缓坠入沉静之海
[00:10.00]柔和的节拍像遥远行星的潮汐呼吸
[00:15.00]暖金与玫瑰星云在视野深处铺展
[00:20.00]月光漫过云端 照亮沉睡的海岸
[00:25.00]群星在深蓝天幕下安静流转
[00:30.00]让夜晚安静下来 只剩旋律与微光`,
      tlyric: `[00:00.00]Midnight Solaris · Orbital Lullaby
[00:05.00]Amber stardust slowly descends into the tranquil sea
[00:10.00]Gentle pulses breathe like distant planetary tides
[00:15.00]Warm gold and rose nebulas unfold across deep space
[00:20.00]Moonlight spills across the clouds over a sleeping shore
[00:25.00]Stars drift quietly beneath the midnight horizon
[00:30.00]Let the night quiet down until only melody and glow remain`,
    },
  },
];

function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

class DemoSynthPlayer {
  constructor(ctx, destination) {
    this.ctx = ctx;
    this.destination = destination;
    this.isPlaying = false;
    this.config = DEMO_TRACKS[0].synthConfig;
    this.duration = 96;
    this.elapsed = 0;
    this.stepIndex = 0;
    this.lastWallTime = 0;
    this.timer = null;
    this.nextStepTime = 0;
  }

  load(track) {
    this.stop();
    this.config = track.synthConfig || DEMO_TRACKS[0].synthConfig;
    this.duration = track.duration || 96;
    this.elapsed = 0;
    this.stepIndex = 0;
  }

  play() {
    if (this.isPlaying) return;
    this.isPlaying = true;
    this.lastWallTime = performance.now();
    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.scheduleLoop();
  }

  pause() {
    this.isPlaying = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }

  stop() {
    this.pause();
    this.elapsed = 0;
    this.stepIndex = 0;
  }

  seek(sec) {
    this.elapsed = Math.max(0, Math.min(this.duration, sec));
    const stepDur = 60 / this.config.bpm / 4;
    this.stepIndex = Math.floor(this.elapsed / stepDur);
  }

  getCurrentTime() {
    if (this.isPlaying) {
      const now = performance.now();
      this.elapsed += (now - this.lastWallTime) / 1000;
      this.lastWallTime = now;
      if (this.elapsed >= this.duration) {
        this.elapsed = this.elapsed % this.duration;
      }
    }
    return this.elapsed;
  }

  scheduleLoop() {
    if (!this.isPlaying) return;
    const stepDur = 60 / this.config.bpm / 4;
    while (this.nextStepTime < this.ctx.currentTime + 0.14) {
      this.triggerStep(this.stepIndex, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.stepIndex++;
    }
    this.timer = setTimeout(() => this.scheduleLoop(), 35);
  }

  triggerStep(step, t, stepDur) {
    const ctx = this.ctx;
    const { chords, arpPattern, style } = this.config;
    const bar = Math.floor(step / 16);
    const beatInBar = step % 16;
    const chord = chords[bar % chords.length];

    // 1. Heavy Punchy Sub Kick (drives explosive GPU beat shockwaves!)
    const isKick =
      style === 'ambient'
        ? beatInBar === 0 || beatInBar === 10
        : beatInBar % 4 === 0 || (style === 'trance' && beatInBar === 14);
    if (isKick) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(36, t + 0.14);
      gain.gain.setValueAtTime(0.78, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.29);
      osc.connect(gain);
      gain.connect(this.destination);
      osc.start(t);
      osc.stop(t + 0.31);
    }

    // 2. Crisp Snare / Clap on 4 & 12
    if (beatInBar === 4 || beatInBar === 12) {
      const bufSize = Math.floor(ctx.sampleRate * 0.15);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.22));
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 2100;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(style === 'ambient' ? 0.18 : 0.32, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.15);
      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.destination);
      noise.start(t);
    }

    // 3. Hi-hat shimmer
    if (beatInBar % 2 === 1) {
      const bufSize = Math.floor(ctx.sampleRate * 0.045);
      const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < bufSize; i++) data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufSize * 0.2));
      const noise = ctx.createBufferSource();
      noise.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 7200;
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
      noise.connect(hp);
      hp.connect(gain);
      gain.connect(this.destination);
      noise.start(t);
    }

    // 4. Rolling Synth Bassline
    if (beatInBar % 2 === 0) {
      const osc = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      const bassNote = chord[0] - 12 + (beatInBar === 14 ? 2 : 0);
      osc.frequency.setValueAtTime(midiToFreq(bassNote), t);
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(660, t);
      filter.frequency.exponentialRampToValueAtTime(160, t + stepDur * 1.8);
      gain.gain.setValueAtTime(0.22, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.9);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.destination);
      osc.start(t);
      osc.stop(t + stepDur * 2);
    }

    // 5. Lush Detuned Cosmic Pad
    if (beatInBar === 0) {
      const padDur = stepDur * 16;
      for (const midi of chord) {
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(midiToFreq(midi), t);
        osc.detune.setValueAtTime((Math.random() - 0.5) * 14, t);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1500, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(0.055, t + 0.35);
        gain.gain.linearRampToValueAtTime(0.04, t + padDur - 0.3);
        gain.gain.exponentialRampToValueAtTime(0.001, t + padDur);
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(this.destination);
        osc.start(t);
        osc.stop(t + padDur + 0.05);
      }
    }

    // 6. Sparkling Starlight Arpeggio
    if (style !== 'ambient' || beatInBar % 2 === 0) {
      const noteIdx = arpPattern[step % arpPattern.length] % chord.length;
      const arpMidi = chord[noteIdx] + 12;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = style === 'trance' ? 'sawtooth' : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(arpMidi), t);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3600, t);
      filter.frequency.exponentialRampToValueAtTime(900, t + stepDur * 1.6);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.7);
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.destination);
      osc.start(t);
      osc.stop(t + stepDur * 1.8);
    }
  }
}

export const EQ_BANDS = [
  { freq: 60, label: '60Hz', type: 'lowshelf' },
  { freq: 230, label: '230Hz', type: 'peaking' },
  { freq: 910, label: '910Hz', type: 'peaking' },
  { freq: 3600, label: '3.6kHz', type: 'peaking' },
  { freq: 14000, label: '14kHz', type: 'highshelf' },
];

export const EQ_PRESETS = {
  flat: { name: '原声', gains: [0, 0, 0, 0, 0] },
  pop: { name: '流行', gains: [2, 1, -1, 2.5, 3] },
  bass: { name: '低音', gains: [6, 4.5, 0.5, -1, 1] },
  vocal: { name: '人声', gains: [-1.5, 0.5, 3.5, 4, 1.5] },
  classical: { name: '古典', gains: [2.5, 1, 0, 2, 4] },
};

export class AudioEngine {
  constructor({ onEnded, onError, onStateChange } = {}) {
    this.onEnded = onEnded || (() => {});
    this.onError = onError || (() => {});
    this.onStateChange = onStateChange || (() => {});

    this.audioEl = new Audio();
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.preload = 'auto';
    if ('preservesPitch' in this.audioEl) {
      this.audioEl.preservesPitch = true;
    }

    this.ctx = null;
    this.inputBus = null;
    this.eqFilters = [];
    this.compressor = null;
    this.makeupGain = null;
    this.fadeGain = null;
    this.masterGain = null;
    this.analyser = null;
    this.mediaSource = null;
    this.synth = null;

    this.mode = 'demo';
    this.volume = 0.82;
    this.ducked = false;
    this.playbackRate = 1.0;
    this.crossfadeSec = 0;
    this.loudnessNorm = false;
    this.spatialMode = 'off';
    this.vocalMode = 'off';
    this.tapeMode = 'normal';
    this.preservesPitch = true;
    this.bassExciterEnabled = false;
    this.crossfeedMode = 'off';
    this.stereoWidthMode = 'natural';
    this.channelBalance = 0;
    this.toneTiltDb = 0;
    this.outputSinkId = '';
    this.replayGainLinear = 1.0;
    this.tapeWarmthFilter = null;
    this.bassExciterNodes = null;
    this.crossfeedNodes = null;
    this.stereoWidthNodes = null;
    this.balanceNodes = null;
    this.tiltNodes = null;
    this.masterSoftClipper = null;
    this.spatialOrbitTime = 0;
    this.irCache = new Map();
    this.spatialNodes = null;
    this.micInput = new LiveMicAudioInput({ sensitivity: 1.4 });
    this.ambientMixer = new AmbientSoundscapeMixer();
    this.binauralEngine = new BinauralBeatEngine();
    this.eqPreset = 'flat';
    this.eqGains = [0, 0, 0, 0, 0];
    this.sleepEndAt = 0;
    this.sleepStopAfterTrack = false;
    this.sleepInterval = null;
    this.sleepFadeStarted = false;
    this.onSleepTick = null;
    this.onSleepExpire = null;
    this._pendingSeekHandler = null;

    this.beatGain = 1.35; // User-adjustable beat impact multiplier (0.5..2.2)
    this.freqData = null;
    this.prevFreq = null;
    this.bins64 = new Float32Array(64);
    this._logBinStarts = new Uint16Array(64);
    this._logBinEnds = new Uint16Array(64);
    this._logBinCount = 0;
    this._metricsOut = {
      bass: 0,
      mid: 0,
      treble: 0,
      energy: 0,
      beat: false,
      beatStrength: 0,
      beatPulse: 0,
      snare: false,
      snarePulse: 0,
      bins64: this.bins64,
    };

    // Dual-band spectral-flux Kick & Snare drum transient detectors
    this.kickHistory = new Float32Array(36);
    this.kickFluxHist = new Float32Array(32);
    this.snareFluxHist = new Float32Array(32);
    this.histIdx = 0;
    this.lastBeatAt = 0;
    this.lastSnareAt = 0;
    this.beatPulse = 0;
    this.snarePulse = 0;
    this.smoothBass = 0;
    this.smoothMid = 0;
    this.smoothTreble = 0;

    this.audioEl.addEventListener('ended', () => this.onEnded());
    this.audioEl.addEventListener('play', () => {
      this.resumeContextSafe();
      this.onStateChange(true);
    });
    this.audioEl.addEventListener('pause', () => this.onStateChange(false));
    this.audioEl.addEventListener('error', () => {
      if (this.mode === 'stream' && this.audioEl.src) {
        this.onError(new Error('音频流解码或网络加载失败'));
      }
    });
  }

  setBeatGain(mult) {
    this.beatGain = Math.max(0.4, Math.min(2.4, Number(mult) || 1.35));
  }

  ensureContext() {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AudioCtx();

      this.inputBus = this.ctx.createGain();
      this.inputBus.gain.value = 1.0;

      // 5-Band Parametric Equalizer chain
      this.eqFilters = EQ_BANDS.map((band, idx) => {
        const f = this.ctx.createBiquadFilter();
        f.type = band.type;
        f.frequency.value = band.freq;
        if (band.type === 'peaking') f.Q.value = 1.1;
        f.gain.value = this.eqGains[idx] || 0;
        return f;
      });

      // Loudness Normalization (gentle mastering DynamicsCompressorNode)
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.attack.value = 0.008;
      this.compressor.release.value = 0.22;
      this.makeupGain = this.ctx.createGain();
      this.applyLoudnessParams();

      // Smooth Fade/Crossfade GainNode
      this.fadeGain = this.ctx.createGain();
      this.fadeGain.gain.value = 1.0;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.effectiveVolume();

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 1024;
      this.analyser.smoothingTimeConstant = 0.62;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.prevFreq = new Uint8Array(this.analyser.frequencyBinCount);

      let prev = this.inputBus;
      for (const flt of this.eqFilters) {
        prev.connect(flt);
        prev = flt;
      }
      prev.connect(this.compressor);
      this.compressor.connect(this.makeupGain);

      // v1.8.3: Algorithmic 3D Spatial Audio (Energy-Preserving M/S Width Matrix + Parallel Convolver Reverb)
      const splitter = this.ctx.createChannelSplitter(2);
      const merger = this.ctx.createChannelMerger(2);
      const sumHalfL = this.ctx.createGain();
      const sumHalfR = this.ctx.createGain();
      const diffHalfL = this.ctx.createGain();
      const diffHalfR = this.ctx.createGain();
      sumHalfL.gain.value = 0.5;
      sumHalfR.gain.value = 0.5;
      diffHalfL.gain.value = 0.5;
      diffHalfR.gain.value = -0.5;
      const midGain = this.ctx.createGain();
      const midBassKeepFilter = this.ctx.createBiquadFilter();
      midBassKeepFilter.type = 'lowpass';
      midBassKeepFilter.frequency.value = 165;
      const midBassKeepGain = this.ctx.createGain();
      midBassKeepGain.gain.value = 0;
      const sideGain = this.ctx.createGain();
      const sideInvert = this.ctx.createGain();
      sideInvert.gain.value = -1.0;

      const vocalPresenceFilter = this.ctx.createBiquadFilter();
      vocalPresenceFilter.type = 'peaking';
      vocalPresenceFilter.frequency.value = 2200;
      vocalPresenceFilter.Q.value = 0.9;
      vocalPresenceFilter.gain.value = 0;

      const dryGain = this.ctx.createGain();
      const wetGain = this.ctx.createGain();
      const preDelay = this.ctx.createDelay(0.15);
      const convolver = this.ctx.createConvolver();
      convolver.normalize = false;

      this.makeupGain.connect(splitter);
      splitter.connect(sumHalfL, 0);
      splitter.connect(sumHalfR, 1);
      sumHalfL.connect(midGain);
      sumHalfR.connect(midGain);
      sumHalfL.connect(midBassKeepFilter);
      sumHalfR.connect(midBassKeepFilter);
      midBassKeepFilter.connect(midBassKeepGain);
      splitter.connect(diffHalfL, 0);
      splitter.connect(diffHalfR, 1);
      diffHalfL.connect(sideGain);
      diffHalfR.connect(sideGain);

      midGain.connect(merger, 0, 0);
      midGain.connect(merger, 0, 1);
      midBassKeepGain.connect(merger, 0, 0);
      midBassKeepGain.connect(merger, 0, 1);
      sideGain.connect(merger, 0, 0);
      sideGain.connect(sideInvert);
      sideInvert.connect(merger, 0, 1);

      merger.connect(vocalPresenceFilter);
      const panner = typeof this.ctx.createStereoPanner === 'function' ? this.ctx.createStereoPanner() : null;
      if (panner) {
        vocalPresenceFilter.connect(panner);
        panner.connect(dryGain);
        panner.connect(preDelay);
      } else {
        vocalPresenceFilter.connect(dryGain);
        vocalPresenceFilter.connect(preDelay);
      }
      dryGain.connect(this.fadeGain);

      preDelay.connect(convolver);
      convolver.connect(wetGain);
      wetGain.connect(this.fadeGain);

      this.spatialNodes = {
        midGain,
        midBassKeepGain,
        sideGain,
        vocalPresenceFilter,
        dryGain,
        wetGain,
        preDelay,
        convolver,
        panner,
      };
      this.applySpatialParams();

      this.tapeWarmthFilter = this.ctx.createBiquadFilter();
      this.tapeWarmthFilter.type = 'lowpass';
      this.tapeWarmthFilter.frequency.value = resolveTapeMode(this.tapeMode).warmLowpassHz;

      // v2.0.7: Parallel Sub-Harmonic Psychoacoustic Bass Exciter (<115Hz -> asymmetric WaveShaper -> DC block) + Mastering Soft-Clipper
      const excLp = this.ctx.createBiquadFilter();
      excLp.type = 'lowpass';
      excLp.frequency.value = BASS_EXCITER_DEFAULTS.crossoverHz;
      excLp.Q.value = 0.707;
      const excShaper = this.ctx.createWaveShaper();
      excShaper.curve = buildSubHarmonicCurve(BASS_EXCITER_DEFAULTS.drive, 1025);
      excShaper.oversample = '2x';
      const excHp = this.ctx.createBiquadFilter();
      excHp.type = 'highpass';
      excHp.frequency.value = BASS_EXCITER_DEFAULTS.dcBlockHz;
      const excWetGain = this.ctx.createGain();
      excWetGain.gain.value = this.bassExciterEnabled ? BASS_EXCITER_DEFAULTS.wetMix : 0;

      this.masterSoftClipper = this.ctx.createWaveShaper();
      this.masterSoftClipper.curve = buildMasteringSoftClipCurve(1.15, 1025);
      this.masterSoftClipper.oversample = '2x';

      // v2.1.6: Audiophile BS2B Headphone Crossfeed (direct L/R + head-shadow lowpass + sub-ms ITD delay cross-feed)
      const cfSplit = this.ctx.createChannelSplitter(2);
      const cfMerge = this.ctx.createChannelMerger(2);
      const cfDirectL = this.ctx.createGain();
      const cfDirectR = this.ctx.createGain();
      const cfLpL = this.ctx.createBiquadFilter();
      const cfLpR = this.ctx.createBiquadFilter();
      cfLpL.type = 'lowpass';
      cfLpR.type = 'lowpass';
      const cfDelayL = this.ctx.createDelay(0.01);
      const cfDelayR = this.ctx.createDelay(0.01);
      const cfCrossL = this.ctx.createGain();
      const cfCrossR = this.ctx.createGain();
      this.crossfeedNodes = { cfDirectL, cfDirectR, cfLpL, cfLpR, cfDelayL, cfDelayR, cfCrossL, cfCrossR };

      this.bassExciterNodes = { excLp, excShaper, excHp, excWetGain };

      this.fadeGain.connect(this.tapeWarmthFilter);
      this.tapeWarmthFilter.connect(this.masterSoftClipper);
      this.tapeWarmthFilter.connect(excLp);
      excLp.connect(excShaper);
      excShaper.connect(excHp);
      excHp.connect(excWetGain);
      excWetGain.connect(this.masterSoftClipper);

      this.masterSoftClipper.connect(cfSplit);
      cfSplit.connect(cfDirectL, 0);
      cfSplit.connect(cfDirectR, 1);
      cfDirectL.connect(cfMerge, 0, 0);
      cfDirectR.connect(cfMerge, 0, 1);
      cfSplit.connect(cfLpL, 0);
      cfLpL.connect(cfDelayL);
      cfDelayL.connect(cfCrossL);
      cfCrossL.connect(cfMerge, 0, 1);
      cfSplit.connect(cfLpR, 1);
      cfLpR.connect(cfDelayR);
      cfDelayR.connect(cfCrossR);
      cfCrossR.connect(cfMerge, 0, 0);

      this.applyCrossfeedParams();
      // v2.5.1: Studio Mid-Side Stereo Width & Mono Compatibility Matrix
      const swSplit = this.ctx.createChannelSplitter(2);
      const swMerge = this.ctx.createChannelMerger(2);
      const swLL = this.ctx.createGain();
      const swRR = this.ctx.createGain();
      const swLR = this.ctx.createGain();
      const swRL = this.ctx.createGain();
      this.stereoWidthNodes = { swLL, swRR, swLR, swRL };
      cfMerge.connect(swSplit);
      swSplit.connect(swLL, 0);
      swSplit.connect(swLR, 1);
      swSplit.connect(swRR, 1);
      swSplit.connect(swRL, 0);
      swLL.connect(swMerge, 0, 0);
      swLR.connect(swMerge, 0, 0);
      swRR.connect(swMerge, 0, 1);
      swRL.connect(swMerge, 0, 1);
      this.applyStereoWidthParams();
      // v2.6.3: Constant-Headroom L/R Stereo Balance Attenuator
      const balSplit = this.ctx.createChannelSplitter(2);
      const balMerge = this.ctx.createChannelMerger(2);
      const balL = this.ctx.createGain();
      const balR = this.ctx.createGain();
      this.balanceNodes = { balL, balR };
      swMerge.connect(balSplit);
      balSplit.connect(balL, 0);
      balSplit.connect(balR, 1);
      balL.connect(balMerge, 0, 0);
      balR.connect(balMerge, 0, 1);
      this.applyChannelBalanceParams();
      // v2.8.2: Studio Baxandall Single-Knob Tone Tilt Equalizer (340Hz lowshelf / 2100Hz highshelf)
      const tiltLow = this.ctx.createBiquadFilter();
      tiltLow.type = 'lowshelf';
      tiltLow.frequency.value = 340;
      const tiltHigh = this.ctx.createBiquadFilter();
      tiltHigh.type = 'highshelf';
      tiltHigh.frequency.value = 2100;
      this.tiltNodes = { tiltLow, tiltHigh };
      balMerge.connect(tiltLow);
      tiltLow.connect(tiltHigh);
      this.applyToneTiltParams();
      tiltHigh.connect(this.masterGain);
      this.masterGain.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);
      // v2.6.5: Lightweight stereo L/R time-domain tap for Studio Phase Goniometer (zero FFT cost when hidden)
      const scopeSplit = this.ctx.createChannelSplitter(2);
      this.analyserL = this.ctx.createAnalyser();
      this.analyserR = this.ctx.createAnalyser();
      this.analyserL.fftSize = 256;
      this.analyserR.fftSize = 256;
      this.scopeBufL = new Float32Array(256);
      this.scopeBufR = new Float32Array(256);
      this.masterGain.connect(scopeSplit);
      scopeSplit.connect(this.analyserL, 0);
      scopeSplit.connect(this.analyserR, 1);
      this.ambientMixer.attach(this.ctx, this.masterGain);
      this.binauralEngine.attach(this.ctx, this.masterGain);

      this.mediaSource = this.ctx.createMediaElementSource(this.audioEl);
      this.mediaSource.connect(this.inputBus);

      this.synth = new DemoSynthPlayer(this.ctx, this.inputBus);
      if (typeof this.ctx.addEventListener === 'function') {
        this.ctx.addEventListener('statechange', () => {
          if (
            this.ctx &&
            (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') &&
            this.isPlaying()
          ) {
            this.ctx.resume().catch(() => {});
          }
        });
      }
    }
    this.resumeContextSafe();
  }

  resumeContextSafe() {
    if (!this.ctx) return;
    if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') {
      this.ctx.resume().catch(() => {});
    }
  }

  getRecordableAudioStream() {
    this.ensureContext();
    if (!this.recordDest && this.ctx?.createMediaStreamDestination && this.analyser) {
      this.recordDest = this.ctx.createMediaStreamDestination();
      this.analyser.connect(this.recordDest);
    }
    return this.recordDest?.stream || null;
  }

  getStereoScopeFrames() {
    if (!this.analyserL || !this.analyserR || !this.scopeBufL || !this.scopeBufR) return null;
    if (typeof this.analyserL.getFloatTimeDomainData !== 'function') return null;
    this.analyserL.getFloatTimeDomainData(this.scopeBufL);
    this.analyserR.getFloatTimeDomainData(this.scopeBufR);
    return { left: this.scopeBufL, right: this.scopeBufR };
  }

  effectiveVolume() {
    return this.ducked ? this.volume * 0.28 : this.volume;
  }

  applyLoudnessParams() {
    if (!this.compressor || !this.makeupGain) return;
    const now = this.ctx?.currentTime || 0;
    if (this.loudnessNorm) {
      this.compressor.threshold.setTargetAtTime(-22, now, 0.03);
      this.compressor.knee.setTargetAtTime(18, now, 0.03);
      this.compressor.ratio.setTargetAtTime(4.0, now, 0.03);
      this.makeupGain.gain.setTargetAtTime(1.18, now, 0.04);
    } else {
      this.compressor.threshold.setTargetAtTime(0, now, 0.03);
      this.compressor.knee.setTargetAtTime(0, now, 0.03);
      this.compressor.ratio.setTargetAtTime(1.0, now, 0.03);
      this.makeupGain.gain.setTargetAtTime(1.0, now, 0.04);
    }
  }

  setLoudnessNormalization(enabled) {
    this.loudnessNorm = Boolean(enabled);
    this.applyLoudnessParams();
  }

  applyTrackReplayGain(meta = {}) {
    const res = computeReplayGainLinear({
      trackGainDb: meta?.replayGainTrackDb,
      albumGainDb: meta?.replayGainAlbumDb,
      trackPeak: meta?.replayGainTrackPeak,
      albumPeak: meta?.replayGainAlbumPeak,
      preventClipping: true,
    });
    this.replayGainLinear = res.linearGain;
    if (this.inputBus && this.ctx) {
      this.inputBus.gain.setTargetAtTime(this.replayGainLinear, this.ctx.currentTime || 0, 0.04);
    }
    return res;
  }

  setBassExciter(enabled) {
    this.bassExciterEnabled = Boolean(enabled);
    if (this.bassExciterNodes?.excWetGain && this.ctx) {
      this.bassExciterNodes.excWetGain.gain.setTargetAtTime(
        this.bassExciterEnabled ? BASS_EXCITER_DEFAULTS.wetMix : 0,
        this.ctx.currentTime || 0,
        0.04
      );
    }
    return this.bassExciterEnabled;
  }

  applyCrossfeedParams() {
    if (!this.crossfeedNodes || !this.ctx) return;
    const m = computeCrossfeedMetrics(this.crossfeedMode);
    const now = this.ctx.currentTime || 0;
    const { cfDirectL, cfDirectR, cfLpL, cfLpR, cfDelayL, cfDelayR, cfCrossL, cfCrossR } = this.crossfeedNodes;
    cfDirectL.gain.setTargetAtTime(m.directGain, now, 0.03);
    cfDirectR.gain.setTargetAtTime(m.directGain, now, 0.03);
    cfLpL.frequency.setTargetAtTime(m.cutoffHz, now, 0.03);
    cfLpR.frequency.setTargetAtTime(m.cutoffHz, now, 0.03);
    cfDelayL.delayTime.setTargetAtTime(m.delaySec, now, 0.03);
    cfDelayR.delayTime.setTargetAtTime(m.delaySec, now, 0.03);
    cfCrossL.gain.setTargetAtTime(m.crossGain, now, 0.03);
    cfCrossR.gain.setTargetAtTime(m.crossGain, now, 0.03);
  }

  setCrossfeedMode(modeId = 'off') {
    const p = resolveCrossfeedPreset(modeId);
    this.crossfeedMode = p.id;
    this.applyCrossfeedParams();
    return p;
  }

  applyStereoWidthParams() {
    if (!this.stereoWidthNodes || !this.ctx) return;
    const m = computeMidSideMatrix(this.stereoWidthMode);
    const now = this.ctx.currentTime || 0;
    const { swLL, swRR, swLR, swRL } = this.stereoWidthNodes;
    swLL.gain.setTargetAtTime(m.sameGain, now, 0.03);
    swRR.gain.setTargetAtTime(m.sameGain, now, 0.03);
    swLR.gain.setTargetAtTime(m.crossGain, now, 0.03);
    swRL.gain.setTargetAtTime(m.crossGain, now, 0.03);
  }

  setStereoWidthMode(modeId = 'natural') {
    const p = resolveStereoWidthPreset(modeId);
    this.stereoWidthMode = p.id;
    this.applyStereoWidthParams();
    return p;
  }

  applyChannelBalanceParams() {
    if (!this.balanceNodes || !this.ctx) return;
    const g = computeStereoBalanceGains(this.channelBalance);
    const now = this.ctx.currentTime || 0;
    this.balanceNodes.balL.gain.setTargetAtTime(g.left, now, 0.025);
    this.balanceNodes.balR.gain.setTargetAtTime(g.right, now, 0.025);
  }

  setChannelBalance(pan = 0) {
    const g = computeStereoBalanceGains(pan);
    this.channelBalance = g.pan;
    this.applyChannelBalanceParams();
    return g;
  }

  applyToneTiltParams() {
    if (!this.tiltNodes || !this.ctx) return;
    const p = computeBaxandallTiltParams(this.toneTiltDb);
    const now = this.ctx.currentTime || 0;
    this.tiltNodes.tiltLow.frequency.setTargetAtTime(p.lowFreqHz, now, 0.02);
    this.tiltNodes.tiltHigh.frequency.setTargetAtTime(p.highFreqHz, now, 0.02);
    this.tiltNodes.tiltLow.gain.setTargetAtTime(p.lowGainDb, now, 0.03);
    this.tiltNodes.tiltHigh.gain.setTargetAtTime(p.highGainDb, now, 0.03);
  }

  setToneTiltDb(tiltDb = 0) {
    const p = computeBaxandallTiltParams(tiltDb);
    this.toneTiltDb = p.tiltDb;
    this.applyToneTiltParams();
    return p;
  }

  async setOutputSinkId(sinkId = '') {
    this.ensureContext();
    const cleanId = String(sinkId || '').trim();
    this.outputSinkId = cleanId;
    if (this.ctx && typeof this.ctx.setSinkId === 'function') {
      await this.ctx.setSinkId(cleanId);
      return { supported: true, sinkId: cleanId };
    }
    return { supported: false, sinkId: cleanId };
  }

  applySpatialParams() {
    if (!this.spatialNodes || !this.ctx) return;
    const preset = resolveSpatialPreset(this.spatialMode);
    const {
      midGain,
      midBassKeepGain,
      sideGain,
      vocalPresenceFilter,
      dryGain,
      wetGain,
      preDelay,
      convolver,
      panner,
    } = this.spatialNodes;
    const ms = computeMidSideGains(preset.stereoWidth);
    const combined = computeCombinedMsGains({
      spatialMid: ms.midGain,
      spatialSide: ms.sideGain,
      vocalMode: this.vocalMode,
    });
    const now = this.ctx.currentTime || 0;
    midGain.gain.setTargetAtTime(combined.midFullGain, now, 0.03);
    if (midBassKeepGain) midBassKeepGain.gain.setTargetAtTime(combined.midBassKeepGain, now, 0.03);
    sideGain.gain.setTargetAtTime(combined.sideGain, now, 0.03);
    if (vocalPresenceFilter) vocalPresenceFilter.gain.setTargetAtTime(combined.vocalPresenceDb, now, 0.04);
    dryGain.gain.setTargetAtTime(preset.dry, now, 0.035);
    wetGain.gain.setTargetAtTime(preset.wet, now, 0.035);
    preDelay.delayTime.setTargetAtTime(Math.max(0, preset.preDelayMs / 1000), now, 0.03);
    if (panner && !preset.orbitRateHz) {
      panner.pan.setTargetAtTime(0, now, 0.06);
    }
    if (preset.wet > 0.001) {
      let buf = this.irCache.get(preset.id);
      if (!buf) {
        buf = createRoomImpulseBuffer(this.ctx, preset);
        if (buf) this.irCache.set(preset.id, buf);
      }
      if (buf && convolver.buffer !== buf) {
        convolver.buffer = buf;
      }
    }
  }

  setVocalMode(modeId) {
    const vm = resolveVocalMode(modeId);
    this.vocalMode = vm.id;
    this.applySpatialParams();
    return { mode: vm.id, preset: vm };
  }

  setSpatialMode(modeId) {
    const preset = resolveSpatialPreset(modeId);
    this.spatialMode = preset.id;
    this.applySpatialParams();
    return { mode: preset.id, preset };
  }

  async toggleMicVisualizer() {
    if (this.micInput.active) {
      this.micInput.stop();
      return false;
    }
    this.ensureContext();
    this.pause();
    await this.micInput.start(this.ctx);
    return true;
  }

  stopMicVisualizer() {
    this.micInput.stop();
  }

  isMicActive() {
    return Boolean(this.micInput?.active);
  }

  toggleAmbientChannel(id) {
    this.ensureContext();
    return this.ambientMixer.toggle(id);
  }

  setAmbientLevel(id, level) {
    this.ensureContext();
    return this.ambientMixer.setLevel(id, level);
  }

  setBinauralMode(modeId) {
    this.ensureContext();
    return this.binauralEngine.setMode(modeId);
  }

  setEqPreset(presetId) {
    const preset = EQ_PRESETS[presetId] || EQ_PRESETS.flat;
    this.eqPreset = EQ_PRESETS[presetId] ? presetId : 'flat';
    this.eqGains = [...preset.gains];
    const now = this.ctx?.currentTime || 0;
    this.eqFilters.forEach((flt, i) => {
      flt.gain.setTargetAtTime(this.eqGains[i] || 0, now, 0.025);
    });
    return { preset: this.eqPreset, gains: [...this.eqGains] };
  }

  setEqBand(index, gainDb) {
    const idx = Number(index);
    if (idx < 0 || idx >= EQ_BANDS.length) return;
    const clamped = Math.max(-12, Math.min(12, Number(gainDb) || 0));
    this.eqGains[idx] = clamped;
    this.eqPreset = 'custom';
    if (this.eqFilters[idx] && this.ctx) {
      this.eqFilters[idx].gain.setTargetAtTime(clamped, this.ctx.currentTime, 0.025);
    }
  }

  setEqGains(gains = [], preset = 'custom') {
    if (!Array.isArray(gains) || gains.length < EQ_BANDS.length) return;
    this.eqPreset = preset;
    this.eqGains = gains.slice(0, EQ_BANDS.length).map((g) => Math.max(-12, Math.min(12, Number(g) || 0)));
    const now = this.ctx?.currentTime || 0;
    this.eqFilters.forEach((flt, i) => {
      flt.gain.setTargetAtTime(this.eqGains[i] || 0, now, 0.025);
    });
  }

  setPlaybackRate(rate, preservesPitch = null) {
    const clamped = Math.max(0.5, Math.min(2.0, Number(rate) || 1.0));
    this.playbackRate = clamped;
    if (typeof preservesPitch === 'boolean') this.preservesPitch = preservesPitch;
    this.audioEl.playbackRate = clamped;
    if ('preservesPitch' in this.audioEl) this.audioEl.preservesPitch = this.preservesPitch;
    if ('webkitPreservesPitch' in this.audioEl) this.audioEl.webkitPreservesPitch = this.preservesPitch;
    if ('mozPreservesPitch' in this.audioEl) this.audioEl.mozPreservesPitch = this.preservesPitch;
  }

  setTapeMode(modeId) {
    const cfg = resolveTapeMode(modeId);
    this.tapeMode = cfg.id;
    this.setPlaybackRate(cfg.rate, cfg.preservesPitch);
    if (this.tapeWarmthFilter && this.ctx) {
      this.tapeWarmthFilter.frequency.setTargetAtTime(cfg.warmLowpassHz, this.ctx.currentTime, 0.08);
    }
    if (cfg.spatialMode) {
      this.setSpatialMode(cfg.spatialMode);
    } else if (cfg.id === 'normal' && this.spatialMode !== 'off') {
      this.setSpatialMode('off');
    }
    return {
      mode: cfg.id,
      preset: cfg,
      semitones: cfg.preservesPitch ? 0 : computeSemitoneShiftFromRate(cfg.rate),
    };
  }

  setCrossfadeSeconds(sec) {
    this.crossfadeSec = Math.max(0, Math.min(6, Number(sec) || 0));
  }

  triggerSmoothFadeIn(durationSec = null) {
    if (!this.fadeGain || !this.ctx) return;
    const dur = durationSec !== null ? durationSec : this.crossfadeSec;
    const now = this.ctx.currentTime;
    this.fadeGain.gain.cancelScheduledValues(now);
    if (dur > 0.1) {
      this.fadeGain.gain.setValueAtTime(0.008, now);
      this.fadeGain.gain.linearRampToValueAtTime(1.0, now + Math.min(dur, 4.5));
    } else {
      this.fadeGain.gain.setValueAtTime(1.0, now);
    }
  }

  setAudioDuck(ducked) {
    this.ducked = Boolean(ducked);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveVolume(), this.ctx.currentTime, 0.08);
    }
  }

  clearSleepTimer() {
    this.sleepEndAt = 0;
    this.sleepStopAfterTrack = false;
    this.sleepFadeStarted = false;
    if (this.sleepInterval) {
      clearInterval(this.sleepInterval);
      this.sleepInterval = null;
    }
    if (this.fadeGain && this.ctx) {
      const now = this.ctx.currentTime || 0;
      this.fadeGain.gain.cancelScheduledValues(now);
      if (this.isPlaying()) {
        this.fadeGain.gain.setTargetAtTime(1.0, now, 0.15);
      } else {
        this.fadeGain.gain.setValueAtTime(1.0, now);
      }
    }
    this.onSleepTick?.({ active: false, remainingSec: 0, mode: 'off' });
  }

  setSleepTimer(value, { onTick, onExpire } = {}) {
    if (onTick) this.onSleepTick = onTick;
    if (onExpire) this.onSleepExpire = onExpire;
    this.clearSleepTimer();
    if (!value || value === 'off' || value === 0) return;

    if (value === 'track') {
      this.sleepStopAfterTrack = true;
      this.onSleepTick?.({ active: true, remainingSec: 0, mode: 'track' });
      return;
    }

    const mins = Math.max(1, Math.min(240, Number(value) || 0));
    this.sleepEndAt = Date.now() + mins * 60 * 1000;
    this.onSleepTick?.({ active: true, remainingSec: mins * 60, mode: 'timer' });

    this.sleepInterval = setInterval(() => {
      const remMs = this.sleepEndAt - Date.now();
      const remSec = Math.max(0, Math.ceil(remMs / 1000));
      const fadeSnap = computeSleepFadeCurve(remMs / 1000);
      if (fadeSnap.fading && remMs > 0 && this.fadeGain && this.ctx && this.isPlaying()) {
        this.sleepFadeStarted = true;
        this.fadeGain.gain.setTargetAtTime(fadeSnap.audioGain, this.ctx.currentTime, 0.35);
      }
      if (remMs <= 0) {
        this.pause();
        this.clearSleepTimer();
        this.onSleepExpire?.();
        return;
      }
      this.onSleepTick?.({
        active: true,
        remainingSec: remSec,
        mode: 'timer',
        fading: fadeSnap.fading,
        visualDim: fadeSnap.visualDim,
      });
    }, 1000);
  }

  consumeSleepAfterTrack() {
    if (!this.sleepStopAfterTrack) return false;
    this.sleepStopAfterTrack = false;
    this.pause();
    this.onSleepTick?.({ active: false, remainingSec: 0, mode: 'off' });
    this.onSleepExpire?.();
    return true;
  }

  clearPendingSeek() {
    if (this._pendingSeekHandler && this.audioEl) {
      this.audioEl.removeEventListener('loadedmetadata', this._pendingSeekHandler);
      this._pendingSeekHandler = null;
    }
  }

  async loadDemoTrack(track, autoPlay = true) {
    this.ensureContext();
    this.clearPendingSeek();
    this.audioEl.pause();
    this.mode = 'demo';
    this.synth.load(track);
    if (autoPlay) {
      this.triggerSmoothFadeIn();
      this.synth.play();
      this.onStateChange(true);
    } else {
      this.onStateChange(false);
    }
  }

  async loadStreamUrl(url, autoPlay = true, startTime = 0) {
    this.ensureContext();
    this.clearPendingSeek();
    if (this.synth) this.synth.stop();
    this.mode = 'stream';
    this.audioEl.src = url;
    this.setPlaybackRate(this.playbackRate, this.preservesPitch);
    this.audioEl.load();
    const targetStart = clampSeekTime(startTime, NaN);
    if (targetStart > 0) {
      const seekOnce = () => {
        if (this._pendingSeekHandler === seekOnce) {
          this._pendingSeekHandler = null;
        }
        this.audioEl.removeEventListener('loadedmetadata', seekOnce);
        try {
          this.audioEl.currentTime = clampSeekTime(targetStart, this.audioEl.duration);
        } catch {
          // ignore media seek restrictions on unseekable live streams
        }
      };
      this._pendingSeekHandler = seekOnce;
      this.audioEl.addEventListener('loadedmetadata', seekOnce);
    }
    if (autoPlay) {
      this.triggerSmoothFadeIn();
      await this.audioEl.play();
      this.audioEl.playbackRate = this.playbackRate;
    }
  }

  async play() {
    this.ensureContext();
    this.triggerSmoothFadeIn(Math.min(0.6, this.crossfadeSec));
    if (this.mode === 'demo') {
      this.synth.play();
      this.onStateChange(true);
    } else {
      this.audioEl.playbackRate = this.playbackRate;
      await this.audioEl.play();
    }
  }

  pause() {
    if (this.mode === 'demo') {
      this.synth?.pause();
      this.onStateChange(false);
    } else {
      this.audioEl.pause();
    }
  }

  isPlaying() {
    if (this.mode === 'demo') return Boolean(this.synth?.isPlaying);
    return !this.audioEl.paused && !this.audioEl.ended;
  }

  getCurrentTime() {
    if (this.mode === 'demo') return this.synth ? this.synth.getCurrentTime() : 0;
    return Number.isFinite(this.audioEl.currentTime) ? this.audioEl.currentTime : 0;
  }

  getDuration(fallback = 0) {
    if (this.mode === 'demo') return this.synth ? this.synth.duration : fallback;
    return Number.isFinite(this.audioEl.duration) && this.audioEl.duration > 0
      ? this.audioEl.duration
      : fallback;
  }

  seek(sec) {
    if (this.mode === 'demo') {
      const dur = this.synth ? this.synth.duration : NaN;
      this.synth?.seek(clampSeekTime(sec, dur));
    } else if (Number.isFinite(sec)) {
      this.clearPendingSeek();
      try {
        this.audioEl.currentTime = clampSeekTime(sec, this.audioEl.duration);
      } catch {
        // ignore unseekable stream errors
      }
    }
  }

  setVolume(v) {
    const parsed = Number(v);
    if (!Number.isFinite(parsed)) return;
    this.volume = Math.max(0, Math.min(1, parsed));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.effectiveVolume(), this.ctx.currentTime, 0.02);
    }
  }

  getMetrics(dt = 0.016) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    if (this.spatialMode === 'orbit_8d' && this.spatialNodes?.panner && this.ctx && this.isPlaying()) {
      this.spatialOrbitTime += safeDt;
      const pan = computeOrbitPanAngle(this.spatialOrbitTime, SPATIAL_PRESETS.orbit_8d.orbitRateHz, 0.76);
      this.spatialNodes.panner.pan.setTargetAtTime(pan, this.ctx.currentTime, 0.04);
    }
    if (this.micInput?.active) {
      const micSnap = this.micInput.sample(safeDt);
      if (micSnap) {
        this.bins64.set(micSnap.bins64);
        this.smoothBass += (micSnap.bass - this.smoothBass) * Math.min(1, safeDt * 18);
        this.smoothMid += (micSnap.mid - this.smoothMid) * Math.min(1, safeDt * 14);
        this.smoothTreble += (micSnap.treble - this.smoothTreble) * Math.min(1, safeDt * 14);
        const out = this._metricsOut;
        out.bass = this.smoothBass;
        out.mid = this.smoothMid;
        out.treble = this.smoothTreble;
        out.energy = micSnap.energy;
        out.beat = micSnap.beat;
        out.beatStrength = micSnap.beatStrength;
        out.beatPulse = micSnap.beatPulse;
        out.snare = micSnap.snare;
        out.snarePulse = micSnap.snarePulse;
        return out;
      }
    }
    let bass = 0;
    let mid = 0;
    let treble = 0;
    let beat = false;
    let beatStrength = 0;
    let snare = false;

    if (this.analyser && this.freqData && this.isPlaying()) {
      this.analyser.getByteFrequencyData(this.freqData);
      const count = this.freqData.length; // 512 bins (~43Hz/bin at 44.1kHz)

      // Cached log-scaled 64-bin index ranges (eliminates 128 Math.pow() calls per frame)
      if (this._logBinCount !== count) {
        this._logBinCount = count;
        const limit = count * 0.72;
        for (let i = 0; i < 64; i++) {
          const start = Math.floor(Math.pow(i / 64, 1.85) * limit);
          const end = Math.max(start + 1, Math.floor(Math.pow((i + 1) / 64, 1.85) * limit));
          this._logBinStarts[i] = start;
          this._logBinEnds[i] = Math.min(count, end);
        }
      }
      for (let i = 0; i < 64; i++) {
        const start = this._logBinStarts[i];
        const end = this._logBinEnds[i];
        let sum = 0;
        for (let j = start; j < end; j++) sum += this.freqData[j];
        this.bins64[i] = end > start ? sum / ((end - start) * 255) : 0;
      }

      // Kick / Sub-bass energy (bins 0..6 => ~0..260Hz) + positive spectral flux!
      let kickEnergy = 0;
      let kickFlux = 0;
      for (let i = 0; i < 7; i++) {
        const v = this.freqData[i] / 255;
        const pv = this.prevFreq[i] / 255;
        kickEnergy += v;
        if (v > pv) kickFlux += v - pv;
      }
      kickEnergy /= 7;
      kickFlux /= 7;
      bass = kickEnergy;

      // Mid + Snare/Clap transient band (bins 28..96 => ~1.2kHz..4.2kHz)
      let snareFlux = 0;
      for (let i = 10; i < 64; i++) mid += this.freqData[i];
      mid /= 54 * 255;
      for (let i = 28; i < 96; i++) {
        const v = this.freqData[i] / 255;
        const pv = this.prevFreq[i] / 255;
        if (v > pv) snareFlux += v - pv;
      }
      snareFlux /= 68;

      for (let i = 64; i < 200; i++) treble += this.freqData[i];
      treble /= 136 * 255;

      // Adaptive rolling baselines
      let avgKick = 0;
      let avgKickFlux = 0;
      let avgSnareFlux = 0;
      for (let i = 0; i < this.kickHistory.length; i++) avgKick += this.kickHistory[i];
      avgKick /= this.kickHistory.length;
      for (let i = 0; i < this.kickFluxHist.length; i++) {
        avgKickFlux += this.kickFluxHist[i];
        avgSnareFlux += this.snareFluxHist[i];
      }
      avgKickFlux /= this.kickFluxHist.length;
      avgSnareFlux /= this.snareFluxHist.length;

      const now = performance.now();
      // Kick trigger: either sharp sub-bass flux spike OR strong bass peak above rolling mean
      const fluxHit = kickFlux > 0.045 && kickFlux > avgKickFlux * 1.72 && kickEnergy > 0.24;
      const peakHit = kickEnergy > 0.34 && kickEnergy > avgKick * 1.24;
      if ((fluxHit || peakHit) && now - this.lastBeatAt > 210) {
        beat = true;
        this.lastBeatAt = now;
        const ratio = Math.max(kickEnergy / Math.max(0.18, avgKick), kickFlux / Math.max(0.03, avgKickFlux));
        beatStrength = Math.min(1.6, (0.75 + (ratio - 1.0) * 0.65) * this.beatGain);
        this.beatPulse = Math.max(this.beatPulse, beatStrength);
      }

      // Snare / clap trigger
      if (snareFlux > 0.035 && snareFlux > avgSnareFlux * 1.85 && now - this.lastSnareAt > 190) {
        snare = true;
        this.lastSnareAt = now;
        this.snarePulse = Math.min(1.25, 0.78 * this.beatGain);
      }

      this.kickHistory[this.histIdx % this.kickHistory.length] = kickEnergy;
      this.kickFluxHist[this.histIdx % this.kickFluxHist.length] = kickFlux;
      this.snareFluxHist[this.histIdx % this.snareFluxHist.length] = snareFlux;
      this.histIdx++;
      this.prevFreq.set(this.freqData);
    } else {
      const t = performance.now() * 0.001;
      for (let i = 0; i < 64; i++) {
        this.bins64[i] = 0.04 + 0.03 * Math.sin(t * 1.6 + i * 0.25);
      }
      bass = 0.06 + 0.03 * Math.sin(t * 1.2);
      mid = 0.05 + 0.03 * Math.cos(t * 0.9);
      treble = 0.04;
    }

    this.smoothBass += (bass - this.smoothBass) * Math.min(1, safeDt * 18);
    this.smoothMid += (mid - this.smoothMid) * Math.min(1, safeDt * 14);
    this.smoothTreble += (treble - this.smoothTreble) * Math.min(1, safeDt * 14);
    // Crisp exponential decay for tactile punchy beat rebound
    this.beatPulse *= Math.pow(0.035, safeDt);
    if (this.beatPulse < 0.005) this.beatPulse = 0;
    this.snarePulse *= Math.pow(0.018, safeDt);
    if (this.snarePulse < 0.005) this.snarePulse = 0;

    const out = this._metricsOut;
    out.bass = this.smoothBass;
    out.mid = this.smoothMid;
    out.treble = this.smoothTreble;
    out.energy = this.smoothBass * 0.5 + this.smoothMid * 0.35 + this.smoothTreble * 0.15;
    out.beat = beat;
    out.beatStrength = beatStrength;
    out.beatPulse = this.beatPulse;
    out.snare = snare;
    out.snarePulse = this.snarePulse;
    return out;
  }

  dispose() {
    this.clearPendingSeek();
    this.clearSleepTimer();
    try { this.pause(); } catch {}
    try { this.synth?.stop?.(); } catch {}
    try { this.stopMicVisualizer?.(); } catch {}
    try { this.ambientMixer?.dispose?.(); } catch {}
    try { this.binauralEngine?.dispose?.(); } catch {}
    if (this.ctx) {
      const ctx = this.ctx;
      this.ctx = null;
      try { ctx.close?.().catch?.(() => {}); } catch {}
    }
  }
}

// Clamps seek targets cleanly into [0, duration - marginSec] when duration is finite & positive.
export function clampSeekTime(sec, duration = NaN, marginSec = 0.25) {
  const n = Number(sec);
  if (!Number.isFinite(n) || n <= 0) return 0;
  const dur = Number(duration);
  if (Number.isFinite(dur) && dur > 0) {
    const safeMax = Math.max(0, dur - Math.max(0, Number(marginSec) || 0));
    return Math.min(n, safeMax);
  }
  return n;
}

const PROXY_IMAGE_SUFFIXES = ['126.net', '163.com', 'qq.com', 'gtimg.cn', 'qlogo.cn', 'kugou.com', 'kugou.net', 'kgimg.com', 'kuwo.cn'];

function needsImageProxy(rawUrl) {
  try {
    const h = new URL(rawUrl).hostname.toLowerCase();
    return PROXY_IMAGE_SUFFIXES.some((s) => h === s || h.endsWith(`.${s}`));
  } catch {
    return false;
  }
}

// Extract vibrant harmonious 3-color palette from album cover URL via local CORS proxy (or direct CORS-enabled CDN)
export async function extractPaletteFromCover(coverUrl) {
  if (!coverUrl) return null;
  const mediaBase = resolveMediaBase();
  const src =
    coverUrl.startsWith('http') && needsImageProxy(coverUrl)
      ? !mediaBase && shouldUseMobileDirectMode()
        ? coverUrl
        : `${mediaBase}/api/proxy/image?url=${encodeURIComponent(coverUrl)}`
      : coverUrl;

  return new Promise((resolve) => {
    let settled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const done = (val) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      img.onload = null;
      img.onerror = null;
      resolve(val);
    };
    const timeoutId = setTimeout(() => {
      try { img.src = ''; } catch {}
      done(null);
    }, 8000);
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        const { data } = ctx.getImageData(0, 0, 24, 24);
        const buckets = [];
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (r * 0.299 + g * 0.587 + b * 0.114) / 255;
          if (lum > 0.18 && lum < 0.92 && sat > 0.22) {
            buckets.push({ r, g, b, score: sat * (1 - Math.abs(lum - 0.55)) });
          }
        }
        buckets.sort((a, b) => b.score - a.score);
        if (buckets.length < 3) return done(null);

        const picked = [buckets[0]];
        for (const item of buckets) {
          if (picked.length >= 3) break;
          const farEnough = picked.every(
            (p) => Math.hypot(p.r - item.r, p.g - item.g, p.b - item.b) > 78
          );
          if (farEnough) picked.push(item);
        }
        while (picked.length < 3) {
          const base = picked[0];
          picked.push({
            r: Math.min(255, Math.round(base.g * 0.9 + 40)),
            g: Math.min(255, Math.round(base.b * 0.9 + 50)),
            b: Math.min(255, Math.round(base.r * 0.9 + 60)),
          });
        }
        const rgbToHsv = (r, g, b) => {
          const rn = r / 255, gn = g / 255, bn = b / 255;
          const mx = Math.max(rn, gn, bn), mn = Math.min(rn, gn, bn), d = mx - mn;
          let h = 0;
          if (d > 1e-5) {
            if (mx === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
            else if (mx === gn) h = ((bn - rn) / d + 2) / 6;
            else h = ((rn - gn) / d + 4) / 6;
          }
          return [h, mx === 0 ? 0 : d / mx, mx];
        };
        const hsvToRgb = (h, s, v) => {
          const i = Math.floor(h * 6);
          const f = h * 6 - i;
          const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
          const m = [
            [v, t, p], [q, v, p], [p, v, t],
            [p, q, v], [t, p, v], [v, p, q],
          ][((i % 6) + 6) % 6];
          return { r: Math.round(m[0] * 255), g: Math.round(m[1] * 255), b: Math.round(m[2] * 255) };
        };
        // Lift dark/earthy/muddy album cover colors into luminous jewel-toned starlight so particles always sparkle!
        const luminous = picked.map((cObj, idx) => {
          let [h, s, v] = rgbToHsv(cObj.r, cObj.g, cObj.b);
          if (s < 0.26) h = (0.54 + idx * 0.14) % 1.0; // monochrome cover -> cool cyan/violet/rose aurora
          s = Math.max(0.52, Math.min(0.88, s * 1.18 + 0.16));
          v = Math.max(idx === 0 ? 0.88 : 0.80, Math.min(0.98, v * 1.25 + 0.22));
          if (idx === 2) h = (h + 0.12) % 1.0;
          return hsvToRgb(h, s, v);
        });
        const toHex = (cObj) =>
          '#' + [cObj.r, cObj.g, cObj.b].map((v) => v.toString(16).padStart(2, '0')).join('');
        done({
          rgb: luminous.map((p) => [
            Math.min(1, p.r / 255),
            Math.min(1, p.g / 255),
            Math.min(1, p.b / 255),
          ]),
          hex: luminous.map(toHex),
        });
      } catch {
        done(null);
      }
    };
    img.onerror = () => done(null);
    img.src = src;
  });
}
