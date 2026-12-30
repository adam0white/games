// A workshop can take a public job or let the loading window close.
// HF chooses and keeps the work. Exile owns the quoted lot, the posted
// timetable, travelling lessons, patch access, the bid and settlement.
import { GUILDS, TRADES } from '../frontier/guilds.js';
import { HZ, clockText } from '../frontier/mechanics.js';
import { scheduled, stops } from '../frontier/road-stops.js';
import { GOODS } from '../frontier/progress.js';
import { PLACES } from '../frontier/valley.js';
import { canForage, fieldTrip } from '../frontier/fieldwork.js';
import {
  wayfarer, marker, plan, purchase, eat, mealQuote, standing, timetable, stallLimit, localLotPrices,
} from '../frontier/wayfarers.js';
import { protectedOffer, reservation, freeFor } from './people-time.js';
import { stateChanged } from './roles.js';
import { stopped } from '../frontier/road-pauses.js';
import { prospects } from './people-prospects.js';
import { offerMend } from './roadwork.js';
import { source, HOUR, DAY, time as toHF, actions, personalActions, roadActions } from './people-cast.js';

const endOf = t => t.late ?? Math.ceil(t.end / HZ) * HZ;
const board = ['lot', 'provision', 'patch', 'scout'];
const booking = HOUR / 4;
// A new action can start one HF millisecond after the previous receipt.
const breakFits = (span, duration) => span > duration + 1;
const beforeDawn = (w, at, duration) => at + duration < toHF(w, w.tick - w.dayTime + w.dayLength);

function leg(w, t) {
  const tick = w.tick;
  if (t.late) return { action: 'handover', until: t.late };
  for (const stop of stops(t, w)) {
    if (tick < stop.from) return { action: 'road', until: stop.from };
    if (tick < stop.until) return { action: 'rest', until: stop.until };
  }
  const f = t.forage;
  if (f && tick < f.at) return { action: 'road', until: f.at };
  if (f && tick < f.finish) return { action: 'basket', until: f.finish };
  return { action: 'road', until: endOf(t) };
}
const traveler = (w, person) => w.carriers.find(c => marker(c.trade) === person);

export function crew(w) {
  return TRADES.map(trade => wayfarer(w.seed, trade));
}
// A walk-up sale changes the purse and room in the pack immediately.
// There is one lot at a time. Merge its units until the next HF input.
// No buyer ID, relationship bonus or second payment.
export function sold(w, h, c, key, price) {
  const r = h.posts[marker(c.trade)];
  const count = (r.sale?.count ?? 0) + 1, paid = (r.sale?.paid ?? 0) + price;
  r.sale = { key, count, paid, serial: c.sales, at: toHF(w) };
  if (c.trip || r.loaded) return;
  // An announced route still runs. A trader pricing yesterday's pack
  // before a booking needs to read the board for the new stock and purse.
  r.offers = null;
  r.signature = null;
  if (!c.count && r.active?.action === 'lot') r.active.sold = true;
}

export function saleReceipt(r, person, at) {
  const { key, count, paid, serial, at: occurredAt } = r.sale;
  delete r.sale;
  const id = 'sale-' + person + '-' + serial;
  const percept = {
    id, occurredAt, channel: 'outcome', kind: 'road-sale', salience: .5,
    summary: 'Sold ' + count + ' ' + GOODS[key].name.toLowerCase() + ' for ' + paid + ' crowns.',
    claims: [], norms: [], advice: [], consequences: [], withdrawConsequences: [],
    witnesses: [person], reports: [], provenance: [id],
  };
  return { id, source, at, kind: 'observation.received', payload: { person, evidenceId: id, percepts: [percept] } };
}

export function roadMorning(w, h) {
  for (const c of w.carriers) {
    const r = h.posts[marker(c.trade)];
    r.meals = 0;
    r.refused = [];
    r.report = '';
    r.offers = null;
    if (!c.trip) r.loaded = null;
    r.supper = false;
    if (h.live) delete r.breakfast;
    if (!c.trip) r.picked = false;
    r.arrival = null;
  }
}

