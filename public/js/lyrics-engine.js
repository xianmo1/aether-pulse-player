// Aether Pulse — Spatial 3D Floating Lyrics Engine (LRC / YRC / QRC + Bilingual + Spring Physics + Document PiP)

export function stepLyricSpring(current, velocity, target, dt, { stiffness = 135, damping = 18.5 } = {}) {
  const safeDt = Math.min(0.05, Math.max(0.001, Number(dt) || 0.016));
  const dist = target - current;
  // Snap cleanly when jumping large seek distances (> 4 lines)
  if (Math.abs(dist) > 4.2) {
    return { value: target, velocity: 0 };
  }
  const acc = dist * stiffness - velocity * damping;
  const nextVel = velocity + acc * safeDt;
  const nextVal = current + nextVel * safeDt;
  if (Math.abs(target - nextVal) < 0.0015 && Math.abs(nextVel) < 0.005) {
    return { value: target, velocity: 0 };
  }
  return { value: nextVal, velocity: nextVel };
}

function parseTimestamp(min, sec, frac = '0') {
  const m = Number(min);
  const s = Number(sec);
  const f = frac.length === 3 ? Number(frac) / 1000 : Number(frac.padEnd(2, '0')) / 100;
  return m * 60 + s + f;
}

import { computeSpatialLyricOffset } from './mobile-layout.js';
import { formatLyricDisplayLayout, resolveLyricClarityProfile } from './particle-morph-sampler.js';

export function parseLrc(text = '') {
  const rawLines = String(text || '').replace(/^\uFEFF/, '').split(/\r?\n/);
  // Standard LRC [offset:+/-ms] tag: positive offset makes lyrics appear earlier (-offsetMs/1000)
  let offsetMs = 0;
  for (const rawLine of rawLines) {
    const om = rawLine.trim().match(/^\[offset:\s*([+-]?\d+)\s*\]$/i);
    if (om) {
      const val = Number(om[1]);
      if (Number.isFinite(val)) offsetMs = Math.max(-60000, Math.min(60000, val));
      break;
    }
  }
  const offsetSec = offsetMs / 1000;

  const rawEntries = [];
  const timeTagRe = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of rawLines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const matches = [...trimmed.matchAll(timeTagRe)];
    if (matches.length === 0) continue;
    const content = trimmed.replace(timeTagRe, '').trim();
    if (!content) continue;
    for (const m of matches) {
      const rawTime = parseTimestamp(m[1], m[2], m[3] || '0');
      rawEntries.push({
        time: Math.max(0, Number((rawTime - offsetSec).toFixed(3))),
        duration: 0,
        text: content,
        trans: '',
        words: null,
      });
    }
  }
  rawEntries.sort((a, b) => a.time - b.time);

  // Merge consecutive identical-timestamp lines (<= 20ms apart) into primary + bilingual translation
  // so binary search in findActiveIndex() never skips the original lyric line!
  const lines = [];
  for (const entry of rawEntries) {
    const prev = lines[lines.length - 1];
    if (prev && Math.abs(entry.time - prev.time) <= 0.02 && !prev.trans && entry.text !== prev.text) {
      prev.trans = entry.text;
    } else {
      lines.push(entry);
    }
  }

  for (let i = 0; i < lines.length; i++) {
    const next = lines[i + 1];
    lines[i].duration = next ? Math.max(0.8, Math.min(12, next.time - lines[i].time)) : 5.0;
  }
  return lines;
}

