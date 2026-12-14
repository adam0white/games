import {through} from './harness.mjs';
// Real host and rules. Browser services and the rendering surface are doubles.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const oldHouse = JSON.parse(gunzipSync(readFileSync(new URL('./page-040.json.gz', import.meta.url))));
Object.assign(oldHouse.run,{screen:'house',mode:'take',job:1});
oldHouse.at=Date.now();
import { create, act, step, view, moonFactor, mastered, productionQuote } from './sim.js';
import * as moon from './jobs/moon/rules.js';
import { windowAt, wind } from './jobs/moon/lesson.js';
import { radius } from './jobs/moon/theatre.js';
import { words as W } from './text.js';
import { screenLight } from './comfort.js';
import { page } from './harness.mjs';

function hand(noise) {
  const sim = moon.create();
  while (!sim.done()) {
    const { set, t } = sim.view(), k = t + 1;
    const x = .5 + (windowAt(set,k) - wind(set,k) + noise * Math.sin(k * .15)) / 10;
    sim.step({ x, down: t < set.third });
  }
  assert.ok(sim.result().passed);
  return sim.result().take;
}
const take = hand(.24);
assert.equal(moon.unpack(take).score, 93);
function fixture(recording = take, elapsed = 1) {
  const s = create(12);
  assert.ok(act(s, { job: 1, parts: Object.values(recording.parts), taught: true, style: [0] }));
  assert.ok(act(s, { type: 'reveal', job: 1 }));
  step(s, elapsed);
  const run = { v: 1, company: s, mode: 'take', screen: 'house', job: 1, shows: 0, n: 0,
    best: { take: moon.unpack(recording).score, production: 0, trick: 0 },
    unlocked: ['knock','copy','counter'], assignments: [], roles: {}, copied: [1], library: { 1: recording } };
  return JSON.stringify({ run, at: Date.now() });
}
const load = (raw = fixture()) => page(414,774,raw,'?look=a');
function choose(p, name, value) {
  const row = p.get('choices').children.find(x => x.dataset.setting === name);
  row.children.find(x => x.dataset.value === value).click();
}

