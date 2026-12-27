// Monotonic async latest-request guard & tracked Blob URL lifecycle manager (v2.9.2)
// Eliminates stale track-switch / cover-palette race conditions and local audio ObjectURL RAM leaks.

export function createAsyncLatestGuard() {
  let seq = 0;
  return {
    begin() {
      seq += 1;
      return seq;
    },
    isCurrent(token) {
      return typeof token === 'number' && token === seq;
    },
    current() {
      return seq;
    },
    invalidate() {
      seq += 1;
      return seq;
    },
  };
}

export function createObjectUrlTracker(
  revokeFn = (url) => {
    try {
      globalThis.URL?.revokeObjectURL?.(url);
    } catch {
      // ignore unsupported environments
    }
  }
) {
  const tracked = new Set();

  return {
    track(url) {
      if (typeof url === 'string' && url.startsWith('blob:')) {
        tracked.add(url);
      }
      return url;
    },
    syncActive(activeUrls = []) {
      const keep = new Set();
      for (const u of activeUrls) {
        if (typeof u === 'string' && u.startsWith('blob:')) keep.add(u);
      }
      let revoked = 0;
      for (const u of Array.from(tracked)) {
        if (!keep.has(u)) {
          tracked.delete(u);
          try {
            revokeFn(u);
          } catch {
            // ignore revoke errors
          }
          revoked += 1;
        }
      }
      return revoked;
    },
    revokeAll() {
      let revoked = 0;
      for (const u of Array.from(tracked)) {
        tracked.delete(u);
        try {
          revokeFn(u);
        } catch {
          // ignore revoke errors
        }
        revoked += 1;
      }
      return revoked;
    },
    size() {
      return tracked.size;
    },
  };
}
