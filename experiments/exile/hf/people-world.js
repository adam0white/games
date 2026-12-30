// The host offers opportunities. HF owns the decision, activity and elapsed time.
// Only a completed receipt can move goods. No seat reserves the last unit.
import { currentRules } from '../frontier/rules.js';
import { clearPlanks, hauled } from './plank.js';
import { canMend, offerMend, mend, payHome } from './roadwork.js';
import { bookPlan, planned } from './occasions.js';
import { CAST } from '../frontier/story/people.js';
import { resolveVisit, visitOffer, startVisit } from '../frontier/errands.js';
import { stateChanged, stateRevision } from './roles.js';
import { clearPast, hourTicks, toMs } from '../frontier/workdays.js';
import { roster, quote } from '../frontier/economy.js';
import { noteMarket } from '../frontier/story/inquest.js';
import { regrowAt, reachable, clearWalk } from '../frontier/fieldwork.js';
import { fieldApproach, fieldBend, fieldTurn } from '../frontier/village-fields.js';
import { GOODS } from '../frontier/progress.js';
import { PLACES, WORKERS, geography, distance, clamp } from '../frontier/valley.js';
import { roadMorning, applyRoad, roadEligible } from './people-roads.js';
import { depart, turn } from './people-posts.js';
import { freeFor, protectedOffer, reservation } from './people-time.js';
import { HOUR, DAY, actions, jobs, personalActions } from './people-cast.js';

const suppliers = new Map(CAST.map(c => [roster[c.id][0], c]));
const ingredients = ['grain', 'bread', 'fish', 'meal'];
const routeOpen = (w, a, b) => w.built.bridge || w.weather !== 'storm' || PLACES[a].x * PLACES[b].x > 0;
const home = { drink: .25, relief: .25, rest: 2, sleep: 8 };

// Preserve the original walking ticks for the outward and return legs.
// The HF offer and any overlapping commitment use the local clock.
const travelHours = (w, steps) => toMs((1 + steps) * hourTicks / 2, w) / HOUR;

// A resident knows the local paths and the last field they picked. The
// ground can change while they walk. Work at a node takes effect only at
// the receipt. A busy patch, a flooded way and the last stand stay untouched.
function fields(w, c, r) {
  const start = WORKERS.find(p => p.id === c.id);
  const known = geography(w.seed).near(start.x, start.z, 110)
    .filter(n => n.key >= 12 && n.kind === 'grain' && distance(start, n) <= 110)
    .sort((a, b) => distance(start, a) - distance(start, b) || a.key - b.key);
  const paths = [], blocked = [];
  let turn;
  for (const n of known) {
    if (r.last?.key === n.key && w.tick < r.last.until) continue;
    const path = fieldApproach(w, start, n);
    if (!path) { blocked.push(n); continue; }
    if (!paths.length) turn = fieldTurn(path.via);
    paths.push(n.key);
    if (paths.length === 3) break;
  }
  // Leave the only straight walk as a spare. When there are already two
  // ordinary paths no one spends extra time walking round the settlement.
  if (paths.length < 2 && w.version >= 10) {
    const bends = [];
    for (const n of blocked) {
      const point = fieldBend(w, start, n);
      if (!point) continue;
      if (!bends.length) turn = point;
      bends.push(n.key);
      if (paths.length + bends.length === 3) break;
    }
    paths.unshift(...bends);
  }
  if (paths.length < 2) return null;
  const first = geography(w.seed).nodes[paths[0]];
  const meters = turn ? distance(start, turn) + distance(turn, first) : distance(start, first);
  return { keys: paths, hours: travelHours(w, Math.ceil(meters / 13)), ...(turn ? { turn } : {}) };
}

function missedField(w, c, r) {
  const start = WORKERS.find(p => p.id === c.id);
  const free = key => (w.regrow[key] ?? 0) <= w.tick &&
    !Object.values(w.players).some(p => p.work?.key === key) &&
    !w.carriers.some(a => a.trip?.forage?.node === key);
  const [key, ...reserve] = r.field.keys, nodes = geography(w.seed).nodes;
  const turn = r.field.turn;
  if (!free(key)) return 'taken';
  if ((turn && !clearWalk(w, start, turn)) || !reachable(w, turn ?? start, nodes[key])) return 'blocked';
  if (!reserve.some(id => free(id) && (fieldApproach(w, start, nodes[id]) ||
    turn && fieldBend(w, start, nodes[id])))) return 'last';
}