// Stop precisely at departure, field work and settlement. A price at
// dawn is not an observation of a sale later in the day.
export function roadBoundary(w, now, end) {
  for (const c of w.carriers) {
    const t = c.trip;
    if (!t || t.stoppedAt !== undefined) continue;
    const marks = [t.resume, t.depart, t.forage?.at, t.forage?.finish, endOf(t)];
    for (const { from, until } of stops(t, w)) marks.push(from, until);
    for (const at of marks) {
      if (!at) continue;
      const due = toHF(w, at);
      if (due > now) end = Math.min(end, due);
    }
  }
  return end;
}

function meal(w, c) {
  const food = mealQuote(w, c);
  return food && food.price <= c.coin ? food : null;
}

const offerId = (action, to, key, units, price, bell) =>
  [action, to, key, units, price, Number(!!bell)].join('-');
const leadValue = q => q.wage - .55 * q.food;

function cargo(w, c, h, r) {
  const { live } = h, { need } = r;
  // These are the posted choices before the experience planner picks
  // one winner. HF receives the order, risk, return and follow-on effort.
  const available = plan(w, c, null, true);
  const loads = available.filter(q => q.best).slice(0, 3);
  const ordinary = loads.length ? loads : available.slice(0, 1);
  const options = live ? prospects(w, c, available, ordinary, h.posts) : ordinary;
  const offers = options.map(({ line, best: lot, prospect }) => {
    const { to } = line;
    const { depart, end } = timetable(w, c, line.meters);
    const action = lot ? lot.fee ? 'provision' : 'lot' : 'scout';
    const price = lot?.spent ?? 0;
    const id = offerId(action, to, lot?.key, lot?.units, price, lot?.bell);
    let expected = lot?.fee ?? lot?.gain ?? 0;
    if (prospect) expected += leadValue(prospect);
    return { id, action, to, depart, end, price, item: lot?.key, expected, line, lot, prospect };
  });
  // Four crowns can buy a small load, yet fall short of breakfast.
  // Only this stall's quote counts. Recheck when loading the trip.
  const poor = canForage(w, c);
  const ask = live && w.day > 1 && !poor && !c.count && !c.meal && mealQuote(w, c);
  const ordinaryField = poor || (ask && ask.price > c.coin);
  const hungry = live && w.day > 1 && !c.count && !c.meal && !meal(w, c);
  if (ordinaryField || hungry && need) {
    const start = standing(w, c, c.site);
    const fields = ordinaryField ? fieldTrip(w, c, start, null, timetable, stallLimit, null, true) : [];
    const bend = hungry && poor && !fields.length && !loads.length;
    const forFood = hungry && !!need && !fields.some(q => q.key === 'grain');
    if (bend || forFood) {
      const extra = fieldTrip(w, c, start, null, timetable, stallLimit, null, true, { bend, forFood });
      fields.push(...extra.filter(q => bend || q.key === 'grain'));
    }
    for (const { key, trip, value } of fields) {
      const { depart, end, to, forage } = trip;
      if (ask) forage.mealAsk = ask;
      const food = !c.meal && key === 'grain';
      offers.push({ id: 'patch-' + key + '-' + forage.node, action: 'patch',
        to, depart, end, item: key, expected: value - (food ? 2 : 0), food, trip });
    }
  }
  return offers;
}

