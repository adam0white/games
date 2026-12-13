import { T } from './text.js';

// A controller with no access to the rules. It sees the drawn handles,
// labels and stars. Use the supplied reaction delay for each decision.
// Add a seeded radial error to every destination and round to CSS pixels.
export function hand(send, seed = 5821, { delay = 250, noise = 6, tip } = {}) {
  let held = false,
    x = 0,
    y = 0,
    motion,
    target,
    next = 0;
  function noisy(px, py) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const angle = (seed * 2 * Math.PI) / 4294967296;
    return [Math.round(px + noise * Math.cos(angle)), Math.round(py + noise * Math.sin(angle))];
  }
  function press(v) {
    [x, y] = noisy(v.x, v.y);
    send('down', x, y);
    held = true;
  }
  function lift() {
    send('up', x, y);
    held = false;
    target = null;
  }
  function slide(tx, ty, duration, release = false) {
    const [a, b] = noisy(tx, ty);
    let n = 0;
    const sx = x,
      sy = y;
    motion = () => {
      const p = ++n / duration;
      x = Math.round(sx + p * (a - sx));
      y = Math.round(sy + p * (b - sy));
      send('move', x, y);
      if (n === duration) {
        motion = null;
        if (release) lift();
      }
    };
  }
  let decision;
  function react(t, fn) {
    next = t + Math.round(delay * 0.06);
    decision = fn;
  }
  return (v, tick) => {
    if (motion) return motion();
    if (decision) {
      if (tick >= next) {
        const act = decision;
        decision = null;
        act();
      }
      return;
    }
    if (!v) return;
    if (v.light !== undefined) {
      const start = tip === T.earlier ? v.light >= v.start : v.word === T.sweep;
      if (start)
        react(tick, () => {
          press(v);
          slide(v.x, v.end + 14, 24, true);
        });
    } else if (v.line) {
      if (v.word === T.tap)
        react(tick, () => {
          press(v);
          lift();
        });
    } else if (v.knocks !== undefined) {
      if (v.word === T.lift) react(tick, lift);
      else if (!held) react(tick, () => press(v));
    } else if (!held || v.tx !== target?.x || v.ty !== target?.y) {
      react(tick, () => {
        if (!held) press(v);
        target = { x: v.tx, y: v.ty };
        slide(v.tx, v.ty, 9);
      });
    }
  };
}
