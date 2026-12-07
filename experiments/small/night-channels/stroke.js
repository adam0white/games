// One finger's stroke across the garden. A stroke that crosses a stone stops digging until the finger lifts,
// so a drag that runs over a stone wall does not spend cuts on a dry trench behind it.
// enter(i) answers what happened at cell i: 'cut', 'open' (already a channel, bed or spring), 'rock',
// 'broken' (after a stone in this stroke), 'spent' (no cuts left) or 'none'.
export function stroke(state, dig, { breakOnRock = true } = {}) {
  let broken = false;
  return {
    enter(i) {
      const c = state.cells[i];
      if (!c || state.won) return 'none';
      if (broken) return 'broken';
      if (c.kind === 'rock') { broken = breakOnRock; return 'rock'; }
      if (c.dug || c.kind === 'spring' || c.kind === 'bed') return 'open';
      if (!state.remaining) return 'spent';
      return dig(state, i) ? 'cut' : 'none';
    },
  };
}

// The cells a straight segment crosses, in order, edge to edge. Where it runs exactly through a corner, the cell in
// between is the upper one whichever way the finger moves, so a stroke and its reverse cross the same ground
// (review 2026-12-07 F5: one way hit a stone, the other dug three cells).
export function crossed(from, to) {
  let x = Math.floor(from.x), y = Math.floor(from.y);
  const endX = Math.floor(to.x), endY = Math.floor(to.y);
  const dx = to.x - from.x, dy = to.y - from.y;
  const sx = Math.sign(dx), sy = Math.sign(dy);
  const out = [[x, y]];
  while (x !== endX || y !== endY) {
    const crossX = x === endX ? Infinity : (x + (sx > 0 ? 1 : 0) - from.x) / dx;
    const crossY = y === endY ? Infinity : (y + (sy > 0 ? 1 : 0) - from.y) / dy;
    if (crossX < crossY || (crossX === crossY && sy > 0)) x += sx;
    else y += sy;
    out.push([x, y]);
  }
  return out;
}
