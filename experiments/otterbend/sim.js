import { ask } from './hf/otter-hf.js';
import { fnv1a, seeded } from '../kit/seed.js';
import { grade, toward } from '../kit/curve.js';
import { cost, bag } from '../kit/econ.js';

export const animals = {
  otter: { price: 68, draw: 6, upkeep: 10, weather: 'rain', name: 'Pip' },
  flamingo: { price: 45, draw: 4, upkeep: 5, weather: 'sun', name: 'Lale' },
  turtle: { price: 96, draw: 4, upkeep: 3, weather: 'mist', name: 'Zeytin' },
  pelican: { price: 136, draw: 7, upkeep: 9, weather: 'wind', name: 'Bora' },
};
export const species = Object.keys(animals);
export const parks = ['willow', 'delta', 'harbor'];
export const parties = {
  school: { name: 'Elif', cap: 3, size: 13, likes: 'lesson', need: 'competence' },
  painters: { name: 'June', cap: 5, size: 7, likes: 'hide', need: 'meaning' },
  cousins: { name: 'Nora', cap: 4, size: 10, likes: 'feed', need: 'belonging' },
  hikers: { name: 'İpek', cap: 4, size: 9, likes: 'trail', need: 'leisure' },
};
export const shows = {
  feed: { draw: 6, stress: 2 }, lesson: { draw: 2, stress: 0 },
  hide: { draw: 1, stress: -2 }, trail: { draw: 3, stress: -1 },
};
const clamp = (x, max) => Math.max(0, Math.min(x, max));
const free = s => s.mode === 'sandbox';
const seedFor = s => s.mode === 'daily' ? 'otterbend/1/' + s.date : 'bend/' + s.park;
export function start({ mode = 'campaign', park = 0, date = '', earned = 0 } = {}) {
  if (!['campaign', 'daily', 'sandbox'].includes(mode) || !Number.isInteger(park) || !parks[park] ||
      (mode === 'daily' && !/^\d{4}-\d{2}-\d{2}$/.test(date)) ||
      !Number.isInteger(earned) || earned < 0 || earned > 2) throw Error('Bad park');
  if (mode === 'daily') park = fnv1a(date) % 3;
  const daily = mode === 'daily';
  return { mode, park, date, earned: mode === 'campaign' ? earned : 2,
    weeks: daily ? 7 : 14, week: 1, cash: 110, visitors: 0, reputation: 0,
    sites: {}, trust: [5, 5], phase: 'found', focus: null, album: [], logs: [], moves: [],
    goal: daily ? 285 : [455, 520, 590][park], reserve: daily ? 0 : [300, 360, 450][park],
    target: daily ? 0 : [4, 5, 6][park] };
}
export function save(s) {
  const { mode, park, date, earned, moves } = s;
  return { mode, park, date, earned, moves: [...moves] };
}
export function replay(data) {
  if (!Array.isArray(data.moves)) throw Error('Missing moves');
  return data.moves.reduce(play, start(data));
}

