// Non-Blocking Startup Speed Profiler & Idle Task Scheduler (v2.2.8)
// Lets Aether Pulse paint the first 89K+ WebGL2 Liquid Glass frame immediately (<16ms)
// while deferring secondary network/updater/hardware probes to browser idle slices.

export function scheduleIdleBootTask(taskFn, { timeoutMs = 1200, scheduler = globalThis } = {}) {
  if (typeof taskFn !== 'function') return () => {};
  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    try {
      taskFn();
    } catch {
      // non-fatal deferred startup hook
    }
  };

  if (typeof scheduler?.requestIdleCallback === 'function') {
    const id = scheduler.requestIdleCallback(run, { timeout: Math.max(50, Number(timeoutMs) || 1200) });
    return () => {
      cancelled = true;
      scheduler.cancelIdleCallback?.(id);
    };
  }

  const timer = setTimeout(run, Math.min(240, Math.max(16, Math.round((Number(timeoutMs) || 1200) * 0.15))));
  return () => {
    cancelled = true;
    clearTimeout(timer);
  };
}

export class BootProfiler {
  constructor(nowFn = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now())) {
    this.nowFn = nowFn;
    this.startedAt = this.nowFn();
    this.marks = new Map([['boot_start', 0]]);
  }

  mark(name) {
    const clean = String(name || '').trim();
    if (!clean) return 0;
    const elapsed = Math.max(0, Number((this.nowFn() - this.startedAt).toFixed(2)));
    this.marks.set(clean, elapsed);
    return elapsed;
  }

  summary() {
    const milestones = {};
    for (const [k, v] of this.marks.entries()) {
      milestones[k] = v;
    }
    return {
      totalMs: Math.max(0, Number((this.nowFn() - this.startedAt).toFixed(2))),
      firstFrameMs: this.marks.get('first_frame') ?? null,
      stateHydratedMs: this.marks.get('state_hydrated') ?? null,
      milestones,
    };
  }
}
