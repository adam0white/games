import { grade, toward } from '../kit/curve.js';
import { seeded, fnv1a } from '../kit/seed.js';
import { onDay } from '../kit/daily.js';
import { villages, mission } from './campaign.js';
import { answer, names } from './people.js';

export const sites = names.map((_, i) => i);
export { villages } from './campaign.js';
export const gear = ['plain', 'tank', 'gloves', 'canvas'];
export const RUIN = 11, SPREAD = 6, LIMIT = 14;
const clamp = (v, cap) => Math.min(cap, Math.max(v, 0));
export const burning = h => h > 0 && h < RUIN;
export const losses = s => s.heat.filter(h => h === RUIN).length;
export const firstWatch = seed => (seed+1)%6;
export const works = ['well','tower','bell'];
export const capacity = s => (s.tool === 'tank' ? 9 : 6) + Number(!!s.prep?.works.includes('well'));
export const spring = s => s.level < 2 || s.turn % 2 === 0 ? 1 : 0;
export const score = s => (s.outcome === 'won' ? 1000 : 0) + 200 * (6 - losses(s))
  - s.damage + 15 * (LIMIT - s.turn) + s.water * 3 + s.trust.reduce((a,b) => a+b) * 5;

export function start({ level = 0, seed = 1, day = '', tool = 'plain', fireId, prep } = {}) {
  // Records without a fire id (including all dailies) keep the original generator.
  const m = day ? undefined : mission(fireId);
  if (!day && fireId !== undefined && !m) throw Error('Unknown fire');
  if (m) level = m.level;
  if (day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) throw Error('Bad date');
    seed = fnv1a('bucketline/v1/' + day);
    level = 1 + seed % (onDay(villages, [['',5]], day).length - 1);
    tool = 'plain';
  }
  if (!Number.isInteger(level) || !villages[level] || seed !== (seed >>> 0) || !gear.includes(tool)) throw Error('Bad fire');
  const rnd = seeded((m?.id ?? level) + '/' + seed);
  const pick = n => Math.floor(rnd() * n);
  const order = [...sites];
  for (let i = 5; i; i--) {
    const j = pick(i+1);
    [order[i],order[j]] = [order[j],order[i]];
  }
  const heat = sites.map(() => 0);
  const severity = Math.round(m ? toward(5, 9, grade(m.index, 7)) : toward(5, 8.5, grade(level, 2)));
  heat[order[0]] = severity;
  heat[order[1]] = Math.min(5,severity - 2) + pick(2);
  heat[order[2]] = Math.min(4,severity - 3) + pick(2);
  const wind = [], sparks = [];
  const east = pick(2) ? 1 : -1;
  for (let t = 0; t < LIMIT; t++) {
    wind.push(level === 0 ? east : [1,-1,3,-3][pick(4)]);
    const wave = [];
    if ([1,3,5,7,9].includes(t)) wave.push([order[((t-1)/2 + 3) % 6], severity - 1]);
    if (t === 7) wave.push([order[2], severity - 1]);
    if (level >= 3 && (t === 5 || t === 9)) wave.push([order[t === 5 ? 2 : 4], 5]);
    sparks.push(wave);
  }
  const s = {
    level, seed, day, tool, turn:0, heat, wind, sparks, wet:sites.map(() => 0),
    energy:sites.map(() => (tool === 'gloves' ? 4 : 3) + pick(2)), trust:sites.map(() => 1 + pick(2)),
    spare:sites.map(() => 0), water:0, damage:0, moves:[], outcome:'',
  };
  s.water = capacity(s);
  if (m) {
    if (prep) {
      const { shift, drill, works:built, ruin } = prep;
      if (![-1,0,1].includes(shift) || typeof drill !== 'boolean' ||
          !Array.isArray(built) || !built.every(w=>works.includes(w)) ||
          !(ruin===-1 || sites.includes(ruin))) throw Error('Bad preparations');
      s.prep = {shift, drill, works:[...built], ruin};
      // One neighbour takes the first watch. Stay in the original 1–2 opening range.
      const lead = firstWatch(seed);
      s.trust[lead] = Math.max(1, Math.min(2, s.trust[lead]+shift));
      if (ruin>=0) heat[ruin]=RUIN;
      if (built.includes('tower')) heat[hottest(s)]--;
      if (built.includes('bell')) s.energy=s.energy.map(e=>Math.min(e+1, tool==='gloves'?5:4));
      s.water=capacity(s);
    }
    for (const [turn,i,h] of m.extra) sparks[turn-1].push([order[i],h]);
    Object.assign(s, { fireId, goat:m.rules.includes('goat') ? (heat[order[1]]===RUIN ? order[2] : order[1]) : -1, rescued:false, used:0, cleared:0,
      axe:m.rules.includes('shed'), gap:-1, boat:m.rules.includes('river'),
      promises:m.rules.includes('promise'), due:-1, kept:0, broken:0, trips:0 });
  }
  return s;
}

