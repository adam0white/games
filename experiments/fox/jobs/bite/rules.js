import { section, showScore } from '../../sets.js';
import {nextRow} from '../../take.js';
import { scoredSet, timingError } from '../timing.js';
import { quality, validate, summary, retime, releaseFrom, swingFrom, sameRecording } from '../../take.js';
import { geometric } from '../../../kit/curve.js';
import { clamp, round, script, sets, slide, target, falling, HOME, STROKE, linedUp } from './drops.js';
import { words as W } from '../../text.js';

export function carried(m) {
  return [
    { to: 'lamp', label: W.links.give, value: m.give, from: m.marks.catch },
    { to: 'lamp', label: W.links.side, value: m.side, from: m.marks.catch },
    { to: 'call', label: W.links.fox, value: round(clamp(m.reach, -60, 60)), from: m.marks.catch },
    { to: 'street', label: W.links.reach, value: Math.round(clamp(m.reach, -65, 65)), from: m.marks.catch },
  ];
}
export { sets };
export { bots } from './hands.js';

export const meta = {
  id: 'bite', number: 3, parts: ['softness', 'placement', 'close'], controls: 'drag-hold',
};
const empty = () => ({ softness: 0, placement: 0, close: 0 });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const num = (x, fallback) => Number.isFinite(x) ? x : fallback;
const uint = n => Number.isSafeInteger(n) && n >= 0;
const fixed = x => Math.round(x * 10000);
const fromFixed = n => n / 10000;
const approach = (x, goal, limit) => round(x + clamp(goal - x, -limit, limit));

function previous(value) {
  if (!value) return {};
  if (value.v === undefined) return value;
  try { return summary(value); } catch { return {}; }
}

function inheritance(inherit) {
  const moon = previous(inherit?.moon), bird = previous(inherit?.bird);
  return { release: releaseFrom(moon), swing: swingFrom(bird) };
}

// The moon reaches the jaw at the end of the thread. It must land inside
// the pocket while the jaw is moving down. Use both the approach and the
// last 133 ms so a single flick followed by a stop can't cushion the paper.
function contact(d, path, head, lifted) {
  const dx = round(head.x - d.x), dy = round(head.y - d.contactY);
  const speed = n => round((head.y - fromFixed(path.at(-n)[6])) / n);
  const fast = speed(8), long = speed(18);
  const sideways = Math.abs(head.x - fromFixed(path.at(-8)[5])) / 8;
  const across = Math.max(0, sideways - 0.0014);
  const relative = round((0.55 * Math.hypot(fast - d.speed, across) +
    0.45 * Math.hypot(long - d.speed, across)) / d.speed);
  let slip = round(Math.abs(dx) / d.width + Math.abs(dy) / 0.185);
  if (d.figure && d.figure!=='plain') {
    const first=target(d,76).x;
    let distance=1;
    for(let t=52;t<=124;t++) distance=Math.min(distance,Math.abs(fromFixed(path[d.start+t][5])-first));
    slip+=Math.max(0,distance-d.width)*7;
  }
  let cause = null;
  if (lifted) cause = 'early';
  else if (Math.abs(dx) > d.width) cause = 'wide';
  else if (Math.abs(dy) > 0.127) cause = dy > 0 ? 'low' : 'high';
  else if (fast < d.speed * 0.1 || long < d.speed * 0.12) cause = 'still';
  else if (across > d.speed * 0.85) cause = 'skid';
  else if (relative > 0.94) cause = fast > d.speed ? 'fast' : 'slow';
  return { dx, dy, relative, fast, long, slip, cause };
}

function closure(d, lift, head) {
  if (lift === null || lift > d.close + d.tolerance) return 'late';
  if (lift < Math.max(d.hit + 12, d.close - d.tolerance)) return 'early';
  if (Math.abs(head.x - d.x) > d.width * 1.35 || head.y < d.contactY - 0.13) return 'spill';
  return null;
}

