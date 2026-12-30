// Imported only by the private owner of a world. One run holds the eight
// village posts and the six workshops. Clients receive activity(), never a
// run, a request, a personal calendar or a list of options being considered.
import { exportRunCopy, trimRun } from './runtime.js';
import { bind, host, stateChanged } from './roles.js';
import { begin, resume, before, after, read, planOpening } from './people-session.js';
import { DAY } from './people-cast.js';
import { toTick } from './people-time.js';
import { crew, arriving, gathering, asleep, sold } from './people-roads.js';
import { FULL_REVISION } from '../frontier/simulation.js';
import { marker, openRoads } from '../frontier/wayfarers.js';
import { CAST } from '../frontier/story/people.js';
import { recollection } from './occasions.js';
import { visitSpot } from '../frontier/errands.js';
import { distance } from '../frontier/valley.js';
import { rememberBarley, ferryPromise, plank, sayPlank, plankRange, validPlanks } from './plank.js';
import { smith } from './forge.js';
import { nearby } from '../frontier/life.js';
import { currentRules, learningRules } from '../frontier/rules.js';

const format = 'alder-people/1';
const sessions = new WeakMap();
export const attached = w => sessions.has(w);

function continuing(w, saved) {
  if (saved?.format !== format || saved.tick !== w.tick || saved.seed !== w.seed ||
      saved.difficulty !== w.difficulty || !saved.h?.live) throw Error('Actor checkpoint does not match this valley.');
  const h = structuredClone(saved.h);
  const traders = crew(w).map(c => c.id);
  const names = [...CAST.map(c => c.id), ...traders];
  if (!Array.isArray(h.crew) || h.crew.length !== traders.length || h.crew.some((id,i) => id !== traders[i]) ||
      !h.posts || Object.keys(h.posts).length !== names.length || names.some(id => !Object.hasOwn(h.posts, id)) ||
      !Number.isSafeInteger(h.at) || !Number.isSafeInteger(h.until) || !Array.isArray(h.requests)) {
    throw Error('Missing resident or clock.');
  }
  if (w.carriers.some((c, i) => c.trip?.stoppedAt !== undefined && !!c.trip.closed === !!h.posts[traders[i]].unavailable))
    throw Error('The traveller and route records disagree.');
  for (const { story } of Object.values(w.players)) {
    // A private seat may remember a different generation, but every
    // household must agree with the same committed list of closed posts.
    if (Object.keys(story.memorial ?? {}).some(id => !h.posts[id]?.deceased) ||
        Object.entries(story.ties).some(([id, tie]) =>
          tie.state === 'widowed' ? !h.posts[id]?.deceased :
          (tie.state === 'courting' || tie.state === 'married') && h.posts[id]?.deceased))
      throw Error('The household and post records disagree.');
  }
  if (currentRules(w) && !validPlanks(w,h)) throw Error('Mismatched ferry errand.');
  const s = resume(w, saved.copy, h);
  const view = read(s.run, traders);
  if (view.at !== h.at || view.people.length !== names.length) throw Error('Actor clock mismatch.');
  return s;
}

// A personal booking cannot put someone on two roads at once. A promised
// route is already in the public timetable. Here we cover private work and
// the return from an outward trip.
function busy(w, h, id, from, until) {
  const r = h.posts[id], a = r?.active;
  if (r?.deceased) return true;
  if (!r || !a && !r.trip) return false;
  let due = a ? toTick(w, a.start + a.duration) : w.tick;
  if (r.trip && a?.action !== 'bring') due += Math.ceil(r.trip.duration / (DAY / w.dayLength));
  return from < due && until > w.tick;
}

