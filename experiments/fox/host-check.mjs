import {threePips} from './harness.mjs';
import {through} from './harness.mjs';
// Regression cases from the first cold play of the host. Use actual
// controls, recorded checkpoints and canvas commands, without a browser.
import assert from 'node:assert/strict';
import { page, trace, moonX } from './harness.mjs';
import { words as W } from './text.js';
import * as moon from './jobs/moon/rules.js';
import { radius } from './jobs/moon/theatre.js';
import { act, create, step, view } from './sim.js';
import { loadJobs, roster } from './test-roster.mjs';
import { compare } from './page-bot.mjs';

const desktop = [1222, 883];
const sizes = [desktop, [1280, 720], [320, 568], [390, 844], [414, 725]];
const labels = (ops) => ops.filter(([name]) => name === 'fillText').map(([, s]) => s);
const count = (ops, name) => ops.filter(([op]) => op === name).length;
const begin = async (size = desktop, save) => {
  const p = await page(...size, save && JSON.stringify(save));
  through(p); p.click('begin'); through(p);
  p.frame();
  return p;
};
// Exercise a returning v1 lesson through the original checkpoint format.
const base = (await begin()).state();
delete base.run.book;
base.run.company=create(12);base.run.mode='learn';base.run.set=null;
base.scene=moon.create({mode:'learn'}).checkpoint();
const first=await begin(desktop,base);
const takeSave = {
  ...base,
  run: { ...base.run, mode: 'take' },
  scene: moon.create({ mode: 'take' }).checkpoint(),
};
assert.equal(first.get('line').textContent, W.drift);
assert.ok(labels(trace(first.frame)).includes(W.watching));
for (const size of sizes) {
  const p = await begin(size, takeSave);
  const x = size[0] / 2;
  assert.ok(!p.get('caption').textContent.includes(W.countdown(25)));
  p.event('down', x);
  const ops = trace(p.frame);
  const words = labels(ops);
  threePips(ops);assert.ok(words.includes(W.gusts));
  p.event('move', x + 30);
  assert.ok(Math.abs(moonX(trace(p.frame)) - moonX(ops) - 30) < 0.1);
  assert.ok(!words.includes(W.countdown(25)));
  p.frames(900);
  assert.equal(p.get('caption').textContent,p.get('line').textContent);
  assert.ok(!labels(trace(p.frame)).includes(W.countdown(10)));
}
console.log('PASS drift, Nell, gust flags, three knock outlines and 1:1 steering at five sizes');
{
  const p = await begin(desktop, takeSave);
  p.event('down', 611);
  p.frames(150);
  p.event('up', 611);
  p.frame();
  assert.equal(p.get('tip').textContent, W.recover);
  assert.equal(p.state().scene.grace, 60);
  p.frames(59);
  window.fire('blur');
  p.frames(120);
  assert.equal(p.state().scene.grace, 1);
  window.fire('focus');
  p.frame();
  p.event('down', 500);
  p.frames(5);
  p.event('up', 500);
  p.frames(75);
  assert.equal(p.state().scene.path.length, 156);
  assert.equal(p.state().scene.top.set.regripped, true);
  assert.equal(p.get('kind').textContent, W.early);
  p.click('retry');
  p.event('down', 611);
  p.event('up', 611);
  p.frame();
  assert.equal(p.state().scene.grace, 60);
  assert.equal(p.state().scene.path.length, 1);
  p.frames(135);
  assert.equal(p.state().scene.top.ticks, 0);
  p.click('retry');
  p.event('down', 611);
  p.frames(150);
  p.event('up', 611);
  p.frames(136);
  assert.equal(p.get('advice').textContent, W.earlyHint);
  assert.equal(p.state().scene.top.ticks, 150);
  const timeline = labels(trace(p.frame));
  assert.ok(p.get('trace').getAttribute('aria-label').includes(W.ringTrace));
  p.click('retry');
  p.event('down', 611);
  p.frames(1608);
  p.event('up', 611);
  p.frames(75);
  assert.equal(p.get('kind').textContent, W.wide);
  assert.equal(p.get('advice').textContent, W.wideHint);
  assert.equal(!p.get('payout').dataset.equation, true, 'no rounded zero change on rejected retry');
  console.log(
    'PASS 2.5 s lift, blur, regrip, second lift, same-frame tap, timeout, timeline and wide release advice'
  );
  const brokenCard = p.state();
  brokenCard.scene.top = null;
  const recovered = await begin(desktop, brokenCard);
  assert.deepEqual(recovered.state().scene.top.path, brokenCard.scene.path);
  recovered.click('go');
  assert.equal(recovered.state().run.screen, 'replay');
  const snapshot = recovered.state().run;
  assert.deepEqual(snapshot.copy, snapshot.library[snapshot.company.jobs[0].take.id]);
  assert.equal(snapshot.copy.ticks, 155, 'A rejected 1608-tick retry cannot become the copy');
  const long = await begin(desktop, takeSave);
  long.event('down', 611);
  long.frames(1608);
  long.event('up', 611);
  long.frames(75);
  long.click('go'); through(long);
  const initial = count(trace(long.frame), 'lineTo');
  long.frames(40);
  assert.ok(count(trace(long.frame), 'lineTo') - initial > 1500);
  let matched = false,
    ghost = false,
    t = 42;
  for (; t <= 480 && long.get('house').hidden; t++) {
    through(long);
    const words = labels(trace(long.frame));
    if (long.get('stage').dataset.hold === 'copy') {
      ghost ||= words.includes(W.you) && words.includes(W.nell);
      matched ||= W.yours.some((line, i) => words.includes(line) && words.includes(W.hers[i]));
    }
  }
  through(long);
  assert.ok(matched && ghost && t <= 480 && !long.get('house').hidden);
  console.log('PASS growing raw trace, ghost and matching error in ' + (t / 60).toFixed(2) + ' s');
}
function attempt({ get, frames, event }, w, lag, noise, noiseSeed, predict = false) {
  let x = w / 2,
    from = x,
    to = x;
  event('down', x);
  const seen = [];
  let releaseAt = Infinity;
  // Respond only to displayed positions and changes of caption. On a
  // retry predict knock 3 from the observed spacing of knocks 1 and 2.
  const knocks = [];
  let rng = noiseSeed;
  for (let t = 0; t < releaseAt && t < 60 * 50; t++) {
    if (t >= lag && (t - lag) % 9 === 0) {
      const old = seen[t - lag];
      rng = (Math.imul(1664525, rng) + 1013904223) >>> 0;
      from = x;
      to = old.pointer - old.error + (rng >= 2 ** 31 ? noise : -noise);
    }
    const u = ((Math.max(0, t - lag) % 9) + 1) / 9;
    x = Math.max(11, Math.min(w - 11, Math.round(from + (to - from) * u * u * (3 - 2 * u))));
    event('move', x);
    const ops = trace(() => frames(1));
    const centre = ops.find(
      ([k, , , r]) => k === 'arc' && Math.abs(r - radius(w, get('stage').clientHeight) * 1.56) < 0.001
    )[1];
    seen.push({ pointer: x, error: moonX(ops) - centre });
    if (knocks.length < 3 && get('line').textContent === W.count[knocks.length]) {
      knocks.push(t + 1);
      if (predict && knocks.length === 2) releaseAt = Math.max(t + 1 + lag, 2 * knocks[1] - knocks[0]);
      else if (!predict && knocks.length === 3) releaseAt = t + 1 + lag;
    }
  }
  event('up', x);
  frames(75);
  return Number.parseInt(get('verdict').textContent, 10);
}
for (const size of sizes) {
  const p = await begin(size,base);
  attempt(p, size[0], 36, 10, 12);
  assert.ok(p.get('kind').textContent);
  p.click('go');
  const debut = attempt(p, size[0], 36, 10, 12);
  assert.equal(p.get('advice').textContent, W.lateHint);
  p.click('retry');
  const retry = attempt(p, size[0], 36, 10, 12, true);
  assert.ok(debut >= 35 && retry > debut);
  assert.equal(p.get('verdict').textContent,W.total(retry));
  assert.equal(p.get('high').textContent,W.bestRun(retry));
  console.log(
    'PASS ' + size.join('×') + ' · 600 ms ±10 px, predict the third knock · ' + debut + ' → ' + retry
  );
}

