import assert from 'node:assert/strict';
import { quality, summary, validate } from '../../take.js';
import { environment, trace } from '../../harness.mjs';
import { bots, create, replay, sets, unpack } from './rules.js';
import { report, run } from './bots.mjs';
import { mount } from './view.js';
import { signal, instruction, words as W, captions } from './text.js';
import { clamp, falling } from './drops.js';

const clone = object => JSON.parse(JSON.stringify(object));
const resume = sim => {
  const checkpoint = clone(sim.checkpoint());
  return create({ ...checkpoint, checkpoint });
};
function until(sim, stop, bot = bots.careful) {
  for (let i = 0; i <= 19000; i++) {
    if (stop(sim.view())) return;
    if (sim.done()) break;
    sim.step(bot(sim));
  }
  assert.fail('Cue not reached');
}
const complete = (sim, bot) => until(sim, () => sim.done(), bot);
const wait = (s, input, n = 600) => {
  const { t, index } = s.view();
  for (let i = 0; i < n; i++) s.step(input);
  assert.equal(s.view().t, t);
  assert.equal(s.view().index, index);
};
assert.ok(report());

{
  const s = create({ mode: 'learn' });
  wait(s, {});
  const { d } = s.view();
  const grip = { x: d.x, y: d.y + 0.01, down: true };
  until(s, g => g.wait, () => ({ x: 0.8, y: 0.5, down: true }));
  assert.equal(s.view().t, d.release - 1);
  wait(s, { x: 0.8, y: 0.5, down: true });
  // This was inside the painted ring and outside the actual start gate.
  wait(s, { x: d.x + .075, y: d.y, down: true }, 411);
  assert.equal(signal(s.view()), 'aim');
  assert.equal(captions(s.view()).line, W.teach.left);
  s.step(grip);
  until(s, g => g.wait, () => grip);
  assert.equal(signal(s.view()), 'down');
  wait(s, grip);
  const held = g => ({ ...bots.careful(g), down: true });
  until(s, g => g.wait && g.t === d.close, held);
  assert.equal(signal(s.view()), 'lift');
  wait(s, grip);
  s.step({ down: false });
  until(s, g => g.index === 1);
  assert.equal(s.view().last.dt, 0);
  assert.deepEqual(resume(s).view().last, s.view().last);
}
for (let seed = 0; seed < 100; seed++) {
  const opts = { seed };
  assert.ok(run(bots.slow600, 'learn', opts).passed, 'learn ' + seed);
  const slow = run(bots.slow600, 'take', opts);
  assert.ok(slow.score >= 35 && run(bots.tipped, 'take', opts).score > slow.score, 'slow ' + seed);
  const human = run(bots.human250, 'take', opts);
  assert.ok(human.score >= 65 && human.score <= 80, 'human ' + seed);
}
console.log('PASS three held lesson cues and 100 seeds with delayed hands');

{
  const e = create({ inherit: { moon: { release: -15 }, bird: { width: 0.1 } } }).view().d;
  const l = create({ inherit: { moon: { release: 15 }, bird: { width: 0.9 } } }).view().d;
  assert.equal(l.release - e.release, 30);
  assert.equal(l.hit - e.hit, 30);
  assert.ok(Math.abs(l.from - l.x) > Math.abs(e.from - e.x));
  assert.notEqual(e.x, l.x);
  // A numerical derivative of the displayed flight independently checks
  // the vertical speed and direction used at the instant of contact.
  for (const d of [e, l, create({ mode: 'production', set: sets(12, 40) }).view().d]) {
    const a = falling(d, d.hit - 0.001), b = falling(d, d.hit);
    assert.ok(Math.abs((b.y - a.y) * 1000 - d.speed) < 0.000001);
    assert.ok(Math.abs((b.x - a.x) * 1000) < 0.000001);
  }
  const t = create({ mode: 'trick' }), weights = [];
  until(t, () => t.done(), sim => {
    if (!sim.view().t) weights.push(sim.view().d.weight);
    return bots.careful(sim);
  });
  assert.deepEqual(weights, [1, 2, 3]);
  assert.equal(t.result().band, 3);
}
{
  // Even a perfect vertical stroke fails if the jaw sweeps sideways.
  const skid = s => {
    const { d, t } = s.view();
    const p = bots.isolate.close[1](s);
    p.x += clamp((t + 1 - d.hit) * d.span, -0.095, 0.095);
    return p;
  };
  const fail = run(skid, 'production');
  assert.equal(fail.tip, 'skid');
  assert.equal(fail.banked, 0);
  const fixed = run(s => ({ ...bots.careful(s), y: s.view().d.contactY }));
  assert.equal(fixed.score, 0);
  const noClose = run(s => ({ ...bots.careful(s), down: !s.view().requireUp }));
  assert.equal(noClose.score, 0);
  const lastMiss = run(s => s.view().d.final ? bots.still(s) : bots.careful(s));
  assert.equal(lastMiss.hits, 14);
  assert.ok(!lastMiss.passed);
  const moves = [];
  const r = run(s => {
    const input = bots.careful(s);
    moves.push(input);
    return input;
  });
  assert.ok(r.seconds >= 70 && r.seconds <= 82);
  for (const n of [10, 40]) {
    const changed = run(s => moves[s.view().tickCount % moves.length], 'take', { set: sets(12, n) });
    assert.ok(!changed.passed);
  }
}
console.log('PASS inherited release and swing, speeds, rising weights and required pictures');