export function parseYrc(text = '') {
  const lines = [];
  const lineRe = /^\[(\d+),(\d+)\](.*)$/;
  const wordRe = /\((\d+),(\d+),\d+\)([^(]*)/g;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const m = rawLine.trim().match(lineRe);
    if (!m) continue;
    const startSec = Number(m[1]) / 1000;
    const durSec = Number(m[2]) / 1000;
    const body = m[3] || '';
    const words = [];
    let fullText = '';
    for (const wm of body.matchAll(wordRe)) {
      const wStart = Number(wm[1]) / 1000;
      const wDur = Number(wm[2]) / 1000;
      const wText = wm[3] || '';
      if (!wText) continue;
      words.push({ start: wStart, duration: Math.max(0.05, wDur), text: wText });
      fullText += wText;
    }
    if (!fullText.trim()) continue;
    lines.push({
      time: startSec,
      duration: Math.max(0.5, durSec),
      text: fullText.trim(),
      trans: '',
      words,
    });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

export function parseQrc(text = '') {
  const lines = [];
  const lineRe = /^\[(\d+),(\d+)\](.*)$/;
  const wordRe = /(.+?)\((\d+),(\d+)\)/g;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const m = rawLine.trim().match(lineRe);
    if (!m) continue;
    const startSec = Number(m[1]) / 1000;
    const durSec = Number(m[2]) / 1000;
    const body = m[3] || '';
    const words = [];
    let fullText = '';
    for (const wm of body.matchAll(wordRe)) {
      const wText = wm[1] || '';
      const wStart = Number(wm[2]) / 1000;
      const wDur = Number(wm[3]) / 1000;
      if (!wText) continue;
      words.push({ start: wStart, duration: Math.max(0.05, wDur), text: wText });
      fullText += wText;
    }
    if (!fullText.trim()) continue;
    lines.push({
      time: startSec,
      duration: Math.max(0.5, durSec),
      text: fullText.trim(),
      trans: '',
      words,
    });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

export function parseKrc(text = '') {
  const lines = [];
  const lineRe = /^\[(\d+),(\d+)\](.*)$/;
  const wordRe = /<(\d+),(\d+),\d+>([^<]*)/g;
  for (const rawLine of String(text).split(/\r?\n/)) {
    const m = rawLine.trim().match(lineRe);
    if (!m) continue;
    const startSec = Number(m[1]) / 1000;
    const durSec = Number(m[2]) / 1000;
    const body = m[3] || '';
    const words = [];
    let fullText = '';
    for (const wm of body.matchAll(wordRe)) {
      const wStart = startSec + Number(wm[1]) / 1000;
      const wDur = Number(wm[2]) / 1000;
      const wText = wm[3] || '';
      if (!wText) continue;
      words.push({ start: wStart, duration: Math.max(0.05, wDur), text: wText });
      fullText += wText;
    }
    if (!fullText.trim()) continue;
    lines.push({
      time: startSec,
      duration: Math.max(0.5, durSec),
      text: fullText.trim(),
      trans: '',
      words,
    });
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

export function buildUnifiedLyrics({ lrc = '', tlyric = '', yrc = '', ytlrc = '', qrc = '', krc = '' } = {}) {
  let primary = [];
  if (yrc && yrc.includes('](')) primary = parseYrc(yrc);
  if (primary.length === 0 && qrc && /\(\d+,\d+\)/.test(qrc)) primary = parseQrc(qrc);
  if (primary.length === 0 && krc && /<\d+,\d+,\d+>/.test(krc)) primary = parseKrc(krc);
  if (primary.length === 0 && lrc) primary = parseLrc(lrc);

  const transSource = tlyric || ytlrc || '';
  const transLines = transSource ? parseLrc(transSource) : [];
  if (transLines.length > 0 && primary.length > 0) {
    // Both primary and transLines are sorted by time -> O(N log M) binary search alignment
    const maxDiff = 0.55;
    for (const line of primary) {
      let lo = 0;
      let hi = transLines.length - 1;
      while (lo < hi) {
        const mid = (lo + hi) >> 1;
        if (transLines[mid].time < line.time) lo = mid + 1;
        else hi = mid;
      }
      let best = null;
      let bestDiff = maxDiff;
      for (const idx of [lo - 1, lo, lo + 1]) {
        if (idx < 0 || idx >= transLines.length) continue;
        const tl = transLines[idx];
        const diff = Math.abs(tl.time - line.time);
        if (diff < bestDiff) {
          bestDiff = diff;
          best = tl;
        }
      }
      if (best && best.text !== line.text) {
        line.trans = best.text;
      }
    }
  }
  return primary;
}

export class FloatingLyricsEngine {
  constructor(stageEl, { onSeek, onLineChange } = {}) {
    this.stageEl = stageEl;
    this.onSeek = onSeek || (() => {});
    this.onLineChange = onLineChange || (() => {});
    this.lines = [];
    this.nodes = [];
    this.activeIndex = -1;
    this.springActiveIndex = 0;
    this.springVel = 0;
    this.mode = 'spatial'; // 'spatial' | 'orbit' | 'floatbox'
    this.showTranslation = true;
    this.parallax = { x: 0, y: 0, tx: 0, ty: 0 };
    this.time = 0;

    // Document PiP desktop floating window state
    this.pipWindow = null;
    this.pipMainEl = null;
    this.pipSubEl = null;
    this.pipTrackEl = null;
    this._lastPipMainText = '';
    this._lastPipSubText = '';
    this.currentTrackMeta = { title: '', artist: '' };
    this.lastDesktopPushAt = 0;
    this.activeColors = ['#2ed9ff', '#ad47ff', '#ff61b8'];
    this.isPlayingFlag = false;
    this.disableBlurFilter = false;

    // Cached layout metrics to prevent per-frame thrashing while avoiding lyric overlaps
    this._cachedActiveHeight = 56;
    this._cachedStageHeight = 0;
    this._cachedStageWidth = 0;
    this._measuredForIdx = -1;
    this._lastLayoutTier = '';
  }

  _getCurrentLayoutProfile() {
    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const isFullscreen =
      typeof document !== 'undefined' &&
      Boolean(
        document.fullscreenElement ||
          document.body?.classList?.contains('zen-mode') ||
          document.body?.classList?.contains('landscape-immersive')
      );
    return resolveLyricClarityProfile({
      viewportWidth: vw,
      isFullscreen,
      isMobile: vw <= 768,
    });
  }

  setDesktopVisualState({ colors, playing } = {}) {
    if (colors) this.activeColors = colors;
    if (typeof playing === 'boolean') this.isPlayingFlag = playing;
  }

  setMode(mode) {
    this.mode = mode;
    this.stageEl.dataset.mode = mode;
    this.renderLinesDom();
  }

  setShowTranslation(show) {
    this.showTranslation = show;
    this.stageEl.classList.toggle('hide-trans', !show);
  }

  setTrackMeta(meta) {
    this.currentTrackMeta = meta || { title: '', artist: '' };
    if (this.pipTrackEl) {
      this.pipTrackEl.textContent = `${this.currentTrackMeta.title || 'Aether Pulse'} · ${this.currentTrackMeta.artist || ''}`;
    }
  }

  setPointer(normX, normY) {
    this.parallax.tx = (normX - 0.5) * 2;
    this.parallax.ty = (normY - 0.5) * 2;
  }

  setLyrics(lyricPayload) {
    if (Array.isArray(lyricPayload)) {
      this.lines = lyricPayload;
    } else {
      this.lines = buildUnifiedLyrics(lyricPayload || {});
    }
    this.activeIndex = -1;
    this.springActiveIndex = 0;
    this.springVel = 0;
    this.renderLinesDom();
    if (!this.lines.length) {
      this.updatePipWindow({ text: '♪ 纯音乐 / 暂无同步歌词 ♪', trans: '' }, 0, true);
    }
  }

  getActiveSnapshot(currentTime = 0) {
    if (!this.lines || !this.lines.length) {
      return { activeIndex: -1, progress: 0, prevLine: null, activeLine: null, nextLines: [], allLines: [] };
    }
    const idx = this.findActiveIndex(currentTime);
    const activeIdx = Math.max(0, idx);
    const activeLine = this.lines[activeIdx] || null;
    let progress = 0;
    if (activeLine) {
      if (activeLine.words && activeLine.words.length > 0) {
        let done = 0;
        for (const w of activeLine.words) {
          done += Math.max(0, Math.min(1, (currentTime - w.start) / Math.max(0.05, w.duration)));
        }
        progress = done / activeLine.words.length;
      } else {
        progress = Math.max(0, Math.min(1, (currentTime - activeLine.time) / Math.max(0.5, activeLine.duration || 3)));
      }
    }
    return {
      activeIndex: activeIdx,
      progress,
      prevLine: activeIdx > 0 ? this.lines[activeIdx - 1] : null,
      activeLine,
      nextLines: [this.lines[activeIdx + 1] || null, this.lines[activeIdx + 2] || null].filter(Boolean),
      allLines: this.lines,
    };
  }

  renderLinesDom() {
    this.stageEl.innerHTML = '';
    this.nodes = [];

    if (!this.lines || this.lines.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'lyric-empty-floating';
      empty.innerHTML = `
        <div class="lyric-empty-title">纯音乐 / 暂无同步歌词</div>
        <div class="lyric-empty-sub">沉浸于 89,000+ 实时声场粒子之中 · 可拖入 .lrc 文件加载歌词</div>
      `;
      this.stageEl.appendChild(empty);
      return;
    }

    const layoutProfile = this._getCurrentLayoutProfile();
    this._lastLayoutTier = layoutProfile.tier;

    const frag = document.createDocumentFragment();
    this.lines.forEach((line, idx) => {
      const el = document.createElement('div');
      el.className = 'float-lyric-line';
      el.dataset.index = String(idx);
      el._culled = true;
      el.style.opacity = '0';
      el.style.visibility = 'hidden';
      el.style.pointerEvents = 'none';
      const layout = formatLyricDisplayLayout(line.text, layoutProfile);
      el.dataset.lyricLen = layout.bucket;
      el.dataset.lyricLines = String(layout.lineCount || 1);
      // Deterministic per-line buoyancy seed
      const seed = ((idx * 1.6180339) % 1) * Math.PI * 2;
      el.dataset.seed = seed.toFixed(4);

      const mainWrap = document.createElement('div');
      mainWrap.className = 'float-lyric-main';

      if (line.words && line.words.length > 0) {
        let charAccum = 0;
        let breakInserted = false;
        const needBreak = layout.lines.length > 1 && layout.splitIndex > 0;
        const wordEls = line.words.map((w) => {
          const span = document.createElement('span');
          span.className = 'lyric-word';
          span.textContent = w.text;
          span.style.setProperty('--p', '0%');
          mainWrap.appendChild(span);
          charAccum += Array.from(String(w.text || '')).length;
          if (needBreak && !breakInserted && charAccum >= layout.splitIndex) {
            const br = document.createElement('br');
            br.className = 'lyric-wrap-br';
            br.setAttribute('aria-hidden', 'true');
            mainWrap.appendChild(br);
            breakInserted = true;
          }
          return { el: span, start: w.start, duration: w.duration };
        });
        el._wordEls = wordEls;
      } else {
        const span = document.createElement('span');
        span.className = 'lyric-line-sweep';
        span.textContent = layout.lines.length > 1 ? layout.lines.join('\n') : line.text;
        span.style.setProperty('--p', '0%');
        mainWrap.appendChild(span);
        el._sweepEl = span;
      }

      el.appendChild(mainWrap);

      if (line.trans) {
        const transEl = document.createElement('div');
        transEl.className = 'float-lyric-trans';
        transEl.textContent = line.trans;
        el.appendChild(transEl);
      }

      el.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onSeek(line.time);
      });

      frag.appendChild(el);
      this.nodes.push(el);
    });
    this.stageEl.appendChild(frag);
  }

  findActiveIndex(currentTime) {
    if (!this.lines.length) return -1;
    let lo = 0;
    let hi = this.lines.length - 1;
    let ans = 0;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (this.lines[mid].time <= currentTime + 0.08) {
        ans = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return ans;
  }

  update(dt, currentTime, audio) {
    const safeDt = Math.min(0.05, Math.max(0.001, dt));
    this.time += safeDt;
    this.parallax.x += (this.parallax.tx - this.parallax.x) * Math.min(1, safeDt * 5);
    this.parallax.y += (this.parallax.ty - this.parallax.y) * Math.min(1, safeDt * 5);

    if (!this.lines.length || !this.nodes.length) return;

    const curTier = this._getCurrentLayoutProfile().tier;
    if (this._lastLayoutTier && curTier !== this._lastLayoutTier) {
      this._measuredForIdx = -1;
      this.renderLinesDom();
      this.activeIndex = -1;
    }

    const newIdx = this.findActiveIndex(currentTime);
    const beat = audio?.beatPulse || 0;
    const mid = audio?.mid || 0;

    if (newIdx !== this.activeIndex) {
      this.activeIndex = newIdx;
      const activeEl = this.nodes[newIdx];
      const activeLine = this.lines[newIdx];
      if (activeEl) {
        const rect = activeEl.getBoundingClientRect();
        this.onLineChange(rect, activeLine, newIdx);
      }
      this.updatePipWindow(activeLine, 0);
    }

    const activeIdx = Math.max(0, this.activeIndex);
    const curStageW = this.stageEl?.clientWidth || 0;
    const activeNode = this.nodes[activeIdx];
    if (
      activeNode &&
      (this._measuredForIdx !== activeIdx || Math.abs(curStageW - this._cachedStageWidth) > 2)
    ) {
      this._measuredForIdx = activeIdx;
      this._cachedStageWidth = curStageW;
      this._cachedStageHeight = this.stageEl?.clientHeight || 0;
      const measuredH = activeNode.offsetHeight || 56;
      if (measuredH > 20) this._cachedActiveHeight = measuredH;
    }

    const baseStep =
      this._cachedStageHeight > 0 && this._cachedStageHeight < 260
        ? Math.max(64, Math.round(this._cachedStageHeight * 0.42))
        : 100;

    const sp = stepLyricSpring(this.springActiveIndex, this.springVel, activeIdx, safeDt);
    this.springActiveIndex = sp.value;
    this.springVel = sp.velocity;
    const isOrbit = this.mode === 'orbit';
    const isFloatBox = this.mode === 'floatbox';

    for (let i = 0; i < this.nodes.length; i++) {
      const el = this.nodes[i];
      const line = this.lines[i];
      const intOffset = i - activeIdx;
      const offset = i - this.springActiveIndex;
      const absOff = Math.abs(offset);

      const maxVisible = isFloatBox ? 1 : isOrbit ? 2 : 3;
      if (Math.abs(intOffset) > maxVisible && absOff > maxVisible + 0.5) {
        if (!el._culled) {
          el._culled = true;
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          el.style.visibility = 'hidden';
        }
        continue;
      }

      if (el._culled !== false) {
        el._culled = false;
        el.style.visibility = 'visible';
        el.style.pointerEvents = 'auto';
      }
      const isActive = intOffset === 0;
      const isPast = intOffset < 0;
      if (el._wasActive !== isActive) {
        el._wasActive = isActive;
        el.classList.toggle('is-active', isActive);
      }
      if (el._wasPast !== isPast) {
        el._wasPast = isPast;
        el.classList.toggle('is-past', isPast);
      }

      const seed = Number(el.dataset.seed || 0);
      // Organic zero-gravity floating drift
      const floatY = Math.sin(this.time * (isActive ? 1.55 : 1.1) + seed) * (isActive ? 5.5 : 8.5);
      const floatX = Math.cos(this.time * 0.85 + seed * 1.7) * (isActive ? 4.0 : 12.0 + absOff * 6.0);
      const floatRot = Math.sin(this.time * 0.7 + seed) * (isActive ? 0.45 : 1.4);

      let tx = floatX;
      let ty =
        computeSpatialLyricOffset(offset, {
          baseStep,
          activeHeight: this._cachedActiveHeight,
          baseLineHeight: 56,
        }) + floatY;
      let tz = isActive ? 46 + beat * 22 : -absOff * 78;
      let scale = isActive ? 1.0 + beat * 0.046 + mid * 0.025 : Math.max(0.68, 1.0 - absOff * 0.13);
      let blur = isActive ? 0 : Math.min(5.5, absOff * 1.45);
      let opacity = isActive ? 1.0 : Math.max(0.60, 0.86 - absOff * 0.12);
      let rotX = -offset * 5.5 + this.parallax.y * -4.5;
      let rotY = this.parallax.x * 6.5;

      if (isOrbit) {
        // Curved cinematic orbital arc layout
        tx = offset * 120 + floatX * 1.4;
        ty = offset * 116 + floatY;
        tz = isActive ? 65 + beat * 26 : -absOff * 130;
        rotY = offset * -14 + this.parallax.x * 8;
        scale = isActive ? 1.12 + beat * 0.05 : Math.max(0.62, 0.82 - absOff * 0.14);
        opacity = isActive ? 1.0 : Math.max(0.60, 0.78 - absOff * 0.12);
      } else if (isFloatBox) {
        // Minimal floating focus (only current + next gentle preview)
        tx = floatX * 0.5;
        ty =
          computeSpatialLyricOffset(offset, {
            baseStep: 56,
            activeHeight: this._cachedActiveHeight,
            baseLineHeight: 56,
          }) +
          floatY * 0.5;
        tz = isActive ? 20 + beat * 14 : -30;
        blur = isActive ? 0 : 1.5;
        scale = isActive ? 1.04 + beat * 0.03 : 0.78;
        opacity = isActive ? 1.0 : intOffset === 1 ? 0.68 : 0.0;
      }

      const nextOpacity = opacity.toFixed(2);
      if (el._lastOpacity !== nextOpacity) {
        el._lastOpacity = nextOpacity;
        el.style.opacity = nextOpacity;
      }
      const qBlur = this.disableBlurFilter ? 0 : Math.round(blur * 2) / 2;
      const nextFilter = qBlur > 0.25 ? `blur(${qBlur.toFixed(1)}px)` : 'none';
      if (el._lastFilter !== nextFilter) {
        el._lastFilter = nextFilter;
        el.style.filter = nextFilter;
      }
      const qx = (Math.round(tx * 2) / 2).toFixed(1);
      const qy = (Math.round(ty * 2) / 2).toFixed(1);
      const qz = (Math.round(tz * 2) / 2).toFixed(1);
      const qrx = rotX.toFixed(1);
      const qry = rotY.toFixed(1);
      const qrz = floatRot.toFixed(1);
      const qs = (Math.round(scale * 500) / 500).toFixed(3);
      const nextTransform = `translate3d(${qx}px, ${qy}px, ${qz}px) rotateX(${qrx}deg) rotateY(${qry}deg) rotateZ(${qrz}deg) scale(${qs})`;
      if (el._lastTransform !== nextTransform) {
        el._lastTransform = nextTransform;
        el.style.transform = nextTransform;
      }

      // Update karaoke sweep progress (skip redundant DOM writes for settled past/future lines!)
      if (isActive) {
        el._sweepPhase = 'active';
        let linePct = 0;
        if (el._wordEls) {
          let doneWords = 0;
          for (const w of el._wordEls) {
            const wp = Math.max(0, Math.min(1, (currentTime - w.start) / Math.max(0.05, w.duration)));
            const pctStr = `${Math.round(wp * 50) * 2}%`;
            if (w._lastPct !== pctStr) {
              w._lastPct = pctStr;
              w.el.style.setProperty('--p', pctStr);
            }
            doneWords += wp;
          }
          linePct = (doneWords / el._wordEls.length) * 100;
        } else if (el._sweepEl) {
          const p = Math.max(0, Math.min(1, (currentTime - line.time) / Math.max(0.5, line.duration)));
          linePct = p * 100;
          const pctStr = `${Math.round(linePct / 2) * 2}%`;
          if (el._lastSweepPct !== pctStr) {
            el._lastSweepPct = pctStr;
            el._sweepEl.style.setProperty('--p', pctStr);
          }
        }
        this.updatePipWindow(line, linePct);
      } else if (offset < 0) {
        if (el._sweepPhase !== 'past') {
          el._sweepPhase = 'past';
          if (el._wordEls) {
            for (const w of el._wordEls) {
              w._lastPct = '100%';
              w.el.style.setProperty('--p', '100%');
            }
          } else if (el._sweepEl) {
            el._lastSweepPct = '100%';
            el._sweepEl.style.setProperty('--p', '100%');
          }
        }
      } else if (el._sweepPhase !== 'future') {
        el._sweepPhase = 'future';
        if (el._wordEls) {
          for (const w of el._wordEls) {
            w._lastPct = '0%';
            w.el.style.setProperty('--p', '0%');
          }
        } else if (el._sweepEl) {
          el._lastSweepPct = '0%';
          el._sweepEl.style.setProperty('--p', '0%');
        }
      }
    }
  }

  updatePipWindow(line, pct = 0, force = false) {
    if (typeof window !== 'undefined' && window.aetherDesktop?.isDesktop) {
      const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
      if (force || now - this.lastDesktopPushAt >= 36) {
        this.lastDesktopPushAt = now;
        window.aetherDesktop.pushLyricState({
          main: line?.text || '♪ Aether Pulse ♪',
          sub: line?.trans || '',
          pct,
          title: this.currentTrackMeta.title || 'Aether Pulse',
          artist: this.currentTrackMeta.artist || '',
          playing: this.isPlayingFlag,
          colors: this.activeColors,
        });
      }
    }
    if (!this.pipWindow || this.pipWindow.closed) return;
    if (this.pipMainEl) {
      const nextMain = line?.text || '♪ Aether Pulse ♪';
      if (nextMain !== this._lastPipMainText) {
        this._lastPipMainText = nextMain;
        this.pipMainEl.textContent = nextMain;
      }
      this.pipMainEl.style.setProperty('--p', `${pct.toFixed(1)}%`);
    }
    if (this.pipSubEl) {
      const nextSub = line?.trans || '';
      if (nextSub !== this._lastPipSubText) {
        this._lastPipSubText = nextSub;
        this.pipSubEl.textContent = nextSub;
      }
    }
  }

  _clearPipRefs() {
    this.pipWindow = null;
    this.pipTrackEl = null;
    this.pipMainEl = null;
    this.pipSubEl = null;
    this._lastPipMainText = '';
    this._lastPipSubText = '';
  }

  async openDesktopPip({ onTogglePlay, onNext, onPrev } = {}) {
    if (this.pipWindow && !this.pipWindow.closed) {
      this.pipWindow.close();
      this._clearPipRefs();
      return false;
    }

    const htmlStyles = `
      * { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
        background: radial-gradient(circle at 20% 20%, #1b1642 0%, #090b1a 70%, #05060f 100%);
        color: #f4f7ff;
        height: 100vh;
        display: flex;
        flex-direction: column;
        justify-content: center;
        align-items: center;
        padding: 12px 18px;
        overflow: hidden;
        user-select: none;
      }
      .meta {
        font-size: 11px;
        color: rgba(235, 240, 255, 0.84);
        letter-spacing: 0.08em;
        margin-bottom: 6px;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        max-width: 100%;
      }
      .main {
        font-size: 22px;
        font-weight: 700;
        text-align: center;
        line-height: 1.3;
        background: linear-gradient(90deg, #5ce1ff var(--p, 0%), #e893ff var(--p, 0%), rgba(255,255,255,0.62) calc(var(--p, 0%) + 6%));
        -webkit-background-clip: text;
        background-clip: text;
        color: transparent;
        filter: drop-shadow(0 0 12px rgba(92, 225, 255, 0.45));
      }
      .sub {
        font-size: 13px;
        color: rgba(235, 242, 255, 0.84);
        margin-top: 4px;
        text-align: center;
      }
      .ctrl {
        position: fixed;
        bottom: 6px;
        right: 10px;
        display: flex;
        gap: 6px;
        opacity: 0.25;
        transition: opacity 0.2s;
      }
      body:hover .ctrl,
      body:focus-within .ctrl,
      body.ctrl-visible .ctrl { opacity: 1; }
      .ctrl button {
        background: rgba(255,255,255,0.12);
        border: 1px solid rgba(255,255,255,0.22);
        color: #fff;
        border-radius: 999px;
        width: 28px;
        height: 28px;
        cursor: pointer;
        font-size: 11px;
      }
      .ctrl button:hover { background: rgba(92,225,255,0.35); }
    `;

    let win = null;
    if ('documentPictureInPicture' in window) {
      win = await window.documentPictureInPicture.requestWindow({
        width: 560,
        height: 126,
      });
    } else {
      win = window.open('', 'AetherPulseLyrics', 'width=560,height=126,menubar=no,toolbar=no,location=no,status=no');
    }
    if (!win) return false;

    this.pipWindow = win;
    const doc = win.document;
    doc.title = 'Aether Pulse 悬浮歌词';
    doc.head.innerHTML = `<style>${htmlStyles}</style>`;
    doc.body.innerHTML = `
      <div class="meta" id="pipTrack"></div>
      <div class="main" id="pipMain">♪ 等待播放 ♪</div>
      <div class="sub" id="pipSub"></div>
      <div class="ctrl">
        <button id="pipPrev" title="上一首" aria-label="上一首">⏮</button>
        <button id="pipPlay" title="播放/暂停" aria-label="播放或暂停">⏯</button>
        <button id="pipNext" title="下一首" aria-label="下一首">⏭</button>
      </div>
    `;

    this.pipTrackEl = doc.getElementById('pipTrack');
    this.pipMainEl = doc.getElementById('pipMain');
    this.pipSubEl = doc.getElementById('pipSub');

    this.setTrackMeta(this.currentTrackMeta);
    const activeLine = this.lines[this.activeIndex];
    if (activeLine) this.updatePipWindow(activeLine, 50);

    doc.getElementById('pipPrev')?.addEventListener('click', () => onPrev?.());
    doc.getElementById('pipPlay')?.addEventListener('click', () => onTogglePlay?.());
    doc.getElementById('pipNext')?.addEventListener('click', () => onNext?.());

    win.addEventListener('pagehide', () => {
      this._clearPipRefs();
    });
    return true;
  }
}
