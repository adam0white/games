import {through} from './harness.mjs';
// A DOM and command double. Keep the browser checks in layout.js separate.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { act, create, step, view, offline, restore } from './sim.js';
import { summary } from './take.js';
import { words as W } from './text.js';
import { roster } from './test-roster.mjs';
import { goal, ladder, returnLine, compact } from './progress.js';
import { edges, excerpt, measure } from './thread.js';
import { answerAt, copyTicks, performanceCopy } from './copy.js';
import { page, trace } from './harness.mjs';
import { handFor } from './page-bot.mjs';
const phone = [414, 725];
const sizes = [phone, [414,774], [320, 568], [390, 844], [1280, 720], [1222, 883]];
const [moon, bird, bite] = [1, 2, 3].map(n => roster.get(n));
const roundTrip = x => JSON.parse(JSON.stringify(x));
function take(job, play, inherit = {}) {
  const sim = job.create({ mode: 'take', seed: 12, inherit });
  for (let n = 0; !sim.done() && n < 18000; n++) sim.step(play(sim));
  assert.ok(sim.done());
  return sim.result().take;
}
const early = take(moon, moon.bots.retry);
const precise = take(moon, moon.bots.careful);
const late = take(moon, sim => ({ ...moon.bots.careful(sim), down: sim.view().t < 1644 }));
const flight = take(bird, bird.bots.careful, { moon: precise });
const caught = take(bite, bite.bots.careful, { moon: precise, bird: flight });
const takes = [precise, flight, caught];
assert.ok(takes.every(t => t.passed));

function company(n, first = precise) {
  const s = create(12);
  const run = { v: 1, company: s, mode: 'take', screen: 'house', job: n, shows: 0,
    unlocked: ['knock', 'copy', 'counter'], assignments: [], roles: {}, copied: [] };
  for (let i = 1; i <= n; i++) {
    if (i > 1) {
      step(s, 6000);
      assert.ok(act(s, { type: i === 2 ? 'encore' : 'tour', venue: 'loft' }));
    }
    const book = i === 1 ? run : (run.roles[i] = {});
    const tape = i === 1 ? first : takes[i - 1];
    Object.assign(book, { n: 0, best: { take: 90, trick: 0, production: 0 }, library: { 1: tape } });
    assert.ok(act(s, { job: i, taught: true, parts: Object.values(tape.parts), style: [0] }));
    run.copied.push(i);
  }
  return run;
}

