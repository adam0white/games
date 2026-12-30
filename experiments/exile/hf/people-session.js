// Private HF actor clock. The host invokes before/after around every
// Exile tick, including overnight work and the final tick at dawn.
import { createRun, createPerson, step, inspect, restoreRunCopy } from './runtime.js';
import { currentRules, learningRules } from '../frontier/rules.js';
import { roster, climate } from '../frontier/economy.js';
import { CAST } from '../frontier/story/people.js';
import { crew, refreshRoad, roadBoundary, saleReceipt } from './people-roads.js';
import { GUILDS } from '../frontier/guilds.js';
import { locate } from './people-posts.js';
import { observeNeeds, endings, closeDue } from './people-care.js';
import { source, specification, author, HOUR, DAY, START, time } from './people-cast.js';
import { morning, candidate, resolve, refresh } from './people-world.js';

const must = result => {
  if (!result.ok) throw Error(JSON.stringify(result.error));
  return result.value;
};
const order = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
const people = CAST.map(p => p.id);
const slot = HOUR / 2;

export function begin(w, options = {}) {
  const { seed } = w;
  const workshops = options.workshops ? crew(w) : [];
  const actors = [...CAST, ...workshops];
  const run = must(createRun(w, specification(seed, workshops, options.live, currentRules(w))));
  for (const c of actors) must(createPerson(run, author(seed, c, options.tired, options.live)));
  const h = {
    ...(options.live ? { live: true } : {}),
    revision: 0, at: START, until: START, requests: [],
    ...(workshops.length ? { crew: workshops.map(c => c.id) } : {}),
    posts: Object.fromEntries(actors.map(({ id }) => [id, { version: 0, active: null }])),
  };
  morning(w, h);
  const session = { run, w, h };
  locate(session);
  return session;
}

function books(w, h, at) {
  const batch = [];
  for (const c of CAST) {
    const person = c.id;
    const post = h.posts[person];
    if (post.deceased || h.endings?.[person] !== undefined) continue;
    if (post.knock) {
      // The old sleep may have ended while the private clock awaited a
      // receipt. Never interrupt the next activity or settle a wake twice.
      const activityId = post.knock, a = post.active;
      delete post.knock;
      if (a?.activityId === activityId && a.action === 'sleep' && at < a.start + a.duration) batch.push({
        id: 'wake:' + activityId, source, at, kind: 'activity.interrupted',
        payload: { person, activityId, reason: 'urgent-visit' },
      });
    }
    function send(experience) {
      const evidenceId = [experience.kind, w.day, person].join('-');
      batch.push({
        id: evidenceId, source, at, kind: 'experience.received', payload: { person, evidenceId, experience },
      });
    }
    if (!h.heard) send({
      kind: 'purpose', purpose: c.role, actions: [roster[person][2], 'seek', 'bring', ...(h.live ? ['call'] : [])], conflicts: [], importance: .48,
    });
    if (h.heard !== w.day) send({ kind: 'conditions', conditions: climate(w, c.site) });
    const payload = refresh(w, h, c, at);
    if (payload) batch.push({
      id: 'offer:' + payload.revision + ':' + person, source, at, kind: 'offers.received', payload,
    });
  }
  if (h.crew) for (const [i, person] of h.crew.entries()) {
    if (h.posts[person].deceased || h.endings?.[person] !== undefined) continue;
    const c = w.carriers[i];
    function send(experience) {
      const evidenceId = [experience.kind, w.day, person].join('-');
      batch.push({
        id: evidenceId, source, at, kind: 'experience.received', payload: { person, evidenceId, experience },
      });
    }
    if (!h.heard) send({
      kind: 'purpose', purpose: GUILDS[c.trade].role,
      actions: ['lot', 'patch', 'provision', 'road', 'basket'], conflicts: [], importance: .44,
    });
    if (h.heard !== w.day) send({ kind: 'conditions', conditions: climate(w, c.site) });
    const row = h.posts[person];
    if (row.sale) batch.push(saleReceipt(row, person, at));
    const payload = refreshRoad(w, h, person, at);
    if (payload) batch.push({
      id: 'offer:' + payload.revision + ':' + person, source, at, kind: 'offers.received', payload,
    });
  }
  if (h.inbox) {
    for (const payload of Object.values(h.inbox)) if (!h.posts[payload.person]?.deceased) batch.push({
      id: 'heard-' + payload.evidenceId, at, source, kind: 'experience.received', payload,
    });
    h.inbox = {};
  }
  for (const aid of h.aid ?? []) {
    const { person, evidenceId, other } = aid;
    if (h.posts[person]?.deceased) continue;
    batch.push({
      id: evidenceId, at, source, kind: 'experience.received',
      payload: { person, evidenceId, experience: { kind: 'encounter', other, help: 1, control: 0, repaired: .78 } },
    });
  }
  if (h.aid) h.aid = [];
  h.heard = w.day;
  return batch;
}

