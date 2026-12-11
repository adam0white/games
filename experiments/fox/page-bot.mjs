// The player reads only visible controls and drawing commands. The save
// records milestones for the report, never supplies a target to the hand.
import assert from 'node:assert/strict';
import { page, trace } from './harness.mjs';
import { words as W } from './text.js';

export async function visit(w, h, verbose = false) {
  const { get, click, event, frame, state, store, key } = await page(w, h);
  const stage = get('stage'),
    seen = [],
    times = {};
  let t = 0,
    x = w / 2,
    from = x,
    to = x,
    liftAt = Infinity,
    seed = 12,
    held = false,
    lastSave,
    count = 0;
  let last = '',
    order = false,
    first = true,
    tricked = false,
    auto = false,
    toured = false,
    schooled = false,
    opened = false;
  const log = (...a) => {
    if (verbose) console.log((t / 60).toFixed(1), ...a);
  };
  const clock = () => Math.floor(t / 3600) + ':' + String(Math.floor(t / 60) % 60).padStart(2, '0');
  function observe() {
    if (lastSave === store.get(key)) return;
    lastSave = store.get(key);
    for (const id of state().run.unlocked)
      if (!times[id]) {
        times[id] = clock();
        log(id);
      }
  }
  const visible = (id) => !get(id).hidden;
  const ready = (id) => visible(id) && get(id).dataset.ready === 'yes';
  const tap = (id) => {
    log(id, get(id).textContent);
    click(id);
  };
  function manage() {
    if (!first && !tricked && visible('trick')) {
      tap('trick');
      return;
    }
    if (!auto && visible('auto')) {
      tap('auto');
      auto = true;
      return;
    }
    if (visible('ticket')) {
      if (visible('loft')) {
        tap('loft');
        toured = true;
      } else if (toured && !order && !get('next').disabled) {
        tap('next');
        order = !visible('ticket');
      } else if (!get('reset').disabled) {
        const name = get('reset').textContent;
        tap('reset');
        if (name === W.bow) first = false;
        if (name === W.teachClass) schooled = true;
        if (name === W.opening) opened = true;
      } else tap('close');
      return;
    }
    if (first && ready('encore')) {
      tap('encore');
      return;
    }
    if (auto && !toured && ready('tour')) {
      tap('tour');
      return;
    }
    if (toured && !order && get('story').textContent === W.learnOrder) {
      tap('encore');
      return;
    }
    if (order && !schooled && ready('school')) {
      tap('school');
      return;
    }
    if (schooled && visible('pupils')) {
      const child = get('pupils').children.find((el) => el.dataset.placed !== 'yes');
      if (child) {
        const u = (((Number(child.textContent) % 3) + 0.5) * w) / 3;
        event('down', w / 2, child, 0.77 * h);
        event('move', u, child, 0.44 * h);
        event('up', u, child, 0.44 * h);
        return;
      }
      if (!opened && ready('open')) {
        tap('open');
        return;
      }
    }
    for (const k of ['wicks', 'cloth', 'seats'])
      if (ready(k)) {
        tap(k);
        return;
      }
    tap('perform');
  }
  click('begin');
  frame();
  while (t < 30 * 3600) {
    const phase = stage.dataset.hold;
    if (phase !== last) {
      last = phase;
      count = 0;
    }
    if (visible('card')) {
      if (count >= 15) {
        const verdict = get('kind').textContent;
        log(verdict, get('verdict').textContent, get('factor').textContent);
        if (verdict === W.noBand) {
          tap('retry');
        } else {
          if (verdict.startsWith('Band')) tricked = true;
          tap('go');
        }
        count = 0;
      }
    } else if (visible('house')) {
      if (count >= 15) {
        manage();
        count = 0;
      }
    } else if (phase === 'ready' && !held) {
      if (count >= 15) {
        held = true;
        seen.length = 0;
        from = to = x = w / 2;
        liftAt = Infinity;
        event('down', x);
      }
    }
    if (held) {
      if (t >= liftAt) {
        event('up', x);
        held = false;
      } else {
        if (seen.length >= 5 && seen.length % 3 === 2) {
          const old = seen.at(-5);
          seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
          from = x;
          to = old.pointer - old.error + (seed >= 2 ** 31 ? 6 : -6);
        }
        const u = (((seen.length + 1) % 3) + 1) / 3;
        x = Math.round(Math.max(11, Math.min(w - 11, from + (to - from) * u * u * (3 - 2 * u))));
        event('move', x);
      }
    }
    const span = held ? 3 : Math.min(15, 30 * 3600 - t);
    const ops = held ? trace(() => frame(span)) : frame(span);
    t += span;
    count += span;
    if (held) {
      const end = ops.findLastIndex(([op]) => op === 'drawImage');
      const ring = ops.find(([op]) => op === 'arc');
      if (ring) {
        const pos = ops
          .slice(0, end)
          .filter(([op]) => op === 'translate')
          .at(-2)[1];
        seen.push({ pointer: x, error: pos - ring[1] });
      }
      if (get('line').textContent === W.count[2]) liftAt = Math.min(t + 15, liftAt);
    }
    observe();
  }
  console.log(schooled && opened ? 'PASS' : 'FAIL', w + '×' + h, times);
  assert.ok(schooled && opened, 'Expected school and opening by 30 minutes');
  const orderOf = Object.keys(times);
  const must = [
    'knock',
    'copy',
    'counter',
    'wick',
    'bought',
    'forecast',
    'encore',
    'trick',
    'stars',
    'auto',
    'tourChoice',
    'tour',
    'orders',
    'order',
    'class',
    'school',
    'lamp',
    'opening',
  ];
  assert.deepEqual(orderOf, must);
  assert.equal(state().run.assignments.filter(Boolean).length, 5);
  assert.ok(state().run.company.jobs[0].rehearsal.record > 0);
  const checkpoint = state();
  const resumed = await page(w, h, store.get(key));
  resumed.click('begin');
  assert.equal(resumed.state().run.company.apprentices, 5);
  assert.equal(
    resumed.state().run.company.jobs[0].rehearsal.record,
    checkpoint.run.company.jobs[0].rehearsal.record
  );
  assert.deepEqual(resumed.state().scene?.path, checkpoint.scene?.path);
  return { times, state: checkpoint };
}