function choices(w, h, r, c, at) {
  const hold = h.live && reservation(w, marker(c.trade), c, at);
  const out = [];
  function add(action, durationMs, needs, extra = {}, details = {}) {
    const { id, ...act } = roadActions[action] ?? actions[action] ?? personalActions[action];
    if (hold && (board.includes(action) || action === 'nap') &&
        !freeFor(w, marker(c.trade), c, at, durationMs)) return;
    if (hold && ['rest', 'sleep'].includes(action) && r.active?.action !== action) {
      durationMs = Math.min(durationMs, hold.left);
    }
    const tag = details.id ?? action;
    const offer = {
      id: tag, actionId: id, ...act, durationMs, person: marker(c.trade), place: c.trip?.late ? c.trip.to : c.site,
      participants: [], alongside: [], fulfills: [], advances: [], diminishes: [],
      expected: { needs, followedBy: [], provenance: ['workshop-' + c.trade], ...extra },
    };
    out.push({ offer, recipe: { action, id: tag, duration: durationMs, ...details } });
  }

  const t = c.trip;
  if (r.unavailable || t && stopped(t, w.tick)) {
    const left = t && t.stoppedAt === undefined ? toHF(w, t.resume) - at : HOUR / 2;
    if (left > 0) add('rest', Math.min(HOUR / 2, left), { rest: .42 });
    if (t?.closed && !r.unavailable) {
      if (r.thirsty) add('drink', HOUR / 4, { water: .55 });
      if (r.urge) add('relief', HOUR / 4, {}, { voidsBladder: true });
    }
    if (!r.unavailable) protectedOffer(hold, r.active, add);
    return out;
  }
  if (t && w.tick >= t.depart) {
    const { action, until } = leg(w, t);
    const span = toHF(w, until) - at;
    if (span > 0) {
      const rest = action === 'rest';
      add(action, r.active?.action === action ? r.active.duration : span,
        rest ? { rest: .48, leisure: .12 } : { competence: .25, meaning: .3 });
      const hour = at % DAY / HOUR;
      if (rest && (hour >= 20 || hour < 6 || r.active?.action === 'nap') && (span >= HOUR / 2 || r.active?.action === 'nap'))
        add('nap', r.active?.action === 'nap' ? r.active.duration : span, { sleep: .31, rest: .35 });
      if ((rest || (action === 'road' && !t.rests)) && breakFits(span, HOUR / 4)) {
        if (!h.live || r.thirsty) add(rest ? 'drink' : 'flask', HOUR / 4, { water: .55 });
        if (h.live && r.urge) add('relief', HOUR / 4, {}, { voidsBladder: true });
      }
    }
    return out;
  }
  const hour = at % DAY / HOUR;
  const free = t ? toHF(w, t.depart) - at : DAY;
  if (free <= 0) return out;
  add('rest', r.active?.action === 'rest' ? r.active.duration : Math.min(free, 2 * HOUR), { rest: .36, leisure: .16 });
  if (free >= HOUR / 4) {
    if (!h.live || r.thirsty) add('drink', HOUR / 4, { water: .6 });
    if (r.urge) add('relief', HOUR / 4, {}, { voidsBladder: true });
  }
  if (hour >= 21 || hour < 3 || r.active?.action === 'sleep') add('sleep', 8 * HOUR, { sleep: .8 });
  if (hour >= 8 && hour < 12 && !t) add('nap', 4 * HOUR, { sleep: .56, rest: .28 });
  protectedOffer(hold, r.active, add);
  if (hold?.now) return out;
  if (t) {
    // A load booked before breakfast keeps its original pace and limit.
    // A meal at the stall can still help the person make the journey.
    if (h.live && !r.meals && !t.forage && free >= HOUR / 4) {
      const food = meal(w, c);
      if (food && food.price <= c.coin - (t.hire?.fee ?? 0))
        add('eat', HOUR / 4, { food: .76 }, { material: -food.price },
          { id: 'before-' + food.key + '-' + food.price, ...food, breakfast: true });
    }
    return out;
  }

  const booked = !!r.loaded;
  if (c.site === 'camp') offerMend(w,h,marker(c.trade),at,out);
  // Stall books close at 08:00. A carrier arriving after midnight can
  // still pay for that day's supper if the meal ends before the reset.
  const evening = hour >= 16 || (!!h.live && hour < 8);
  if (((!booked && !r.meals) || (evening && !r.supper)) && (!h.live || beforeDawn(w, at, HOUR / 4))) {
    const food = meal(w, c);
    if (food) add('eat', HOUR / 4, { food: .76 }, { material: -food.price },
      { id: 'eat-' + food.key + '-' + food.price, ...food, supper: booked || evening });
  }

  if (!booked && hour >= 8 && hour < 15) {
    // A refused private purchase can update its own local cost only.
    if (!r.offers) {
      r.offers = cargo(w, c, h, r).map(({ line, lot, trip, ...q }) => q);
    }
    for (const q of r.offers) {
      if (r.refused.includes(q.id) || at + booking > toHF(w, q.depart)) continue;
      const durationMs = toHF(w, q.end) - toHF(w, q.depart);
      const useful = q.action !== 'scout' || !!q.prospect;
      const needs = { meaning: useful ? .3 : .09, competence: useful ? .25 : .12 };
      if (q.food || q.prospect?.food) needs.food = .55;
      if (q.item === GUILDS[c.trade].specialty) needs.meaning += .15;
      add(q.action, booking, needs, {
        material: q.expected, risk: { chance: Math.min(1, w.flood), severity: .3, kind: 'trade-road' },
        followedBy: [{ durationMs, effort: .56, focus: .38 }],
      }, { id: q.id, depart: q.depart });
    }
  }
  return out;
}

