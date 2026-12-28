// Synthetic frame and Worker timings. Replay each admitted path through
// the actual household client, then compare two views of that same walk.
// Excludes rendering, HF and worker scheduling. No hardware claims.
import assert from 'node:assert/strict';
import { Household } from '../experiments/exile/frontier/household-client.js';
import { createWorld, addPlayer } from '../experiments/exile/frontier/simulation.js';
import { moveHero, intent, HZ } from '../experiments/exile/frontier/mechanics.js';
import { distance } from '../experiments/exile/frontier/valley.js';

const turns = [[1, 0], [0, 1], [-1, 0], [0, 0], [1, 0], [-1, 0], [0, -1], [0, 1]];
const slower = new Map([[19, .111], [41, .18], [60, .111], [82, .111], [97, .26], [114, .111]]);
function input(route, at) {
  const [x, z] = route === 'turns' ? turns[Math.floor(at * 3) % turns.length] :
    route === 'slalom' ? [Math.cos(at * 2.7), Math.sin(at * 2.7)] :
      at < 2 ? [1, 0] : at < 2.5 ? [0, 0] : at < 5 ? [-1, 0] : [0, 0];
  return { x, z, sprint: route !== 'walk' };
}
const round = n => Math.round(n * 1000) / 1000;
const mean = xs => round(xs.reduce((sum, value) => sum + value, 0) / xs.length);
const mix = (a, b, f) => ({ x: a.x + f * (b.x - a.x), z: a.z + f * (b.z - a.z) });

async function run(hz, late, route) {
  const w = createWorld({ seed: 11, difficulty: 'hearth' });
  let p = addPlayer(w, 'p1'), pending, now, cost = 0;
  p.mounted = route === 'horse';
  const frames = [], history = [{ x: p.x, z: p.z }];
  // Replace the transport only. The real client decides what to send,
  // what to preview, and how far to advance while awaiting a reply.
  const client = Object.assign(Object.create(Household.prototype), {
    live: true, elapsed: 0,
    ask(type, { n, controls }) {
      assert.equal(type, 'advance');
      assert(!pending);
      const reply = { ...p, horse: { ...p.horse } }, move = intent(controls);
      for (let i = 0; i < n; i++) {
        moveHero(w, reply, move);
        history.push({ x: reply.x, z: reply.z });
      }
      const tick = history.length - 1;
      const due = now + ((late && slower.get(tick)) || .0025);
      return new Promise(resolve => { pending = { reply, tick, due, resolve }; });
    },
  });
  for (let frame = 1; frame <= hz * 7; frame++) {
    now = frame / hz;
    if (pending && pending.due <= now) {
      p = pending.reply;
      w.tick = pending.tick;
      pending.resolve();
      pending = null;
      await new Promise(resolve => setImmediate(resolve));
    }
    client.step(input(route, now), 1 / hz);
    const begin = performance.now();
    const preview = client.local(w, p);
    cost += performance.now() - begin;
    assert.equal(preview.stamina, p.stamina);
    assert.equal(preview.bag, p.bag);
    frames.push({ accepted: p, preview, at: history.length - 1 + client.elapsed * HZ });
  }

  function compare(key) {
    let smooth = history[0], prior = smooth;
    const errors = [], speeds = [];
    for (const frame of frames) {
      if (frame.at > history.length - 1) break;
      const i = Math.floor(frame.at);
      const ideal = mix(history[i], history[Math.ceil(frame.at)], frame.at - i);
      const target = frame[key];
      const shown = mix(smooth, target, distance(smooth, target) > 4 ? 1 : 1 - Math.exp(-21 / hz));
      errors.push(distance(shown, ideal));
      speeds.push(hz * Math.abs(distance(shown, smooth) - distance(ideal, prior)));
      smooth = shown;
      prior = ideal;
    }
    return { meters: mean(errors), metersPerSecond: mean(speeds), peakMeters: round(Math.max(...errors)) };
  }
  return { hz, late, route, accepted: compare('accepted'), preview: compare('preview'),
    previewUs: round(1000 * cost / frames.length) };
}
for (const hz of [60, 30]) for (const late of [false, true]) {
  for (const route of ['walk', 'horse', 'turns', 'slalom']) console.log(JSON.stringify(await run(hz, late, route)));
}