function score(d, path, hit, lift, head, reach, initial, set) {
  const dt = (lift ?? d.end) - d.close;
  const cause = hit.cause ?? closure(d, lift, head);
  const parts = cause ? empty() : {
    softness: round(clamp(1 - hit.relative)),
    placement: round(clamp(1 - hit.slip * 0.83)),
    close: round(clamp(1 - timingError(dt, set) / (d.tolerance + 3))),
  };
  const side = round(hit.dx);
  const give = round(head.y - fromFixed(path[d.start + d.hit - STROKE][6]));
  return { parts, ok: !cause, cause, dt, side, give, reach: (reach ?? d.hit) - d.release, initial, head };
}

function advice(rows, parts) {
  const last = rows.at(-1);
  if (!last) return 'aim';
  if (!last.ok) return last.cause;
  const worst = meta.parts.reduce((a, b) => parts[b] < parts[a] ? b : a);
  if (worst === 'close') {
    const delay = rows.reduce((v, r) => v + r.dt, 0) / rows.length;
    if (Math.abs(delay) > 6) return delay > 0 ? 'late' : 'early';
  }
  if (worst === 'placement') return 'wide';
  return 'match';
}

function make(config, copy = false) {
  const { mode, seed, set } = config;
  const { drops, anchors } = script(config);
  const prod = mode === 'production', learn = mode === 'learn', trick = mode === 'trick';
  const rows = [], events = [];
  const path = [[0, 0, fixed(HOME.x), fixed(HOME.y), 0, fixed(HOME.x), fixed(HOME.y)]];
  let index = 0, t = 0, a = 0, finished = false, banked = 0, pot = 0, tickCount = 0;
  let head = HOME, initial = HOME, hand = HOME, reach = null, lift = null, hit = null, wait = 0;
  let phase = 'ready', last = null, requireUp = false, held = false, caughtGrip=false;
  const finger={}, jaw={};
  const drop = () => drops[index];
  const bank = () => prod && phase === 'ready' && !t && index > 0;
  const guide = () => learn && !index;
  const heldHead={},pose={mode,seed,set,count:drops.length,copy,target:{},moon:{},grip:{},streak:0};
  function view(){
    const d=drop();
    pose.phase=phase;pose.t=t;pose.tickCount=tickCount;pose.index=index;pose.d=d;
    pose.hand=hand;pose.initial=initial;pose.reach=reach;
    if(wait && t<d.close){
      heldHead.x=clamp(hand.x,.12,.88);heldHead.y=clamp(hand.y,.38,d.rail);
      pose.head=heldHead;
    }else pose.head=head;
    target(d,t,pose.target);falling(d,t,pose.moon);
    pose.slide=slide(d,t);pose.hit=hit;pose.lift=lift;pose.wait=wait;
    pose.miss=hit?.cause??(lift!==null || t>d.close+d.tolerance?closure(d,lift,head):null);
    pose.last=last;pose.bank=bank();pose.pot=pot;pose.work=banked||pot;pose.banked=banked;
    pose.requireUp=requireUp;pose.grip.x=round(head.x-pose.slide);pose.grip.y=head.y;
    pose.cue=t<d.hit-d.lead?'aim':t<d.hit?'down':t<d.close?'hold':'lift';
    return pose;
  }

  function finish() {
    finished = true;
    phase = 'end';
    if (prod) {
      banked = pot;
      pot = 0;
    }
  }

  function advance(d) {
    // The completed row keeps this position while the next drop moves.
    head={x:head.x,y:head.y};
    last = score(d, path, hit, lift, head, reach, initial, config.set);
    rows.push(last);
    if(last.ok)pose.streak++;
    if (prod || mode==='take') section(pose, last.ok, last.parts);
    if (prod) {
      if (last.ok) pot = geometric(1, 2, pose.streak);
    }
    if (d.final || (!last.ok && (trick || learn))) return finish();
    index++;
    phase = 'ready';
    t = 0;
    reach = lift = hit = null;
    if (prod && !last.ok) head = HOME;
    initial = head;
    hand = head;
    requireUp = held && !prod;wait=0;caughtGrip=false;
  }

  function step(input = {}) {
    if (finished) return;
    if (prod && !tickCount && !input.down) return;
    tickCount++;
    if (input.key === 'bank' && bank()) return finish();
    const d = drop();
    if (requireUp) {
      if (!input.down || config.arranged && !last?.ok && ++wait>=30) {requireUp=false;wait=0;}
      return;
    }
    if (phase === 'ready') {
      if (!input.down && (!prod || !index || t)) return;
      phase = 'hold';
    }
    held = !!input.down;
    caughtGrip ||= held;
    if (lift === null && held) {
      finger.x=round(clamp(num(input.x, hand.x)));
      finger.y=round(clamp(num(input.y, hand.y)));
      hand=finger;
      // Only the guided first paper stops. Waits have no samples and
      // consume no score time. The player can line up for as long as needed.
      if (guide() && (
        (t === d.release - 1 && !linedUp(d, hand)) ||
        (t === d.hit - STROKE && hand.y < fromFixed(path[d.hit - d.lead][3]) + 0.006) || t === d.close
      )) {
        wait++;
        return;
      }
    }
    const frozen = guide() && t === d.close;
    wait = 0;
    t++;
    // A missed first frame does not close the jaw before the next drop.
    if (!held && lift === null && (!prod || caughtGrip || t>=d.release)) {
      lift = t - Number(frozen);
      events.push({ name: 'close', anchor: 'close' + index, dt: lift - d.close });
      phase = 'closed';
    }
    if (lift === null) {
      // Winding the heavy travelling rod back up takes time. Pulling too
      // low leaves less travel for the next drop, even on the same set.
      const rise = prod && hand.y < head.y ? 0.00115 : 0.012;
      if (guide() && t === d.release) head = hand;
      jaw.x=approach(head.x,clamp(hand.x+slide(d,t),.12,.88),d.span);
      jaw.y=approach(head.y,clamp(hand.y,.38,d.rail),rise);
      head=jaw;
      if (reach === null && Math.abs(head.x - d.x) < d.width && Math.abs(head.y - d.y) < 0.075) reach = t;
    }
    if (t === d.hit) hit = contact(d, path, head, lift !== null);
    const k = path.length;
    if (k === anchors[a + 1]?.tick) a++;
    {
      const point=nextRow(path,7);
      point[0]=a;
      point[1]=k - anchors[a].tick;
      point[2]=fixed(hand.x);
      point[3]=fixed(hand.y);
      point[4]=+(held && lift===null);
      point[5]=fixed(head.x);
      point[6]=fixed(head.y);
      path.push(point);
    }
    if (t === d.end) advance(d);
  }

  function result() {
    const n = rows.length;
    const hits = rows.filter(r => r.ok).length;
    const parts = empty();
    for (const key of meta.parts) {
      const total = rows.reduce((sum, r) => sum + r.parts[key], 0);
      parts[key] = round(total / (prod ? Math.max(1, n) : drops.length));
    }
    const q = quality(parts);
    const passed = finished && (prod ? banked > 0 : trick || learn ? hits === drops.length
      : hits >= 0.7 * drops.length && last.ok && q >= 0.35);
    const result = {
      mode, passed, parts, seconds: (path.length - 1) / 60, hits, attempts: n,
      ...showScore(pose, meta.parts),
      ...(prod ? {creditedSeconds: rows.reduce((sum,r,i)=>sum+(r.ok ? drops[i].end : 0),0)/60} : {}),
      work: banked || pot, banked, streak: prod ? hits : 0, tip: advice(rows, parts),
      band: trick && passed ? q >= 0.9 ? 3 : q >= 0.7 ? 2 : 1 : 0,
    };
    if (finished && mode === 'take' && !copy) {
      const mean = key => round(rows.reduce((sum, r) => sum + r[key], 0) / n);
      const style = { reach: mean('reach'), side: mean('side'), give: mean('give') };
      result.take = { v: 1, job: 'bite', seed, set: config, hz: 60, ticks: path.length - 1,
        anchors, path, events, parts, style, passed };
    }
    return result;
  }

  function pause() {
    if (phase === 'hold') phase = 'ready';
    held = false;
    requireUp = false;
  }

  // Re-simulate the controls. Never trust stored scores, head coordinates
  // or pot size. A guided wait resumes at the same cue.
  function checkpoint() {
    return { ...config, v: 1, inputs: path.slice(1).map(p => p.slice(2, 5)), banked };
  }
  return { view, step, done: () => finished, result, pause, checkpoint };
}