{
  const s = create({ mode: 'production' });
  s.step({ key: 'bank' });
  assert.ok(!s.done());
  until(s, g => g.bank);
  const { d, pot, head, last } = s.view();
  assert.equal(pot, 2);
  assert.deepEqual(head, last.head);
  const inactive=resume(s);
  for(let i=0;i<600;i++)inactive.step({});
  assert.ok(inactive.view().index>1 && !inactive.done());
  assert.equal(s.result().banked, 0);
  const bank = resume(s);
  assert.deepEqual(bank.view().d, d);
  assert.deepEqual(bank.view().head, head);
  bank.step({ key: 'bank' });
  bank.step({ key: 'bank' });
  assert.equal(bank.result().banked, 2);
  assert.equal(bank.view().pot, 0);
  assert.deepEqual(resume(bank).result(), bank.result());
  s.step(bots.careful(s));
  assert.ok(!s.view().bank);
  s.step({ ...bots.careful(s), key: 'bank' });
  assert.ok(!s.done());
  until(s, g => g.bank);
  assert.equal(s.view().pot, 4);
  complete(s, sim => ({ ...bots.careful(sim), y: sim.view().d.contactY }));
  assert.equal(s.view().last.cause, 'still');
  assert.equal(s.result().work, 4);
  assert.equal(s.result().banked, 4);

  // The same late upward pull can recover from one depth but not another.
  for (const y of [0.66, 0.795]) {
    const a = create({ mode: 'production' });
    until(a, g => g.index === 2 || a.done(), sim => {
      const g = sim.view(), p = bots.careful(sim);
      if (g.index === 0 ? g.t > g.d.hit : g.t < 100) p.y = y;
      return p;
    });
    assert.equal(a.view().last.initial.y, y);
    assert.equal(a.view().last.ok, y === 0.66);
  }
  for (const venue of ['loft', 'square']) for (const n of [1, 10, 40]) {
    for (const release of [-24, 24]) {
      const r = run(bots.careful, 'production', {
        set: sets(12, n, venue), inherit: { moon: { release }, bird: { width: 1 } },
      });
      assert.ok(r.passed && r.seconds >= 120 && r.seconds <= 300 && r.banked === 2 ** 19);
    }
  }
}
console.log('PASS hold, bank once, double, tear, recovery from two depths, venue and inheritance extremes');

{
  for (const mode of ['learn', 'take', 'production', 'trick']) {
    const s = create({ mode });
    until(s, g => g.index === 1 && g.t === g.d.hit - 7);
    const before = s.view();
    s.pause();
    wait(s, {});
    assert.equal(s.view().phase, 'ready');
    const copy = resume(s);
    assert.deepEqual(copy.view().head, before.head);
    complete(s);
    complete(copy);
    assert.deepEqual(s.result(), copy.result());
    const bad = clone(s.checkpoint());
    bad.inputs[2][0] = 10001;
    assert.throws(() => create({ ...bad, checkpoint: bad }));
  }
  // No lift on paper one. The release between papers isn't a scored
  // sample and the next grip must still be consumed exactly once.
  const from = create();
  complete(from, s => s.view().index ? bots.careful(s) : { ...bots.careful(s), down: true });
  const t = from.result().take;
  assert.equal(from.result().hits, 14);
  assert.ok(validate(t) && unpack(clone(t)).passed);
  const helper = replay(t);
  complete(helper, () => ({}));
  assert.deepEqual(helper.result().parts, t.parts);
  assert.equal(helper.result().take, undefined);
  assert.deepEqual(resume(from).result(), from.result());
  for (const corrupt of [
    b => b.path[110][5]++, b => b.path[12][3] = 20000, b => b.events[0].dt++,
    b => b.parts.close = 1, b => b.style.side = 1, b => b.set.set.rail = 1,
  ]) {
    const bad = clone(t);
    corrupt(bad);
    assert.throws(() => replay(bad));
  }
  const pair = bots.styles.map(b => run(b).take);
  assert.equal(quality(pair[0].parts), quality(pair[1].parts));
  assert.ok(summary(pair[0]).side < 0 && summary(pair[1]).side > 0);
  const skip = replay(pair[0], sets(12, 10, 'square'));
  skip.step({ key: 'skip' });
  assert.ok(skip.view().d.final);
  complete(skip, () => ({}));
}
console.log('PASS pause, JSON reload, damaged inputs and takes, held miss, equal-score styles, skip');

{
  const canvas = environment()('stage');
  const sizes = [[320,568], [390,844], [414,725], [1222,883], [1280,720]];
  for (const look of ['a', 'b']) for (const [clientWidth, clientHeight] of sizes) {
    Object.assign(canvas, { clientWidth, clientHeight });
    const played = [];
    const sound = Object.fromEntries(['note', 'paper', 'knock', 'echo'].map(k => [k, () => played.push(k)]));
    const renderer = mount(canvas, { look, sound, motion: clientWidth < 400 ? 'reduced' : 'full' });
    for (const mode of ['learn', 'trick', 'production']) {
      const s = create({ mode, set: sets(12, mode === 'production' ? 40 : 1) });
      for (let k = 0; k < 1500 && !s.done(); k++) {
        const g = s.view();
        if (!(k % 5)) {
          assert.ok(instruction(g));
          const commands = trace(() => assert.ok(renderer.draw(g, k / 60)));
          assert.ok(commands.some(c => c[0] === 'drawImage'));
          assert.ok(commands.filter(c => c[0] === 'fillText').every(c => typeof c[1] === 'string'));
        }
        s.step(g.index === 2 && mode === 'production'
          ? { ...bots.careful(s), y: g.d.contactY } : bots.careful(s));
      }
      renderer.draw(s.view(), 25);
    }
    for (const k of ['note', 'paper', 'knock', 'echo']) assert.ok(played.includes(k));
    renderer.dispose();
  }
}
console.log('PASS both looks at five sizes with canvas and sound command spies');

await import('./demo-check.mjs');