// HF may deliberate privately up to its next host request or the next
// half-hourly look at the stall. Never authorize an action, publish an
// intention or move stock before its own timestamp. The private cursor and
// outstanding requests stay with the trusted checkpoint across a restart.
function serve(session, through, metrics, opening = false) {
  const { run, w, h } = session;
  for (let count = 0; count < 512; count++) {
    if (h.at > through || (h.at === through && !h.requests.length && !opening)) return;
    closeDue(w, h, h.at);
    const pending = candidate(w, h);
    const draft = pending.h;
    const batch = h.requests.map(request => ({
      source, at: h.at, id: 'receipt:' + request.id, kind: request.kind + '.resolved',
      payload: resolve(pending.w, draft, request),
    }));
    // Capture the skill at the approved start, before HF can plan ahead.
    const forge = draft.posts.tam.active;
    if (learningRules(w) && forge?.action === 'smelt' && !h.posts.tam.active) {
      const actor = must(inspect(run, { perspective: { kind: 'host' }, people: ['tam'], select: ['skills'] }));
      forge.teacherLevel = actor.people[0].parts[0].value.find(q => q.id === 'smelt')?.competence ?? 0;
    }
    if (!batch.length) {
      // Each person notices their own urge. A visit on an empty bladder
      // otherwise becomes an easy habit while waiting for the next shift.
      const bodies = must(inspect(run, { perspective: { kind: 'host' }, people: Object.keys(h.posts), select: ['body', 'condition'] }));
      for (const { id, parts } of bodies.people) {
        const row = draft.posts[id];
        const body = parts.find(q => q.select === 'body').value.state;
        if (draft.live) observeNeeds(pending.w, draft, id, body, draft.heard ? draft.at + 1 : draft.at, batch);
        row.urge = body.bladder.fill >= .35;
        if (draft.live && draft.crew?.includes(id)) row.thirsty = body.hydration < .55;
        const { fatigue, pain } = parts.find(q => q.select === 'condition').value.outwardSigns;
        row.sign = pain >= .25 ? 'Wincing' : fatigue >= .62 ? 'Spent' : fatigue >= .38 ? 'Tired' : '';
      }
      const next = START + (Math.floor((draft.at - START) / slot) + 1) * slot;
      draft.until = h.crew ? roadBoundary(w, draft.at, next) : next;
    }
    if (h.at < draft.until) {
      const next = h.heard ? h.at + 1 : h.at;
      batch.push(...books(pending.w, draft, next));
    }
    const start = metrics && performance.now();
    session.generation = (session.generation ?? 0) + 1;
    const result = must(step(run, { until: draft.until, inputs: batch }));
    if (metrics) {
      metrics.step(performance.now() - start, result);
      metrics.batch(batch.filter(row => row.kind === 'action.resolved'), h, draft);
    }
    if (draft.live) endings(draft, result.events);
    draft.at = result.at;
    draft.requests = result.boundary.type === 'until' ? [] : [...result.boundary.requests].sort(order);
    if (!draft.requests.length && result.at !== draft.until) throw Error('Incomplete time step');
    if (opening) {
      // The first batch contains observations only. Leave every request
      // pending for the normal tick, including those due immediately.
      if (pending.w.kitchens) w.kitchens = pending.w.kitchens;
      Object.assign(h, draft);
      return;
    }
    pending.commit();
  }
  throw Error('Excessive requests on one tick');
}

export function planOpening(session) {
  const { w, h } = session;
  if (w.tick !== 0 || h.heard || h.requests.length) return false;
  h.quiet = false;
  serve(session, time(w), undefined, true);
  return true;
}

export function before(session, metrics) {
  const { w, h } = session;
  const end = time(w) + DAY / w.dayLength;
  if (h.at < end) serve(session, end - 1, metrics);
  closeDue(w, h, end);
}
export function after(session, metrics) {
  const { w, h } = session;
  if (w.day !== h.day) morning(w, h);
  if (h.at === time(w) && h.requests.length) serve(session, time(w), metrics);
  closeDue(w, h, time(w));
  locate(session);
  metrics?.tick?.(session);
}
export function read(run, team = []) {
  return must(inspect(run, { perspective: { kind: 'host' }, people: [...people, ...team], select: ['body', 'summary'] }));
}

export function resume(w, copy, h) {
  if (h.day !== w.day || h.at < time(w) || h.at > h.until || h.until - time(w) > slot) throw Error('Clock mismatch');
  if (h.crew) crew(w);
  const session = { run: must(restoreRunCopy(w, copy)), h, w };
  locate(session);
  return session;
}
