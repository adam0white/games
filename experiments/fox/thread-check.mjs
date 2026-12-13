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
import { firstLayout } from './layout-check.mjs';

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
function singleGoal(p) {
  assert.equal(p.get('progress').hidden, false);
  const line = p.get('goal').textContent;
  assert.equal(line.match(/Next · /g)?.length, 1, line);
  assert.doesNotMatch(line, /[\n]|undefined|NaN/);
  return line;
}
const html = readFileSync(new URL('./index.html', import.meta.url), 'utf8');
assert.equal(html.match(/id="goal"/g).length, 1);
assert.match(html, /id="skip" hidden/);
assert.doesNotMatch(html, /on(click|touch|pointer)\w*=/);
for (const size of sizes) firstLayout(...size);
{
  // Supply measured CSS boxes to the host. The DOM double has no layout.
  const p = await load(company(3), [320, 568]);
  const rail = p.get('rail'), scroll = p.get('scroll');
  Object.assign(scroll, { clientWidth: 312, scrollWidth: 664 });
  rail.offsetLeft = 134;
  for (const [i, card] of rail.children.entries())
    Object.assign(card, { offsetLeft: 44 * i, offsetWidth: 44 });
  through(p); p.click('begin'); through(p);
  window.fire('resize');
  assert.equal(scroll.scrollLeft, 88);
  p.click('mapKey');
  rail.children[2].click();
  scroll.scrollLeft = 352;
  p.click('resume');
  assert.equal(scroll.scrollLeft, 88, 'return to current stage after inspecting the last one');
  p.click('mapKey');
  rail.children[0].click();
  p.click('useJob');
  assert.equal(scroll.scrollLeft, 0);
  console.log('PASS narrow strip recentres on entry, resume and rig change');
}
{
  const p = await page(...phone);
  for(const id of ['progress','thread','threadButton']) assert.ok(p.get(id).hidden);
  through(p); p.click('begin'); through(p);
  assert.ok(p.get('thread').hidden && !p.get('rail').children.length);
  const former=company(1);
  former.unlocked.push('forecast');
  const door=await load(former);
  through(door); door.click('begin'); through(door);
  const visible=door.get('rail').children.filter(c=>c.dataset.stage);
  assert.deepEqual(visible.map(c=>c.dataset.stage),['moon','curtain']);
  assert.ok(door.get('links').hidden);
  assert.ok(door.get('thread').hidden && door.get('threadButton').hidden);
  visible[1].click();
  assert.ok(door.get('inspection').hidden,'one telling has no connection');
  const run = company(3);
  const q = await load(run);
  through(q); q.click('begin'); through(q);
  q.click('mapKey');
  q.get('rail').children[0].click();
  q.click('useJob');
  assert.equal(q.state().run.job, 1);
  assert.equal(q.get('threadButton').textContent,W.thread);
  q.click('mapKey');
  assert.match(q.get('from').textContent, /Moon telling 1/);
  q.click('resume');
}
console.log('PASS first goal and earlier stage selection from the house');