export function refreshRoad(w, h, person, at) {
  const r = h.posts[person], c = traveler(w, person);
  const list = choices(w, h, r, c, at);
  const signature = JSON.stringify(list.map(({ offer }) =>
    [c.site, offer.id, offer.durationMs, offer.expected.material, offer.expected.risk?.chance]));
  if (signature === r.signature) return;
  r.signature = signature;
  r.recipes = list.map(q => q.recipe);
  return { person, revision: ++r.version, offers: list.map(q => q.offer) };
}

function load(w, c, r, a, actual, h) {
  if (w.tick > a.depart || c.trip || r.loaded) return false;
  const match = cargo(w, c, h, r).find(q => q.id === a.id && q.depart === a.depart);
  if (!match) return false;
  const { line, lot, trip } = match;
  const before = c.coin;
  if (lot && !c.count) purchase(w, c, lot, line.to);
  c.trip = trip ?? { ...line, ...timetable(w, c, line.meters) };
  stateChanged(w);
  if (h.live && scheduled(c.trip, w)) c.trip.rests = true;
  if (lot?.fee) c.trip.hire = { price: lot.spent, fee: lot.fee, ...(lot.bell ? { bell: true } : {}) };
  actual.material = c.coin - before;
  r.loaded = { id: a.id, to: c.trip.to, depart: c.trip.depart, action: a.action };
  r.offers = [];
  r.report = trip ? 'Collecting ' + GOODS[trip.forage.key].name.toLowerCase() :
    (lot?.fee ? 'Delivery to ' : 'To ') + PLACES[line.to].name;
  return true;
}

