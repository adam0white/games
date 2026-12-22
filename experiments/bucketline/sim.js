import { grade, toward } from '../kit/curve.js';
import { seeded, fnv1a } from '../kit/seed.js';
import { onDay } from '../kit/daily.js';
import { answer, names } from './people.js';

export const sites = names.map((_, i) => i);
export const villages = ['spring', 'ridge', 'salt', 'kiln', 'cape'];
export const gear = ['plain', 'tank', 'gloves', 'canvas'];
export const RUIN = 11, SPREAD = 6, LIMIT = 14;
const clamp = (v, cap) => Math.min(cap, Math.max(v, 0));
export const burning = h => h > 0 && h < RUIN;
export const losses = s => s.heat.filter(h => h === RUIN).length;
export const capacity = s => s.tool === 'tank' ? 9 : 6;
export const spring = s => s.level < 2 || s.turn % 2 === 0 ? 1 : 0;
export const score = s => (s.outcome === 'won' ? 1000 : 0) + 200 * (6 - losses(s))
  - s.damage + 15 * (LIMIT - s.turn) + s.water * 3 + s.trust.reduce((a,b) => a+b) * 5;

export function start({ level = 0, seed = 1, day = '', tool = 'plain' } = {}) {
  if (day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) throw Error('Bad date');
    seed = fnv1a('bucketline/v1/' + day);
    level = 1 + seed % (onDay(villages, [['',5]], day).length - 1);
    tool = 'plain';
  }
  if (!Number.isInteger(level) || !villages[level] || seed !== (seed >>> 0) || !gear.includes(tool)) throw Error('Bad fire');
  const rnd = seeded(level + '/' + seed);
  const pick = n => Math.floor(rnd() * n);
  const order = [...sites];
  for (let i = 5; i; i--) {
    const j = pick(i+1);
    [order[i],order[j]] = [order[j],order[i]];
  }
  const heat = sites.map(() => 0);
  const severity = Math.round(toward(5, 8.5, grade(level, 2)));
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
  return s;
}

export function downwind(i, dir) {
  const j = i + dir;
  return j < 0 || j >= 6 || (Math.abs(dir) === 1 && Math.floor(i/3) !== Math.floor(j/3)) ? -1 : j;
}
export const hottest = s => sites.filter(i => s.heat[i] !== RUIN).sort((a,b) => s.heat[b]-s.heat[a])[0];
export function council(s, post) {
  return sites.map(i => answer(i, s.energy[i], s.trust[i], burning(s.heat[i]), s.heat[post] >= SPREAD, i === post));
}
export function* legal(s) {
  if (s.outcome) return;
  for (const post of sites) if (s.heat[post] < RUIN) {
    for (const i of sites) for (let j = i+1; j < 6; j++) yield [post,i,j];
  }
  yield []; // take one shift to fill the cistern and let everyone rest
}

// A carrier alone reaches the eaves. A two-person chain can throw over
// the ridge. Home barrels, a roof screen and a pump shift need no well water.
export function dispatch(s, move, replies) {
  const cool = [0,0,0,0,0,0], shield = [];
  let water = s.water, refill = 0;
  if (!move.length) return { cool, shield, water, refill:4, actions:[] };
  const [post,a,b] = move;
  const actions = [a,b].map(i => replies[i].action);
  const relay = actions.every(v => v === 'line') && water >= 2;
  if (relay) {
    cool[post] = 7 + Number(s.trust[a] === 3 && s.trust[b] === 3);
    water -= 2;
  }
  for (const [k,act] of actions.entries()) {
    const i = move[k+1];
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
  const brought = [a,b].filter((i,k) => s.spare[i] && (actions[k] === 'line' || actions[k] === 'dry'));
  for (const i of brought) {
    cool[post] += 2;
    actions[i === a ? 0 : 1] = 'line';
  }
  return { cool, shield, water, refill, actions, relay, brought };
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
  const ignite = (i,n) => { if (i >= 0 && !wet[i]) next[i] += n; };
  for (const i of sites) if (burning(heat[i])) {
    next[i]++;
    if (heat[i] >= SPREAD && !wet[i]) {
      ignite(downwind(i,s.wind[turn]), 2);
      if (level >= 4 && turn % 2 === 1) ignite(downwind(i,-s.wind[turn]), 1);
    }
  }
  for (const [i,n] of s.sparks[turn]) ignite(i,n);
  return { heat:next.map(x => Math.min(RUIN,x)), wet:wet.map(x => Math.max(0,x-1)),
    water:Math.min(capacity(s), plan.water + plan.refill + spring(s)) };
}

export function play(s, move) {
  const [post,a,b] = move;
  if (s.outcome || !Array.isArray(move) || (move.length && (move.length !== 3 || !move.every(i => sites.includes(i))
    || s.heat[post] === RUIN || a >= b))) throw Error('Invalid order');
  const replies = move.length ? council(s,post) : [];
  const plan = dispatch(s,move,replies);
  const next = fire(s,plan);
  const energy = [], trust = [], spare = [];
  for (const i of sites) {
    const act = i === a ? plan.actions[0] : i === b ? plan.actions[1] : null;
    const cost = act === 'line' ? 2 : act === 'home' || act === 'screen' ? 1 : -1;
    energy.push(clamp(s.energy[i] - cost, s.tool === 'gloves' ? 5 : 4));
    const heard = act && act !== 'dry' && act !== 'line';
    spare.push(heard ? 2 : act === 'line' ? 0 : Math.max(0, s.spare[i] - 1));
    const protectedHome = burning(s.heat[i]) && plan.cool[i] > 0;
    const ignored = burning(s.heat[i]) && s.heat[i] >= SPREAD;
    trust.push(clamp(s.trust[i] + (heard || protectedHome ? 1 : ignored ? -1 : 0), 3));
  }
  const turn = s.turn + 1;
  const damage = s.damage + next.heat.reduce((a,h) => a + (burning(h) ? h : 0), 0);
  const won = turn >= 10 && !next.heat.some(burning);
  const outcome = losses(next) >= 2 ? 'lost' : won ? 'won' : turn === LIMIT ? 'lost' : '';
  return { ...s, ...next, energy, trust, spare, damage, turn, outcome, moves:[...s.moves,move.slice()] };
}

export function save({ level, seed, day, tool, moves }) {
  return { v:1, level, seed, day, tool, moves };
}
export function replay(record) {
  if (record?.v !== 1 || !Array.isArray(record.moves) || record.moves.length > LIMIT) throw Error('Bad record');
  return record.moves.reduce(play, start(record));
}
