// A second use for the station. Never add a fifth hearing choice, replace
// a course, mark a survivor, pay a reward or assume a keeper is alive.
import { clockAt } from '../mechanics.js';
import { tideLevel } from '../tidewater.js';
import { coatTitle, dated } from './coat.js';

const notes = {
  roads: ['Trace the blue thread', 'Find two other uses for the lining.',
    'The thread holds two scraps. “For torn coats, Westlight.” “For part of a debt, Orchard Priory.” The ferry home is free.'],
  light: ['Unpick the splice', 'Free lesson. Learn to mend your coat with 1 rope in Pack.',
    'A dozen fine threads come loose. You can mend the coat you wear with 1 rope, even on the road. If the coat is at 100% and you’re cold, use the rope as lining for +25 Warmth.'],
  green: ['Read the two marks', 'Return borrowed wool one roll at a time.',
    'Two small marks for one house. You can return 1 wool at a time. The second roll clears the debt.'],
  salt: ['Read the salt line', 'Check the tide and the next low water.'],
  arch: ['Try the passenger’s end', 'Feel the two pulls from behind.',
    'In the wreck, a sleeve still loops the rail. From behind you can tug twice. The rower feels both pulls.'],
};

// Find the next local minimum of the actual water surface. The surveyed
// piers stay dry at every tide. No weather forecast or promised safe path.
export function lowWater(w) {
  const sample = { seed: w.seed, dayLength: w.dayLength };
  const level = tick => { sample.tick = tick; return tideLevel(sample); };
  const step = Math.max(1, Math.floor(w.dayLength / 48));
  for (let n = 0; n < 48; n++) {
    const t = w.tick + n * step, now = level(t);
    if (now > level(t - step) || now > level(t + step)) continue;
    let lo = t - step, hi = t + step;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (level(mid) <= level(mid + 1)) hi = mid;
      else lo = mid + 1;
    }
    if (lo > w.tick) return lo;
  }
}

function reading(w) {
  const level = tideLevel(w), at = lowWater(w);
  const display = (level < 0 ? '−' : '+') + Math.abs(level).toFixed(2);
  const day = w.day + Number(at >= w.tick - w.dayTime + w.dayLength);
  return 'Tide ' + display + ' m.' + (at ? ' Low water · Day ' + day + ' · ' + clockAt(w, at) + '.' : '') +
    ' The piers stay dry at any tide.';
}

export function islandNote(w, p, site, record) {
  const s = p.story, r = s.coat;
  if (!r || !Object.hasOwn(notes, site) || r.visits?.[site] || !p.coasts?.includes(site) || w.day < s.day) return;
  const [label, detail] = notes[site];
  return { id: ['coat', s.household, s.turn, site, record].join('.'), label, detail };
}

export function readIsland(w, p, site, record, id) {
  const q = islandNote(w, p, site, record);
  if (!q || q.id !== id) return { ok: false, message: 'Check the note at this station again.' };
  const s = p.story, message = site === 'salt' ? reading(w) : notes[site][2];
  (s.coat.visits ??= {})[site] = dated(w, p);
  s.day = w.day;
  s.turn++;
  s.history.unshift({ day: s.day, generation: s.generation, npc: 'home', title: coatTitle, text: message, speaker: 'Household' });
  s.history.length = Math.min(24, s.history.length);
  return { ok: true, title: coatTitle, topic: 'coat', receipt: true, message, xp: 0, cost: {}, reward: {} };
}