export function morning(w, h) {
  h.day = w.day;
  if (currentRules(w)) clearPlanks(w,h);
  if (h.crew) roadMorning(w, h);
  for (const c of CAST) {
    // The household already paid for breakfast. A second meal draws a
    // second, real unit from the post's larder when the person eats it.
    const r = h.posts[c.id];
    if (h.live) {
      const post = w.residents[c.id];
      delete r.drew;
      delete r.paid;
      delete r.supplied;
      delete r.harvest;
      clearPast(w, post);
      if (!r.deceased) bookPlan(w, h, c);
      post.restUntil = 0;
      if (post.harvest?.day < w.day - 1) delete post.harvest;
      if (post.deferred?.day < w.day - 1) delete post.deferred;
    }
    r.pot = w.consumption[c.site]?.food ?? null;
    r.meals = 0;
    r.tried = false;
    delete r.field;
    r.collected = false;
    r.emptyTrip = false;
    r.pickup = null;
    r.shipped = false;
    r.made = 0;
    r.worked = 0;
    // Each post announces a single surplus parcel that morning. This is
    // the extent of a neighbour's knowledge about another post's stock.
    r.notice = !r.deceased && w.market[c.site][roster[c.id][0]] > 5;
    Object.assign(w.residents[c.id], {
      task: 'rest', contribution: 0, pickup: null, grants: [], pressed: [],
    });
  }
}

// Breakfast is already paid. A carter with wages pays the stall for
// supper at the current ask. Keep the communal ration when money runs out.
function supper(w,c,r,key) {
  if (c.id !== 'mara' || r.pot || r.meals !== 1 || !w.residents.mara.purse || !currentRules(w)) return 0;
  const price = quote(w,null,'camp',key).buy;
  return price <= w.residents.mara.purse ? price : 0;
}

function choices(w, h, c, at) {
  const r = h.posts[c.id], m = w.market[c.site], hour = at % DAY / HOUR;
  const [product, need, job] = roster[c.id];
  const post = w.residents[c.id];
  const hold = h.live ? reservation(w, c.id, post, at) : null;
  const out = [];
  function add(key, hours, needs, extra = {}, item = null, supplier = null) {
    const { id, ...act } = actions[key] ?? personalActions[key];
    if (hold && ['sleep', 'rest', 'eat', 'drink', 'relief'].includes(key)) {
      if (r.active?.action === key) hours = r.active.duration / HOUR;
      else if (['sleep','rest'].includes(key)) hours = Math.min(hours, hold.left / HOUR);
      else if (!hold.now && hours * HOUR > hold.left) return;
    }
    if (h.live && (jobs.includes(key) || key === 'seek' || key === 'glean')) {
      const span = hours * HOUR * (jobs.includes(key) ? 1 : 2);
      if (!freeFor(w, c.id, post, at, span) || w.visits[c.id]) return;
    }
    const place = supplier?.site ?? c.site;
    const offer = {
      id: [key, item, place].filter(Boolean).join('-'), actionId: id, ...act,
      durationMs: Math.round(hours * HOUR), person: c.id, place, participants: [], alongside: [],
      expected: { needs, ...extra, followedBy: [], provenance: ['post:' + c.site] },
      fulfills: [], advances: [], diminishes: [],
    };
    const recipe = { id: offer.id, action: key, item, supplier: supplier?.id ?? null, duration: offer.durationMs };
    if (key === 'eat' && extra.material < 0) recipe.price = -extra.material;
    out.push({ offer, recipe });
  }
  add('rest', home.rest, { rest: .35, leisure: .16 });
  if (hour >= 21 || hour < 3 || r.active?.action === 'sleep') add('sleep', home.sleep, { sleep: .8 });
  add('drink', home.drink, { water: .6 });
  if (r.urge) add('relief', home.relief, {}, { voidsBladder: true });
  if (r.trip?.back) {
    add('bring', r.trip.duration / HOUR, { safety: .45, meaning: .42, competence: .22 });
    return out;
  }
  const food = r.pot ?? ingredients.find(k => m[k] > 0);
  const hungry = !r.meals || (r.meals === 1 && hour >= 16);
  if (food && hungry) {
    const price = supper(w,c,r,food);
    add('eat', .5, { food: .76 }, price ? { material: -price } : {}, food);
  }
  if (h.live) {
    protectedOffer(hold, r.active, (action, duration, needs) =>
      add(action, duration / HOUR, needs), planned(r, c.id, at));
    if (hold?.now || w.visits[c.id]) return out;
    if (c.id === 'mara') offerMend(w,h,c.id,at,out);
    if (!h.quiet && m[need] < 4 && hour >= 8 && hour < 18) {
      const visit = visitOffer(w, c.id);
      if (visit) {
        const span = toMs(visit.leave + visit.duration - w.tick, w);
        // A possible gift is worth a fraction of its actual replacement
        // cost. The visitor cannot see a neighbour's pack or promise aid.
        const contact = post.life.encounters.find(q => q.other === visit.to);
        const chance = clamp(.45 + (contact?.goodwill ?? 0) * .22 - (contact?.pressure ?? 0), 0, .85);
        if (chance > 0) add('call', span / HOUR,
          { belonging: .22, safety: .26, meaning: m[need] ? .14 : .44 },
          { material: quote(w, null, c.site, need).buy * chance }, visit.to);
      }
    }
  }
  if (!food && !r.tried && r.meals < 2 && hour >= 8 && hour < 20) {
    if (!Object.hasOwn(r, 'field')) r.field = fields(w, c, r);
    if (r.field) add('glean', r.field.hours, { food: .76, safety: .16 }, {}, r.field.keys[0]);
  }

  const remaining = 3 - r.worked / HOUR;
  if (!r.made && hour >= 8 && (hour + remaining <= 20 || r.active?.action === job)) {
    const meaning = m[product] < 5 ? .45 : .23;
    if (m[need] > 0) {
      add(job, remaining, { competence: .27, meaning }, {}, need);
    } else if (!r.collected && !r.emptyTrip) {
      const from = suppliers.get(need);
      if (from && h.posts[from.id].notice && routeOpen(w, from.site, c.site)) {
        const hours = travelHours(w, Math.ceil(distance(PLACES[c.site], PLACES[from.site]) / 55));
        add('seek', hours, { competence: .13, meaning }, {
          risk: { chance: Math.min(1, w.flood), severity: .35, kind: 'crossing' },
        }, need, from);
      }
    }
  }
  return out;
}