export function roadEligible(w, h, person, a, at) {
  const c = traveler(w, person), r = h.posts[person];
  if (r.unavailable) return a.action === 'rest';
  if (h.live && (a.action === 'nap' || board.includes(a.action)) && !freeFor(w, person, c, at, a.duration)) return false;
  if (a.action === 'appointment') return !!reservation(w, person, c, at)?.now;
  if (c.trip && stopped(c.trip, w.tick)) return a.action === 'rest' || !!c.trip.closed && (a.action === 'drink' || a.action === 'relief');
  if (a.action === 'lot' && r.sale) return false;
  if (board.includes(a.action)) return !c.trip && !r.loaded && at + a.duration <= toHF(w, a.depart);
  if (h.live && (a.action === 'drink' || a.action === 'flask') && r.thirsty === false) return false;
  if (h.live && a.action === 'relief' && !r.urge) return false;
  if (a.action === 'eat') {
    if (h.live && at !== undefined && !beforeDawn(w, at, a.duration)) return false;
    if (a.supper ? r.supper : h.live && r.meals) return false;
    const food = meal(w, c);
    if (food?.key !== a.key || food.price !== a.price) return false;
    if (!a.breakfast) return !c.trip;
    const t = c.trip;
    if (!t || t.forage || food.price > c.coin - (t.hire?.fee ?? 0)) return false;
    return at === undefined ? w.tick <= t.depart : at + a.duration <= toHF(w, t.depart);
  }
  if (['road', 'basket', 'flask', 'handover'].includes(a.action) || w.tick >= c.trip?.depart) {
    const t = c.trip;
    if (!t || w.tick < t.depart) return false;
    const { action, until } = leg(w, t);
    // A stale break must leave time to walk the last leg and receive its
    // outcome. A drink itself earns neither a fare nor field practice.
    if (['flask', 'relief', 'drink'].includes(a.action)) {
      return (action === 'rest' || action === 'road' && !t.rests) && breakFits(toHF(w, until) - at, a.duration);
    }
    if (a.action !== action && !(action === 'rest' && a.action === 'nap')) return false;
    return !h.live || at + a.duration === toHF(w, until);
  }
  return !c.trip || at + a.duration <= toHF(w, c.trip.depart);
}

// A changed local ask says nothing about distant stalls. Keep the same
// route, quantity, estimated revenue and leads. The next booking still
// takes a quarter hour and must pass load() against the live board.
function reprice(w, c, r, a) {
  if (a.action !== 'lot' || c.count || c.trip || r.loaded) return;
  const q = r.offers?.find(o => o.id === a.id);
  if (!q || q.depart !== a.depart || w.tick >= q.depart) return;
  // Match the stored ID without parsing it or adding checkpoint fields.
  const id = (units, price) => offerId('lot', q.to, q.item, units, price, false);
  const prices = localLotPrices(w, c, q.item);
  const index = prices.findIndex((_, i) => id(i + 1, q.price) === q.id);
  if (index < 0) return;
  const price = prices[index], next = id(index + 1, price);
  if (r.refused.includes(next)) return;
  const expected = q.expected + (q.price - price);
  // A possible later wage cannot fund the purchase or the planned meal.
  if (expected <= (q.prospect ? leadValue(q.prospect) : 0)) return;
  if (price + (q.prospect?.food ?? 0) > c.coin) return;
  Object.assign(q, { id: next, price, expected });
}

export function applyRoad(w, h, person, a, actual) {
  const r = h.posts[person], c = traveler(w, person);
  if (r.unavailable && !['rest', 'sleep', 'nap'].includes(a.action)) return false;
  if (board.includes(a.action)) {
    if (a.sold) return false;
    if (load(w, c, r, a, actual, h)) return true;
    r.refused.push(a.id);
    if (w.lived === 1) reprice(w, c, r, a);
    r.report = 'The offer changed';
    return false;
  }
  switch (a.action) {
    case 'drink': case 'flask':
      actual.consumed = { water: .6 };
      if (h.live) r.thirsty = false;
      break;
    case 'relief': actual.voidedBladder = true;r.urge = false;break;
    case 'eat': {
      if (!roadEligible(w, h, person, a)) return false;
      const before = c.meal;
      eat(w, c);
      if (a.breakfast) {
        // c.meal records which capacity was quoted at loading.
        r.breakfast = { key: a.key, price: a.price };
        c.meal = before;
      }
      if (a.supper) {
        c.meal = before;
        r.supper = true;
        // A quote never changes the earlier sale receipt.
        if (h.live && c.receipt?.day === w.day) c.receipt.supper = { key: a.key, price: a.price };
      }
      r.meals++;
      r.offers = null;
      actual.material = -a.price;
      actual.consumed = { food: .76 };
      break;
    }
    case 'appointment': actual.psychological = { belonging: .25, meaning: .18 };break;
    case 'rest': actual.psychological = { leisure: .16 };break;
    case 'sleep': case 'nap': break;
    case 'basket': case 'road': case 'handover': {
      const f = c.trip?.forage ?? c.receipt?.forage;
      if (h.live && a.action === 'basket' && !f?.found) return false;
      if (f?.ate && !r.picked && (c.trip?.forage || c.receipt?.day === w.day)) {
        r.picked = true;
        r.meals++;
        actual.consumed = { food: .76 };
      }
      const receipt = c.receipt?.day === w.day && !c.trip ? c.receipt : null;
      if (receipt && !r.arrival) {
        // Hired workshops received the fee at loading. A private seller
        // receives the bid here. Count the actual charges at this stop,
        // including a net loss. A later supper has its own receipt.
        const paid = receipt.hire ? 0 : receipt.earned;
        const net = paid - (receipt.lodging ?? 0) - (receipt.repair?.price ?? 0);
        r.arrival = { units: receipt.units, earned: receipt.earned, net };
        r.report = receipt.units ? receipt.earned + ' crowns earned' : c.count ? 'Carrying an unsold lot' : 'No sale';
        actual.material = net;
      }
      if (a.action !== 'handover') actual.practice = { quality: receipt && !receipt.units ? .35 : .76 };
      break;
    }
    default: throw Error('Unknown road action.');
  }
  return true;
}