for (const hand of [early, late]) {
  const run = company(3, hand);
  run.job=1;
  const p = await load(run);
  assert.ok(p.get('thread').hidden && p.get('since').hidden && p.get('title').hidden && !p.get('house').hidden);
  assert.match(p.get('goal').textContent,/Next · /);
  through(p); p.click('begin'); through(p);
  p.frame();
  const cards = p.get('rail').children.filter(el => el.dataset.stage);
  assert.equal(cards.length, 3);
  assert.equal(cards.filter(el => el.getAttribute('aria-current') === 'step').length, 1);
  assert.equal(cards[0].dataset.done, 'yes');
  assert.match(cards[1].getAttribute('aria-label'),/Bird at the window · 12 watching/);
  assert.match(cards[2].getAttribute('aria-label'),/Bite in the hall · 60/);
  const facts = summary(hand);
  const expected = [
    ['Your wobble stirs the bird’s breeze.', Math.min(1, hand.style.amplitude)],
    ['The bird follows the timing of your knock.', Math.min(18, facts.release)],
    ['Your release sets when the moon drops.', Math.min(24, facts.release)],
  ];
  for (let i = 0; i < expected.length; i++) {
    const [label, value] = expected[i];
    if (!i) p.click('mapKey');
    const lines = p.get('map').children.filter(el => el.dataset.to);
    assert.deepEqual(lines.map(el => el.children[1].textContent), takes.flatMap((t,i)=>edges([moon,bird,bite][i],i?t:hand,1).filter(e=>e.target<=3).map(e=>e.label)));
    assert.equal(p.get('map').children.filter(el => el.dataset.job).length, 3);
    assert.ok(!p.get('another'));
    lines[i].click();
    assert.equal(lines[i].getAttribute('aria-pressed'), 'true');
    assert.equal(p.get('connection').textContent, label);
    assert.equal(measure(edges(moon, hand, 1)[i]), i ? (value / 60).toFixed(3) + ' s late' : value.toFixed(3) + ' × centre to edge');
    assert.match(p.get('from').textContent, /Moon telling 1 guides (Bird|Bite)\.$/);
    const link = edges(moon, hand, 1)[i];
    assert.equal(link.value, value);
    assert.doesNotMatch(p.get('value').textContent,/\d/);
    const clip = excerpt(moon, hand, link.from.tick);
    assert.equal(clip.length, 120);
    const sample = clip.find(x => x.tick === link.from.tick);
    assert.deepEqual(sample.pose.copy.path[link.from.tick], hand.path[link.from.tick]);
  }
  p.frame();
  p.frames(5);
  const start = p.get('source').dataset.tick;
  p.frames(60);
  assert.notEqual(p.get('source').dataset.tick, start);
  p.frames(60);
  assert.equal(p.get('source').dataset.tick, start);
  cards[2].click();
  assert.match(p.get('where').textContent,/Bite/);
  assert.ok(!p.get('useJob').hidden);
  p.click('resume');
  singleGoal(p);
  assert.ok(p.get('thread').hidden && !p.get('troupe').hidden);
  assert.equal(bird.create({ inherit: { moon: hand } }).view().f.air.offsets[3], expected[1][1]);
  assert.equal(bite.create({ inherit: { moon: hand } }).checkpoint().inherit.release, expected[2][1]);
}
console.log('PASS two Moon recordings, measured labels, clamps, precise 120-tick source loops and revealed stages');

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
  p.frame();
  for (let k = 0; k < 10; k++) {
    p.event('down', 120);
    p.event('up', 120);
    window.fire('keydown', { key: 'Enter' });
    p.frames(12);
  }
  if (i) {
    p.click('threadButton');
    assert.ok(!p.get('inspection').hidden);
  } else {
    assert.ok(p.get('threadButton').hidden);
    p.click('settings');
  }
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
  singleGoal(q);
  run.copied.push(i + 1);
  const r = await load(run);
  through(r); r.click('begin'); through(r);
  r.frame();
  r.event('down', 100);
  r.frames(Math.ceil(copyTicks / 3));
  assert.ok(!r.get('house').hidden);
  console.log('PASS first copy, tap/key/Settings guard, mid-copy reload, rising answer and speed-up', tape.job);
}
for (const bot of [moon.bots.still, moon.bots.primary, moon.bots.sloppy]) {
  const copy = performanceCopy(moon, take(moon, bot));
  const sound = new Proxy({}, { get: () => () => {} });
  for (let t = 0; t < 480 && !copy.done(); t++) copy.step(1, sound);
  assert.ok(copy.done() && copy.view().phase === 'end');
}

