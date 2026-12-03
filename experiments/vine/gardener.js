// Scripted gardeners for the bots (bots.mjs, measure.mjs) and the page check (check.mjs). Pure. A gardener looks at
// a bed (the sim's state, or the copy the page gives out) and answers with one input a person could make:
// { aim: {x, y} } to carry the lamp, { cut: {from, to} } to flick, or null. It never reads sim.js cue(), the
// finger the page draws, so its results do not depend on the teaching.
//   lead     how far ahead of the tip the lamp is carried; 0 parks the lamp on the goal itself
//   grapes   go for the trellis eyes and ripen them before the window
//   cuts     flick the bindweed back and cut shade off flowers
//   every    seconds between inputs (a person's pace)
//   thaw     0: does not bring the lamp close in frost (every other gardener does)
//   slip     share of inputs that land up to 60 units off
import { previewCut } from './sim.js';
import { fnv1a } from '../kit/seed.js';
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const WHO = {
  idle: null,
  oneTap: { once: true, lead: 0, grapes: false, cuts: false, every: 0.2 },
  parker: { lead: 0, grapes: true, cuts: false, every: 0.3 },
  walker: { lead: 56, grapes: true, cuts: false, every: 0.2 },
  cutter: { lead: 0, grapes: true, cuts: true, every: 0.3 },
  dasher: { lead: 56, grapes: false, cuts: true, every: 0.2 },
  skilled: { lead: 56, grapes: true, cuts: true, every: 0.2 },
  casual: { lead: 50, grapes: true, cuts: true, every: 0.55, slip: 0.12 },
};
export function gardener(kind, seed = 1) {
  const o = typeof kind === 'string' ? WHO[kind] : kind;
  let next = 0, done = false, r = (seed * 2654435761) >>> 0 || 1;
  const rnd = () => (r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296;
  const base = (s, i) => { while (s.nodes[i].parent >= 0 && s.nodes[s.nodes[i].parent].parent >= 0) i = s.nodes[i].parent; return i; };
  const flickAt = (s, i, half = 24) => {
    const n = s.nodes[i], p = s.nodes[n.parent], mx = (n.x + p.x) / 2, my = (n.y + p.y) / 2, len = dist(n, p) || 1;
    const ux = -(n.y - p.y) / len * half, uy = (n.x - p.x) / len * half;
    // A flick starts and ends on the bed: near an edge it slides inward along itself.
    const sx = Math.max(8 + Math.abs(ux), Math.min(352 - Math.abs(ux), mx)), sy = Math.max(8 + Math.abs(uy), Math.min(472 - Math.abs(uy), my));
    return { cut: { from: { x: sx - ux, y: sy - uy }, to: { x: sx + ux, y: sy + uy } } };
  };
  function think(s) {
    const mine = s.tips.filter(t => !t.weed), tip = mine.find(t => t.depth === 0) ?? mine[0];
    if (o.cuts) {
      // Bindweed: cut at its root once a tip is close to the window or to an eye still wanted, or holds an eye.
      for (const t of s.tips) {
        if (!t.weed || t.sleep > 0 || s.nodes[t.node].parent < 0) continue;
        const near = dist(t, s.window) < (o.guard ?? 80) || (o.grapes && s.arms.some(a => a.grip < 0 && a.choked < 0 && dist(t, a) < 46));
        if (near) return flickAt(s, base(s, t.node));
      }
      const held = o.grapes && s.arms.find(a => a.choked >= 0 && s.nodes[a.choked].parent >= 0);
      if (held) return flickAt(s, base(s, held.choked));
      // Shade: the cut across one stem that clears the flower and drops the least, never a bunch.
      if (s.flowers.some(f => !f.dead && f.shade > 0.38 && f.stress > 0.25)) {
        let best = null;
        for (let i = 1; i < s.nodes.length; i++) {
          const n = s.nodes[i];
          if (!n.alive || n.parent < 0 || (!n.weed && n.parent < 1) || !s.nodes[n.parent].alive) continue;
          const c = flickAt(s, i, 22), v = previewCut(s, c.cut.from.x, c.cut.from.y, c.cut.to.x, c.cut.to.y);
          if (!v.removed || v.fruit || v.shade.some((x, k) => !s.flowers[k].dead && x > 0.3)) continue;
          const cost = v.removed + (n.depth === 0 && !n.weed ? 40 : 0);
          if (!best || cost < best.cost) best = { cost, c };
        }
        if (best) return best.c;
      }
    }
    if (!tip) return null;
    const ripening = o.grapes && s.arms.find(a => a.grip >= 0 && !a.ripe);
    if (ripening) return dist(s.lamp, ripening) < 12 ? null : { aim: { x: ripening.x, y: ripening.y } };
    const free = o.grapes ? s.arms.filter(a => a.grip < 0 && a.choked < 0).sort((a, b) => dist(tip, a) - dist(tip, b))[0] : null;
    const goal = free ?? s.window, gap = dist(tip, goal);
    if (!o.lead) return dist(s.lamp, goal) < 6 ? null : { aim: { x: goal.x, y: goal.y } };
    const cold = o.thaw !== 0 && s.frost.some(f => dist(f, tip) < f.r + 8), lead = Math.min(gap, cold ? 26 : o.lead);
    return { aim: { x: tip.x + (goal.x - tip.x) / (gap || 1) * lead, y: tip.y + (goal.y - tip.y) / (gap || 1) * lead } };
  }
  return function step(s) {
    if (!o || done || s.status !== 'growing' || s.time < next) return null;
    const act = think(s);
    if (!act) return null;
    next = s.time + o.every + (act.cut ? 0.3 : 0);   // a flick costs the time it takes
    if (o.once) done = true;
    if (o.slip && rnd() < o.slip) {
      if (act.cut) return { aim: act.cut.to };           // a flick that was too slow only moves the lamp
      return { aim: { x: act.aim.x + (rnd() * 2 - 1) * 60, y: act.aim.y + (rnd() * 2 - 1) * 60 } };
    }
    return act;
  };
}

// A generated bed (endless arbour, daily glasshouse) is only offered if the skilled gardener can take two stars on
// it. Tries the seed, then the next few; returns the seed to use. The sim is passed in so a check can swap it.
// casual (2026-12-03): { runs, wins }. The skilled gardener alone let through beds where the bindweed reaches the window
// in 4 to 7 seconds and only flawless cutting wins: over 40 daily beds the casual gardener won 0 of 6 runs on 13 (the
// owner called the bed of 2026-12-03 impossible). With casual set, the bed is offered only if the casual gardener also
// wins `wins` of `runs` runs at the brisk pace; if no seed passes both, the best seed the skilled gardener passed is used.
export const DAILY_CASUAL = { runs: 4, wins: 3 };
export function fairSeed(sim, level, seed, mode, pace = 'brisk', tries = 8, casual = null) {
  const paces = mode === 'daily' ? Object.keys(sim.PACE) : [pace];
  const play = (use, pace, who, g) => {
    const s = sim.createBed(level, use, mode, { pace }), step = gardener(who, g);
    while (s.status === 'growing' && s.time < 200) {
      const a = step(s);
      if (a?.aim) sim.aim(s, a.aim.x, a.aim.y); else if (a?.cut) sim.prune(s, a.cut.from.x, a.cut.from.y, a.cut.to.x, a.cut.to.y);
      sim.tick(s);
    }
    return s;
  };
  const canPass = (use, pace) => sim.stars(play(use, pace, 'skilled', use)) >= 2;
  const casualWins = use => { let w = 0; for (let g = 1; g <= casual.runs; g++) w += play(use, 'brisk', 'casual', g * 7 + use).status === 'won'; return w; };
  let best = null;
  for (let k = 0; k < tries; k++) {
    const use = (seed + Math.imul(k, 7919)) >>> 0;
    if (!paces.every(pace => canPass(use, pace))) continue;
    if (!casual) return use;
    const w = casualWins(use);
    if (w >= casual.wins) return use;
    if (!best || w > best.w) best = { use, w };
  }
  return best ? best.use : seed >>> 0;
}

// The daily glasshouse's starting seed for a local date (YYYY-MM-DD); fairSeed() then picks from it. Until DAILY_MIX_FROM
// the date's digits were the seed, so the generator's first draw (which side the first trellis eye is on) stayed the
// same for months (sweep 2026-12-02: the right side from 1 January to 28 October). From then the date is hashed.
// Earlier dates keep their digits, so a glasshouse already played stays the same.
export const DAILY_MIX_FROM = '2026-12-05';
// From this local date the daily bed must also pass the casual gardener (DAILY_CASUAL). Earlier dates keep their bed.
export const DAILY_FAIR_FROM = '2026-12-04';
export const dailyBedSeed = (sim, day) => fairSeed(sim, 1, dailySeed(day), 'daily', 'brisk', 8, day >= DAILY_FAIR_FROM ? DAILY_CASUAL : null);
export const dailySeed = day => (day >= DAILY_MIX_FROM ? fnv1a('night-vine:' + day) : Number(day.replaceAll('-', ''))) >>> 0;
