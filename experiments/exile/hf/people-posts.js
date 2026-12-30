// Only outward activity and public stock leave the trial host. Derive
// positions from the same itinerary used by the game's wayfinding.
import { CAST } from '../frontier/story/people.js';
import { WORKERS, PLACES, geography, siteAt, distance, bearing, floorAt } from '../frontier/valley.js';
import { residentSpot } from '../frontier/economy.js';
import { visitSpot } from '../frontier/errands.js';
import { itinerary } from '../frontier/roadbook.js';
import { fieldEdge } from '../frontier/fieldwork.js';
import { fieldWords } from '../frontier/village-fields.js';
import { GOODS } from '../frontier/progress.js';
import { HZ } from '../frontier/mechanics.js';
import { toTick, reservation } from './people-time.js';
import { DAY, time } from './people-cast.js';

const round = value => Math.round(value * 1000) / 1000;
const xy = ({ x, z }) => ({ x, z });
const length = line => line.reduce((n, p, i) => i ? n + distance(line[i - 1], p) : n, 0);

export function depart(w, c, a, turn) {
  const home = WORKERS.find(p => p.id === c.id);
  const site = CAST.find(p => p.id === a.supplier)?.site;
  let line;
  if (site) {
    const road = itinerary(w, home, site);
    if (!road) throw Error('Missing itinerary');
    line = road.points.map(xy);
  } else {
    const edge = fieldEdge(turn ?? home, geography(w.seed).nodes[a.item]);
    line = turn ? [xy(home), xy(turn), edge] : [xy(home), edge];
  }
  return { line, meters: length(line), site: site ?? null, duration: a.duration, back: false };
}

function leg(trip, passed) {
  const fraction = Math.max(0, Math.min(1, passed / trip.duration));
  let meters = fraction * trip.meters;
  const { line } = trip;
  for (let j = 1; j < line.length; j++) {
    const a = line[j - 1], b = line[j], d = distance(a, b);
    if (meters <= d || j === line.length - 1) {
      const t = Math.min(1, meters / Math.max(d, 1e-8));
      return { index: j, point: { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, yaw: bearing(a, b) };
    }
    meters -= d;
  }
  throw Error('Missing road segment');
}

// A failed pickup also costs a walk home. Keep the physical position
// through interruption. A delayed return cannot credit an unvisited stall.
export function turn(r, elapsed) {
  const trip = r.trip;
  const { index, point } = leg(trip, elapsed);
  const line = [point, ...(trip.back ? trip.line.slice(index) : trip.line.slice(0, index).reverse())];
  const duration = Math.max(1, trip.back ? trip.duration - elapsed : elapsed);
  r.trip = { line, meters: length(line), duration, site: trip.site, back: true };
}

const labels = {
  haul: 'Hauling timber', fish: 'Fishing', mill: 'Grinding barley', smelt: 'Working the furnace',
  fletch: 'Binding feathers', trade: 'Receiving glass', shear: 'Shearing sheep', gather: 'Drying herbs',
  rest: 'On a break', eat: 'Eating', drink: 'Drawing water', sleep: 'Off duty', mend: 'Packing a wagon rut',
  appointment: 'Keeping an appointment', assist: 'Helping at the ferry', call: 'Calling on a neighbour',
  seek: 'Fetching supplies', glean: 'Gathering barley', bring: 'Returning',
};
function visible(w, id, r) {
  const action = ['pray-eid', 'chapel'].includes(r.active?.action) ? 'appointment' :
    Object.hasOwn(labels, r.active?.action) ? r.active.action : 'rest';
  const label = labels[action];
  if (!r.trip) {
    const report = r.harvest ? fieldWords(w, { harvest: r.harvest }) :
      r.emptyTrip ? 'The spare goods had gone by the time I got there.' : '';
    return { action, label, report, ...(r.supplied ? { supplied: r.supplied } : {}) };
  }
  const trip = r.trip;
  const walking = ['seek', 'glean', 'bring'].includes(action);
  const passed = walking ? time(w) - r.active.start : 0;
  const { point, yaw } = leg(trip, passed);
  const speed = walking ? trip.meters / trip.duration * (HZ * DAY / w.dayLength) : 0;
  const freight = r.cargo?.key;
  const item = freight && GOODS[freight].name.toLowerCase();
  const place = trip.site ? PLACES[trip.site].name : 'the field';
  const report = trip.back ? (item ? 'Taking ' + item + ' home.' : 'Walking back empty-handed.') :
    'On the way to ' + place + '.';
  return {
    action, label: walking || !r.active ? (trip.back ? (item ? 'Carrying ' + item : 'Returning empty') : 'To ' + place) : label,
    report, point: { ...point, id, site: siteAt(point), yaw, speed, freight },
  };
}

// Never persist these derived coordinates or hand credentials to a client.
export function locate({ w, h }) {
  const rows = w.postTraffic ?? {};
  if (!w.postTraffic) Object.defineProperty(w, 'postTraffic', { value: rows });
  for (const c of CAST) {
    const r = h.posts[c.id];
    const row = visible(w, c.id, r);
    if (h.live) {
      // Only a real stall withdrawal leaves a public receipt.
      if (r.drew) row.drew = r.drew;
      if (r.paid) row.paid = r.paid;
      const held = reservation(w, c.id, w.residents[c.id], time(w));
      if (held?.now) row.retryAt = toTick(w, time(w) + held.left);
      else if (r.active && ['rest','drink','relief','eat','sleep','appointment','assist','mend'].includes(row.action)) {
        row.retryAt = Math.max(w.tick + 1, toTick(w, r.active.start + r.active.duration));
      } else if (!row.point && (!r.active || row.action === 'call')) row.retryAt = 0;
    }
    if (r.sign && Object.values(w.players).some(p => distance(p, row.point ?? visitSpot(w, c.id)) < 12)) {
      row.sign = r.sign;
    }
    rows[c.id] = row;
  }
}

// Export an explicit allowlist. No player profile, biography, symptoms,
// commitments, private history, offer or action request goes in a recording.
export function frame({ w, h }) {
  const actors = CAST.map(({ id, name, site: home }) => {
    const p = residentSpot(w, id) ?? visitSpot(w, id);
    const { action } = w.postTraffic[id];
    const freight = h.posts[id].cargo;
    return { id, name, home, spot: siteAt(p), x: round(p.x), y: round(floorAt(w, p.x, p.z)), z: round(p.z),
      yaw: round(p.yaw ?? 2.5), speed: round(p.speed ?? 0), action,
      freight: freight ? [{ key: freight.key, count: freight.count }] : [] };
  });
  const { tick, day, dayTime, weather, season, flood } = w;
  return { tick, day, dayTime, weather, season, flood,
    timber: w.market.camp.wood, dock: w.market.crossing.wood, trout: w.residents.ivo.contribution, actors };
}