for (const [n, job] of [[2, bird], [3, bite]]) {
  const run = company(n - 1);
  step(run.company, 6000);
  assert.ok(act(run.company, { type: n === 2 ? 'encore' : 'tour', venue: 'square' }));
  const p = await load(run);
  through(p); p.click('begin'); through(p);
  p.click(job.meta.id); through(p);
  p.frame();
  assert.equal(p.get('inheritance').textContent, W.coach[n-1]);
  assert.equal(p.get('inheritance').hidden,true);
  assert.equal(p.get('caption').textContent,W.coach[n-1]);
  assert.ok(trace(p.frame).some(([op]) => op === 'lineTo'));
  assert.equal(p.get('stage').dataset.guide,'show');
  for(let k=0;k<=480 && p.get('stage').dataset.guide==='show';k++) p.frame();
  assert.equal(p.get('stage').dataset.guide,'together');
  p.event('down', 150);
  p.frames(10);
  p.click('threadButton');
  const before = p.state();
  assert.ok((before.scene.moves ?? before.scene.inputs).length >= 10, 'input on entry');
  const pulse = p.get('threadButton').dataset;
  assert.equal(pulse.read, n === 2 ? 'breeze' : 'swing');
  assert.equal(pulse.hot, 'yes');
  p.frames(60);
  p.click('resume');
  p.frames(190);
  assert.ok(p.get('inheritance').hidden && p.get('thread').hidden);
  singleGoal(p);
  const sim = job.create({ mode: 'take', inherit: { moon: late, bird: flight } });
  let previous = -1, signals = 0;
  for (let t = 0; t < 1700; t++) {
    sim.step(job.bots.careful(sim));
    const g = sim.view(), labels = job.reads(g);
    if (job === bird) {
      const fourth = g.i % 4 === 3 && g.t === g.f.beat;
      assert.equal(labels.includes(W.links.beat), fourth);
      if (fourth) signals++;
    } else {
      assert.equal(labels.includes(W.links.drop), g.t === g.d.release);
      if (g.t === g.d.release) signals++;
    }
    previous = g.t;
  }
  assert.ok(signals && previous >= 0);
  const mounted = await load(company(n, late));
  through(mounted); mounted.click('begin'); through(mounted);
  mounted.click('retake');
  mounted.frame();
  if(n===2)assert.equal(mounted.get('inheritance').textContent, W.sceneLink[job.meta.id]);
  else assert.ok(mounted.get('inheritance').hidden && mounted.get('caption').textContent);
  assert.ok(trace(mounted.frame).filter(([op]) => op === 'lineTo').length >= 60);
  const play = handFor(mounted.state(), ...phone, mounted.event);
  const eventName = n === 2 ? 'beat' : 'drop';
  let sawCaption = false, sawPulse = false;
  for (let t = 0; t < 1700 && !sawCaption; t++) {
    play();
    mounted.frame();
    const button = mounted.get('threadButton').dataset;
    if (button.read === eventName && button.hot === 'yes') sawPulse = true;
    const caption = mounted.get('inheritance');
    if (!caption.hidden && caption.textContent.startsWith(n === 2 ? W.peckCue : W.releaseCue)) {
      assert.doesNotMatch(caption.textContent,/\d/);
      assert.match(button.timing, n === 2 ? /0\.300 s late/ : /0\.400 s late/);
      sawCaption = true;
    }
  }
  assert.ok(sawCaption && sawPulse, 'live timing and pulse on ' + eventName);
  const first = company(n);
  first.screen = 'result';
  first.copied.pop();
  first.change = { before: 1, after: 2, factor: 2, burst: 0, points: 0 };
  const q = await load(first, phone, { result: { mode: 'take', passed: true, parts: takes[n - 1].parts, take: takes[n - 1] } });
  through(q); q.click('begin'); through(q);
  q.click('settings');
  assert.ok(q.get('leave').hidden);
  q.click('back');
  // The loader settles completed result saves at the theatre.
  assert.equal(q.state().run.screen,'house');
  q.click('retake');through(q);
  assert.ok(!q.get('exitScene').hidden);
  q.click('settings');
  assert.ok(!q.get('leave').hidden);
}
console.log('PASS both entrances accept a drag, exact beat/drop pulses, inspection and first-copy guard after Retry');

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
  if(s.tours)assert.match(welcome.textContent,/^The watchman · 2 minutes · [−+][\d,]+ echoes?$/);
  else assert.equal(welcome.textContent,'');
  through(p); p.click('begin'); through(p);
  p.frame();
  assert.ok(p.get('since').hidden);
  p.click(target); through(p);
  assert.equal(p.get('keep').textContent, W.resetInfo[target][0]);
  assert.equal(p.get('lose').textContent, W.resetInfo[target][1]);
  assert.ok(!p.get('resetInfo').hidden);
  p.click('close');
  document.hidden = true;
  document.fire('visibilitychange');
  const clock=Date.now, now=clock();
  Date.now=()=>now+120000;
  document.hidden = false;
  document.fire('visibilitychange');
  Date.now=clock;
  assert.equal(p.get('earlyReturn').hidden,!s.tours);
  assert.ok(p.get('inspection').hidden && p.get('sale').hidden);
  singleGoal(p);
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
    assert.equal(resumed.company.version, '0.25.0');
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
      assert.equal(p.get('ledger').textContent.split(' ')[0],compact(a.echoes));
      p.press('nell');
      assert.ok(!p.get('company').hidden);
      p.press('dismiss');
      for(const [k,id] of [['wicks','lightWick'],['cloth','hangCloth'],['seats','addSeats']]){
        const before=p.state().run.company;
        p.press(k);
        const price=p.get('helperGain').textContent;
        const scale=p.get('helperLabel').textContent.includes('minute')?60:1;
        assert.equal(p.state().run.company.echoes,before.echoes);
        document.fire('click');
        assert.ok(p.get('pocket').hidden);
        p.press(k);p.press(id);
        const after=p.state().run.company;
        assert.equal(before.echoes-after.echoes,view(before).shop[k].price);
        assert.equal(price,[before,after].map(s=>W.rateLabel(view(s).perSecond*scale)).join(' → '));
        assert.equal(p.get('playerLabel').textContent,W.showEstimate(W.stageNames[p.state().run.job-1]));
      }
    }
  } finally {Date.now=clock;}
  console.log('PASS one capped absence, complete Moon loops, header and visible card gains');
}