const load = (run, size = phone, extra = {}) => page(...size, JSON.stringify({ run, at: Date.now(), ...extra }));
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
assert.equal(html.match(/id="goal"/g).length, 1);
assert.match(html, /id="skip" hidden/);
assert.doesNotMatch(html, /on(click|touch|pointer)\w*=/);
for (const hand of [early, late]) {
  const facts = summary(hand);
  const expected = [
    ['Your wobble stirs the bird’s breeze.', Math.min(1, hand.style.amplitude)],
    ['The bird follows the timing of your knock.', Math.min(18, facts.release)],
    ['Your release sets when the moon drops.', Math.min(24, facts.release)],
  ];
  for (let i = 0; i < expected.length; i++) {
    const [label, value] = expected[i];
    assert.equal(measure(edges(moon, hand, 1)[i]), i ? (value / 60).toFixed(3) + ' s late' : value.toFixed(2) + ' × center to edge');
    const link = edges(moon, hand, 1)[i];
    assert.equal(link.value, value);
    const clip = excerpt(moon, hand, link.from.tick);
    assert.equal(clip.length, 120);
    const sample = clip.find(x => x.tick === link.from.tick);
    assert.deepEqual(sample.pose.copy.path[link.from.tick], hand.path[link.from.tick]);
  }

}
for (const [i, job] of [moon, bird, bite].entries()) {
  const tape = takes[i], facts = summary(tape);
  assert.deepEqual(job.carried(facts), roundTrip(job.carried(roundTrip(facts))));
  for (const link of job.carried(facts)) {
    const clip = excerpt(job, tape, link.from.tick);
    assert.ok(clip.some(f => f.tick === link.from.tick));
    if (job !== moon) {
      const { pose } = clip.find(f => f.tick === link.from.tick);
      const row = tape.path[link.from.tick];
      if (job === bird) assert.equal(Math.round(pose.bird * 10000), row[3]);
      else assert.equal(Math.round(pose.head.y * 10000), row[6]);
    }
  }
  const run = company(i + 1);
  run.screen = 'replay';
  run.copied.pop();
  run.age = 0;
  run.copy = tape;
  run.change = { before: 0, after: 1, factor: 1, burst: 0, points: 0 };
  const p = await load(run);
  through(p); p.click('begin'); through(p);
  assert.ok(!p.get('payoff').hidden);
  p.click('settings');
  assert.ok(p.get('leave').hidden);
  p.click('back');
  // closeSheet sets the frame clock when Resume is pressed.
  p.frames(120);
  p.click('settings');
  const switched = p.state();
  assert.equal(switched.run.age, 120);
  assert.ok(!switched.run.copied.includes(i + 1));
  const q = await page(...phone, JSON.stringify(switched));
  through(q); q.click('begin'); through(q);
  q.event('down', 100);
  // 120 Hz presentation still runs the 60 Hz source at the same speed.
  for (let frame = 0; frame < 2 * (answerAt - 120); frame++) q.frame(0.5);
  const low = q.get('profit').textContent;
  assert.equal(q.get('payoff').dataset.answer, 'yes');
  assert.match(q.get('habit').textContent, /answer .*a second|answer .*1 every .* s/);
  for (let frame = 0; frame < 2 * (copyTicks - answerAt - 1); frame++) q.frame(0.5);
  assert.notEqual(q.get('profit').textContent, low);
  assert.ok(q.get('house').hidden);
  q.frame();
  assert.ok(!q.get('house').hidden && q.state().run.copied.includes(i + 1));
  assert.ok(copyTicks <= 480);
  run.copied.push(i + 1);
  const r = await load(run);
  through(r); r.click('begin'); through(r);
  r.frame();
  r.event('down', 100);
  r.frames(Math.ceil(copyTicks / 3));
  assert.ok(!r.get('house').hidden);
  console.log('PASS first copy, Settings guard, mid-copy reload, rising answer and speed-up', tape.job);
}
for (const bot of [moon.bots.still, moon.bots.primary, moon.bots.sloppy]) {
  const copy = performanceCopy(moon, take(moon, bot));
  const sound = new Proxy({}, { get: () => () => {} });
  for (let t = 0; t < 480 && !copy.done(); t++) copy.step(1, sound);
  assert.ok(copy.done() && copy.view().phase === 'end');
}

