/**
 * A small FIFO gate with a concurrency cap.
 *
 * The gateway uses one of these per model. When a model's minute window is full
 * and the next slot is only a few seconds away, a request waits in this queue
 * instead of failing; when every model is busy for longer than the wait budget,
 * the pipeline degrades instead. FIFO order matters: it makes the wait time
 * predictable and keeps a burst from starving an older request.
 */

type Waiter = () => void;

export type QueueGate = {
  /** Wait until a slot is free. Resolves false when the timeout wins. */
  acquire(timeoutMs: number): Promise<boolean>;
  release(): void;
  readonly active: number;
  readonly waiting: number;
};

export function createGate(concurrency: number): QueueGate {
  const limit = Math.max(1, Math.round(concurrency));
  let active = 0;
  const waiters: Waiter[] = [];

  function next(): void {
    if (active >= limit) return;
    const waiter = waiters.shift();
    if (!waiter) return;
    active += 1;
    waiter();
  }

  return {
    acquire(timeoutMs) {
      if (active < limit) {
        active += 1;
        return Promise.resolve(true);
      }

      if (timeoutMs <= 0) return Promise.resolve(false);

      return new Promise<boolean>((resolve) => {
        let settled = false;
        const grant = () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          resolve(true);
        };
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          const index = waiters.indexOf(grant);
          if (index >= 0) waiters.splice(index, 1);
          resolve(false);
        }, timeoutMs);

        waiters.push(grant);
      });
    },

    release() {
      active = Math.max(0, active - 1);
      next();
    },

    get active() {
      return active;
    },

    get waiting() {
      return waiters.length;
    },
  };
}