export function refresh(w, h, c, at) {
  const r = h.posts[c.id], offers = choices(w, h, c, at);
  const signature = offers.map(({ offer: o }) => [o.id, o.durationMs, o.expected.needs.meaning, o.expected.risk?.chance, ...(h.live ? [o.expected.material] : [])]).join('|');
  if (r.signature === signature) return;
  r.signature = signature;
  r.recipes = offers.map(q => q.recipe);
  return { person: c.id, revision: ++r.version, offers: offers.map(q => q.offer) };
}

function eligible(w, h, c, a, stage, at) {
  const r = h.posts[c.id], m = w.market[c.site];
  if (h.live && stage === 'start') {
    const post = w.residents[c.id];
    if (a.action === 'pray-eid' || a.action === 'chapel')
      return planned(r, c.id, at) === a.action && !!reservation(w, c.id, post, at)?.now;
    if (a.action === 'appointment' || a.action === 'assist') return !!reservation(w, c.id, post, at)?.now;
    if (a.action === 'call') {
      if (h.quiet || r.trip) return false;
      const visit = visitOffer(w, c.id, a.item);
      if (!visit || toMs(visit.leave + visit.duration - w.tick, w) > a.duration) return false;
      r.invitation = visit;
      return true;
    }
    if (jobs.includes(a.action) || a.action === 'seek' || a.action === 'glean') {
      const span = a.duration * (jobs.includes(a.action) ? 1 : 2);
      if (w.visits[c.id] || !freeFor(w, c.id, post, at, span)) return false;
    }
  }
  if (a.action === 'bring') return !!r.trip?.back;
  if (a.action === 'eat') return r.meals < 2 && (r.pot === a.item || m[a.item] > 0) &&
    (!a.price || (supper(w,c,r,a.item) === a.price && Number.isSafeInteger(m.coin + a.price)));
  if (a.action === 'glean') {
    if (r.tried || r.field?.keys[0] !== a.item) return false;
    if (stage === 'start') return true;
    const reason = missedField(w, c, r);
    if (h.live && reason) r.missed = reason;
    return !reason;
  }
  if (a.action === 'seek') {
    const from = suppliers.get(a.item);
    return !r.collected && !r.made && from?.id === a.supplier && !h.posts[from.id].deceased &&
      routeOpen(w, from.site, c.site) &&
      (stage === 'start' || (!h.posts[from.id].shipped && w.market[from.site][a.item] > 5));
  }
  if (jobs.includes(a.action)) return !r.made && m[a.item] > 0;
  return true;
}