// Follow a losing Bird flight all the way through the controls. This is
// separate from the frame comparison in touch-check and the Moon receipt.
{
  const p=await load(company(2));
  through(p);p.click('begin');through(p);
  p.click('retake');through(p);p.frame();
  const fly=handFor(p.state(),...phone,p.event,bird.bots.sloppy);
  const start=p.state().run.company;
  for(let i=0;i<12000 && p.get('card').hidden;i++){
    fly();p.frame();through(p);
  }
  const failed=p.state().run;
  assert.ok(!p.get('card').hidden && !p.get('loop').hidden && !p.get('practise').hidden);
  assert.ok(!p.get('advice').hidden && p.get('advice').textContent && !p.get('kind').hidden);
  assert.equal(p.get('payout').textContent,W.paid(W.exact(failed.change.liveEchoes)));
  assert.ok(!p.get('payout').hidden && failed.change.liveEchoes>0);
  step(start,failed.company.work-start.work);
  assert.ok(failed.company.lifetime>start.lifetime);
  const receipt=p.get('payout').textContent;
  p.frames(300);
  p.click('practise');
  p.event('down',191,p.get('loop'),638);
  p.frames(180);
  p.event('move',240,p.get('loop'),638);
  p.frames(140);
  p.event('up',240,p.get('loop'),638);
  p.click('stopLoop');p.frame();
  assert.equal(p.get('payout').textContent,receipt);
  assert.equal(p.state().run.company.jobs[1].attempts,failed.company.jobs[1].attempts);
  p.click('retry');through(p);p.frame();
  assert.ok(p.get('loop').hidden && !p.get('exitScene').hidden);
  console.log('PASS failed Bird pays above waiting, explains, replays, accepts a low grip and retries');
}