// Two-week festivals interrupt the normal rotation in each park.
export function forecast(s, week = s.week) {
  const seed = seedFor(s) + '/' + Math.floor((week - 1) / 12);
  const group = bag(Object.keys(parties), seeded(seed + 'groups'));
  const sky = bag(['rain', 'wind', 'mist', 'sun'], seeded(seed + 'sky'));
  let party, weather;
  for (let i = 0; i <= (week - 1) % 12; i++) { party = group(); weather = sky(); }
  const festival = [5, 6, 13, 14].includes(week);
  if (festival) party = ['cousins', 'school', 'painters'][s.park];
  if (s.park === 1 && week % 3 === 0) weather = 'rain';
  return { party, weather, festival, keeper: (week - 1) % 2 };
}
export const unlocked = s => Math.max(s.earned, Number(s.album.length >= 2) + Number(s.album.length >= 4));
export const price = (s, id) => free(s) ? 0 : animals[id].price;
export const upgrade = (s, id) => free(s) ? 0 : Math.round(cost(33, 1.5, s.sites[id].gear.length));
export function overhead(s) {
  return Math.round(toward(41, 59, grade(s.park))) + Object.keys(s.sites).reduce((n, id) => n + animals[id].upkeep, 0);
}
export const keeperNames = ['Mina', 'Derya'];
export function briefing(s, plan) {
  const place = s.sites[s.focus], { keeper, weather, party } = forecast(s);
  const violates = [];
  if (place.built === s.week) violates.push('settling');
  if (place.stress >= 3) violates.push('overload');
  if (weather === 'wind' && !place.gear.includes('feed')) violates.push('gusts');
  const actor = { name: keeperNames[keeper], trust: s.trust[keeper] / 10,
    principles: ['settling', 'overload', ...(keeper ? ['gusts'] : [])],
    needs: { meaning: keeper ? .43 : .2, competence: keeper ? .18 : .45, safety: place.stress >= 2 ? .15 : .55 } };
  const interest = id => parties[party].likes === id ? .26 : 0;
  return { seed: fnv1a(seedFor(s) + s.week), actor, plan, options: [
    { id: 'feed', effort: .32, needs: { competence: .35 + interest('feed'), meaning: .29 }, violates },
    { id: 'lesson', needs: { competence: .41 + interest('lesson'), meaning: .25 } },
    { id: 'hide', needs: { meaning: .36 + interest('hide'), safety: place.stress > 1 ? .78 : .2 } },
    { id: 'trail', needs: { meaning: .32 + interest('trail'), competence: weather === 'rain' ? .5 : .15 } },
  ] };
}
function schedule(s, plan) {
  s.keeper = ask(briefing(s, plan));
  s.phase = s.keeper.action === plan ? 'tickets' : 'counter';
}
function invite(s) {
  const { party, weather } = forecast(s), group = parties[party];
  const match = group.likes === s.keeper.action;
  const visit = { belonging: match ? .85 : .31, [group.need]: (match ? .88 : .45) - .07 * (s.ticket - 3) };
  const actor = { name: group.name, principles: ['budget'], trust: .33 + s.reputation * .03,
    needs: { [group.need]: .13, belonging: .34 } };
  s.guest = ask({ seed: fnv1a(seedFor(s) + 'party' + s.week), actor, plan: 'visit', options: [
    { id: 'visit', needs: visit, violates: s.ticket > group.cap ? ['budget'] : [] },
    { id: 'picnic', needs: { belonging: weather === 'sun' ? .84 : .36, leisure: .5 } },
    { id: 'sketch', needs: { competence: .46, meaning: weather === 'mist' ? .72 : .4 } },
  ] });
  s.phase = 'group';
}
export const geared = s => s.sites[s.focus].gear.includes(s.keeper.action);
export function attendance(s, ticket) {
  const { weather, festival } = forecast(s);
  let n = 7 + s.reputation + shows[s.keeper.action].draw + (geared(s) ? 3 : 0);
  for (const [id, site] of Object.entries(s.sites)) {
    n += animals[id].draw + (animals[id].weather === weather ? 3 : 0) - site.stress;
  }
  if (festival) n += 7;
  if (s.extra) n += 5;
  if (weather === 'rain') n -= 3;
  return Math.max(4, n + (4 - ticket) * (s.park === 2 ? 3 : 4));
}
export function result(s, choice) {
  const { party, weather, festival } = forecast(s), group = parties[party];
  const act = s.guest.action, guided = act === 'visit';
  const walk = attendance(s, s.ticket), size = group.size + (festival ? 5 : 0);
  const tickets = (walk + (guided ? size : 0)) * s.ticket;
  const shop = choice === 'prints' ? size * 2 : choice === 'basket' ? size : choice === 'photo' ? size : 0;
  const outreach = ['exhibit', 'cleanup', 'members'].includes(choice);
  const visitors = walk + (guided || outreach ? size : 0);
  const site = s.sites[s.focus], show = s.keeper.action;
  const stress = clamp(site.stress + shows[show].stress + Number(walk >= 27) +
    Number(choice === 'photo') + Number(!!s.extra) - Number(geared(s)) - Number(choice === 'cleanup'), 4);
  const rare = stress <= 1 && (weather === animals[s.focus].weather || geared(s) || show === 'hide');
  const sighting = s.focus + (rare ? (site.seen % 2 ? 'B' : 'A') : stress >= 3 ? 'Shy' : 'Common');
  const discovery = rare && !s.album.includes(sighting);
  const rep = clamp(s.reputation + Number(outreach) + Number(discovery) - Number(stress >= 3) -
    Number(s.ticket === 5 && !guided), 8);
  const expenses = overhead(s) + visitors;
  const net = tickets + shop - expenses;
  return { party, walk, size, visitors, tickets, shop, expenses, net, stress, rare, sighting, discovery, rep };
}
function close(s, choice) {
  const r = result(s, choice);
  s.cash += r.net;
  s.visitors += r.visitors;
  s.reputation = r.rep;
  if (r.discovery) s.album.push(r.sighting);
  for (const [id, site] of Object.entries(s.sites)) {
    if (id === s.focus) { site.stress = r.stress; if (r.rare) site.seen++; }
    else site.stress = Math.max(0, site.stress - 2);
  }
  const bonus = s.contract && s.week === s.contract.end ? contractMet(s) ? 55 : 0 : null;
  if (bonus !== null) { s.cash += bonus; s.contract = null; }
  s.logs.push({ ...r, choice, bonus, cash: s.cash, focus: s.focus, keeper: s.keeper, guest: s.guest, ticket: s.ticket });
  s.phase = 'report';
}
export function progress(s) {
  const c = s.contract;
  return (c.kind === 'tour' ? s.visitors : s.album.length) - c.from;
}
const contractMet = s => progress(s) >= s.contract.goal;
export function won(s) {
  return free(s) || s.cash >= s.reserve && s.visitors >= s.goal && s.album.length >= s.target;
}