export function downwind(i, dir) {
  const j = i + dir;
  return j < 0 || j >= 6 || (Math.abs(dir) === 1 && Math.floor(i/3) !== Math.floor(j/3)) ? -1 : j;
}
export const hottest = s => sites.filter(i => s.heat[i] !== RUIN).sort((a,b) => s.heat[b]-s.heat[a])[0];
// An order extends [roof, first, second] with an optional job and third carrier.
export const crew = move => move.length === 5 ? [move[1],move[2],move[4]] : move.slice(1,3);
export function creditor(s,post) {
  let id = -1;
  for (const i of sites) if (i !== post && burning(s.heat[i]) && s.heat[i] > (s.heat[id] ?? 0)) id = i;
  return id;
}
export function jobs(s,post) {
  const result = ['line'];
  if (s.axe) result.push('shed');
  if (s.promises && s.turn < LIMIT-1 && s.due < 0 && creditor(s,post) >= 0) result.push('promise');
  if (s.boat) result.push('river');
  return result;
}
export const required = (s,post,job) => job === 'shed' ? post : job === 'promise' ? creditor(s,post) : -1;
export function council(s, post, job='line') {
  const owner = required(s,post,job);
  return sites.map(i => answer(i, s.energy[i], s.trust[i], burning(s.heat[i]), s.heat[post] >= SPREAD,
    i === post, owner < 0 || owner === i ? job : 'line', s.goat === i && burning(s.heat[i])));
}
export function valid(s,move) {
  if (s.outcome || !Array.isArray(move)) return false;
  if (!move.length) return true;
  const [post,,,job='line'] = move, ids = crew(move);
  const owner = required(s,post,job);
  return sites.includes(post) && s.heat[post] !== RUIN && jobs(s,post).includes(job)
    && move.length === (job === 'river' ? 5 : job === 'line' ? 3 : 4)
    && (owner < 0 || ids.includes(owner))
    && ids.every((i,k) => sites.includes(i) && (!k || i > ids[k-1]));
}
export function* legal(s) {
  if (s.outcome) return;
  for (const post of sites) if (s.heat[post] < RUIN) for (const job of jobs(s,post)) {
    const owner = required(s,post,job);
    for (const i of sites) for (let j = i+1; j < 6; j++) {
      if (owner >= 0 && i !== owner && j !== owner) continue;
      if (job === 'river') {
        for (let k=j+1; k<6; k++) yield [post,i,j,job,k];
      } else yield job === 'line' ? [post,i,j] : [post,i,j,job];
    }
  }
  yield [];
}

// A carrier alone reaches the eaves. A two-person chain can throw over
// the ridge. Home barrels, a roof screen and a pump shift need no well water.
export function dispatch(s, move, replies) {
  const cool = [0,0,0,0,0,0], shield = [];
  let water = s.water, refill = 0;
  if (!move.length) return { cool, shield, water, refill:4, actions:[], gap:-1, due:-1, trip:false };
  const [post,a,b,job] = move, ids = crew(move);
  const actions = ids.map(i => replies[i].action);
  const trip = actions.every(v => v === 'river');
  if (trip) cool[post] = 10;
  const gap = actions.includes('shed') ? post : -1;
  const owner = job === 'promise' ? creditor(s,post) : -1;
  const relay = actions.every(v => v === 'line') && water >= 2;
  if (relay) {
    cool[post] = 7 + Number(s.trust[a] === 3 && s.trust[b] === 3);
    water -= 2;
  }
  for (const [k,act] of actions.entries()) {
    const i = ids[k];
    if (act === 'home') cool[i] += 2;
    if (act === 'screen') { shield.push(post); cool[post] += 1; }
    if (act === 'pump') refill += 2;
    if (act === 'line' && !relay) {
      if (water) { water--; cool[post] += 2; }
      else actions[k] = 'dry';
    }
  }
  // A villager who chose their own job set a bucket aside. They bring it
  // when they next agree to carry, even if the communal well is empty.
  const brought = ids.filter((i,k) => s.spare[i] && (actions[k] === 'line' || actions[k] === 'dry'));
  for (const i of brought) {
    cool[post] += 2;
    actions[i === a ? 0 : 1] = 'line';
  }
  // Spend the drill only if the extra cooling actually reaches fire.
  const drill = relay && s.prep?.drill && !s.drilled && cool[post]<s.heat[post];
  if (drill) cool[post]++;
  const due = owner >= 0 && actions[ids.indexOf(owner)] === 'line' ? owner : -1;
  return { cool, shield, water, refill, actions, relay, brought, gap, trip, due, drill };
}