// Feed pointer samples to the page. A second simulation supplies positions
// only. The payout below comes from the displayed bank and the host receipt.
function playPassage(p, requireQuote) {
  p.frame();
  const { run } = p.state();
  const sim = moon.create({ mode: run.mode, set: run.set, seed: run.company.seed });
  let held = false, start = 0, maximum = 0;
  for (let k = 0; k < 2400; k++) {
    const hand = moon.bots.careful(sim);
    if (!held && hand.down) start = sim.view().path.at(-1)?.[2] ?? 0;
    if (hand.down || held) p.event(!held ? 'down' : hand.down ? 'move' : 'up',
      207 + ((hand.x - .5) * 10 - start) * radius(414,774));
    held = hand.down;
    sim.step(hand);
    p.frame();
    if (requireQuote && !p.get('playStatus').hidden) {
      const match = p.get('earned').textContent.match(/\+(\d+) echoes/);
      if (match && +match[1] > 0) maximum = Math.max(+match[1], maximum);
    }
    if (!p.get('card').hidden || (!p.get('bank').hidden && !p.get('bank').disabled)) break;
  }
  if (requireQuote) assert.ok(maximum > 100, 'live bank grows before the first stop');
}
{
  for(const shows of [0,1]){
    const data=JSON.parse(fixture());data.run.shows=shows;
    const p=await load(JSON.stringify(data));
    through(p);p.click('begin');through(p);p.click('wicks');
    assert.match(p.get('wickPrice').textContent,/^affordable in (?:[1-9]\d* (?:s|min)|over 2 hours)$/);
  }
  const data=JSON.parse(fixture());data.run.shows=2;data.run.receipts=3;
  const fresh=await load(JSON.stringify(data));
  through(fresh);fresh.click('begin');through(fresh);fresh.click('perform');
  assert.equal(!!fresh.state().run.set.hard,false,'mastery alone precedes the first Tour');
  data.run.unlocked.push('hard'); // A previously earned challenge survives migration.
  const p = await load(JSON.stringify(data));
  through(p); p.click('begin'); through(p);
  const text = id => p.get(id).textContent;
  assert.ok(text('playNext')===W.frame.show && !p.get('playNext').hidden && !p.get('wallet').hidden);
  p.click('wicks');
  assert.match(text('wickPrice'), /^affordable in (?:[1-9]\d* (?:s|min)|over 2 hours)$/);
  const { company } = p.state().run;
  const probe = moon.create({ mode: 'production' });
  let resting = false, first;
  for (let t = 1; t < 1690; t++) {
    probe.step(moon.bots.careful(probe));
    if (!resting && probe.view().bank) {
      const c = probe.checkpoint();
      const stop = moon.create({ ...c, checkpoint: c });
      stop.step({ key: 'bank' });
      const copy = structuredClone(company);
      step(copy, t / 60);
      assert.ok(act(copy, { job: 1, ...stop.result(), type: 'production' }));
      if (view(copy).shop.wicks.max) { first = t; break; }
    }
    resting = probe.view().bank;
  }
  assert.equal(first, 1200, 'earliest successful bank actually covers the prop at 20 seconds');
  assert.match(p.get('wicks').style['--progress'], /^[0-9.]+%$/);
  const start = parseFloat(p.get('wicks').style['--progress']);
  p.frames(62);
  assert.ok(parseFloat(p.get('wicks').style['--progress']) > start);
  p.click('seats');
  assert.equal(p.get('seats').dataset.ready, '');
  assert.match(text('seatPrice'), /^affordable in (?:[1-9]\d* (?:s|min)|over 2 hours)$/);
  assert.doesNotMatch(p.get('moonTale').dataset.detail,/teaches Nell/);
  assert.equal((moonFactor(97) - moonFactor(93)).toFixed(2), '0.11');
  assert.ok(moonFactor(100) - moonFactor(95) > moonFactor(95) - moonFactor(90));
  p.click('settings');assert.ok(!p.get('choices').children.some(x=>x.dataset.setting==='windows'));p.click('back');
  assert.equal(p.state().run.screen,'house');
  assert.ok(!p.store.has('fox:set:windows'));
  p.click('perform');
  const { run } = p.state();
  assert.equal(run.set.hard, true);
  assert.equal(run.set.crossing, 'switchback');
  assert.ok(run.set.gap < moon.sets(run.company.seed, 1).gap);
  playPassage(p, true);
  const offered = text('bank').match(/^Stop here: keep (\d+) echoes$/);
  const next = text('line').match(/^One more ring: \+([\d.]+)K? echoes, risk losing some$/);
  assert.ok(offered && +offered[1] > 0 && next && +next[1]>0, text('bank')+' '+text('line'));
  p.click('bank');
  const { run: after, result } = p.state();
  assert.equal(Math.floor(after.change.burst), +offered[1]);
  const normal = productionQuote(run.company, 1, result.creditedSeconds, result.banked,
    result.streak, run.openingRate);
  assert.ok(Math.abs(after.change.burst - normal.bonus * 1.35) < 1e-6);
  assert.ok(result.hits >= 7);
  p.click('go');
  assert.equal(p.get('stage').dataset.scene, 'house');
  p.click('retake');
  playPassage(p, false);
  const before = p.state();
  assert.equal(before.scene.path,before.scene.top.path);
  const resumed = await load(p.leave());
  through(resumed); resumed.click('begin'); through(resumed);
  const afterReload = resumed.state();
  assert.equal(afterReload.scene,null,'finished scene is retired');
  assert.deepEqual(afterReload.run.company.jobs[0].takes,before.run.company.jobs[0].takes,'same scored takes after reload');
  assert.equal(afterReload.run.screen,'house');
  assert.equal(resumed.get('stage').dataset.scene, 'house');
  const s = create();
  act(s,{job:1,parts:[.85,.9,.95],style:[0]});
  assert.ok(!mastered(s));
  assert.ok(!act(s, { job:1, seconds:28, streak:7, banked:7, hard:true }));
  act(s,{job:1,parts:[1,1,.5],style:[0]});
  for (let i = 0; i < 14; i++) act(s,{job:1,parts:[.8,.8,.8],style:[0]});
  assert.ok(mastered(s));
  console.log('PASS short bank and marginal value, prop deficit, 93 → 97, mastery, hard pay and House');
}
{
  const p = await load();
  const write = localStorage.setItem;
  let takes = [...p.store.keys()].filter(k=>k.startsWith('fox:take:')).length;
  localStorage.setItem = (k,v) => { if (k.startsWith('fox:take:')) takes++; write(k,v); };
  through(p); p.click('begin'); through(p);
  p.frames(600);
  assert.equal(takes, 0, 'no separate recordings');
  p.click('settings');assert.ok(p.get('saveState').textContent);p.click('back');
  const prior = p.store.get(p.key);
  assert.equal(JSON.parse(prior).format,2);
  const saved=p.state().run.library[1];
  moon.unpack(saved);
  assert.equal(saved.ticks,take.ticks);
  assert.deepEqual(saved.events,take.events);
  assert.ok(p.get('saved').hidden);

  localStorage.setItem = (k,v) => { if (k === p.key) throw Error('quota'); write(k,v); };
  p.click('retake');
  p.event('down',199);
  p.frames(360);
  assert.ok(p.get('saved').hidden && p.get('alert').hidden);
  assert.equal(p.store.get(p.key), prior);
  assert.equal([...p.store.keys()].filter(k => k.startsWith('fox:take:')).length, 0);
  const previous = await load(p.leave());
  through(previous); previous.click('begin'); through(previous);
  assert.equal(previous.state().run.screen,'house');
  assert.deepEqual(previous.state().run.library[1], saved);
  previous.store.set(p.key,JSON.stringify({...JSON.parse(prior),sum:-1}));
  const broken = await load(previous.store);
  through(broken); broken.click('begin'); through(broken);
  assert.equal(broken.state().run.mode,'take');
  assert.equal(broken.state().scene.set.tale,1);
  console.log('PASS single key, quota failure, prior state retained, corrupt save recovery');
}
{
  const service = navigator.wakeLock, vibrate = navigator.vibrate;
  let release = 0, resolve, requests = 0;
  const lock = () => Object.assign(new EventTarget(), { release() { release++; } });
  const vibrations = [];
  navigator.vibrate = n => vibrations.push(n);
  navigator.wakeLock = { request: () => new Promise(r => resolve = r) };
  const update = screenLight(), first = update(true);
  await update(false);
  resolve(lock());
  await first;
  assert.equal(release, 1);
  navigator.wakeLock.request = async () => { throw Error('denied'); };
  await update(true);
  navigator.wakeLock.request = async kind => { assert.equal(kind, 'screen'); requests++; return lock(); };
  const p = await load(fixture(take, 200));
  through(p); p.click('begin'); through(p);
  p.click('wicks');
  assert.deepEqual(vibrations,[9]);
  p.click('retake');
  await Promise.resolve();
  assert.equal(requests, 1);
  p.frame();
  p.event('down',195);
  p.frames(242);
  document.hidden = true;
  document.fire('visibilitychange');
  assert.equal(release, 2);
  const frozen = p.state().scene;
  assert.ok(frozen.path.length > 180);
  p.frames(180);
  document.hidden = false;
  document.fire('visibilitychange');
  assert.ok(p.get('since').hidden && p.get('inspection').hidden);
  assert.ok(!p.get('countIn').hidden);
  assert.equal(p.get('countIn').textContent, '3');
  p.frame();
  p.frames(61);
  assert.equal(p.get('countIn').textContent, '1');
  p.frames(30);
  assert.ok(p.get('countIn').hidden);
  assert.deepEqual(p.state().scene.path, frozen.path);
  const q = await load(p.leave());
  through(q); q.click('begin'); through(q);
  assert.equal(q.state().run.screen,'house');
  assert.equal(q.state().scene,null);
  for (const kind of ['contextmenu','selectstart','dragstart','dblclick']){
    assert.equal(q.get('stage').dispatchEvent(new Event(kind,{cancelable:true})), false);
    for(const clientX of [0,23,319])assert.equal(q.get('stage').dispatchEvent(
      Object.assign(new Event(kind,{cancelable:true}),{clientX})),true);
  }
  const hit = await load();
  through(hit); hit.click('begin'); through(hit);
  hit.click('retake');
  const knocks = vibrations.length;
  playPassage(hit, false);
  assert.ok(vibrations.length - knocks >= 4, 'three knocks and catch');
  const a = await load(fixture(take,200));
  through(a); a.click('begin'); through(a);
  a.click('settings');
  choose(a,'haptics','off');
  a.click('back');
  const before = vibrations.length;
  a.click('wicks');
  assert.equal(vibrations.length, before);
  navigator.wakeLock = service;
  navigator.vibrate = vibrate;
  console.log('PASS haptics, wake race/denial, hidden pause, one-tap return, count-in, chunk reload and gestures');
}