const score = moon.create({ mode: 'take' });
while (!score.done()) score.step(moon.bots.careful(score));
const { take } = score.result();
const company = create(12, true);
assert.ok(act(company, { job: 1, parts: Object.values(take.parts), style: [0] }));
assert.ok(act(company, { type: 'reveal', job: 1 }));
const run = {
  ...base.run,
  screen: 'house',
  mode: 'take',
  company,
  library: { 1: take },
  unlocked: ['knock', 'copy', 'counter'],
};
const save = () => ({ run, at: Date.now() });
{
  // d1.png from cold-fox-host. Keep the displayed five points and
  // three-window streak. Price a 140 s show against the same 140 s idle.
  const c = structuredClone(company),
    rate = view(c).perSecond;
  const show = { job: 1, streak: 3, banked: 5, seconds: 140 };
  step(c, 140);
  const idle = c.lifetime;
  assert.ok(act(c, show));
  const ratio = c.lifetime / idle;
  assert.ok(ratio >= 3);
  const resume = JSON.parse(JSON.stringify(c)),
    before = resume.lifetime;
  assert.ok(act(resume, show));
  assert.ok(
    Math.abs(
      resume.lifetime - before - rate * 140 * (4.45 + (2.65 * 5.75) / 35.75 + 300 / (300 + rate * 300))
    ) < 1e-6
  );
  assert.equal(resume.jobs[0].rehearsal.bestStreak, 3);
  console.log('PASS first three-window streak pays once · five points vs idle ' + ratio.toFixed(2) + '×');
}
{
  const c = structuredClone(company);
  const show = { job: 1, streak: 35, seconds: 140 };
  const income = (n) => {
    const trial = structuredClone(c);
    assert.ok(act(trial, { ...show, banked: n }));
    assert.equal(trial.work, c.work);
    assert.equal(trial.jobs[1].rehearsal.points, 0);
    return trial.lifetime - c.lifetime;
  };
  assert.ok(income(0) === 0 && income(50) > 0 && income(102) > income(50));
  for (let i = 0; i < 10; i++) {
    step(c, 140);
    assert.ok(act(c, { ...show, banked: 102 }));
    for (const item of ['wicks', 'cloth', 'seats']) act(c, { type: 'buy', item, count: 'max' });
    if (!c.encores) act(c, { type: 'encore' });
    if (!c.tours && act(c, { type: 'tour' }))
      assert.ok(act(c, { type: 'order', target: 'encore', when: 'gain', value: 1 }));
  }
  assert.ok(c.orders.encore);
  assert.ok(step(structuredClone(c), 140).encores > c.encores);
  assert.ok(compare(c) >= 3);
  console.log('PASS zero work yields zero burst, more work pays more, automatic bow during production');
}
{
  // Reproduce a 0.1.0 late miss. The same 36-tick release is now in time.
  const slow = moon.create({ mode: 'take' });
  for (let i = 0; !slow.done() && i < 1800; i++) {
    const input = moon.bots.careful(slow);
    slow.step({ ...input, down: i < 1644 });
  }
  const recorded = slow.result().take;
  assert.ok(recorded.passed && recorded.parts.release > 0);
  const old = structuredClone(save());
  const j = old.run.company.jobs[0];
  old.run.company.version = '0.1.0';
  const late = { ...recorded, passed: false, parts: { ...recorded.parts, release: 0 } };
  old.run.library[1] = late;
  for (const entry of [j.last, j.take, ...j.takes]) entry.parts = Object.values(late.parts);
  delete old.run.roles;
  delete old.run.job;
  delete old.run.shows;
  const p = await begin(desktop, old);
  const after = p.state().run;
  assert.deepEqual(after.library[1], recorded);
  assert.equal(after.company.completed, 1);
  assert.equal(after.company.version, '0.28.0');
  assert.equal(after.screen, 'house');
  console.log('PASS rebuild a missing scored recording and restore the 0.1.0 late release from raw samples');
}
{
  const p = await begin(desktop, save());
  assert.equal(p.get('wicks').dataset.goal, 'yes');
  assert.ok(!p.get('wicks').dataset.ready);
  assert.match(p.get('perform').dataset.estimate, /1 min.*\n.*echoes(?!.*waiting).*\nYour best 96$/);
  assert.equal(p.state().run.best.take,96);
  assert.match(p.get('retake').dataset.estimate, /21 s.*\n.*echoes/);
  for (const [id, expected] of [
    ['nell', W.onStage],
    ['reelLeft', W.saveMore],
    ['reelRight', W.saveMore],
    ['tape', W.saveMore],
    ['perch', W.shelfHint],
    ['jaw', W.jawHint],
  ]) {
    if (id==='nell') {
      p.click(id);
      assert.equal(p.get('story').textContent, expected);
    } else assert.ok(!p.get(id) || p.get(id).hidden, 'No future props or empty reels');
  }
  const old = structuredClone(save());
  old.run.unlocked.push('forecast');
  step(old.run.company, 800);
  const q = await begin(desktop, old);
  assert.match(q.get('meter').textContent, /^1,[0-9]{3} echoes/);
  q.click('encore'); through(q);
  assert.ok(q.get('reset').disabled && !q.get('required').hidden);
  assert.match(q.get('required').textContent, /[0-9]+ more echoes/);
  console.log('PASS dim goal, prop responses, quotes, exact count and reason for disabled bow');
}
{
  const s = moon.create({ mode: 'production' });
  for (let i = 0; i < 19000 && !s.done(); i++)
    s.step(s.view().work ? moon.bots.still(s) : moon.bots.careful(s));
  assert.ok(s.done());
  assert.equal(s.result().hits, 1);
  assert.equal(s.result().creditedSeconds, 0);
  assert.equal(s.result().banked, 0);
  const played = moon.create({ mode: 'production' });
  while (played.view().index < 2) played.step(moon.bots.careful(played));
  const c = structuredClone(played.checkpoint());
  const restored = moon.create({ ...c, checkpoint: c });
  for (const trial of [played, restored]) while (!trial.done()) trial.step(moon.bots.careful(trial));
  assert.deepEqual(restored.result(), played.result());
  assert.equal(played.result().creditedSeconds, 78.6);
  assert.throws(() => moon.create({ ...c, checkpoint: { ...c, credited: c.ticks + 1 } }));
  console.log('PASS a single hit then holding still earns zero, completed crossings survive reload');
}
step(company, 200);
{
  const p = await begin(desktop, save());
  assert.equal(p.get('wicks').dataset.ready, 'yes');
  assert.ok(p.get('wicks').getAttribute('aria-label').includes('300'));
  p.click('nell');
  assert.equal(p.get('wallet').children[0].dataset.flow,W.cashRate(view(p.state().run.company).perSecond));
  assert.match(p.get('bestScore').textContent,/your example/i);
  p.click('dismiss');
  const before = view(p.state().run.company).perSecond;
  p.click('wicks');
  assert.ok(view(p.state().run.company).perSecond > before);
  assert.match(p.get('wicks').tileNote.textContent,/→/);
  p.click('seats');
  assert.equal(p.get('seats').dataset.state, 'saving');
  assert.equal(p.get('seats').dataset.ready, '');
  assert.equal(p.state().run.company.gear.seats, 0);
  assert.ok(p.get('seats').getAttribute('aria-label').includes('1,080'));
  assert.ok(['wickPrice','clothPrice','seatPrice'].every(id=>p.get(id).getAttribute('aria-label').startsWith(W.echoPrice(p.get(id).textContent.split(' · ')[0])) && String(p.get(id).dataset.coin)==='0'),JSON.stringify(['wickPrice','clothPrice','seatPrice'].map(id=>[p.get(id).textContent,p.get(id).getAttribute('aria-label'),p.get(id).dataset.coin])));
  console.log('PASS candle, price tags, purchase effect, selected bench and actual helper earnings');
}
step(company, 3100);
run.unlocked.push('wick', 'bought', 'forecast');
const installed = new Map(roster);
const modes = [],
  parts = { aim: 0.9, time: 0.85 };
