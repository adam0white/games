import { site } from './sim.js';

// One shift as a timeline, and where everything stands at any second of it.
// Pure: it only reads what play() already decided (next.last), so the night on
// screen cannot disagree with the rules. `s` may be the state before the move
// or the evening after shopping; both give the same shift.
export const coats = ['#ffb14a', '#6fd3ff', '#ff7d6b', '#b9e36a'];
const WALK = .35;
const { min, max } = Math;
const smooth = u => { u = min(1, max(0, u)); return u * u * (3 - 2 * u); };
const SECONDS = { work: .75, haul: .85, brace: .75, idle: .6, hurt: .85, camp: .15 };

// Each stretch as [from, to] along the line, scaled to its yards.
export function layout(s, x0 = 0, length = 1) {
  const total = s.works.reduce((sum, w) => sum + w.need, 0);
  let x = x0;
  return s.works.map(w => { const a = x; x += w.need / total * length; return [a, x]; });
}
// How far a train can roll, 0 to 1. Half a bridge or half a tunnel carries nothing.
export function railhead(works) {
  let total = 0, reach = 0;
  for (const w of works) total += w.need;
  for (const w of works) {
    if (w.done >= w.need) { reach += w.need; continue; }
    if (w.kind === 'plain') reach += w.done;
    break;
  }
  return reach / total;
}
// The stretch a job would touch tonight, or -1 (camp and haulage have none).
export function place(s, job) {
  if (job === 'camp' || job === 'haul') return -1;
  const w = site(s, job);
  return w < 0 && job === 'tunnel' ? site(s, 'shore') : w;
}

export function shift(s, next) {
  const { said, events } = next.last, beats = [], sum = job => said.reduce((n, r) => n + (r.job === job ? r.out : 0), 0);
  const braced = said.some(r => r.job === 'shore' && r.out);
  // Timber from the shop is up before anybody walks out.
  const works = s.works.map((w, i) => ({ kind: w.kind, need: w.need, done: w.done, shored: w.shored || (!braced && next.works[i].shored) }));
  let rails = next.rails - sum('haul') + sum('track'), t = WALK;
  const begin = { works: works.map(w => ({ ...w })), rails };
  const add = (beat, lasts, step = lasts) => { beats.push({ site: -1, before: 0, after: 0, out: 0, ...beat, from: t, to: t + lasts }); t += step; };
  const promise = (e, crew) => { if ((e[0] === 'kept' || e[0] === 'broke') && (crew < 0 ? e[2] === 'pay' : e[2] === 'rest' && e[1] === crew)) add({ crew: e[1], job: said[e[1]].job, kind: e[0], what: e[2] }, .8, .3); };
  said.forEach((r, crew) => {
    // A crew that found nothing to do turned back: the rules count it as camp, the picture shows the walk.
    const job = r.idle ? r.action : r.job, pushed = r.verdict === 'complied' && !r.idle, kind = job === 'track' ? 'plain' : job;
    const beat = { crew, job, pushed, rails, railsAfter: rails };
    if (r.hurt) add({ ...beat, kind: 'hurt', site: place(begin, job) }, SECONDS.hurt);
    else if (job === 'camp') add({ ...beat, kind: 'camp', why: r.verdict === 'hurt' ? 'hurt' : r.asked === 'camp' ? 'rest' : 'refused' }, SECONDS.camp);
    else if (job === 'haul') { rails += r.out; add({ ...beat, kind: 'haul', out: r.out, before: rails - r.out, after: rails, railsAfter: rails }, SECONDS.haul); }
    else if (job === 'shore' && r.out) {
      const w = works.findIndex((w, i) => !w.shored && next.works[i].shored);
      works[w].shored = true;
      add({ ...beat, kind: 'brace', site: w, out: r.out, before: works[w].done, after: works[w].done }, SECONDS.brace);
    } else {
      // Yards go where the rules put them, stretch by stretch.
      let owed = r.out;
      for (let w = 0; w < works.length && owed > 0; w++) {
        const wk = works[w], out = wk.kind === kind ? min(owed, next.works[w].done - wk.done) : 0;
        if (out <= 0) continue;
        const before = wk.done, was = rails;
        owed -= out; wk.done += out;
        if (job === 'track') rails -= out;
        add({ ...beat, kind: 'work', site: w, out, before, after: wk.done, rails: was, railsAfter: rails }, SECONDS.work);
        if (wk.done >= wk.need) add({ crew, job, kind: 'built', site: w, before, after: wk.done }, .8, .15);
      }
      // They went out and there was nothing to lay, cut or brace.
      if (!r.out) { const w = place(begin, job); add({ ...beat, kind: 'idle', why: r.idle || '', site: w, before: works[w]?.done || 0, after: works[w]?.done || 0 }, SECONDS.idle); }
    }
    for (const e of events) promise(e, crew);
  });
  for (const e of events) promise(e, -1);
  const before = railhead(begin.works), after = railhead(works), rolls = after > before;
  t += .1;
  const scale = min(1, 5 / (t + (rolls ? 1.15 : .8)));
  for (const b of beats) { b.from *= scale; b.to *= scale; }
  const dawn = { from: t * scale, to: (t + (rolls ? 1.15 : .8)) * scale, before, after };
  return { length: dawn.to, walk: WALK * scale, beats, dawn, begin, end: { works, rails } };
}

