import { Hz } from './sim.js';

// Only animation frames measure throughput. Pointer samples may be delivered
// before the next paint, or carry an older timestamp than the last sample.
export function timeline(step, tooSlow) {
  let last, frameAt, debt, stopped, slow;
  function reset() {
    last = frameAt = null;
    slow = debt = 0;
    stopped = false;
  }
  reset();
  function advance(ms, frame = false, active = false) {
    if (stopped || !Number.isFinite(ms)) return 0;
    if (frame) {
      const gap = frameAt === null ? 0 : ms - frameAt;
      frameAt = ms;
      slow = active && gap > 51 ? slow + 1 : 0;
    }
    const delta = last === null ? 0 : Math.max(0, ms - last);
    if (last === null || ms > last) last = ms;
    // Discard an isolated stall. Never charge a missed cue for a long paint.
    if (delta <= 125) debt += delta * Hz;
    while (debt >= 1000 - 1e-6) {
      debt -= 1000;
      step();
    }
    if (slow >= 8) {
      stopped = true;
      tooSlow();
    }
    return Math.max(0, debt) / (Hz * 1000);
  }
  return { reset, frame: (ms, active = true) => advance(ms, true, active), input: (ms) => advance(ms) };
}

export function pointer(e, rect) {
  return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height];
}