export function fire(s, plan) {
  const {turn, level} = s;
  const wet = s.wet.slice(), heat = s.heat.slice();
  for (const i of sites) {
    if (heat[i] === RUIN) continue;
    if (plan.cool[i]) {
      heat[i] = Math.max(0, heat[i] - plan.cool[i]);
      if (!heat[i]) wet[i] = s.tool === 'canvas' ? 4 : 3;
    }
    if (plan.shield.includes(i)) wet[i] = 3;
  }
  const next = heat.slice();
  const open = i => !wet[i] && i !== s.gap && i !== plan.gap;
  const ignite = (i,n) => { if (i >= 0 && open(i)) next[i] += n; };
  for (const i of sites) if (burning(heat[i])) {
    next[i]++;
    if (heat[i] >= SPREAD && open(i)) {
      ignite(downwind(i,s.wind[turn]), 2);
      if (level >= 4 && turn % 2 === 1) ignite(downwind(i,-s.wind[turn]), 1);
    }
  }
  for (const [i,n] of s.sparks[turn]) ignite(i,n);
  return { heat:next.map(x => Math.min(RUIN,x)), wet:wet.map(x => Math.max(0,x-1)),
    water:Math.min(capacity(s), plan.water + plan.refill + spring(s)) };
}

const effort = {river:3, line:2, shed:2, home:1, screen:1, rescue:1};
export function play(s, move) {
  if (!valid(s,move)) throw Error('Invalid order');
  const ids = crew(move);
  const replies = move.length ? council(s,move[0],move[3]) : [];
  const plan = dispatch(s,move,replies);
  const next = fire(s,plan);
  if (plan.drill) next.drilled=true;
  if (s.fireId) {
    const rescue = plan.actions.includes('rescue');
    const failed = plan.due >= 0 && next.heat[plan.due] === RUIN;
    const kept = s.due >= 0 && plan.cool[s.due] > 0 && next.heat[s.due] < RUIN;
    Object.assign(next, {
      used:s.used + (plan.brought?.length ?? 0), cleared:plan.gap >= 0 ? s.turn+1 : s.cleared,
      goat:rescue || next.heat[s.goat] === RUIN ? -1 : s.goat, rescued:s.rescued || rescue,
      axe:s.axe && plan.gap < 0, gap:plan.gap >= 0 ? plan.gap : s.gap,
      boat:s.boat && move[3] !== 'river', trips:s.trips + Number(!!plan.trip),
      due:failed ? -1 : plan.due, kept:s.kept + Number(kept), broken:s.broken + Number(failed || (s.due >= 0 && !kept)),
    });
  }
  const energy = [], trust = [], spare = [];
  for (const i of sites) {
    const act = plan.actions[ids.indexOf(i)];
    const cost = effort[act] ?? -1;
    energy.push(clamp(s.energy[i] - cost, s.tool === 'gloves' ? 5 : 4));
    const heard = act && act !== 'dry' && act !== replies[i].plan;
    spare.push(heard ? 2 : act === 'line' ? 0 : Math.max(0, s.spare[i] - 1));
    const protectedHome = burning(s.heat[i]) && plan.cool[i] > 0;
    const ignored = burning(s.heat[i]) && s.heat[i] >= SPREAD;
    const change = i === plan.due && next.heat[i] === RUIN ? -3 : i === s.due ? (next.kept > s.kept ? 1 : -3)
      : act === 'shed' ? 0 : heard || protectedHome ? 1 : ignored ? -1 : 0;
    // Demolition costs one even when cooling the same roof fulfils a promise.
    trust.push(clamp(s.trust[i] + change - Number(act === 'shed'), 3));
  }
  const turn = s.turn + 1;
  const damage = s.damage + next.heat.reduce((a,h) => a + (burning(h) ? h : 0), 0);
  const won = turn >= 10 && !next.heat.some(burning);
  const outcome = losses(next) >= 2 ? 'lost' : won ? 'won' : turn === LIMIT ? 'lost' : '';
  return { ...s, ...next, energy, trust, spare, damage, turn, outcome, moves:[...s.moves,move.slice()] };
}

export function save({ level, seed, day, tool, moves, fireId, prep }) {
  return { v:1, level, seed, day, tool, moves, ...(fireId ? {fireId} : {}), ...(prep ? {prep} : {}) };
}
export function replay(record) {
  if (record?.v !== 1 || !Array.isArray(record.moves) || record.moves.length > LIMIT) throw Error('Bad record');
  return record.moves.reduce(play, start(record));
}