function apply(w, h, c, a, actual) {
  const r = h.posts[c.id], m = w.market[c.site];
  const [product, need] = roster[c.id];
  switch (a.action) {
    case 'drink': actual.consumed = { water: .6 }; break;
    case 'relief': actual.voidedBladder = true; r.urge = false; break;
    case 'glean':
      w.regrow[a.item] = regrowAt(w, 'grain');
      r.last = { key: a.item, until: w.regrow[a.item] };
      r.cargo = { key: 'grain', count: GOODS.grain.amount - 1 };
      actual.consumed = { food: .76 };
      r.meals++;
      break;
    case 'eat':
      if (a.price) {
        payHome(w,-a.price);
        m.coin += a.price;
        r.paid = a.price;
        actual.material = -a.price;
        stateChanged(w);
      }
      if (r.pot === a.item) r.pot = null;
      else {
        m[a.item]--;
        if (h.live) r.drew = a.item;
      }
      r.meals++;
      actual.consumed = { food: .76 };
      break;
    case 'rest': actual.psychological = { leisure: .16 }; break;
    case 'sleep': break;
    case 'pray-eid': case 'chapel':
      r.attended = true;
      actual.psychological = { belonging: .31, meaning: .28 };
      break;
    case 'appointment': actual.psychological = { belonging: .25, meaning: .18 }; break;
    case 'assist': actual.psychological = { competence: .18, meaning: .15 }; break;
    case 'call':
      if (w.players[a.item]?.helped.includes(c.id)) {
        actual.psychological = { belonging: .15, safety: .2 };
        actual.material = quote(w, null, c.site, need).buy;
      } else actual.material = 0;
      break;
    case 'seek': {
      const from = suppliers.get(need);
      w.market[from.site][need]--;
      r.cargo = { key: need, count: 1 };
      h.posts[from.id].shipped = true;
      r.collected = true;
      r.pickup = from.site;
      actual.psychological = { competence: .13, meaning: .2 };
      break;
    }
    case 'bring':
      // Only a completed return can tell the kitchen what happened.
      if (h.live && !r.trip.site && (r.cargo || r.missed)) {
        r.harvest = { day: w.day, stored: r.cargo?.count ?? 0, ...(r.missed ? { reason: r.missed } : {}) };
        delete r.missed;
      }
      if (r.cargo) {
        // The return can cross dawn. The earlier pickup quota has reset.
        if (h.live && r.trip.site) r.supplied = r.trip.site;
        m[r.cargo.key] += r.cargo.count;
        delete r.cargo;
      }
      delete r.trip;
      actual.psychological = { safety: .2, meaning: .2 };
      break;
    default:
      if (a.action !== roster[c.id][2]) throw Error('Unknown work order');
      m[need]--;
      r.made = 2 + Number(w.built.bridge > 0);
      m[product] += r.made;
      if (c.id==='mara' && currentRules(w)) hauled(w,r);
      actual.practice = { quality: .85 };
      actual.psychological = { competence: .27, meaning: .23 };
  }
}