for (const run of [company(1), company(2), company(3)]) {
  const s = run.company;
  const target = ['encore', 'tour', 'school'][run.job - 1];
  const before = goal(view(s), run, 3);
  assert.equal(before.reset, target);
  const v = view(s);
  if (!v.forecasts[target].canReset) {
    step(s, v.forecasts[target].next.seconds);
    assert.equal(goal(view(s), run, 3).fraction, 1);
  }
  assert.equal(goal(view(s), run, 3).line, W.goalLine(W.goalReady[target]));
  for (const side of W.resetInfo[target]) assert.ok(side.split(' ').length <= 6);
  const p = await load(run, phone, { at: Date.now() - 120000 });
  const line = p.get('since').textContent;
  if(s.tours){
    const count=line.match(/[0-9,]+/)?.[0];
    assert.equal(line.split('\n')[0],W.retold(count));
    assert.match(line,/\nEarned .*Auto spent .*Net /);
  }
  else assert.equal(line,'');
  assert.ok(p.get('since').hidden && p.get('thread').hidden);
  const welcome=p.get('earlyReturn');
  if(s.tours)assert.match(welcome.textContent,/^While you were away, 2 minutes: \+[\d,]+ echoes earned$/);

  document.hidden = true;
  document.fire('visibilitychange');
  const clock=Date.now, now=clock();
  Date.now=()=>now+120000;
  document.hidden = false;
  document.fire('visibilitychange');
  Date.now=clock;
  assert.equal(p.get('earlyReturn').hidden,!s.tours);
  assert.ok(p.get('inspection').hidden && p.get('sale').hidden);
  assert.ok(ladder(view(s), run.job, 3).slice(0, run.job).every(r => r.done && r.fraction === 1));
}
{
  const run = company(1), s = run.company;
  step(s, 700);
  const before = goal(view(s), run, 3);
  act(s, { type: 'buy', item: 'wicks' });
  assert.deepEqual(goal(view(s), run, 3), before);
  const v = view(s);
  v.shop.wicks.max = 0;
  v.shop.cloth.max = 1;
  assert.match(returnLine(v, 30, 3), /Screen ready/);
}
{
  const run = company(1);
  run.company.version = '0.3.0';
  delete run.copied;
  const savedAt = 1800000000000;
  const clock = Date.now;
  try {
    // Time passes while parsing and validating the recording. The cut
    // between the return receipt and the title must be the same instant.
    let now = savedAt + 120000;
    Date.now = () => {
      const time = now;
      now = savedAt+127000;
      return time;
    };
    const p = await load(run, phone, { at: savedAt });
    assert.ok(p.get('thread').hidden && !p.get('earlyReturn').dataset.credit);
    Date.now = () => savedAt + 127000;
    through(p); p.click('begin'); through(p);
    const resumed = p.state().run;
    const expected = restore(run.company);
    offline(expected,127);
    assert.ok(Math.abs(resumed.company.lifetime - expected.lifetime) < 1e-7);
    assert.deepEqual(resumed.copied, []);
    assert.equal(resumed.company.version, '0.44.2');
  } finally {
    Date.now = clock;
  }
}
console.log('PASS single goal, gross progress, reset terms, legacy return, no double income and foreground return');

// A return includes time spent on the title. Never award a second day
// for pressing Continue. Replay Nell at her departure pace to count loops.
{
  const run=company(3);
  run.company.version='0.3.0';
  const clock=Date.now, departure=1800000000000;
  try {
    const a=restore(run.company), hand=run.library[1];
    const {perform}=await import('./take.js');
    const tape=moon.replay(hand,undefined,{motor:perform(a.jobs[0].student,hand)});
    let period=0;
    while(tape.view().phase!=='echo'){
      assert.ok(++period<10000);
      tape.step();
    }
    const awayLimit=(await import('./sim.js')).awayLimit(a);
    assert.equal(awayLimit,1800);
    offline(a,awayLimit);
    for (const [w,h] of sizes) {
      Date.now=()=>departure+8*86400000;
      const p=await load(run,[w,h],{at:departure});
      const count=Math.floor(awayLimit*60/period).toLocaleString('en');
      assert.equal(p.get('since').textContent.split('\n')[0],W.retold(count));
      Date.now=()=>departure+9*86400000;
      assert.ok(p.get('title').hidden);through(p);
      const s=p.state().run.company;
      assert.equal(s.work,a.work);
      assert.equal(s.echoes,a.echoes);
      assert.equal(s.completed,3);

      const slot=p.get('wallet').children[0];
      assert.equal(slot.children[0].textContent,number(Math.floor(a.echoes)));
      p.goPage('stage');
      for(const k of ['wicks','cloth','seats']){
        const before=p.state().run.company;
        const price=view(before).shop[k].price;
        assert.equal(+p.get(k).dataset.cost,Math.ceil(price));
        p.press(k);
        const after=p.state().run.company;
        assert.equal(before.echoes-after.echoes,price);
      }
    }
  } finally {Date.now=clock;}
  console.log('PASS one capped absence, complete Moon loops, header and Stage charges');
}
import {number} from './frame.js';
