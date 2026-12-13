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
  if(!p.get('choices').children.some(x=>x.dataset.setting===name))p.click('advanced');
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
    if (requireQuote && !p.get('part').hidden) {
      const match = p.get('part').textContent.match(/in a row · (\d+) echoes/);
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
    assert.match(p.get('story').textContent,/^29[0-9] more echoes needed[.]$/);
  }
  const data=JSON.parse(fixture());data.run.shows=2;data.run.receipts=3;
  const p = await load(JSON.stringify(data));
  through(p); p.click('begin'); through(p);
  const text = id => p.get(id).textContent;
  assert.ok(text('goal').includes(W.perform) && !p.get('perform').hidden && !p.get('meter').hidden);
  p.click('wicks');
  assert.match(text('story'), /^29[0-9] more echoes · Follow the rings · about 20 s$/);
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
  assert.match(p.get('wicks').style['--funded'], /^[0-9.]+deg$/);
  const start = parseFloat(p.get('wicks').style['--funded']);
  p.frames(62);
  assert.ok(parseFloat(p.get('wicks').style['--funded']) > start);
  p.click('seats');
  assert.equal(p.get('seats').dataset.selected, 'yes');
  assert.match(text('story'), /more echoes · Follow the rings/);
  assert.match(p.get('retake').dataset.estimate, /93 → 97\s+×0\.11 more/);
  assert.equal((moonFactor(97) - moonFactor(93)).toFixed(2), '0.11');
  assert.ok(moonFactor(100) - moonFactor(95) > moonFactor(95) - moonFactor(90));
  p.click('challenge');
  assert.equal(p.state().run.screen,'house');
  assert.equal(p.get('challenge').getAttribute('aria-pressed'),'true');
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
  const before = JSON.parse(p.store.get(p.key));
  assert.ok(before.scene.samePath);
  const resumed = await load(p.store);
  through(resumed); resumed.click('begin'); through(resumed);
  const afterReload = JSON.parse(resumed.store.get(resumed.key));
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
  assert.equal(takes, 1, 'unchanged recording written once');
  p.click('settings');assert.ok(p.get('saveState').textContent);p.click('back');
  const prior = p.store.get(p.key), file = JSON.parse(prior).run.library[1];
  assert.ok(file.startsWith('fox:take:v1:'));
  assert.deepEqual(JSON.parse(p.store.get(file)), take);
  assert.ok(p.get('saved').hidden);

  localStorage.setItem = (k,v) => { if (k === p.key) throw Error('quota'); write(k,v); };
  p.click('retake');
  p.event('down',199);
  p.frames(360);
  assert.ok(p.get('saved').hidden && !p.get('alert').hidden);
  assert.equal(p.store.get(p.key), prior);
  assert.equal([...p.store.keys()].filter(k => k.startsWith('fox:take:')).length, 1);
  const previous = await load(p.store);
  through(previous); previous.click('begin'); through(previous);
  assert.equal(previous.state().run.screen,'house');
  assert.deepEqual(previous.state().run.library[1], take);
  previous.store.delete(file);
  const broken = await load(previous.store);
  through(broken); broken.click('begin'); through(broken);
  assert.equal(broken.state().run.mode,'take');
  assert.equal(broken.state().scene.set.tale,1);
  console.log('PASS one recording write, quota failure, prior index retained, missing recording recovery');
}
{
  let handle, count = 0;
  globalThis.IntersectionObserver = class {
    constructor(cb) { handle = cb; }
    observe() {}
  };
  const p = await load(JSON.stringify(oldHouse));
  delete globalThis.IntersectionObserver;
  through(p); p.click('begin'); through(p);
  const target = p.get('rail').children[0], canvas = target.children[1].children[0];
  const original = canvas.getContext.bind(canvas);
  canvas.getContext = type => { count++; return original(type); };
  const see = isIntersecting => handle([{ target, isIntersecting }]);
  p.click('mapKey');
  see(true);
  p.frames(120);
  assert.ok(count >= 19 && count <= 20, '10 fps');
  const paints = count;
  see(false);
  p.frames(120);
  assert.equal(count, paints);
  see(true);
  const lines = p.get('map').children.filter(b => b.dataset.to);
  lines.at(-1).click();
  const tick = p.get('source').dataset.tick;
  p.click('settings');
  choose(p, 'handed', 'leftHand');
  p.frames(30);
  p.click('back');
  assert.equal(p.get('house').dataset.hand, 'leftHand');
  assert.ok(!p.get('inspection').hidden && lines.at(-1).getAttribute('aria-pressed') === 'true');
  assert.equal(p.get('source').dataset.tick, tick);
  p.click('resume');
  p.click('retake');
  const hidden = count;
  p.frames(120);
  assert.equal(count, hidden);
  console.log('PASS visible-only 10 fps thumbnails, settings return to the same link, left hand');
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
  p.click('wicks');p.click('lightWick');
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
  const q = await load(p.store);
  through(q); q.click('begin'); through(q);
  assert.deepEqual(q.state().scene.path, frozen.path);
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
  a.click('wicks');a.click('lightWick');
  assert.equal(vibrations.length, before);
  navigator.wakeLock = service;
  navigator.vibrate = vibrate;
  console.log('PASS haptics, wake race/denial, hidden pause, one-tap return, count-in, chunk reload and gestures');
}