export function choices(s) {
  const owned = Object.keys(s.sites);
  switch (s.phase) {
    case 'found': return species.slice(0, 2);
    case 'grant': return ['tour', 'field'];
    case 'invest': return ['keep', ...species.slice(0, 2 + unlocked(s)).filter(id => !s.sites[id] && price(s,id) <= s.cash),
      ...owned.filter(id => s.sites[id].gear.length < 4 && upgrade(s,id) <= s.cash).map(id => 'fit-' + id)];
    case 'fit': return Object.keys(shows).filter(id => !s.sites[s.focus].gear.includes(id)).concat('back');
    case 'plan': return owned.flatMap(id => ['feed', 'lesson', 'hide'].map(show => id + '-' + show));
    case 'counter': return ['simple', 'extra', ...(!geared(s) && (free(s) || s.cash >= 16) ? ['backing'] : [])];
    case 'tickets': return ['3', '4', '5'];
    case 'group': return { visit: ['members', 'photo'], picnic: ['cleanup', 'basket'], sketch: ['exhibit', 'prints'] }[s.guest.action];
    case 'report': return free(s) ? ['next', 'finish'] : [s.week === s.weeks ? 'finish' : 'next'];
    case 'end': return [];
    default: throw Error('Unknown phase');
  }
}

export function play(before, move) {
  if (!choices(before).includes(move)) throw Error('Illegal move ' + move + ' at ' + before.phase);
  const s = { ...before, sites: structuredClone(before.sites), moves: [...before.moves, move],
    trust: [...before.trust], logs: [...before.logs], album: [...before.album] };
  switch (s.phase) {
    case 'grant':
      s.contract = { kind: move, end: s.week + 3, goal: move === 'tour' ? 125 : 2,
        from: move === 'tour' ? s.visitors : s.album.length };
      s.phase = 'invest';
      break;
    case 'found':
    case 'invest':
      if (move.startsWith('fit-')) { s.focus = move.slice(4); s.phase = 'fit'; break; }
      if (move !== 'keep') {
        s.cash -= price(s, move);
        s.sites[move] = { built: s.week, stress: 0, gear: [], seen: 0 };
        s.focus = move;
      }
      if (s.phase === 'found') schedule(s, 'feed');
      else s.phase = 'plan';
      break;
    case 'fit':
      if (move === 'back') { s.phase = 'invest'; break; }
      s.cash -= upgrade(s, s.focus);
      s.sites[s.focus].gear.push(move);
      s.phase = 'plan';
      break;
    case 'plan': {
      const [id, plan] = move.split('-');
      s.focus = id;
      schedule(s, plan);
      break;
    }
    case 'counter': {
      const k = forecast(s).keeper;
      if (move === 'backing') {
        if (!free(s)) s.cash -= 16;
        s.sites[s.focus].gear.push(s.keeper.action);
      }
      s.extra = move === 'extra';
      s.trust[k] = clamp(s.trust[k] + (s.extra ? -1 : 1), 9);
      s.phase = 'tickets';
      break;
    }
    case 'tickets':
      s.ticket = Number(move);
      invite(s);
      break;
    case 'group': close(s, move); break;
    case 'report':
      if (move === 'finish') s.phase = 'end';
      else {
        s.week++;
        s.extra = false;
        s.phase = !free(s) && [2, 6, 10].includes(s.week) && s.week + 3 <= s.weeks ? 'grant' : 'invest';
        s.keeper = s.guest = s.ticket = null;
      }
      break;
  }
  return s;
}
