// Bounded Playback Queue Undo/Redo Snapshot Stack & Markdown Tracklist Formatter (v2.5.2)

export class QueueUndoStack {
  constructor({ maxDepth = 20 } = {}) {
    this.maxDepth = Math.max(2, Math.min(100, Number(maxDepth) || 20));
    this.past = [];
  }

  push(queue = [], currentIndex = 0, label = '队列变更') {
    const snap = {
      queue: (Array.isArray(queue) ? queue : []).map((t) => ({ ...t })),
      currentIndex: Math.max(0, Number(currentIndex) || 0),
      label: String(label || '队列变更'),
      savedAt: Date.now(),
    };
    this.past.push(snap);
    if (this.past.length > this.maxDepth) {
      this.past.shift();
    }
    return this.past.length;
  }

  canUndo() {
    return this.past.length > 0;
  }

  undo() {
    if (!this.past.length) return null;
    return this.past.pop();
  }

  clear() {
    this.past = [];
  }
}

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  if (!s) return '--:--';
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function formatTracklistMarkdown(tracks = [], { title = 'Aether Pulse 播放队列' } = {}) {
  const list = Array.isArray(tracks) ? tracks.filter((t) => t && (t.title || t.name)) : [];
  const header = `### ${String(title || 'Aether Pulse 播放队列').trim()} (${list.length} 首)\n`;
  if (!list.length) return `${header}\n_（暂无曲目）_`;
  const lines = list.map((t, i) => {
    const name = String(t.title || t.name || '未知曲目').replace(/[|\r\n]/g, ' ').trim();
    const artist = String(t.artist || '未知歌手').replace(/[|\r\n]/g, ' ').trim();
    const pf = t.platform ? ` \`${t.platform}\`` : '';
    return `${i + 1}. **${name}** — ${artist} (${fmtDur(t.duration)})${pf}`;
  });
  return `${header}\n${lines.join('\n')}`;
}