function restore(sim, { inputs, v, banked }) {
  if (v !== 1 || !Array.isArray(inputs) || inputs.length > 36000) throw Error('Bad checkpoint');
  for (const p of inputs) {
    if (sim.done() || !Array.isArray(p) || p.length !== 3 ||
        !p.every(n => uint(n) && n <= 10000) || p[2] > 1) throw Error('Bad input');
    if (sim.view().requireUp) sim.step({ down: false });
    sim.step({ x: fromFixed(p[0]), y: fromFixed(p[1]), down: !!p[2] });
  }
  if (banked && !sim.done()) sim.step({ key: 'bank' });
  if (sim.result().banked !== banked || sim.checkpoint().inputs.length !== inputs.length) throw Error('Bad bank');
  sim.pause();
  return sim;
}

function checkConfig(config) {
  const { mode, seed, set, pace, inherit } = config;
  if (!['learn', 'take', 'trick', 'production'].includes(mode) || !uint(seed) ||
    !['standard', 'gentler'].includes(pace) || !uint(set.n) || !set.n ||
    !['kitchen', 'loft', 'square'].includes(set.venue) || !same(set, scoredSet(sets(seed, set.n, set.venue), set.timed === true ? mode : null)) ||
    !Number.isInteger(inherit.release) || Math.abs(inherit.release) > 24 ||
    !Number.isFinite(inherit.swing) || !(inherit.swing >= 0.6 && inherit.swing <= 1.55)) throw Error('Bad scene');
}

