type Loader = () => Promise<unknown>;

const IDLE_START_DELAY_MS = 3000;

/**
 * Warms lazy chunks after startup, one per idle period, so the first open of a lazily-loaded
 * feature (call, dialogs, emoji picker) is instant. Returns a cancel function.
 */
export function prefetchWhenIdle(loaders: Loader[]): () => void {
  let cancelled = false;
  let idleHandle: number | null = null;
  const queue = [...loaders];

  const schedule = (fn: () => void) => {
    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(fn, { timeout: 5000 });
    } else {
      idleHandle = window.setTimeout(fn, 200);
    }
  };

  const runNext = () => {
    if (cancelled) return;
    const loader = queue.shift();
    if (!loader) return;
    // A failed prefetch is harmless: the real import retries when the feature is used
    loader().catch(() => undefined).finally(() => schedule(runNext));
  };

  const startTimer = window.setTimeout(() => schedule(runNext), IDLE_START_DELAY_MS);

  return () => {
    cancelled = true;
    window.clearTimeout(startTimer);
    if (idleHandle !== null) {
      if (typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      } else {
        window.clearTimeout(idleHandle);
      }
    }
  };
}
