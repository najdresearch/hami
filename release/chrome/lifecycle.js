// A suspended worker loses this cache automatically. When the worker stays
// alive, release the last reference after the last request has finished.
export function idleDetector(load, idleMs = 15_000) {
  let pending, timer;
  let active = 0;

  return async function withDetector(use) {
    clearTimeout(timer);
    active++;
    try {
      pending ??= load();
      let engine;
      try {
        engine = await pending;
      } catch (error) {
        pending = undefined;
        throw error;
      }
      return await use(engine);
    } finally {
      if (--active === 0 && pending) {
        timer = setTimeout(() => {
          pending = undefined;
        }, idleMs);
      }
    }
  };
}
