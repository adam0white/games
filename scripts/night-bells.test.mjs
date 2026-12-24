import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';
import * as sim from '../experiments/small/night-bells/sim.js';
import * as timing from '../experiments/small/night-bells/timing.js';
import { dayCard, dayLabel as cardDayLabel } from '../experiments/kit/daycard.js';

const read = name => readFileSync(new URL('../experiments/' + name, import.meta.url), 'utf8');
const script = name => read(name).replace(/^import .*$/gm, '').replaceAll('export ', '');
const source = script('small/night-bells/main.js');
const noop = () => {};
const result = disk => JSON.parse(disk.get('night-bells:daily'));

// One page per VM. Run the real start, finish, save and card code with a shared storage map,
// a controlled UTC clock and no animation loop. Inject the outcome instead of playing the bells.
function page(disk, day = '', lang = 'en') {
  let now = '2026-12-01';
  const window = new EventTarget(), elements = new Map();
  const element = () => ({
    style: { setProperty: noop }, dataset: {}, setAttribute: noop, getContext: noop,
    replaceChildren: noop, append: noop, addEventListener: noop,
  });
  const get = id => {
    if (!elements.has(id)) elements.set(id, element());
    return elements.get(id);
  };
  const context = createContext({
    ...sim, ...timing, dayCard, cardDayLabel, URLSearchParams, performance, window, structuredClone,
    Date: class extends Date { constructor(value = now + 'T12:00:00Z') { super(value); } },
    location: { search: '?day=' + day + '&lang=' + lang, host: 'localhost', pathname: '/small/night-bells/' },
    localStorage: { getItem: key => disk.get(key), setItem: (key, value) => disk.set(key, value) },
    document: { getElementById: get, createElement: element, documentElement: element(), querySelector: element, querySelectorAll: () => [] },
    innerWidth: 360, innerHeight: 660, devicePixelRatio: 1, getComputedStyle: () => ({}),
    screens: (_, show) => show, matchMedia: () => ({ matches: true }), addEventListener: window.addEventListener.bind(window),
    sound: () => ({ unlock: noop, release: noop, hold: noop, tone: noop }),
    home: () => ({ start: noop, end: noop, event: noop, notice: noop, toggle: noop }),
    lab: noop, hint: noop, playZoom: noop, slowPace: noop, keyLine: noop, keyAssist: () => false, onLeave: noop, tomorrow: noop, requestAnimationFrame: noop,
  });
  const run = code => runInContext(code, context);
  for (const file of ['save', 'seed', 'daily']) run(script('kit/' + file + '.js'));
  run(`{ ${script('kit/i18n.js')} ${script('small/night-bells/words.js')} globalThis.WORDS = W; }`);
  run(source);
  return {
    run, get, date: day => { now = day; }, close: () => window.dispatchEvent(new Event('pagehide')),
    start: () => get('daily').onclick(),
    finish: (score, won = true) => {
      Object.assign(run('s'), { score, won, hits: 31, lights: 29.5, over: true });
      run('finish()');
    },
  };
}

test('an older requested Night Bells day finishing last cannot replace the newer record', () => {
  const disk = new Map(), a = page(disk, '2026-12-01'), b = page(disk, '2026-12-02');
  a.start(); b.start();
  b.finish(40); b.close();
  a.finish(90); a.close();
  const reopened = page(disk, '2026-12-02');
  assert.equal(reopened.run('daily.best'), 40);
  assert.equal(result(disk).day, '2026-12-02');
});

test('same-day tabs keep the best win and count every finish', () => {
  const disk = new Map(), a = page(disk), b = page(disk);
  a.start(); b.start();
  a.finish(40); a.close();
  b.finish(90, false); b.close();
  assert.equal(result(disk).best, 40);
  assert.equal(result(disk).won, true);
  assert.equal(result(disk).plays, 2);
});

test('a run left open past midnight keeps its date and leaves the new best alone', () => {
  const disk = new Map(), a = page(disk), b = page(disk);
  a.start();
  a.date('2026-12-02'); b.date('2026-12-02');
  b.start(); b.finish(45); b.close();
  a.finish(60);
  assert.match(a.run('dayText()'), /Dec 1/);
  a.close();
  assert.equal(result(disk).day, '2026-12-02');
  assert.equal(result(disk).best, 45);
});

test('a future-dated save does not block a normal run for today', () => {
  const disk = new Map(), future = page(disk, '2030-12-01');
  future.start(); future.finish(80); future.close();
  const a = page(disk);
  a.start(); a.finish(50);
  assert.equal(result(disk).day, '2026-12-01');
});

test('the run takes the UTC day at start and keeps it through midnight, until retry', () => {
  const disk = new Map(), a = page(disk);
  a.date('2026-12-02'); a.start();
  assert.equal(a.run('s.seed'), sim.dayNumber('2026-12-02'));
  a.date('2026-12-03'); a.finish(75);
  assert.equal(result(disk).day, '2026-12-02');
  assert.match(a.run('dayText()'), /Dec 2/);
  a.get('next').onclick(); a.finish(35);
  assert.equal(result(disk).day, '2026-12-03');
  assert.equal(result(disk).best, 35);
  assert.equal(result(disk).plays, 1);
});

test('invalid calendar dates fall back to UTC for play, picture and text', () => {
  for (const invalid of ['2026-02-30', '2026-02-29', '2026-04-31', '2026-13-01', '2026-12-00']) {
    const a = page(new Map(), invalid);
    a.start(); a.finish(40);
    assert.equal(a.run('s.daily'), '2026-12-01', invalid);
    assert.equal(a.run('dayLabel(' + JSON.stringify(invalid) + ')'), '');
    assert.match(a.get('endLabel').textContent, /Dec 1/);
    assert.match(a.run('pictureSvg()'), /DEC 1/);
    assert.match(a.run('dayText()'), /Dec 1/);
  }
});

test('a valid leap day has the same Turkish date on both cards', () => {
  const a = page(new Map(), '2024-02-29', 'tr');
  a.start(); a.finish(40);
  assert.match(a.run('pictureSvg()'), /29 ŞUB/);
  assert.match(a.run('dayText()'), /29 Şub/);
});

test('a delayed picture from yesterday cannot be shared with today’s text', async () => {
  const a = page(new Map());
  a.run('let resolvePicture; makePicture = () => new Promise(resolve => { resolvePicture = resolve; })');
  a.start(); a.finish(40);
  a.date('2026-12-02'); a.get('next').onclick();
  a.run('resolvePicture("old picture")');
  await Promise.resolve();
  assert.equal(a.run('picture'), null);
});

test('the win card reports the capped HUD lights even when rings differ', () => {
  for (const [lang, unit] of [['en', 'lights'], ['tr', 'ışık']]) {
    const a = page(new Map(), '', lang);
    for (const button of ['play', 'daily']) {
      a.get(button).onclick(); a.finish(40);
      assert.ok(a.get('endLine').textContent.includes(a.run('s.target') + ' ' + unit), a.get('endLine').textContent);
    }
  }
});