let mounts = 0,
  draws = 0,
  thumbs = 0;
const fake = {
  meta: { number: 2, id: 'bird', parts: Object.keys(parts), controls: 'drag' },
  sets: (seed, n, venue) => ({ seed, n, venue, motion: 'test', crossing: 'test', cue: 'test' }),
  create({ mode, seed, set, inherit, checkpoint }) {
    assert.equal(inherit.moon.job, 'moon');
    modes.push(mode);
    let active = !!checkpoint?.active,
      done = false;
    const prod = mode === 'production';
    return {
      step(input) {
        if (input.down) {
          assert.equal(input.x, 0.25);
          assert.equal(input.y, 0.75);
          active = true;
        }
        done = active && (!prod || input.key === 'bank');
      },
      pause() {},
      checkpoint: () => ({ mode, active }),
      done: () => done,
      view: () => ({ bank: prod && active }),
      result: () => ({
        mode,
        passed: true,
        parts,
        seconds: 140,
        banked: 50,
        work: 50,
        streak: 12,
        band: 3,
        take:
          mode !== 'take'
            ? undefined
            : {
                v: 1,
                job: 'bird',
                seed,
                set,
                hz: 60,
                ticks: 1,
                anchors: [{ name: 'start', tick: 0 }],
                events: [],
                path: [
                  [0, 0, -0.25],
                  [0, 1, 0.7],
                ],
                parts,
                style: { bias: 0.1 },
                passed: true,
              },
      }),
    };
  },
  replay(t) {
    assert.equal(t.job, 'bird');
    return { step() {}, view: () => ({}), done: () => false };
  },
  mount() {
    mounts++;
    return {
      draw() {
        draws++;
      },
      dispose() {},
      resize() {},
    };
  },
  thumb() {
    thumbs++;
  },
};
try {
  roster.delete(2);
  const p = await begin(desktop, save());
  p.click('encore'); through(p);
  assert.equal(p.get('ticketPay').textContent,'+1 applause');
  assert.match(p.get('rates').textContent,/old rate|rate rises/i);
  assert.equal(p.get('orders').hidden,true);
  assert.match(p.get('trade').getAttribute('aria-label'),/Leave · Light price · 300 echoes → 300 echoes · Echoes · Props · Keep · Helpers · Tellings/);
  p.click('reset'); through(p);
  assert.equal(p.get('house').dataset.scene, 'encore');
  assert.match(p.get('story').textContent, /applause .*×/);
  p.frames(44);
  const during = trace(p.frame);
  p.frames(100);
  assert.ok(count(during, 'rotate') > count(trace(p.frame), 'rotate'));
  assert.ok(p.get('bird').hidden && !p.get('jaw'));
  assert.ok(!p.get('story').textContent.includes(W.dark.bird));
  assert.equal(p.state().run.job, 1);
  console.log('PASS Now / Next, applause, bow scene, missing job stays hidden');
  const loaded = await loadJobs(async (id) => {
    if (id !== 'moon' && id !== 'bird') throw Object.assign(Error('absent'), { code: 'ERR_MODULE_NOT_FOUND' });
    const rule = id === 'moon' ? installed.get(1) : fake;
    return [rule, rule];
  });
  roster.clear();
  for (const [n, job] of loaded) roster.set(n, job);
  assert.equal(roster.size, 2);
  const q = await begin(desktop, p.state());
  assert.equal(q.state().run.company.encores,1,'legacy bow survives job restoration');
  q.click('bird'); through(q);
  const drag = (p) => {
    p.frame();
    p.event('down', desktop[0] * 0.25, undefined, desktop[1] * 0.75);
    p.frame();
    p.event('up', desktop[0] * 0.25);
  };
  drag(q);
  q.click('go'); through(q);
  drag(q);
  const bill=q.state().run.change;
  assert.equal(bill.after,bill.before,'an unoffered telling pays no helper bonus');
  assert.equal(q.state().run.company.jobs[1].pending,true);
  assert.equal(q.state().run.company.jobs[1].student,undefined);
  assert.equal(q.get('advice').textContent, W.jobTip.bird);
  // The teaching press must work even for a job without a carried scene.
  assert.equal(q.get('go').textContent,W.letLearn('Helper Pip'));
  q.press('go'); through(q); q.frame();
  assert.equal(q.state().run.screen,'replay');
  const pupil=q.state().run.company.jobs[1];
  assert.ok(pupil.student.quality<.5*pupil.take.quality);
  assert.ok(view(q.state().run.company).perSecond>bill.before);
  q.frames(500); through(q);
  q.click('perform');
  drag(q);
  q.click('pauseTake');
  const r = await begin(desktop, q.state());
  assert.equal(r.state().run.screen,'house');
  assert.ok(r.get('bank').hidden);
  const paid = r.state();
  assert.equal(paid.run.change.points, 100);
  assert.ok(paid.run.change.burst > 0 && r.get('card').hidden);
  assert.equal(r.get('house').dataset.scene, 'answer');
  r.frames(31);
  const burst = trace(r.frame);
  r.frames(120);
  assert.ok(count(burst, 'ellipse') > count(trace(r.frame), 'ellipse'));
  const u = await begin(desktop, paid);
  assert.equal(u.state().run.company.jobs[1].rehearsal.points, 100);
  assert.deepEqual(u.state().run.change,paid.run.change);
  assert.ok(u.state().run.company.lifetime - paid.run.company.lifetime < paid.run.change.burst);
  assert.equal(u.state().run.screen,'house');
  u.click('trick'); through(u);
  drag(u);
  assert.equal(u.state().run.company.bands[1], 3);
  assert.deepEqual(modes, ['learn', 'take', 'production', 'production', 'trick']);
  assert.ok(mounts >= 4 && draws && thumbs);
  console.log(
    'PASS fake job mounts, inherits, learns, scores, resumes, banks once, replays, draws and earns a trick'
  );
} finally {
  roster.clear();
  for (const [n, job] of installed) roster.set(n, job);
}
