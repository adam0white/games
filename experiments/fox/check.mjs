import {through} from './harness.mjs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { act, create, offline, pay, restore, step, view } from './sim.js';
import { BEAT, practice, rehearsal } from './econ.js';
import { relative, run, playLengths } from './bots.mjs';

execFileSync(process.execPath, ['--experimental-vm-modules',fileURLToPath(new URL('./load-check.mjs', import.meta.url))], { stdio: 'inherit' });
execFileSync(process.execPath, ['--experimental-vm-modules',fileURLToPath(new URL('./modules-check.mjs', import.meta.url))], { stdio: 'inherit' });
execFileSync(process.execPath,[fileURLToPath(new URL('./pace.mjs',import.meta.url)),'--check'],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./performance-check.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./pace-calc.mjs',import.meta.url))],{stdio:'inherit'});
execFileSync(process.execPath,[fileURLToPath(new URL('./access-bots.mjs',import.meta.url))],{stdio:'inherit'});
await import('./owner38-check.mjs');
await import('./show-check.mjs');
await import('./layout-check.mjs');
let passed = 0;
function test(name, fn) {
  fn();
  console.log('PASS', name);
  passed++;
}
function close(actual, expected, eps = 1e-9) {
  const err = relative(actual, expected);
  assert.ok(err <= eps, 'relative error ' + err + ' > ' + eps);
}
const doIt = (s, a) => assert.equal(act(s, a), true, JSON.stringify(a));
const take = (s, job, q = 1, bias = 0) => doIt(s, { job, parts: [q, q], style: [bias, 0] });
function refuse(s, a) {
  const before = structuredClone(s);
  assert.equal(act(s, a), false);
  assert.deepEqual(s, before);
}
function moon() {
  const s = create(55);
  take(s, 1);
  return s;
}
function bird() {
  const s = moon();
  step(s, 2880);
  doIt(s, { type: 'encore' });
  take(s, 2);
  return s;
}
function school() {
  const s = bird();
  step(s, 6000);
  doIt(s, { type: 'tour' });
  take(s, 3);
  step(s, 6120);
  doIt(s, { type: 'school' });
  assert.equal(s.apprentices, 5);
  take(s, 4);
  return s;
}
const saved = (s) => JSON.parse(JSON.stringify(s));

test('Prior takes fund learners on return. Only learned quality pays while away', () => {
  const old = school();
  const s = restore({...saved(old),version:'0.6.0'});
  assert.equal(s.completed,4);
  let factor=1;
  for (const j of s.jobs.slice(0,4)) {
    const h=j.student;
    assert.ok(h.quality/h.target>.68 && h.quality/h.target<.72);
    factor *= 2 ** h.quality;
  }
  close(view(s).multipliers.takes, factor);
  const live=restore(saved(s)), away=restore(saved(s));
  for(let i=0;i<720;i++) step(live,1);
  offline(away,720);
  close(away,live,1e-6);
  assert.ok(view(away).multipliers.takes > factor);
  away.jobs[2].student.quality=2;
  assert.equal(restore(away).completed,0);
});

test('A missing picture never advances the story. Malformed actions change nothing', () => {
  const s = create();
  for (const a of [
    null,
    {},
    { job: 1, parts: [1, NaN], style: [0] },
    { job: 1, parts: [1, 1], style: [2] },
    { job: 2, parts: [1, 1], style: [0] },
    { job: 1, seconds: 1, quality: 1 },
    { type: 'open', job: 0 },
    { type: 'school' },
    { type: 'reveal', job: 1 },
    { type: 'buy', item: 'wicks', count: -1 },
  ])
    refuse(s, a);
  doIt(s, { job: 1, parts: [1, 0, 1], style: [0] });
  assert.equal(s.jobs[0].last.quality, 0);
  offline(s, 7 * 86400);
  assert.equal(s.completed, 0);
  assert.equal(s.echoes, 0);
  assert.deepEqual(s.reveals, []);
});

test('Best, selected and latest takes survive retakes. A .30 gain multiplies everything by 2^.30', () => {
  const s = create(),
    parts = [0.6, 0.6];
  doIt(s, { job: 1, parts, style: [-1] });
  parts[0] = 0;
  const before = view(s);
  take(s, 1, 0.9, 1);
  assert.equal(view(s).perSecond, before.perSecond);
  doIt(s, { type: 'assign', job: 1, id: 2 });
  close(view(s).perSecond / before.perSecond, 2 ** 0.3);
  close(view(s).jobs[0].output, 0.9 * 0.65);
  doIt(s, { job: 1, parts: [1, 0.25, 1], style: [0] });
  close(s.jobs[0].last.quality, 0.625);
  for (let i = 0; i < 19; i++) take(s, 1, 0.8);
  const j = s.jobs[0];
  assert.equal(j.takes.length, 3);
  assert.equal(j.take.id, 2);
  assert.equal(j.takes.at(-1).id,j.last.id);
  assert.equal(j.best, 0.9);
  close(j.last.quality, 0.8);
  assert.deepEqual(s.reveals, [1]);
  const v = view(s);
  v.jobs[0].take.style[0] = -1;
  assert.equal(j.take.style[0], 1);
  refuse(s, { type: 'assign', job: 1, id: 3 });
});

test('A production helps one rehearsal only. Even a perfect hand cannot skip time', () => {
  const s = school();
  step(s, 60);
  const before = structuredClone(s);
  refuse(s, { job: 1, seconds: 60, quality: 1 });
  refuse(s, { job: 1, seconds: 60, banked: -1, streak: 10 });
  refuse(s, { job: 1, seconds: 60, banked: 300, streak: Infinity });
  doIt(s, { job: 1, seconds: 135, banked: 34, streak: 10 });
  assert.equal(s.jobs[0].rehearsal.bestStreak, 10);
  assert.equal(s.jobs[0].rehearsal.points, before.jobs[0].rehearsal.points + 34);
  const rate = view(before).perSecond;
  const gain = (135 * (4.45 + (2.65 * 34) / 64 + 1 / (1 + rate)) + 48) * rate;
  close(s.echoes, before.echoes + gain);
  close(s.lifetime, before.lifetime + gain);
  for (const layer of ['encore', 'tour', 'school']) {
    close(s[layer].gross, before[layer].gross + gain);
    assert.equal(s[layer].age, before[layer].age);
  }
  assert.equal(s.pulse, before.pulse);
  assert.equal(s.work, before.work);
  assert.deepEqual(s.jobs.slice(1), before.jobs.slice(1));
  assert.equal(view(s).perSecond, view(before).perSecond);
});

test('Geometric bulk prices, unspent change and gross receipts are distinct', () => {
  const s = moon();
  step(s, 600);
  assert.equal(view(s).shop.wicks.max, 2);
  doIt(s, { type: 'buy', item: 'wicks', count: 'max' });
  close(s.echoes, 1200 - 300 * 2.5);
  close(view(s).shop.wicks.price, 300 * 1.5 ** 2);
  assert.equal(s.encore.gross, 1200);
  assert.equal(s.gear.wicks, 2);
  refuse(s, { type: 'encore' });
  step(s, (5760 - 1200) / 3.8);
  doIt(s, { type: 'encore' });
  assert.equal(s.echoes + s.gear.wicks, 0);
  assert.equal(s.applause, 1);
  close(s.tour.gross, 5760);
  assert.equal(s.job, 2);
});

test('Singles and max agree across the fourth increase and an old save resumes', () => {
  for (const [item, start, late] of [
    ['wicks', 300, 2.4],
    ['cloth', 620, 2.6],
    ['seats', 1080, 2.8],
  ]) {
    const prices = [1, 1.5, 2.25, 3.375, 5.0625, 5.0625 * late].map((k) => k * start);
    const sum = prices.reduce((a, b) => a + b);
    const s = moon();
    step(s, (sum - 1) / view(s).perSecond);
    assert.equal(view(s).shop[item].max, 5);
    step(s, 1 / view(s).perSecond);
    const bulk = restore({ ...saved(s), version: '0.2.0' });
    assert.equal(bulk.version, '0.45.0');
    assert.equal(view(bulk).shop[item].max, 6);
    doIt(bulk, { type: 'buy', item, count: 'max' });
    for (const price of prices) {
      close(view(s).shop[item].price, price);
      doIt(s, { type: 'buy', item });
    }
    close(s.echoes, 0);
    close(bulk.echoes, 0);
    const other = restore({...saved(s),version:'0.2.0'});
    close(view(other).perSecond, view(bulk).perSecond);
    close(view(bulk).shop[item].price, start * 5.0625 * late ** 2);
  }
});

test('Offers agree with signed work, failed work pays zero and the floor scales with prices', () => {
  const s = moon();
  const base = view(s).perSecond;
  const live = { job: 1, banked: 5, streak: 1, seconds: 180 };
  const start = pay(s, 'production', 180, 5);
  assert.ok(start > 2.5 * 180 * base);
  for (const creditedSeconds of [-1, NaN, Infinity, 181]) refuse(s, { ...live, creditedSeconds });
  for (const mode of ['take', 'trick']) {
    const a = { type: 'performance', job: 1, mode, seconds: 20, quality: 0.65 };
    refuse(s, { ...a, quality: 2 });
    const before = s.lifetime;
    doIt(s, { ...a, quality: 0 });
    close(s.lifetime, before);
    doIt(s, a);
    close(s.lifetime - before, pay(s, mode, 20, 0.65));
  }
  const before = s.lifetime;
  doIt(s, live);
  close(s.lifetime - before, start);
  doIt(s, { type: 'buy', item: 'wicks' });
  assert.ok(pay(s, 'production', 180, 5) / view(s).perSecond > start / base);
});

test('Tour grants 1, 3, 6, 10 bookings and clears applause. School clears lower layers only', () => {
  for (const [index, gain] of [1, 3, 6, 10].entries()) {
    const s = bird();
    step(s, (26000 * (index + 1) ** 3 - 5760) / 6);
    assert.equal(view(s).forecasts.tour.now.gain, gain);
    doIt(s, { type: 'tour' });
    assert.equal(s.bookings, gain);
    assert.equal(s.applause + s.echoes + s.tour.gross + s.encore.gross, 0);
    assert.equal(s.job, 3);
  }
  const s = school();
  assert.equal(s.bookings + s.applause + s.echoes + s.school.gross, 0);
  assert.equal(s.completed, 4);
  const f = view(s).forecasts.school;
  assert.equal(f.next.gain, 1);
  step(s, f.next.seconds);
  close(view(s).forecasts.school.next.amount, f.next.amount * 5.6);
  refuse(s, { type: 'school' }); // no booking yet
  doIt(s, { type: 'encore' });
  step(s, 16000);
  doIt(s, { type: 'tour' });
  const stages = structuredClone(s.jobs);
  doIt(s, { type: 'school' });
  assert.deepEqual(s.jobs, stages);
  assert.equal(s.apprentices, 6);
});

test('Apprentices move freely. Stars pay only the difference for a higher band. Licenses persist', () => {
  const s = school();
  doIt(s, { trick: 1, band: 1 });
  refuse(s, { trick: 1, band: 1 });
  doIt(s, { trick: 1, band: 3 });
  assert.equal(s.stars, s.completed+8);
  doIt(s, { type: 'lasting', item: 'cloth' });
  doIt(s, { type: 'license', item: 'wicks' });
  doIt(s, { type: 'buyer', item: 'wicks', enabled: false });
  const start = view(s).perSecond;
  doIt(s, { type: 'place', places: { cloth: 5 } });
  assert.ok(view(s).perSecond > start);
  refuse(s, { type: 'place', places: { seats: 3, cloth: 3 } });
  doIt(s, { type: 'place', places: { seats: 5 } });
  assert.ok(view(s).perSecond < start);
  step(s, 2000);
  assert.equal(s.gear.wicks, 0);
  doIt(s, { type: 'buyer', item: 'wicks', enabled: true });
  step(s, BEAT);
  assert.ok(s.gear.wicks > 0);
  doIt(s, { type: 'encore' });
  assert.deepEqual(
    [s.stars, s.auto.wicks, s.gear.wicks, s.lasting.cloth, s.places.seats],
    [s.completed, true, 0, 1, 5]
  );
  doIt(s, { type: 'guest', strength: 0.7 });
  close(view(s).multipliers.guest, 1.07);
});

test('Forecast amounts and per-minute maxima match independent enumeration at the displayed rate', () => {
  const s = school();
  step(s, 400000);
  doIt(s, { type: 'buy', item: 'seats', count: 'max' });
  const v = view(s),
    r = v.jobs[0].rehearsal;
  const cases = [
    [v.forecasts.encore, s.encore.age, v.perSecond, (n) => 46500 * n ** 2, (n) => n],
    [v.forecasts.tour, s.tour.age, v.perSecond, (n) => 416000 * n ** 3, (n) => (n * (n + 1)) / 2],
    [v.forecasts.school, s.school.age, v.perSecond, (n) => 126000 * 5.6 ** (n - 1), (n) => n],
    [r.forecast, r.age, r.helperRate, (n) => 6 * (2 ** n - 1), (n) => n],
  ];
  for (const [f, age, speed, price, gain] of cases) {
    const choices = Array.from({ length: 250 }, (_, i) => i + 1);
    const n = choices.filter((k) => price(k) <= f.now.amount).length;
    assert.equal(f.now.gain, gain(n));
    close(f.next.amount, price(n + 1));
    close(f.next.seconds, (price(n + 1) - f.now.amount) / speed);
    const returns = choices.map((k) => (gain(k) * 60) / (age + Math.max(0, price(k) - f.now.amount) / speed));
    close(f.peak.perMinute, Math.max(...returns));
    assert.equal(f.peak.gain, gain(1 + returns.indexOf(Math.max(...returns))));
  }
});

test('Orders can follow a gain, peak or decline. A school order cannot acknowledge a reveal', () => {
  for (const [when, value] of [
    ['gain', 1],
    ['peak', 1],
    ['fall', 0.5],
  ]) {
    const s = school();
    doIt(s, { trick: 1, band: 3 });
    doIt(s, { type: 'license', item: 'encore' });
    refuse(s, { type: 'order', target: 'reveal', when, value });
    refuse(s, { type: 'order', target: 'encore', when: 'fall', value: -1 });
    doIt(s, { type: 'order', target: 'encore', when, value });
    step(s, 3200);
    assert.equal(s.encores, when === 'fall' ? 1 : 2);
    if (when === 'fall') step(s, 3300);
    assert.equal(s.encores, 2);
    doIt(s, { type: 'order', target: 'encore', when: 'off' });
    step(s, 10000);
    assert.equal(s.encores, 2);
  }
  const s = school();
  for (const job of [1, 2]) doIt(s, { trick: job, band: 3 });
  s.stars=view(s).licenses.encore+view(s).licenses.tour;
  for (const item of ['encore', 'tour']) doIt(s, { type: 'license', item });
  for (const target of ['encore', 'tour', 'school', 'open']) {
    doIt(s, { type: 'order', target, job: 1, when: 'gain', value: 1 });
  }
  step(s, 86400 * 4);
  assert.ok(s.schools > 1 && s.jobs[0].rehearsal.openings > 0);
  assert.deepEqual(s.reveals, [1, 2, 3, 4]);
  refuse(s, { type: 'reveal', job: 2 });
  for (const job of [1, 2, 3, 4]) doIt(s, { type: 'reveal', job });
  take(s, 2, 0.9);
  assert.deepEqual(s.reveals, []);
});

test('Opening night resets just one rehearsal and feeds the main rate', () => {
  const s = school();
  step(s, BEAT * 100);
  const before = view(s);
  const f = before.jobs[0].rehearsal.forecast;
  assert.ok(f.canReset && before.jobs[0].rehearsal.level > 0);
  doIt(s, { type: 'open', job: 1 });
  assert.deepEqual(view(s).jobs.slice(1), before.jobs.slice(1));
  const r = s.jobs[0].rehearsal;
  assert.equal(r.record, f.now.gain);
  assert.equal(r.points + r.age + r.level + r.beats + r.stocks.streak, 0);
  assert.ok(before.echoes>0);
  assert.ok(s.echoes>0 && s.echoes<before.echoes);
  close(s.echoes,before.echoes*3/4);
  assert.ok(view(s).perSecond > before.perSecond);
  refuse(s, { type: 'open', job: 1 });
});

function stage(job, bias = 0) {
  const r = rehearsal(job);
  const j = { job, take: { quality: 1, style: [bias] }, rehearsal: r };
  return {
    r,
    stocks: r.stocks,
    beat(move, q = 1) {
      if (move) r.move = move;
      const before = r.points;
      practice(j, 55, BEAT, q);
      return r.points - before;
    },
  };
}

test('Streak increases, stored swing pays at a turn, and equal scores with different styles change that turn', () => {
  const moon = stage(1),
    first = moon.beat();
  assert.ok(first > 0 && moon.beat() > first && moon.stocks.streak === 2);
  const bird = stage(2),
    early = stage(2, 1);
  for (let i = 0; i < 3; i++) {
    bird.beat();
    early.beat();
  }
  assert.equal(bird.stocks.swing, 3);
  assert.equal(early.stocks.swing, 0);
  assert.ok(bird.beat() > 4);
  assert.equal(bird.stocks.swing, 0);
  bird.beat('damp');
  assert.ok(bird.stocks.swing < 1);
});

test('An unbanked catch doubles, a miss loses the pot and banking only pays once', () => {
  const bite = stage(3);
  for (let i = 0; bite.stocks.pot < 4 && i < 20; i++) {
    const pot = bite.stocks.pot;
    assert.equal(bite.beat('risk'), 0);
    assert.ok(!bite.stocks.pot || bite.stocks.pot === (pot ? pot * 2 : 1));
  }
  assert.equal(bite.stocks.pot, 4);
  assert.equal(bite.beat('bank'), 4);
  assert.equal(bite.stocks.pot, 0);
  let lost = false;
  for (let i = 0; i < 30; i++) {
    const pot = bite.stocks.pot;
    bite.beat('risk', 0.1);
    if (pot && !bite.stocks.pot) lost = true;
  }
  assert.ok(lost);
  assert.equal(bite.r.points, 4);
});

test('Lamp multiplies two stocks, call pays only the slowest crew, and street fills before paying', () => {
  const lamp = stage(4),
    crew = stage(5),
    street = stage(6);
  close(lamp.beat(), (lamp.stocks.area * lamp.stocks.sharpness) / 3);
  close(crew.beat(), Math.min(...crew.stocks.crews));
  crew.beat('margin');
  close(crew.r.points, Math.min(...crew.stocks.crews));
  for (let i = 0; i < 3; i++) assert.equal(street.beat('even'), 0);
  assert.deepEqual(street.stocks.lamps, [1, 1, 1]);
  assert.equal(street.beat('even'), 1);
});

test('Voices recruit, consecutive matches compound, and a correction realigns a drifting cohort', () => {
  const crowd = stage(7),
    cuts = stage(8),
    night = stage(9);
  crowd.beat('wave');
  assert.ok(crowd.stocks.voices > 1 && crowd.stocks.overlap > 0);
  crowd.beat('space');
  assert.ok(crowd.stocks.overlap < 0.55);
  cuts.beat('loop');
  cuts.beat('loop');
  close(cuts.stocks.chain, 1.2 ** 2);
  cuts.beat('loop');
  cuts.beat('loop');
  assert.equal(cuts.stocks.chain, 1);
  night.beat('split');
  assert.ok(night.stocks.phase.every((n) => n > 0));
  night.beat('correct');
  assert.equal(night.stocks.phase[3], 0);
});

test('Venue and specialty survive a cycle and affect the active job only', () => {
  const s = bird();
  step(s, 7200);
  refuse(s, { type: 'tour', venue: 'unknown' });
  doIt(s, { type: 'tour', venue: 'square' });
  take(s, 3);
  step(s, 8400);
  refuse(s, { type: 'school', specialty: 4 });
  doIt(s, { type: 'school', specialty: 2 });
  assert.deepEqual(s.classes, [{ job: 2, size: 5 }]);
  assert.equal(s.venue, 'square');
  for (const job of [1, 2]) doIt(s, { job, seconds: 120, banked: 100, streak: 8 });
  close(s.jobs[1].rehearsal.points / (2 * s.jobs[0].rehearsal.points), 1.1);
  assert.deepEqual(restore(saved(s)), s);
});

test('Exactly 5760 receipts unlock the same encore at 60 Hz and in one foreground interval', () => {
  const a = moon(),
    b = moon();
  step(a, 2880);
  for (let i = 0; i < 172800; i++) step(b, 1 / 60);
  close(view(a), view(b), 1e-6);
  doIt(a, { type: 'encore' });
  doIt(b, { type: 'encore' });
  close(a, b, 1e-6);
});

test('A standing order at exactly half the peak fires on the same beat across frame sizes', () => {
  const a = school();
  doIt(a, { trick: 1, band: 2 });
  doIt(a, { type: 'license', item: 'encore' });
  doIt(a, { type: 'order', target: 'encore', when: 'fall', value: 0.5 });
  const b = structuredClone(a);
  step(a, 6000);
  for (let i = 0; i < 18000; i++) step(b, 1 / 3);
  assert.equal(a.encores, 2);
  assert.equal(b.applause, 1);
  close(a, b, 1e-6);
});

test('A decoded save resumes midway through an ordered, automated game. Corrupt versions recover', () => {
  const s = run('c', 1).s;
  doIt(s, { type: 'order', target: 'open', job: 2, when: 'gain', value: 2 });
  doIt(s, { job: 1, seconds: 185, banked: 47, streak: 16 });
  step(s, 71.124);
  const t = restore(saved(s));
  assert.deepEqual(t, s);
  step(s, 20000.75);
  for (let i = 0; i < 40001; i++) step(t, i % 2 ? 0.25 : 0.75);
  close(s, t, 1e-6);
  close(view(s), view(t), 1e-6);
  for (const raw of [
    null,
    {},
    { ...s, version: 'old' },
    { ...s, jobs: [] },
    { ...s, pulse: Infinity },
    { ...s, apprentices: 1e18 },
    { ...s, reveals: [9] },
    { ...s, orders: { bad: true } },
    view(s),
  ]) {
    assert.deepEqual(restore(raw, 5), create(5));
  }
});

test('Late jobs are reachable through public actions. Familiarity slows growth and variations ease it', () => {
  const seven = run('c', 9).s,
    eight = run('c', 18).s;
  assert.equal(seven.job, 7);
  assert.ok(seven.spread > 1 && seven.familiarity === 1);
  refuse(seven, { type: 'variation' });
  assert.equal(eight.job, 8);
  assert.ok(eight.familiarity < 1);
  doIt(eight, { type: 'order', target: 'encore', when: 'off' });
  doIt(eight, { type: 'order', target: 'tour', when: 'off' });
  for (const item of ['wicks', 'cloth', 'seats']) doIt(eight, { type: 'buyer', item, enabled: false });
  step(eight, 86400);
  for(let i=0; i<6 && eight.echoes<1e6*4**eight.variations; i++)step(eight,86400);
  const before = view(eight);
  doIt(eight, { type: 'variation' });
  assert.ok(view(eight).perSecond > before.perSecond && eight.familiarity > before.familiarity);
  const late = run('c', 120).s;
  assert.equal(late.seen, 9);
  assert.ok(view(late).flags.dawn);
  assert.deepEqual(restore(saved(late)), late);
  assert.deepEqual(
    view(late).jobs.map((j) => j.efficiency),
    [0.65, 0.4, 0.3, 0.55, 0.45, 0.35, 0.25, 0.35, 0.2]
  );
});

import * as moonGame from './jobs/moon/rules.js';
import { page } from './harness.mjs';
import { quality, summary, validate, retime } from './take.js';
import { checkJob } from './contract.mjs';
function finish(sim, player = moonGame.bots.careful) {
  for (let i = 0; i < 19000 && !sim.done(); i++) sim.step(player(sim));
  assert.ok(sim.done());
  return sim.result();
}
const moonTake = finish(moonGame.create({ mode: 'take' })).take;
test('Named anchors preserve the held interval, exact knock and signed offset', () => {
  assert.equal(quality({ steady: 1, release: 0.25, quiet: 1 }), 0.625);
  const anchors = moonTake.anchors.map((p, i) => ({ ...p, tick: p.tick + i * 3 }));
  const change = retime(moonTake, anchors);
  assert.ok(validate(change));
  const summary1 = summary(change);
  assert.equal(summary1.release, 6);
  assert.deepEqual(summary1.knocks, [0, 0, 0, 32]);
  assert.equal(change.ticks, anchors.at(-1).tick + 6);
  for (const [i, a] of anchors.entries()) assert.equal(change.path[a.tick][0], i);
  for (const bad of [
    { ticks: NaN },
    { hz: 30 },
    { style: { a: 't' } },
    { events: [{ name: 'release', anchor: 'bad', dt: 0 }] },
    { anchors: anchors.reverse() },
    { path: [...moonTake.path.slice(0, -1), [0, 0, 0, 0]] },
    { set: { p: Infinity } },
    { parts: { a: 0 } },
  ])
    assert.equal(validate({ ...moonTake, ...bad }), false);
});
test('A rest banks partial work. Regripping in the middle of a hold does not create a rest', () => {
  const sim = moonGame.create({ mode: 'production' });
  for (let k = 0; k < 160; k++) sim.step(moonGame.bots.careful(sim));
  const raw = saved(sim.checkpoint());
  const back = moonGame.create({ ...raw, checkpoint: raw });
  assert.ok(!back.view().bank && !sim.view().bank);
  back.step({ key: 'bank' });
  assert.ok(!back.done());
  for (let i = 0; !back.view().bank && i < 250; i++) back.step(moonGame.bots.careful(back));
  assert.ok(back.view().rest && back.view().bank);
  back.step({ down: false });
  assert.equal(back.view().phase, 'hold');
  assert.ok(!back.done());
  const work = back.view().work;
  assert.ok(work > 0);
  back.step({ key: 'bank' });
  assert.ok(back.done() && back.result().banked === work && back.result().parts.steady > 0);
  const final = finish(sim);
  assert.ok(final.banked > work && final.streak >= 20 && validate(final.take));
  assert.ok(moonGame.replay(final.take).result().path.length > 1000);
  assert.throws(() => moonGame.create({ ...raw, checkpoint: { ...raw, phase: 'drop', t: 72 } }));
});
test('New air defeats a memorized take. The same hand changes position between venues', () => {
  const command = moonTake.path.map((p) => ({ x: p[2] / 10 + 0.5, down: true }));
  let i = 1;
  const old = finish(moonGame.create({ mode: 'take', seed: 13 }), () => command[i++] || { down: false });
  assert.equal(old.passed, false);
  const [loft, square] = ['loft', 'square'].map((venue) =>
    moonGame.create({ mode: 'production', set: moonGame.sets(12, 10, venue) })
  );
  for (let frame = 0; frame < 110; frame++)
    for (const scene of [loft, square]) scene.step({ x: 0.5, down: true });
  assert.notEqual(loft.view().path.at(-1)[3], square.view().path.at(-1)[3]);
});
test('Idle, fixed sweeps and a primary press each second fail the lesson or scored modes', () => {
  for (const mode of ['take', 'trick', 'production'])
    for (const player of ['still', 'repeat', 'primary']) {
      const sim = moonGame.create({ mode, seed: 12, set: moonGame.sets(12, 14) });
      let down = false,
        presses = 0;
      for (let tick = 0; tick < 19000 && !sim.done(); tick++) {
        const input = moonGame.bots[player](sim);
        if (input.down && !down) presses++;
        down = input.down;
        sim.step(input);
      }
      if (player === 'primary') assert.ok(presses > 100 || sim.done());
      const r = sim.result();
      assert.ok(!r.passed && !r.take?.passed && !r.band);
    }
});
test('A bad hand can still see Nell. It cannot earn a passing take or a trick band', () => {
  const bad = finish(moonGame.create({ mode: 'take' }), moonGame.bots.still);
  assert.equal(quality(bad.parts), 0);
  const copy = moonGame.replay(bad.take);
  finish(copy, () => ({}));
  assert.equal(copy.view().phase, 'end');
  const s = create(12, true);
  doIt(s, { job: 1, taught: true, parts: Object.values(bad.parts), style: [0] });
  assert.equal(s.jobs[0].take.quality, 0);
  assert.equal(view(s).perSecond, 1);
  refuse(s, { trick: 1, band: 1 });
});
const { roster, companySize } = await import('./test-roster.mjs');
for (let n = 1; n <= companySize(); n++) await checkJob(roster.get(n).meta.id);
{
  const a = await page(320, 568, null, '?look=b');
  through(a); a.click('begin'); through(a);
  assert.ok(!a.get('fallback').hidden);
  a.frame(); a.frames(102);
  assert.equal(a.get('stage').dataset.guide,'together');
  a.event('down', 140);
  a.frames(30);
  a.event('move', 180);
  a.frames(5);
  a.event('down', 0, a.get('stage'), 0, 2);
  a.event('cancel', 180);
  const before = a.state();
  assert.equal(before.scene.t, 35);
  assert.equal(before.scene.phase, 'ready');
  close(before.scene.path.at(-1)[2], 40 / (320 * 0.068), 0.001);
  const b = await page(390, 844, a.leave());
  assert.equal(b.get('stage').dataset.scene, 'play'); through(b);
  const { trace } = await import('./harness.mjs');
  assert.ok(trace(b.frame).some(([op]) => op === 'fillRect'));
  through(b); b.click('begin'); through(b);
  assert.deepEqual(before.scene.path, b.state().scene.path);
  b.frames(66);
  window.fire('keydown',{key:'p',preventDefault(){}});
  through(b); b.click('leave'); through(b); b.click('settings'); b.click('restart'); through(b); b.click('begin'); through(b);
  assert.equal(b.state().scene.t, 0);
  const corrupted = await page(
    414,
    725,
    JSON.stringify({ ...before, scene: { ...before.scene, step: 2, phase: 'drop', t: 72 } })
  );
  through(corrupted); corrupted.click('begin'); through(corrupted);
  assert.equal(corrupted.state().scene.t, 0);
  console.log('PASS pointer capture, cancellation, look fallback, restart, reload and recovery');
}
execFileSync(process.execPath,[fileURLToPath(new URL('./version-check.mjs',import.meta.url))],{stdio:'inherit'});
await (await import('./house-budget.mjs')).houseBudget(run);
await (await import('./teaching-check.mjs')).sceneTest();
await import('./skill-check.mjs');
await import('./touch-check.mjs');
execFileSync(process.execPath,[fileURLToPath(new URL('./fixes-check.mjs',import.meta.url))],{stdio:'inherit'});
await import('./owner35-check.mjs');
await import('./owner39-check.mjs');
await import('./response-check.mjs');
await import('./navigation-check.mjs');
await import('./glossary-check.mjs');
await import('./owner-check.mjs');
// Each run mutates its own browser globals, including its input clock.
for(const name of ['owner45','owner443','owner441','owner44','replay','owner43','section','owner42','owner41','owner40','pointer','sheets','legibility','opening','revision','audit','unlock','round','polish','thread']){
  execFileSync(process.execPath,[fileURLToPath(new URL('./'+name+'-check.mjs',import.meta.url))],{stdio:'inherit'});
}
await (await import('./newcomer.mjs')).tapBudget();
await import('./timing-check.mjs');
await import('./cue-check.mjs');
await import('./shop-check.mjs');
await (await import('./screenshot-loop.mjs')).screenshotLoop();
await import('./host-check.mjs');
await import('./light-check.mjs');
await import('./sound-check.mjs');
await import('./career-check.mjs');
await import('./comfort-check.mjs');
execFileSync(process.execPath, [fileURLToPath(new URL('./frame-check.mjs', import.meta.url))], { stdio: 'inherit' });
playLengths();
await (await import('./verdict-check.mjs')).verdictCheck();
const {trainingCheck}=await import('./guided-hand.mjs');
await trainingCheck();
const {disclosure}=await import('./disclosure.mjs');
await disclosure(120,true);
await disclosure();
console.log(passed + ' rule checks plus contracts, page, sound and career regressions passed');
