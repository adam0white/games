// A request may finish after the player has already put the phone away.
export function screenLight() {
  let lock, requesting = false, wanted = false;
  return async function update(on) {
    wanted = on;
    try {
      if (!wanted) {
        const previous = lock;
        lock = null;
        await previous?.release();
      } else if (!requesting && !lock && navigator.wakeLock?.request) {
        requesting = true;
        try {
          const next = await navigator.wakeLock.request('screen');
          if (!wanted) await next.release();
          else {
            lock = next;
            next.addEventListener('release', () => { if (lock === next) lock = null; });
          }
        } finally { requesting = false; }
      }
    } catch { /* Battery saver and background tabs may decline a lock. */ }
  };
}
