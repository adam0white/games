/**
 * Where names go on the mountain: never over a path, a figure or another name. Every name keeps to a few places around
 * its owner, nearest first. A name that has to stand further off gets a short line to its owner.
 */
export interface Box {
  l: number;
  r: number;
  t: number;
  b: number;
}
export interface Line {
  ax: number;
  ay: number;
  bx: number;
  by: number;
}
export interface Wanted {
  id: string;
  /** The foot of the figure, or the place's own point on the path. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Height of what stands on that point. */
  up: number;
  /** Where the name stood last, from the owner's point. It stays there while that is free, so names do not jump. */
  last?: { dx: number; dy: number } | undefined;
}
export interface Placed extends Box {
  id: string;
  /** Too far from its owner to be read as theirs without this line. */
  tie: Line | null;
}

const meets = (a: Box, b: Box): boolean => a.l < b.r && a.r > b.l && a.t < b.b && a.b > b.t;

/** Whether a line passes through a box (Liang and Barsky's clipping). */
export function crosses({ ax, ay, bx, by }: Line, box: Box): boolean {
  let from = 0;
  let to = 1;
  for (const [d, room] of [
    [ax - bx, ax - box.l],
    [bx - ax, box.r - ax],
    [ay - by, ay - box.t],
    [by - ay, box.b - ay],
  ] as const) {
    if (d === 0) {
      if (room < 0) return false;
    } else if (d < 0) from = Math.max(from, room / d);
    else to = Math.min(to, room / d);
  }
  return from <= to;
}

/**
 * A place for every name, or none where the picture has no room: a name that cannot be read is left out, and the line
 * of words under the mountain still says it.
 */
export function placeNames(
  wanted: Wanted[],
  lines: Line[],
  taken: Box[],
  view: { w: number; h: number; top: number },
  /** Lines in the distance: a name keeps off them where a spot close by allows it. */
  faint: Line[] = [],
): Placed[] {
  const out: Placed[] = [];
  const ties: Line[] = [];
  for (const n of wanted) {
    const spots: { l: number; t: number; far: number }[] = [];
    const add = (l: number, t: number) => {
      const cx = l + n.w / 2;
      const cy = t + n.h / 2;
      spots.push({ l, t, far: Math.hypot((cx - n.x) * 0.6, cy - (n.y - n.up / 2)) });
    };
    for (let step = 0; step < 9; step++) {
      const above = n.y - n.up - n.h - 2 - step * 12;
      const below = n.y + 5 + step * 12;
      for (const l of [n.x - n.w / 2, n.x - n.w - 4, n.x + 4, n.x - n.w - 16, n.x + 16]) {
        add(l, above);
        add(l, below);
      }
      const beside = n.y - n.up / 2 - n.h / 2;
      add(n.x - n.w - 16 - step * 10, beside);
      add(n.x + 16 + step * 10, beside);
    }
    if (n.last) spots.push({ l: n.x + n.last.dx, t: n.y + n.last.dy, far: -1 });
    for (const s of spots) {
      const box = { l: s.l - 2, r: s.l + n.w + 2, t: s.t, b: s.t + n.h };
      if (faint.some((x) => crosses(x, box))) s.far += 40;
    }
    spots.sort((a, b) => a.far - b.far);
    for (const s of spots) {
      const box: Box = { l: s.l, r: s.l + n.w, t: s.t, b: s.t + n.h };
      if (box.l < 2 || box.r > view.w - 2 || box.t < view.top || box.b > view.h - 2) continue;
      // The path is drawn by hand: it strays a few pixels from the straight line.
      const clear = { l: box.l - 5, r: box.r + 5, t: box.t - 5, b: box.b + 5 };
      if (
        lines.some((x) => crosses(x, clear)) ||
        taken.some((x) => meets(x, box)) ||
        out.some((x) => meets(x, box)) ||
        ties.some((x) => crosses(x, box))
      )
        continue;
      const right = box.l - n.x - 12;
      const left = n.x - 12 - box.r;
      const under = box.t - n.y;
      const over = n.y - n.up - box.b;
      const gap = Math.max(under, over, right, left);
      const along = Math.max(box.l + 6, Math.min(box.r - 6, n.x));
      const middle = (box.t + box.b) / 2;
      // From the side of the name that faces its owner to that side of the figure.
      const tie: Line | null =
        gap <= 16
          ? null
          : gap === under
            ? { ax: along, ay: box.t, bx: n.x, by: n.y + 4 }
            : gap === over
              ? { ax: along, ay: box.b, bx: n.x, by: n.y - n.up - 3 }
              : {
                  ax: gap === right ? box.l - 2 : box.r + 2,
                  ay: middle,
                  bx: n.x + (gap === right ? 14 : -14),
                  by: n.y - n.up / 2,
                };
      // A line through another name would give that name to the wrong owner.
      if (tie && out.some((x) => crosses(tie, x))) continue;
      if (tie) ties.push(tie);
      out.push({ ...box, id: n.id, tie });
      break;
    }
  }
  return out;
}
