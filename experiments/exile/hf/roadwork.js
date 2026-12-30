// One shift at Greywood. The announcement and accepted shift
// hold neither stone nor money. The worker has to stay until settlement.
import { currentRules } from '../frontier/rules.js';
import { DAILY_RECEIPTS, roadPay, roadShortage } from '../frontier/market-needs.js';
import { freeFor } from './people-time.js';
import { HOUR, DAY, roadwork } from './people-cast.js';

const duration = 2 * HOUR;
const room = p => (p.purse ?? 0) + roadPay <= DAILY_RECEIPTS;
const busy = h => h.crew.some(id => h.posts[id].active?.action === 'mend') || h.posts.mara.active?.action === 'mend';

export function canMend(w,h,id,at) {
  const road = w.consumption?.camp?.road;
  if (!road?.shift || road.hand || !currentRules(w) || !h.crew) return false;
  const r = h.posts[id];
  if (r.unavailable || r.deceased || roadShortage(w)) return false;
  const home = w.residents.mara;
  const carrier = id !== 'mara' && w.carriers[h.crew.indexOf(id)];
  if (id === 'mara') {
    if (!r.made || r.trip || w.visits.mara || !room(home)) return false;
  } else if (carrier?.site !== 'camp' || carrier.trip || carrier.count ||
      !Number.isSafeInteger(carrier.coin + roadPay) || !Number.isSafeInteger(carrier.earnings + roadPay)) return false;
  if (r.active?.action === 'mend') return true;
  const hour = at % DAY / HOUR;
  if (busy(h) || hour < 8 || hour > 16 || !freeFor(w,id,carrier || home,at,duration)) return false;
  // Give the carter until noon unless she has other plans or enough saved.
  const carter = h.posts.mara;
  return !carrier || hour >= 12 || carter.deceased || carter.unavailable ||
    !room(home) || !freeFor(w,'mara',home,at,duration);
}

export function offerMend(w,h,id,at,list) {
  if (!canMend(w,h,id,at)) return;
  const { id: action, ...act } = roadwork;
  const recipe = { id:'mend-' + w.day, action, duration };
  list.push({ recipe, offer:{
    id:recipe.id, actionId:action, ...act, durationMs:duration, person:id, place:'camp',
    participants:[], alongside:[], fulfills:[], advances:[], diminishes:[],
    expected:{needs:{competence:.25,meaning:.3},material:roadPay,followedBy:[],provenance:['post:camp']},
  }});
}

// The simulation stages changes to the private purse just like the
// carriers' purses. Rejected HF batches leave the whole account alone.
export function payHome(w,change) {
  const r = w.residents.mara;
  w.residents = { ...w.residents, mara:{ ...r, purse:(r.purse ?? 0) + change } };
}

export function mend(w,h,id,a,at,actual) {
  if (a.id !== 'mend-' + w.day || at !== a.start + duration || !canMend(w,h,id,at)) return false;
  const q = w.consumption.camp, m = w.market.camp;
  const c = id !== 'mara' && w.carriers[h.crew.indexOf(id)];
  if (c) {
    c.coin += roadPay;
    c.earnings += roadPay;
    h.posts[id].offers = null;
  } else payHome(w,roadPay);
  m.stone--;
  m.coin -= roadPay;
  const road = { ...q.road, used:q.road.used + 1, hand:c ? c.trade : 'mara' };
  w.consumption = { ...w.consumption, camp:{ ...q,road } };
  actual.material = roadPay;
  actual.psychological = {competence:.25,meaning:.3};
  return true;
}
