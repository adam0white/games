// What a player who cannot tell the hues apart, or cannot see the bench, is given beside the colours. Runs in Node
// (logic.test.mjs) and in the page. Nothing here changes a rule, a plate or a record.

// ---- Colour numbers (setting `marks`): 1 red to 6 violet ----
const DIGIT = 7, LEAST = 9.5, SLACK = 8; // bench units: a character's width, a label's least room, how far it may move aside
// The numbers of a set of bands: 1 · 2,5 · 1–6 (three or more in a row become a range).
export function numbers(bands) {
  const list = [...new Set(bands)].sort((a, b) => a - b), out = [];
  for (let i = 0; i < list.length;) {
    let j = i;
    while (list[j + 1] === list[j] + 1) j++;
    if (j - i >= 2) out.push(`${list[i] + 1}–${list[j] + 1}`); else for (let k = i; k <= j; k++) out.push(String(list[k] + 1));
    i = j + 1;
  }
  return out.join(',');
}
// Where the rays (the six rule bands) meet the rail, as labels that do not overlap on a circle of `radius`. Neighbours
// move aside by up to SLACK; ends too close for that share a label. [{ angle, bands, text }]
export function rayMarks(rays, radius) {
  const ends = rays.filter(ray => ray.angle !== null && Number.isFinite(ray.angle)).map(ray => ({ from: ray.angle, to: ray.angle, bands: [ray.band] })).sort((a, b) => a.from - b.from);
  if (!ends.length) return [];
  // The circle is cut at its widest gap, so no group lies across the cut.
  let cut = 0, widest = -1;
  ends.forEach((end, i) => { const gap = i ? end.from - ends[i - 1].from : end.from + 2 * Math.PI - ends.at(-1).from; if (gap > widest) { widest = gap; cut = i; } });
  const list = [...ends.slice(cut), ...ends.slice(0, cut).map(end => ({ ...end, from: end.from + 2 * Math.PI, to: end.to + 2 * Math.PI }))];
  // Ends that meet in one spot (a beam not split yet) share a label from the start.
  for (let i = 1; i < list.length;) if ((list[i].from - list[i - 1].to) * radius < 2) list.splice(i - 1, 2, { from: list[i - 1].from, to: list[i].to, bands: [...list[i - 1].bands, ...list[i].bands] }); else i++;
  const middle = g => (g.from + g.to) / 2 * radius, room = g => Math.max(LEAST, numbers(g.bands).length * DIGIT);
  for (;;) {
    // The least movement that gives every label its room: labels in contact move as one block (pool adjacent violators).
    let offset = 0;
    const blocks = [];
    list.forEach((g, i) => {
      if (i) offset += (room(list[i - 1]) + room(g)) / 2;
      let block = { sum: middle(g) - offset, items: [{ i, offset }] };
      while (blocks.length && blocks.at(-1).sum / blocks.at(-1).items.length > block.sum / block.items.length) {
        const last = blocks.pop();
        block = { sum: last.sum + block.sum, items: [...last.items, ...block.items] };
      }
      blocks.push(block);
    });
    const spot = block => block.items.map(item => ({ i: item.i, at: block.sum / block.items.length + item.offset }));
    const tight = blocks.find(block => spot(block).some(({ i, at }) => Math.abs(at - middle(list[i])) > SLACK));
    if (!tight) return blocks.flatMap(spot).map(({ i, at }) => ({ angle: at / radius, bands: [...new Set(list[i].bands)].sort((a, b) => a - b), text: numbers(list[i].bands) }));
    // Too crowded: the two closest labels of that block become one.
    let best = tight.items[0].i;
    for (const { i } of tight.items.slice(0, -1)) if (middle(list[i + 1]) - middle(list[i]) < middle(list[best + 1]) - middle(list[best])) best = i;
    list.splice(best, 2, { from: list[best].from, to: list[best + 1].to, bands: [...list[best].bands, ...list[best + 1].bands] });
  }
}

// ---- the receivers in words ----
export const isLit = target => !!(target.lit || target.fed);
// Receivers that share a colour are told apart by a number, in their order on the bench's list; 0 when a colour has one.
export const ordinals = targets => targets.map((target, i) => targets.filter(other => other.band === target.band).length > 1
  ? targets.slice(0, i + 1).filter(other => other.band === target.band).length : 0);
// Says which receivers gained or lost their light, once, after the player's moves have rested for `wait` ms. A sweep of
// the dial over a receiver and past it says nothing, and neither does light that comes and goes by itself (a receiver
// that swings): only moved() starts the wait. A receiver just added or given another colour is said too, as it stands. On
// the free bench `of` says which receiver a target is; without it the place in the list does. read() gives the receivers,
// or null when it is no time to speak.
export function lightNews({ read, say, wait = 500, later = setTimeout, drop = clearTimeout }) {
  let known = new Map(), timer = 0;
  const stand = target => target.band + ':' + isLit(target);
  const note = targets => { known = new Map(targets.map((target, i) => [target.of ?? i, stand(target)])); };
  return {
    reset(targets) { drop(timer); note(targets); },
    moved() {
      drop(timer);
      timer = later(() => {
        const now = read();
        if (!now) return;
        const changed = now.filter((target, i) => known.get(target.of ?? i) !== stand(target));
        note(now);
        if (changed.length) say(changed);
      }, wait);
    },
  };
}