export function create({ mode = 'take', set, seed = set?.seed ?? 12, inherit, pace = 'standard', checkpoint } = {}) {
  set = scoredSet(set ?? sets(seed, 1), mode);
  const config = { mode, seed, set: set ?? sets(seed, 1), pace,
    inherit: checkpoint ? checkpoint.inherit : inheritance(inherit) };
  if(mode==='take' && (!checkpoint || checkpoint.arranged)) config.arranged=true;
  checkConfig(config);
  const sim = make(config);
  return checkpoint ? restore(sim, checkpoint) : sim;
}

export function unpack(take) {
  if (!validate(take) || take.job !== 'bite' || take.set.mode !== 'take') throw Error('Bad bite');
  checkConfig(take.set);
  const sim = restore(make(take.set), { v: 1, inputs: take.path.slice(1).map(p => p.slice(2, 5)), banked: 0 });
  if (!sim.done() || !sameRecording(sim.result().take, take)) throw Error('Bad recording');
  return take;
}

export function replay(take, set, { motor, inherit } = {}) {
  unpack(take);
  set ??= take.set.set;
  const config = { ...take.set, set, seed: set.seed };
  if (inherit) config.inherit = inheritance(inherit);
  checkConfig(config);
  const next = script(config);
  const timed = retime(take, next.anchors);
  const sim = make(config, true);
  const lifts = new Map(timed.events.map(e => [e.anchor, e.dt]));
  let k = 0;
  const move={};
  function run() {
    const { d, t, requireUp } = sim.view();
    if (requireUp) {move.down=false;sim.step(move);}
    const p = timed.path[++k];
    const up = Math.max(2, d.close + (lifts.get('close' + d.i) ?? d.end));
    move.x=fromFixed(p[2])+(motor?.offset(k)??0);
    move.y=fromFixed(p[3])+(motor?.offset(k+6)??0);
    move.down=t+1<up;sim.step(move);
  }
  return {
    view: sim.view, done: sim.done, result: sim.result,
    step(input = {}) {
      const stop = input.key === 'skip' ? Math.max(k + 1, next.drops.at(-1).start) : k + 1;
      while (k < stop && !sim.done()) run();
    },
  };
}

export function reads(g) {
  if (!g.d || g.t > g.d.hit) return [];
  return g.t === g.d.release ? [W.links.swing, W.links.drop] : [W.links.swing];
}

// Recreate a full recording from the compact input trace.
export function rebuild(seed,set,rows){
  return restore(make(set),{v:1,inputs:rows,banked:0}).result().take;
}
