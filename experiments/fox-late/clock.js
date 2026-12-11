import { Hz } from './sim.js';

// rAF and DOM input timestamps share a monotonic origin. Count ticks from
// elapsed milliseconds so fractional frames never accumulate a lost tick.
export function timeline(step, tooSlow) {
  let last, frameAt, debt, stopped;
  const frames = [];
  function reset() {
    last = frameAt = null;
    debt = frames.length = 0;
    stopped = false;
  }
  reset();
  function stop() {
    stopped = true;
    tooSlow();
  }
  function advance(ms, frame = false) {
    if (stopped || !Number.isFinite(ms)) return 0;
    if (frameAt === null) frameAt = ms;
    const gap = ms - frameAt;
    if (gap > 125) {
      stop();
      return 0;
    }
    if (frame) {
      frameAt = ms;
      frames.push(ms);
      if (frames.length > 7) frames.shift();
    }
    if (last === null) last = ms;
    const delta = Math.max(0, ms - last);
    last += delta;
    debt += delta * Hz;
    while (debt >= 1000 - 1e-6) {
      debt -= 1000;
      step();
    }
    if (frames.length === 7 && frameAt - frames[0] > 306) stop();
    return Math.max(0, debt) / (Hz * 1000);
  }
  return { reset, frame: (ms) => advance(ms, true), input: (ms) => advance(ms) };
}

export function pointer(e, rect) {
  return [(e.clientX - rect.left) / rect.width, (e.clientY - rect.top) / rect.height, rect.width < 660 ? 2 : 3];
}