// One shift per finished night, kept while that night is on screen.
const shifts = new WeakMap();
export function shiftOf(s, pass) {
  if (pass.shift) return pass.shift;
  if (!shifts.has(pass.next)) shifts.set(pass.next, shift(s, pass.next));
  return shifts.get(pass.next);
}

// The night at second t. Pass the last frame back in to reuse its memory.
export function frame(plan, t, f = null) {
  if (!f || f.plan !== plan) f = { plan, works: plan.begin.works.map(w => ({ ...w })), rails: 0, head: 0, tents: 1, light: 0, rolling: false,
    crews: [0, 1, 2, 3].map(() => ({ beat: null, out: 0, k: 0, busy: false, walking: false })) };
  plan.begin.works.forEach((w, i) => { f.works[i].done = w.done; f.works[i].shored = w.shored; });
  f.rails = plan.begin.rails;
  const D = plan.dawn, W = plan.walk, home = smooth((t - D.from) / W);
  for (const c of f.crews) { c.beat = null; c.out = c.k = 0; c.busy = c.walking = false; }
  for (const b of plan.beats) {
    const k = min(1, max(0, (t - b.from) / (b.to - b.from))), c = f.crews[b.crew];
    if (b.kind === 'built' || b.kind === 'kept' || b.kind === 'broke') continue;
    // A crew on its second stretch of the night walks on from the first.
    if (!c.beat || t >= b.from) {
      const first = !c.beat;
      c.beat = b; c.k = k;
      if (b.kind !== 'camp') {
        if (first) c.out = smooth((t - b.from + W) / W) * (1 - home);
        c.busy = k > 0 && k < 1; c.walking = c.out > 0 && c.out < 1;
      }
    }
    if (b.kind === 'work') { f.works[b.site].done += b.out * k; if (b.job === 'track') f.rails -= b.out * k; }
    if (b.kind === 'haul' && k >= .8) f.rails += b.out;
    if (b.kind === 'brace' && k >= .6) f.works[b.site].shored = true;
  }
  const roll = (t - D.from - W) / max(.01, D.to - D.from - W), moved = D.after > D.before;
  f.head = D.before + (D.after - D.before) * smooth(roll * 1.15);
  f.rolling = moved && roll > 0 && roll < .87;
  f.tents = moved && t > D.from ? max(1 - smooth((t - D.from) / W), smooth((roll - .8) / .2)) : 1;
  f.camp = roll > .5 ? D.after : D.before;
  f.light = smooth((t - D.from) / .5) * (1 - .5 * smooth((roll - .6) / .4));
  return f;
}

// The same shape for an evening with no shift running: crews wait in camp and
// `goes` says which stretch each one agreed to.
export function evening(s, replies = []) {
  const head = railhead(s.works);
  return { works: s.works, rails: s.rails, head, camp: head, tents: 1, light: 0, rolling: false,
    crews: s.crews.map((c, i) => { const job = c.hurt ? 'camp' : replies[i]?.action || 'camp'; return { beat: null, out: 0, k: 0, busy: false, walking: false, goes: job, site: place(s, job) }; }) };
}
