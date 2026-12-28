// The actor clock can be half an hour ahead of play. Record a private
// boundary now, but close the post only once the valley reaches it.
import { stateChanged } from './roles.js';
import { holdRoad } from '../frontier/wayfarers.js';
import { toTick } from './people-time.js';
import { closePost } from '../frontier/contracts.js';
import { CAST } from '../frontier/story/people.js';
import { source } from './people-cast.js';
import { need, relief } from './relief.js';
import { applyPauses, recordPauses } from './availability.js';

const posts = new Map(CAST.map(({id, site}) => [id, site]));

export function observeNeeds(w, h, person, body, at, batch) {
  const row = h.posts[person];
  if (!body.alive) {
    // A restored private run can already have passed the event.
    if (!row.deceased) (h.endings ??= {})[person] ??= h.at;
    return;
  }
  // A person can already be down at initial admission.
  if (!!body.downed !== !!row.unavailable) stateChanged(w);
  if (body.downed) row.unavailable = true;
  else if (row.unavailable) delete row.unavailable;
  const level = need(body);
  if (!posts.has(person) && !!level !== !!row.need) row.offers = null;
  if (level) row.need = level;
  else if (row.need) delete row.need;
  if (level !== 2) return;
  const site = posts.get(person) ?? w.carriers[h.crew.indexOf(person)]?.site;
  if (!site) return;
  const received = relief(w, person, site, body, at);
  if (!received) return;
  if (received.food) {
    delete row.need;
    if (!posts.has(person)) row.offers = null;
  }
  const evidenceId = 'relief-' + person + '-' + at;
  batch.push({ id: evidenceId, source, at, kind: 'body.received', payload: {
    person, evidenceId, receipt: { type: 'consumed', actionReceipt: evidenceId, received },
  } });
}

export function endings(h, events) {
  recordPauses(h, events);
  for (const {person, at, data} of events) {
    if (data.kind === 'body-change' && data.change.kind === 'died' && !h.posts[person].deceased) {
      (h.endings ??= {})[person] = at;
    }
  }
}

function closeRoad(w, c, row) {
  delete c.holds;
  for (const p of Object.values(w.players)) if (p.trek?.trade === c.trade) p.trek = null;
  // The kitchen has paid the supplier. Return only the delivery fee,
  // which never became spendable before arrival. No sale or delivery.
  const t = c.trip;
  if (t?.hire) {
    const { fee } = t.hire;
    c.coin -= fee;
    c.earnings -= fee;
    w.market[t.to].coin += fee;
  }
  if (c.count) {
    row.lost = { key: c.key, count: c.count, ...(t?.hire ? { buyer: t.to } : {}) };
    c.count = c.cost = c.missed = 0;
    c.from = c.key = null;
    delete c.gathered;
  }
  c.trip = null;
  row.loaded = row.arrival = null;
  delete row.sale;
}

export function closeDue(w, h, through) {
  if (h.pauses) applyPauses(h, through, (id, paused, at) => {
    const r = h.posts[id];
    if (r.deceased) return;
    if (!!r.unavailable !== paused) stateChanged(w);
    const i = h.crew?.indexOf(id);
    if (i >= 0) holdRoad(w, w.carriers[i], toTick(w, at), paused);
    if (!paused) {
      delete r.unavailable;
      return;
    }
    r.unavailable = true;
  });
  if (!h.endings) return;
  for (const [id, at] of Object.entries(h.endings)) {
    if (at > through) continue;
    delete h.endings[id];
    const r = h.posts[id];
    if (r.deceased) continue;
    r.deceased = true;
    stateChanged(w);
    // HF can still ask to settle the interrupted activity. Keep only
    // the references needed for a negative receipt, never the authority.
    if (r.active) {
      const { action, activityId, start } = r.active;
      r.unfinished = { id: r.active.id, action, activityId, start };
      r.active = null;
    }
    delete r.need;
    delete r.unavailable;
    delete r.knock;
    r.recipes = [];
    r.offers = null;
    const post = w.residents[id];
    if (!post) {
      closeRoad(w, w.carriers[h.crew.indexOf(id)], r);
      continue;
    }
    delete post.holds;
    closePost(w,id);
    delete w.visits[id];
    post.task = 'rest';
    post.pickup = null;
    post.restUntil = 0;
    r.notice = false;
    if (r.cargo) r.lost = r.cargo;
    delete r.cargo;
    delete r.trip;
    delete r.invitation;
    delete r.field;
  }
  if (!Object.keys(h.endings).length) delete h.endings;
}