// A trusted same-host snapshot carries all outstanding requests. Never
// restore a recent HF copy from an imported file or a guest's room message.
export function attach(w, saved, { onCommit, travellers } = {}) {
  if (w.version !== FULL_REVISION) throw Error('This valley has no full actor clock.');
  if (host(w)) throw Error('Actors are already running in this valley.');
  if (onCommit !== undefined && typeof onCommit !== 'function') throw Error('Invalid actor callback.');
  if (!saved && w.tick !== 0) throw Error('Missing actor checkpoint.');
  const s = saved ? continuing(w, saved) : begin(w, { workshops: true, live: true });
  const planks = currentRules(w);
  let range = 0;
  bind(w, {
    travellers,
    ...(planks?{
      rememberBarley:(p,a)=>rememberBarley(w,s.h,p,a),
      sayPlank:(p,a)=>sayPlank(w,s.h,p,a),
    }:{}),
    workshops: true,
    visits: true,
    before(resting) {
      s.h.quiet = resting;
      before(s);
    },
    after(resting) {
      const dawn = s.h.day !== w.day;
      const furnace = w.postTraffic.tam.action === 'smelt';
      after(s);
      if (planks && !resting && s.h.posts.mara.plank) {
        const here = plankRange(w,s.h);
        if (here !== range) stateChanged(w);
        range = here;
      }
      // Movement frames reuse the previous recipe. Refresh nearby seats
      // when the public shift changes, never on a private plan to leave.
      if (furnace !== (w.postTraffic.tam.action === 'smelt') && learningRules(w) &&
          Object.values(w.players).some(p => p.online && nearby(w, p, 'tam'))) stateChanged(w);
      s.resting = resting && !dawn;
      if (dawn) s.h.quiet = false;
      if (w.dayTime % (w.dayLength / 4) === 0) {
        s.generation = (s.generation ?? 0) + 1;
        trimRun(s.run);
      }
      onCommit?.(w, w.tick);
      travellers?.advance(resting);
    },
    deceased: id => !!s.h.posts[id]?.deceased,
    unavailable: id => !!s.h.posts[id]?.unavailable,
    sleeping: trade => asleep(s.h, trade),
    readyAt(trade) {
      // Wait out a rest or appointment already in progress at recovery.
      const a = s.h.posts[marker(trade)]?.active;
      if (a && ['rest', 'sleep', 'nap', 'drink', 'relief', 'appointment'].includes(a.action))
        return toTick(w, a.start + a.duration);
    },
    arriving: trade => arriving(w, s.h, trade),
    gathering: trade => gathering(w, s.h, trade),
    sold: (c, key, price) => sold(w, s.h, c, key, price),
    wake(id) {
      const r = s.h.posts[id];
      if (r?.active?.action === 'sleep') r.knock = r.active.activityId;
    },
    busy: (id, from, until) => busy(w, s.h, id, from, until),
    smith: (p, shift) => smith(s, p, shift),
    hear(person, evidenceId, experience) {
      // Repeated pressure from one seat in the same observation interval
      // should not create an unbounded queue. Keep help and pressure distinct.
      // A wagon may carry examples from several neighbours. Hearing a
      // second neighbour once differs from hearing the first one twice.
      const key = currentRules(w) && experience.kind === 'example'
        ? [person, 'example', experience.action, experience.model].join('/')
        : [person, experience.kind, experience.other, Math.sign(experience.help ?? 0)].join('/');
      (s.h.inbox ??= {})[key] = { person, evidenceId, experience };
    },
  });
  if (!saved) openRoads(w);
  sessions.set(w, s);
}

// Optional during first setup, after joining the starting seats and before
// handing out the first playable frame. No acceptance, payment or tick.
export function prime(w) {
  const session = sessions.get(w);
  if (!session) throw Error('No resident clock.');
  return planOpening(session);
}

const recent = run => exportRunCopy(run, { recent: true });
export function checkpoint(w, copyRun = recent) {
  const s = sessions.get(w);
  if (!s || s.resting) throw Error('No completed actor checkpoint for this tick.');
  return {
    format, seed: w.seed, difficulty: w.difficulty, tick: w.tick,
    h: JSON.parse(JSON.stringify(s.h)), copy: copyRun(s.run, s.generation ?? 0),
  };
}

export function activity(w, viewerId) {
  const s = sessions.get(w);
  if (!s) return {};
  const postTraffic = {};
  const ids = Object.keys(s.h.posts);
  const deceased = ids.filter(id => s.h.posts[id].deceased);
  const unavailable = ids.filter(id => s.h.posts[id].unavailable);
  const viewer = w.players[viewerId];
  for (const c of CAST) {
    if (s.h.posts[c.id].deceased) {
      postTraffic[c.id] = { deceased: true };
      continue;
    }
    const row = w.postTraffic[c.id], { sign, point, ...visible } = row;
    if (s.h.posts[c.id].unavailable) {
      postTraffic[c.id] = { action: 'rest', label: 'Resting', ...(point ? { point: { ...point } } : {}) };
      continue;
    }
    if (point) visible.point = { ...point };
    if (sign && viewer?.online && distance(viewer, point ?? visitSpot(w, c.id)) < 12) visible.sign = sign;
    if (!point && viewer?.online && distance(viewer, visitSpot(w, c.id)) < 12) {
      const story = recollection(w, viewer.story, c.id, s.h.posts[c.id]);
      if (story) visible.memory = story;
      const note = currentRules(w) && plank(w,s.h,viewer,c.id);
      if (note) visible.plank = note;
    }
    postTraffic[c.id] = visible;
  }
  const sleeping = w.carriers.filter(c => asleep(s.h, c.trade)).map(c => c.trade);
  // Project only the end of the accepted sleep. A trader may choose to rest again.
  const workshopWake = Object.fromEntries(sleeping.map(trade => {
    const { start, duration } = s.h.posts[marker(trade)].active;
    return [trade, Math.max(w.tick + 1, toTick(w, start + duration))];
  }));
  const hand = w.consumption.camp?.road?.shift && (postTraffic.mara.action === 'mend' ? 'mara' :
    w.carriers.find(c => s.h.posts[marker(c.trade)].active?.action === 'mend')?.trade);
  const promise = currentRules(w) && ferryPromise(w,s.h,viewer);
  return { postTraffic, sleeping, workshopWake, unavailable, ...(promise ? { ferryPromise:promise } : {}), ...(deceased.length ? { deceased } : {}),
    ...(hand ? { mending:hand } : {}) };
}
