// Edge marks: where to draw a pointer to a bird that is outside the clear part of the screen (tester idea,
// lab-7288). Presentation only: nothing here reads or changes the pond's rules. All numbers are canvas pixels.

// How far from the mother a waiting duckling still gets a mark, in pond widths. Ahead of her it is the reach of the
// peep cue (index.html: a caller within 1). Behind her in a stage the player has swum past the bird, so the reach is
// longer and a rescue left behind stays findable. In the endless pond and today's pond, which are scored against
// other players, the reach is the peep cue's both ways, and index.html marks only a bird the player has been shown.
export const AHEAD = 1, BEHIND = 2.5;
export const inReach = (dy, endless) => dy > 0 ? dy < AHEAD : -dy < (endless ? AHEAD : BEHIND);

// rect: { left, right, top, bottom } is the part of the canvas where a bird can be seen. A point inside it needs no
// mark (null). Outside, the mark sits on the nearest edge, `pad` inside it, and points at the bird.
export function edgeMark(px, py, rect, pad) {
  if (px >= rect.left && px <= rect.right && py >= rect.top && py <= rect.bottom) return null;
  const x = Math.min(Math.max(px, rect.left + pad), rect.right - pad);
  const y = Math.min(Math.max(py, rect.top + pad), rect.bottom - pad);
  return { x, y, angle: Math.atan2(py - y, px - x), dir: py < rect.top ? 'up' : py > rect.bottom ? 'down' : px < rect.left ? 'left' : 'right' };
}

// Marks on the same edge that would overlap move apart along it, in order. Each mark has its radius r and its own
// limits lo and hi; `gap` is the space left between two discs.
export function spread(marks, gap) {
  for (const dir of ['up', 'down']) {
    const row = marks.filter(m => m.dir === dir).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) row[i].x = Math.max(row[i].x, row[i - 1].x + row[i - 1].r + row[i].r + gap);
    for (let i = row.length - 1; i >= 0; i--) row[i].x = Math.min(row[i].x, i === row.length - 1 ? row[i].hi : row[i + 1].x - row[i + 1].r - row[i].r - gap);
  }
  return marks;
}
