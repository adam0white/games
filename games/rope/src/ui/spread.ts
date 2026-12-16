import type { Line } from './names.ts';

export interface Standing {
  id: string;
  point: { x: number; y: number };
}

const TALL = 36;

/**
 * Draws people who stand together side by side. Each stays on the line of their own way up. Moving one group aside can
 * put it on top of the next person, so this repeats until nobody is moved again.
 */
export function spreadOut(
  people: Standing[],
  spacing: number,
  width: number,
  way: (id: string) => Line[],
): void {
  for (let pass = 0; pass < people.length; pass++) {
    const groups: Standing[][] = [];
    let close = false;
    for (const one of [...people].sort((a, b) => a.point.x - b.point.x)) {
      const tail = groups.at(-1)?.at(-1);
      const dx = tail ? one.point.x - tail.point.x : Infinity;
      if (tail && dx < spacing + 0.5 && Math.abs(one.point.y - tail.point.y) < TALL) {
        groups.at(-1)?.push(one);
        close ||= dx < spacing - 0.5;
      } else groups.push([one]);
    }
    if (!close) return;
    for (const group of groups) {
      if (group.length < 2) continue;
      const center = group.reduce((sum, p) => sum + p.point.x, 0) / group.length;
      const half = ((group.length - 1) * spacing) / 2;
      const cx = Math.max(24 + half, Math.min(width - 24 - half, center));
      group.forEach(({ id, point }, i) => {
        const y = point.y;
        point.x = cx + (i - (group.length - 1) / 2) * spacing;
        let off = Infinity;
        for (const { ax, ay, bx, by } of way(id)) {
          if (bx === ax || point.x < Math.min(ax, bx) || point.x > Math.max(ax, bx)) continue;
          const on = ay + ((by - ay) * (point.x - ax)) / (bx - ax);
          if (Math.abs(on - y) >= off) continue;
          off = Math.abs(on - y);
          point.y = on;
        }
      });
    }
  }
}