const roadLabels = {
  lot: 'Pricing a load', provision: 'Reading a kitchen order', patch: 'Packing a basket', mend: 'Packing a wagon rut',
  scout: 'Checking the road', rest: 'On a break', eat: 'Eating', drink: 'Drawing water',
  sleep: 'Off duty', nap: 'Sleeping', flask: 'Drinking on the road', basket: 'Gathering', road: 'Walking',
};

// moveCarriers runs between before() and after(). Admit a sale only if
// this exact tick already has a matching finish request from the worker.
function finishing(w, h, trade, task) {
  const person = marker(trade), a = h.posts[person]?.active;
  return !h.posts[person]?.unavailable && h.at === toHF(w) && !!a && task(a.action) && a.start + a.duration === h.at &&
    h.requests.some(q => q.kind === 'action' && q.person === person && q.boundaryAt === h.at &&
      q.stage === 'finish' && q.activityId === a.activityId);
}
export const arriving = (w, h, trade) => finishing(w, h, trade, action => action === 'road' || action === 'handover');
export const gathering = (w, h, trade) => finishing(w, h, trade, action => action === 'basket');

export function asleep(h, trade) {
  const r = h.crew && h.posts[marker(trade)];
  return !!r && !r.unavailable && ['nap', 'sleep'].includes(r.active?.action);
}

export function departure(w, trip) {
  return clockText({ dayLength: w.dayLength, dayTime: trip.depart % w.dayLength });
}

export function roadView(w, h) {
  if (!h.crew) return [];
  return w.carriers.map((c, i) => {
    const id = h.crew[i], r = h.posts[id], a = r.active?.action;
    const trip = c.trip, f = trip?.forage;
    let label = roadLabels[a] ?? 'At the stall';
    if (trip) {
      if (stopped(trip, w.tick)) label = 'Resting on the road';
      else if (w.tick < trip.depart) {
        const goal = f ? GOODS[f.key].name.toLowerCase() : PLACES[trip.to].name;
        label = 'Leaves for ' + goal + ' · ' + departure(w, trip);
      }
      else if (trip.late) label = 'Waiting at ' + PLACES[trip.to].name;
      else if (f) {
        const crop = GOODS[f.key].name.toLowerCase();
        label = w.tick < f.at ? 'Walking to ' + crop : w.tick < f.finish ? 'Gathering ' + crop :
          f.found ? 'Returning with ' + crop : 'Returning empty';
      } else if (leg(w, trip).action === 'rest') label = 'Resting on the road';
      else label = 'Walking to ' + PLACES[trip.to].name;
    }
    return { id, name: wayfarer(w.seed, c.trade).name, role: GUILDS[c.trade].role, site: c.site, label };
  });
}
