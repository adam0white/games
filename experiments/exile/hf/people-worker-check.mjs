// Dedicated Worker for local play. One owner advances the world and HF
// together. Only a public projection and operation timings cross to the UI.
import { project } from '../frontier/protocol.js';
import { GOODS } from '../frontier/progress.js';
import { roster } from '../frontier/economy.js';
import { CAST } from '../frontier/story/people.js';
import { roadView, asleep, departure } from './people-roads.js';
import { workshop, outset } from './people-case-check.mjs';
import { wayfarer } from '../frontier/wayfarers.js';
import { start, race } from './people-events-check.mjs';
import { advance, act, trimRun } from './people-run-check.mjs';
import { checkpoint, recover } from './people-store-check.mjs';
import { prepareEarlier } from './runtime.js';

await prepareEarlier();

const now = () => performance.now();
let session, info, active = false, issued = false, failed = false;
const counts = { steps: 0, decisions: 0, steppedMs: 0, peakStepMs: 0 };
const nameOf = id => CAST.find(c => c.id === id)?.name ?? wayfarer(session.w.seed, id.slice('carrier-'.length)).name;
const item = key => GOODS[key].name.toLowerCase();

function bulletin(s, id, what) {
  const { w, h } = s;
  const recent = h.recent ??= [];
  recent.unshift({ day: w.day, dayTime: w.dayTime, id, line: nameOf(id) + ' ' + what });
  recent.length = Math.min(recent.length, 12);
}

const metrics = {
  step(ms, result) {
    counts.steps++;
    counts.steppedMs += ms;
    counts.peakStepMs = Math.max(ms, counts.peakStepMs);
    for (const e of result.events) if (e.data.kind === 'decision') counts.decisions++;
  },
  batch(batch, prior, next) {
    for (const { payload: p } of batch) {
      if (!p.outcome) continue;
      const { person: id, disposition, outcome: { actionId } } = p;
      const note = message => bulletin({ w: session.w, h: next }, id, message);
      if (!roster[id]) {
        const row = next.posts[id];
        const c = session.w.carriers.find(c => 'carrier-' + c.trade === id);
        if (!prior.posts[id].loaded && row.loaded) {
          const crop = c.trip?.forage?.key;
          note(crop ? 'will leave for ' + item(crop) + ' at ' + departure(session.w, c.trip) + '.' :
            'took a job. ' + row.report + '.');
        }
        if (!prior.posts[id].picked && row.picked) note('ate a portion at the field.');
        if (!prior.posts[id].arrival && row.arrival) {
          const { units, earned } = row.arrival;
          const goods = c.receipt?.key ? ' ' + item(c.receipt.key) : '';
          note(units ? 'delivered ' + units + goods + ' and earned ' + earned + ' crowns.' : 'made no sale.');
        }
        continue;
      }
      const [product, need, job] = roster[id];
      if (actionId === 'seek' && disposition === 'failed') note('found no spare ' + item(need) + '.');
      if (disposition !== 'completed') continue;
      if (actionId === 'seek') note('picked up one ' + item(need) + '.');
      if (actionId === 'glean') note('gleaned barley and ate a portion.');
      if (actionId === 'bring') {
        const goods = prior.posts[id].cargo;
        note(goods ? 'brought back ' + goods.count + ' ' + item(goods.key) + '.' : 'returned empty-handed.');
      }
      if (actionId === job) note('added ' + next.posts[id].made + ' ' + item(product) + ' to the stall.');
    }
  },
  tick(s) {
    if (s.w.dayTime === 0) trimRun(s.run);
    if (fast && s.w.tick % 500 === 0) postMessage({ progress: s.w.tick });
  },
};
let fast = false;

async function dispatch({ op, branch, ticks, input, action }) {
  const startMs = now();
  if (op === 'inspect') {
    const loaded = await recover();
    session = loaded?.s;
    info = loaded?.info;
    return { info };
  }
  let answer, save = false;
  const begin = session?.w.tick;
  if (op === 'new') {
    if (TRIAL_CREW) {
      if (!['rested', 'tired'].includes(branch)) throw Error('Choose the opening.');
      session = workshop(branch);
      advance(session, outset.ticks, metrics);
    } else {
      if (!['leave', 'buy'].includes(branch)) throw Error('Choose the timber sale.');
      session = start();
      advance(session, race.events[0][0] - session.w.tick, metrics);
      if (branch === 'buy') {
        answer = act(session, race.events[0][1], metrics);
        if (!answer.ok) throw Error(answer.message);
      }
    }
    session.h.branch = branch;
    active = save = true;
  } else if (op === 'resume') {
    if (!session) throw Error('No local checkpoint.');
    active = true;
  } else {
    if (!active) throw Error('Choose a household first.');
    if (op === 'tick') {
      if (!Number.isInteger(ticks) || ticks < 1 || ticks > 5) throw Error('Invalid movement step.');
      advance(session, ticks, metrics, { p1: input });
    } else if (op === 'act') {
      fast = action.kind === 'rest';
      answer = act(session, action, metrics);
      save = answer.ok && !['strike', 'roll', 'cancel'].includes(action.kind);
    } else if (op === 'wait') {
      if (!Number.isInteger(ticks) || ticks < 1 || ticks > 1600) throw Error('Invalid wait.');
      fast = true;
      advance(session, ticks, metrics);
      save = true;
    } else if (op === 'save') save = true;
    else throw Error('Unrecognised trial message.');
  }
  fast = false;
  const simulatedMs = now() - startMs;
  const { w, h } = session;
  if (save) info = await checkpoint(session);
  const world = { ...project(w, 'p1'), postTraffic: w.postTraffic };
  if (h.crew) world.sleeping = w.carriers.filter(c => asleep(h, c.trade)).map(c => c.trade);
  return { world, answer, info, counts, roads: roadView(w, h), branch: h.branch, recent: h.recent ?? [],
    cost: { simulatedMs, totalMs: now() - startMs, op, from: op === 'new' ? w.dayLength : begin, to: w.tick } };
}

onmessage = async ({ data }) => {
  if (failed) return;
  try {
    if (issued) throw Error('The previous step has not finished.');
    issued = true;
    const reply = await dispatch(data);
    postMessage(reply);
  } catch (error) {
    failed = true;
    postMessage({ error: error.message.slice(0, 240) });
  } finally {
    issued = false;
  }
};
