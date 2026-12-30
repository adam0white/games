// Opt-in diagnostic for synthetic benchmark worlds. Host clocks can look
// ahead to a pending request. Report their lead instead of presenting a
// projected body as a precise observation at the public dawn tick.
import assert from 'node:assert/strict';
import { inspect } from '../experiments/exile/hf/runtime.js';
import { snapshot } from '../experiments/exile/hf/host.js';
import { time } from '../experiments/exile/hf/people-cast.js';
import { need } from '../experiments/exile/hf/relief.js';

const rounded = n => Math.round(n * 1000) / 1000;
function summary(people, lead) {
  const alive = people.filter(p => p.alive);
  const count = fn => alive.filter(fn).length;
  return {
    total: people.length, alive: alive.length, downed: count(p => p.downed),
    hungry: count(p => p.satiety < .1), critical: count(p => need(p) === 2),
    minHealth: alive.length ? rounded(Math.min(...alive.map(p => p.health))) : null,
    maxDebtHours: alive.length ? rounded(Math.max(...alive.map(p => p.sleepDebtHours))) : null,
    leadMinutes: rounded(lead / 60_000),
  };
}

export function studyLives(w, saved) {
  const { post, extra } = saved;
  const groups = [post, extra.civilians, extra.road, extra.raid, ...Object.values(saved.travellers ?? {})].filter(Boolean);
  const travellers = [];
  const result = {};
  let i = 0;
  snapshot(w, run => {
    const { h } = groups[i++];
    const people = h.id ? [h.id] : Object.keys(h.posts ?? h.rows);
    const view = inspect(run, { perspective: { kind: 'host' }, people, select: ['body'] });
    assert(view.ok, 'Unable to inspect the synthetic cast');
    assert.equal(view.value.at, h.at);
    const lead = h.at - time(w);
    const parts = view.value.people.map(({ id, parts }) => ({ id, body: parts[0].value.state }));
    assert.equal(parts.length, people.length);
    const bodies = rows => rows.map(q => q.body);
    if (h.posts) {
      result.posts = summary(bodies(parts.filter(q => !h.crew.includes(q.id))), lead);
      result.workshops = summary(bodies(parts.filter(q => h.crew.includes(q.id))), lead);
    } else if (h.id) travellers.push({body:parts[0].body,lead});
    else result[h.key] = summary(bodies(parts), lead);
    return null;
  });
  assert.equal(i, groups.length);
  if (travellers.length) result.travellers = summary(travellers.map(t=>t.body), Math.min(...travellers.map(t=>t.lead)));
  if (w.kitchens) {
    const { stock, served, short, fromStalls, fromGranary, gifts } = w.kitchens;
    result.kitchens = { stock, served, short, fromStalls, fromGranary, gifts };
    assert.equal(stock + served, fromStalls + fromGranary + gifts);
  }
  return result;
}