// This draft touches only shared stock, the eight private post records and the
// receipt cursor. Publish stock and public activity only after batch admission.
export function candidate(w, h) {
  const draft = structuredClone(h);
  const next = { ...w, regrow: { ...w.regrow }, market: Object.fromEntries(
    Object.entries(w.market).map(([site, stock]) => [site, { ...stock }])) };
  if (w.kitchens) next.kitchens = { ...w.kitchens };
  if (h.crew) {
    next.carriers = structuredClone(w.carriers);
    next.inquest = structuredClone(w.inquest);
  }
  function commit() {
    if (next.kitchens) w.kitchens = next.kitchens;
    if (next.consumption !== w.consumption) w.consumption = next.consumption;
    if (next.residents !== w.residents) w.residents.mara.purse = next.residents.mara.purse;
    if (h.crew) {
      // A rejected booking or observation never notifies the room.
      if (stateRevision(next)) stateChanged(w);
      w.carriers = next.carriers;
      w.inquest = next.inquest;
      Object.assign(w.market.harbour, next.market.harbour);
    }
    for (const c of CAST) {
      const r = draft.posts[c.id], a = r.active?.action;
      Object.assign(w.market[c.site], next.market[c.site]);
      if (r.invitation) {
        startVisit(w, c.id, r.invitation);
        delete r.invitation;
      } else if (h.posts[c.id].active?.action === 'call' && a !== 'call') {
        resolveVisit(w, c.id);
      }
      if (r.collected && !h.posts[c.id].collected) {
        const [, need] = roster[c.id];
        noteMarket(w, r.pickup, need, -1, 'gift');
      }
      if (h.posts[c.id].cargo && !r.cargo && h.posts[c.id].trip.site) {
        noteMarket(w, c.site, h.posts[c.id].cargo.key, 1, 'aid');
      }
      w.residents[c.id].pickup = a === 'seek' ? r.pickup : null;
      w.residents[c.id].task = a === 'glean' ? 'seek' : jobs.includes(a) || a === 'seek' ? a : 'rest';
      w.residents[c.id].contribution = r.made;
    }
    Object.assign(w.regrow, next.regrow);
    Object.assign(h, draft);
  }
  return { h: draft, w: next, commit };
}

export function resolve(w, h, request) {
  const { id: requestId, requestHash, activityId, person, stage, boundaryAt: at } = request;
  const base = { requestId, requestHash, worldRevision: h.revision };
  if (request.kind === 'communication') {
    return { ...base, speaker: request.speaker, emittedItemIds: [], received: [] };
  }
  const c = CAST.find(p => p.id === person), r = h.posts[person];
  const p = { ...base, activityId, person, stage, observations: [] };
  if (stage === 'start') {
    if (r.deceased) return { ...p, disposition: 'rejected' };
    if (r.active) throw Error('Seat already busy');
    const a = request.offerRevision === r.version && r.recipes.find(e => e.id === request.offerId);
    if (!a || !(a.action === 'mend' ? a.id === 'mend-' + w.day && canMend(w,h,person,at) :
        c ? eligible(w, h, c, a, stage, at) : roadEligible(w, h, person, a, at))) {
      return { ...p, disposition: 'rejected' };
    }
    r.active = { ...a, activityId, start: at };
    if (a.action === 'mend') stateChanged(w);
    if (a.action === 'seek' || a.action === 'glean') r.trip = depart(w, c, a, r.field?.turn);
    p.disposition = 'accepted';
  } else {
    const a = r.active ?? r.unfinished;
    if (a?.activityId !== activityId) throw Error('No matching activity');
    const actual = { exposures: [], observedProgress: [] };
    if (a.action === 'mend') stateChanged(w);
    if (stage === 'interrupt') p.disposition = 'interrupted';
    else if (r.deceased) p.disposition = 'failed';
    else if (a.action === 'mend') p.disposition = mend(w,h,person,a,at,actual) ? 'completed' : 'failed';
    else if (!c) p.disposition = applyRoad(w, h, person, a, actual) ? 'completed' : 'failed';
    else {
      p.disposition = eligible(w, h, c, a, stage, at) ? 'completed' : 'failed';
      if (p.disposition === 'completed') apply(w, h, c, a, actual);
    }
    if (r.deceased) delete r.unfinished;
    else if (a.action === 'seek' || a.action === 'glean' || (a.action === 'bring' && p.disposition !== 'completed')) {
      turn(r, at - a.start);
    }
    if (p.disposition === 'failed' && a.action === 'seek') r.emptyTrip = true;
    if (p.disposition !== 'interrupted' && a.action === 'glean') r.tried = true;
    if (!r.deceased && p.disposition === 'interrupted' && jobs.includes(a.action)) {
      // Retain time already worked in this shift. Never pay out partial units.
      r.worked += at - a.start;
      if (r.worked >= 3 * HOUR) throw Error('Interrupted past the work deadline');
    }
    p.outcome = {
      activityId, actionId: a.action, offerId: a.id, start: a.start, end: at,
      status: p.disposition, evidenceId: 'end:' + requestId, actual, fulfills: [], advances: [],
    };
    r.active = null;
  }
  p.worldChange = {
    expectedRevision: h.revision, revision: ++h.revision, put: [], remove: [],
    hostState: { tick: w.tick, requestId },
  };
  return p;
}
