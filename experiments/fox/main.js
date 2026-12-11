import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { readJson, writeJson } from '../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { drag } from '../kit/drag.js';
import { playZoom } from '../kit/zoom.js';
import { keyBoard } from '../kit/keys.js';
import { VERSION as version, create, view, restore, offline, step, act } from './sim.js';
import { quality, validate } from './take.js';
import { HZ, IMPACT, LIMIT, habit, clamp, echoedAt } from './jobs/moon/lesson.js';
import { radius } from './jobs/moon/theatre.js';
import * as moon from './jobs/moon/rules.js';
import { mount } from './jobs/moon/view.js';
import * as cast from './cast/index.js';
import { house } from './house.js';
import { makeSound } from './sound.js';
import { words as W } from './text.js';
const looks = { a: 1, b: 1 };
const $ = (id) => document.getElementById(id);
const stage = $('stage'),
  sheet = $('sheet');
const rec = lab('fox', { version, notice: 'b' });
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings(
  'fox',
  {
    look: { values: Object.keys(looks), def: 'a' },
    sound: { values: ['on', 'off'], def: 'on' },
    motion: { values: ['full', 'reduced'], live: true, def: () => (system.matches ? 'reduced' : 'full') },
    pace: { values: ['standard', 'gentler'], def: 'standard' },
  },
  { rec }
);
const key = 'fox:run:v1';
const props = ['wicks', 'cloth', 'seats'],
  resets = ['encore', 'tour', 'school', 'open'];
const hud = (id, text) => {
  if ($(id).textContent !== text) $(id).textContent = text;
};
const show = (id, yes) => {
  $(id).hidden = !yes;
};
const click = (id, fn) =>
  $(id).addEventListener('click', () => {
    if (!$(id).hidden && !$(id).disabled) {
      $(id).blur();
      fn();
    }
  });
const compact = (n) =>
  n < 1000
    ? String(Math.floor(n))
    : new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
const requested = new URLSearchParams(location.search).get('look');
if (Object.hasOwn(looks, requested)) prefs.set('look', requested);
let options = prefs.snapshot();
const audio = makeSound(() => options.sound === 'on');

function fresh() {
  return {
    v: 1,
    company: create(12, true),
    n: 0,
    library: {},
    best: { take: 0, trick: 0, production: 0 },
    screen: 'play',
    mode: 'learn',
    selected: 0,
    copy: null,
    age: 0,
    unlocked: [],
    firstTourSet: 0,
    encoreSet: 0,
    assignments: [],
    earned: 0,
  };
}
let h = fresh(),
  s = h.company,
  sim = moon.create({ mode: 'learn' }),
  g = sim.view(),
  title = true,
  saved = false;
let canvas,
  renderer,
  houseMode = false,
  ghost = null,
  moment = '',
  age = 0,
  selected = '',
  away = '',
  dragging = null;
let preview = null;
let pointer = null,
  hand = 0,
  base = 0,
  trim = 0,
  edge = 0,
  origin = 0,
  previousX = 0,
  earlyLift = false;
let ticks = 0,
  last = null,
  debt = 0,
  hiddenAt = null,
  running = false,
  result = null;
let awayEvents = [];
const loadedAt = Date.now();
const keys = new Set();
const event = (name, data = {}) => rec.event(name, data);
function startRun() {
  if (running) return;
  rec.start({ version, ...prefs.snapshot(), job: 1, mode: h.mode });
  running = true;
  flushAway();
}
function endRun(reason) {
  if (!running) return;
  const data = { job: 1, reason, sets: h.n, schools: s.schools, record: s.jobs[0].rehearsal.record };
  event('end', data);
  rec.end(reason, data);
  running = false;
}
const selectedTake = () => h.library[s.jobs[0].take?.id];
function recover(raw) {
  if (!raw) return;
  try {
    const a = raw.run,
      state = restore(a.company);
    if (
      a.v !== 1 ||
      !state.solo ||
      state.completed !== a.company.completed ||
      !Number.isFinite(raw.at) ||
      !Array.isArray(a.unlocked) ||
      !Array.isArray(a.assignments) ||
      !a.library ||
      !a.best ||
      !Number.isSafeInteger(a.n) ||
      !['play', 'house', 'replay', 'result'].includes(a.screen) ||
      !['take', 'learn', 'production', 'trick'].includes(a.mode)
    )
      throw Error();
    for (const t of state.jobs[0].takes) moon.unpack(a.library[t.id]);
    if (
      state.completed > 1 ||
      a.n < 0 ||
      !['take', 'trick', 'production'].every((k) => Number.isFinite(a.best[k])) ||
      a.assignments.length > state.apprentices ||
      !a.assignments.every((x) => x === null || props.includes(x)) ||
      (state.completed && (!a.unlocked.includes('copy') || !a.unlocked.includes('knock'))) ||
      (!state.completed && (['house', 'result'].includes(a.screen) || ['production', 'trick'].includes(a.mode)))
    )
      throw Error();
    if (a.screen === 'play') {
      if (raw.scene?.mode !== a.mode) throw Error();
      sim = moon.create({ ...raw.scene, checkpoint: raw.scene });
    } else if (a.screen === 'replay') {
      sim = moon.replay(a.copy);
      if (!Number.isSafeInteger(a.age) || a.age < 0 || a.age > 8000) throw Error();
      for (let i = 0; i < a.age; i++) sim.step();
    } else if (a.screen === 'result') {
      result = raw.result;
      if (
        !result?.parts ||
        !['production', 'trick'].includes(result.mode) ||
        result.mode !== a.mode ||
        !moon.meta.parts.every((k) => Number.isFinite(result.parts[k]))
      )
        throw Error();
      if (result.take) moon.unpack(result.take);
    }
    h = a;
    s = h.company = state;
    saved = true;
    if (state.completed) returnFrom(raw.at);
  } catch {
    h = fresh();
    s = h.company;
    sim = moon.create({ mode: 'learn' });
    saved = false;
  }
}
function checkpoint() {
  if (title) return;
  const scene = h.screen === 'play' ? sim.checkpoint() : null;
  show(
    'alert',
    !writeJson(key, { run: h, scene, result: h.screen === 'result' ? result : null, at: hiddenAt ?? Date.now() })
  );
}
function flushAway() {
  if (!running) return;
  for (const [name, data] of awayEvents) event(name, data);
  awayEvents = [];
}
function returnFrom(at) {
  const seconds = (Date.now() - at) / 1000;
  if (!s.completed || !(seconds > 0) || seconds > 1e9) return;
  const n = s.lifetime,
    b = s.encores,
    o = s.jobs[0].rehearsal.openings;
  // Aggregate very long absences to keep recording bounded.
  const start = [s.encores, s.tours, s.schools, o],
    bought = {};
  offline(s, seconds, (item, tier) => {
    bought[item] = Math.max(bought[item] ?? 0, tier);
  });
  const end = [s.encores, s.tours, s.schools, s.jobs[0].rehearsal.openings];
  for (const [i, tier] of end.entries())
    if (tier > start[i])
      awayEvents.push(['reset', { type: resets[i], away: true, tier, count: tier - start[i] }]);
  for (const item of props)
    if (bought[item] > 0 && s.auto[item]) awayEvents.push(['purchase', { item, away: true, tier: bought[item] }]);
  flushAway();
  if (seconds > 8) away = W.away(compact(s.lifetime - n), s.encores - b, s.jobs[0].rehearsal.openings - o);
}
recover(readJson(key));
document.title = W.title;
for (const id of [
  'place',
  'back',
  'fallback',
  'restart',
  'fresh',
  'leave',
  'perform',
  'trick',
  'retake',
  'close',
  'loft',
  'square',
  'archive',
  'prior',
  'assign',
  'cancel',
])
  hud(id, W[id]);
hud('options', W.settings);
hud('lead', W.titleLead);
hud('last', W.titleLast);
hud('begin', saved ? W.resume : W.begin);
hud('version', W.build(version));
hud('paceHint', W.nextPace);
hud('retry', W.again);
hud('alert', W.storage);
show('fresh', saved);
$('settings').setAttribute('aria-label', W.settings);
stage.setAttribute('aria-label', W.stage);
stage.setAttribute('role', 'application');
playZoom({ surface: '#stage' });
keyBoard(stage, () => W.keys);
rec.notice($('notice'));
rec.toggle($('recording'));

function install() {
  renderer?.dispose();
  canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  houseMode = !title && (h.screen === 'house' || h.screen === 'result');
  if (houseMode) renderer = house(canvas);
  else {
    try {
      renderer = mount(canvas, { ...options, cast, sound: audio });
    } catch (e) {
      if (options.look === 'a') throw e;
      fallback();
    }
  }
}
function fallback() {
  show('fallback', true);
  prefs.set('look', 'a');
}
const redraw = prefs.panel($('choices'), {
  label: (id) => W[id],
  name: (_, value) => W[value],
  onChange(id) {
    options = prefs.snapshot();
    if (id === 'look' || id === 'motion') {
      install();
      if (options.look === 'b') show('fallback', false);
    }
    if (id === 'sound') {
      if (options.sound === 'on') {
        audio.start();
        audio.knock();
      } else audio.stop();
    }
    draw();
  },
});
system.addEventListener('change', () => {
  options = prefs.snapshot();
  redraw();
  install();
  draw();
});
addEventListener('resize', () => {
  renderer.resize();
  draw();
});
function draw() {
  if (houseMode) {
    renderer.draw(s, ghost.view(), ticks / 60, options, moment, age, dragging);
  } else if (renderer.draw(title ? { ...g, title: true } : g, ticks / 60) === false && options.look === 'b')
    fallback();
}
function reveal(name) {
  if (h.unlocked.includes(name)) return;
  h.unlocked.push(name);
  event('promotion', { id: name, job: 1 });
  audio.note(0);
}
const has = (k) => h.unlocked.includes(k);
function cue(name) {
  moment = name;
  age = 0;
}
function decision(a) {
  startRun();
  if (!act(s, a)) return false;
  if (resets.includes(a.type)) {
    event('reset', { ...a, tier: a.type === 'open' ? s.jobs[0].rehearsal.record : s[a.type + 's'] });
    cue(a.type);
    audio.knock(true);
  } else if (a.type === 'buy' || a.type === 'license') {
    event('purchase', { item: a.item, tier: s.gear[a.item], type: a.type });
    audio.note(props.indexOf(a.item) + 1);
  } else event(a.type, { ...a });
  return true;
}
function updateMeter(v) {
  const visible = has('counter') && !title;
  show('meter', visible);
  if (visible) hud('meter', W.meter(compact(s.echoes), v.perSecond.toFixed(1), has('stars') ? s.stars : null));
}
function progress(v) {
  if (!has('copy')) return;
  if (!has('counter') && v.flags.counter) reveal('counter');
  else if (h.screen !== 'house') return;
  else if (has('counter') && !has('wick') && v.shop.wicks.max) reveal('wick');
  else if (has('bought') && v.flags.forecast && !has('forecast')) reveal('forecast');
  else if (has('encore') && h.n > h.encoreSet && !has('trick')) reveal('trick');
  else if (has('auto') && v.forecasts.tour.canReset && !has('tourChoice')) reveal('tourChoice');
  else if (has('tour') && h.n > h.firstTourSet && !has('orders')) reveal('orders');
  else if (has('order') && v.forecasts.school.canReset && !has('class')) reveal('class');
  else if (has('school') && h.assignments.some(Boolean) && !has('lamp')) reveal('lamp');
}
function message(v) {
  if (moment === 'away') return away;
  if (moment === 'encore') return W.rebuilding;
  if (moment === 'school') return W.classReady;
  if (moment === 'open') return W.specialty;
  if (moment === 'order') return W.ordered;
  if (moment === 'better') return W.betterShow;
  if (moment === 'buy') return W.buy;
  if (has('school'))
    return !h.assignments.every(Boolean) ? W.placed : !has('opening') ? W.recordNow : W.venue[s.venue];
  if (has('class')) return W.readySchool;
  if (has('orders') && !has('order')) return W.learnOrder;
  if (has('tour')) return W.nextShow;
  if (has('tourChoice')) return W.readyTour;
  if (has('stars') && !has('auto')) return W.automate;
  if (has('trick') && !has('stars')) return W.backstage;
  if (has('encore')) return W.nextShow;
  if (has('forecast')) return W.readyEncore;
  if (has('wick') && !has('bought')) return W.wick;
  if (has('bought')) return W.buy;
  return has('counter') ? W.counting : W.first;
}
function currentForecast(v, id) {
  return id === 'open' ? v.jobs[0].rehearsal.forecast : v.forecasts[id];
}
function ticket(v) {
  show('ticket', selected);
  if (!selected) return;
  const button = $(selected).getBoundingClientRect?.();
  if (button) {
    const half = Math.min(stage.clientWidth * 0.475, 222.5);
    $('ticket').style.left = clamp(button.left + button.width / 2, half + 4, stage.clientWidth - half - 4) + 'px';
  }
  const f = currentForecast(v, selected),
    r = v.jobs[0].rehearsal;
  const order = s.orders[selected === 'open' ? 'open1' : selected];
  const available = has('orders') && (selected !== 'school' || s.schools > 0);
  hud('quote', W.quote(W[selected], f.now.gain, W.prizes[selected]));
  const rate = (x) => (x === null ? W.none : (60 * x).toFixed(1));
  const detail =
    selected === 'open' ? W.record(rate(r.playedRate), rate(r.helperRate), r.record) : W.terms[selected];
  hud(
    'rates',
    detail +
      '\n' +
      (order
        ? order.when === 'peak'
          ? W.orderPeak
          : W.orderAt(order.value)
        : available
          ? W.writeOrder
          : W.waitOrder)
  );
  for (const name of ['now', 'next', 'peak']) {
    const p = f[name];
    hud(name, W.forecast(W.when[name], p.gain, p.seconds));
    $(name).disabled = !available || !p.gain;
  }
  const tour = selected === 'tour';
  for (const id of ['loft', 'square']) {
    show(id, tour);
    $(id).disabled = !f.canReset;
  }
  show('reset', !tour);
  $('reset').disabled = !f.canReset;
  hud('reset', selected === 'school' ? W.teachClass : selected === 'open' ? W.opening : W.bow);
  show('stop', order);
  hud('stop', W.cancelOrder);
}
function displayHouse(v = view(s)) {
  updateMeter(v);
  progress(v);
  const takes = s.jobs[0].takes;
  const candidate = takes.find((t) => t.id === preview);
  show('archive', !candidate && takes.length > 1 && !selected && !s.apprentices);
  show('audition', candidate);
  show('shelf', !candidate);
  show('play', !candidate);
  show('props', !candidate);
  hud(
    'story',
    candidate
      ? W.preview(takes.indexOf(candidate) + 1, takes.length, Math.round(candidate.quality * 100))
      : message(v)
  );
  hud(
    'aside',
    has('school') ? W.detail(W.lamp, W.specialty) : s.tours ? W.bite : s.encores ? W.bird : W.venue.kitchen
  );
  for (const item of props) {
    const el = $(item),
      offer = v.shop[item];
    show(item, item === 'wicks' ? has('wick') : has('bought'));
    el.dataset.ready = offer.max ? 'yes' : '';
    el.dataset.caption = W.gear(W[item], s.gear[item], compact(offer.price));
    el.setAttribute('aria-label', el.dataset.caption);
  }
  for (const [i, id] of resets.entries()) {
    const f = currentForecast(v, id);
    show(id, has(['forecast', 'tourChoice', 'class', 'lamp'][i]));
    hud(id, f.canReset ? W.withGain(W[id], f.now.gain) : W[id]);
    $(id).dataset.ready = f.canReset ? 'yes' : '';
  }
  show('auto', has('stars'));
  hud('auto', !s.auto.wicks ? W.auto : s.paused.wicks ? W.resumeAuto : W.pauseAuto);
  show('trick', has('trick'));
  if (s.apprentices !== h.assignments.length) pupils();
  show('pupils', s.apprentices && !candidate);
  if (s.apprentices && takes.length > 1 && !candidate && !selected) show('archive', true);
  ticket(v);
}
function audition() {
  const list = s.jobs[0].takes;
  const i = list.findIndex((t) => t.id === (preview ?? s.jobs[0].take.id));
  preview = list[(i + 1) % list.length].id;
  ghost = moon.replay(h.library[preview]);
  audio.paper();
  displayHouse();
}
click('archive', audition);
click('prior', audition);
function stopPreview(assign) {
  if (assign) decision({ type: 'assign', job: 1, id: preview });
  preview = null;
  ghost = moon.replay(selectedTake());
  displayHouse();
  checkpoint();
}
click('assign', () => stopPreview(true));
click('cancel', () => stopPreview(false));
function choose(id) {
  selected = selected === id ? '' : id;
  displayHouse();
  checkpoint();
}
for (const id of resets) click(id, () => choose(id));
click('close', () => choose(''));
for (const item of props)
  click(item, () => {
    if (selected) return;
    if (decision({ type: 'buy', item })) {
      if (item === 'wicks') reveal('bought');
      cue('buy');
    }
    displayHouse();
    checkpoint();
  });
click('auto', () => {
  if (!s.auto.wicks) {
    if (decision({ type: 'license', item: 'wicks' })) reveal('auto');
  } else decision({ type: 'buyer', item: 'wicks', enabled: s.paused.wicks === true });
  displayHouse();
  checkpoint();
});
for (const id of ['now', 'next', 'peak', 'stop'])
  click(id, () => {
    const target = selected,
      f = currentForecast(view(s), target);
    if (['tour', 'encore'].includes(target) && !s.auto[target]) {
      if (!decision({ type: 'license', item: target })) return;
    }
    const when = id === 'stop' ? 'off' : id === 'peak' ? 'peak' : 'gain';
    if (decision({ type: 'order', target, when, job: 1, value: f[id]?.gain })) {
      if (id !== 'stop') reveal('order');
      selected = '';
      cue('order');
      displayHouse();
      checkpoint();
    }
  });
function reset(venue) {
  if (!selected || !decision({ type: selected, job: 1, venue, specialty: 1 })) return;
  if (selected === 'encore' && !has('encore')) {
    h.encoreSet = h.n;
    reveal('encore');
  }
  if (selected === 'tour' && !has('tour')) {
    h.firstTourSet = h.n;
    reveal('tour');
  }
  if (selected === 'school') {
    reveal('school');
    pupils();
    h.teaching = true;
    play('take');
    return;
  }
  if (selected === 'open') {
    reveal('opening');
    endRun('opening');
  }
  selected = '';
  displayHouse();
  checkpoint();
}
click('reset', () => reset());
for (const id of ['loft', 'square']) click(id, () => reset(id));

function pupils() {
  while (h.assignments.length < s.apprentices) h.assignments.push(null);
  const list = h.assignments.map((place, i) => {
    const el = document.createElement('button');
    el.textContent = String(i + 1);
    el.dataset.placed = place ? 'yes' : '';
    el.setAttribute('aria-label', place ? W.pupilHere(i + 1, W[place]) : W.pupil(i + 1));
    function placeAt(item) {
      h.assignments[i] = item;
      const places = Object.fromEntries(props.map((k) => [k, h.assignments.filter((v) => v === k).length]));
      if (decision({ type: 'place', places })) {
        audio.paper();
        pupils();
        displayHouse();
        checkpoint();
      }
    }
    el.addEventListener('pointerdown', (e) => {
      if (dragging || !e.isPrimary || e.button !== 0) return;
      dragging = { id: e.pointerId, x: e.clientX, y: e.clientY };
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === dragging?.id) Object.assign(dragging, { x: e.clientX, y: e.clientY });
    });
    el.addEventListener('pointerup', (e) => {
      if (e.pointerId !== dragging?.id) return;
      dragging = null;
      const x = e.clientX / stage.clientWidth,
        y = e.clientY / stage.clientHeight;
      if (x > 0 && x < 1 && y > 0.17 && y < 0.64) placeAt(props[Math.floor(x * 3)]);
    });
    for (const name of ['lostpointercapture', 'pointercancel'])
      el.addEventListener(name, () => {
        dragging = null;
      });
    el.addEventListener('click', (e) => {
      if (!e.detail) placeAt(props[(props.indexOf(place) + 1) % 3]);
    });
    return el;
  });
  $('pupils').replaceChildren(...list);
}
function stats(take) {
  const { steady, release, quiet, score, pictures, passed, caught, lift, pace } = take;
  return {
    steady,
    release,
    quiet,
    score,
    pictures,
    passed,
    caught,
    lift,
    pace,
    verdict: take.verdict,
    problem: take.problem,
    inside: take.inside,
    x: take.path.at(-1)[3],
    habit: habit(take),
  };
}
function verdict(take) {
  return W[take.step === 2 && take.problem ? take.problem : take.verdict];
}
function advice(take) {
  if (!take.caught) return W[take.verdict + 'Hint'];

  if (take.passed) return W.show;
  if (take.problem === 'hold') return W.holdHint;
  if (take.pictures < 7) return W.steerHint;
  return take.fluidity < 0.7 ? W.jerkHint : W.nextTry;
}
function seconds(take) {
  const s = Math.abs(take.lift) / HZ;
  return s ? s.toFixed(s < 0.05 ? 2 : 1) : 0;
}
function timing(take) {
  const line = W.timing(seconds(take), take.lift > 0);
  return take.outside ? W.offRing(line) : line;
}
function learned(source, copy) {
  const style = habit(source);
  if (style === 'early' && copy.lift < 0) return W.sameEarly(seconds(copy));
  if (style === 'late' && copy.lift > 0) return W.sameLate(seconds(copy));
  if (style === 'left' && copy.wobble.bias < 0) return W.sameLeft;
  if (style === 'right' && copy.wobble.bias > 0) return W.sameRight;
  if (style === 'leftDrop' && copy.path.at(-1)[3] < -LIMIT) return W.sameDropLeft;
  if (style === 'rightDrop' && copy.path.at(-1)[3] > LIMIT) return W.sameDropRight;

  if (style === 'centre') return W.sameSteady;
  return W.habits[style];
}
function scoreCard() {
  const practice = g.phase === 'practice';
  const take = g.current;
  hud('kind', verdict(take));
  hud('verdict', practice ? timing(take) : W.total(take.score));
  $('card').dataset.mode = g.phase;
  $('high').hidden = $('scores').hidden = $('factor').hidden = practice;
  $('retry').hidden = false;
  if (!practice) {
    hud('high', h.improved ? W.newBest(h.best.take) : W.best(h.best.take));
    hud('factor', W.factor(take.pictures, 7));
    const parts = [take.steady, take.release, take.quiet];
    const why = [W.aim(Math.floor(100 * take.inside)), timing(take), W.smooth(Math.round(100 * take.fluidity))];
    $('scores').replaceChildren(
      ...parts.map((n, i) => {
        const cell = document.createElement('div'),
          label = document.createElement('span');
        const value = document.createElement('b'),
          reason = document.createElement('p');
        label.textContent = W.parts[i];
        value.textContent = W.outOf(n, [40, 40, 20][i]);
        reason.textContent = why[i];
        cell.append(label, value, reason);
        return cell;
      })
    );
  }
  hud('advice', h.teaching ? W.specialty : practice && take.caught ? W.lift : advice(take));
  hud('go', h.teaching ? W.goHome : practice ? W.next : W.teach);
}
function prompts() {
  const phase = g.phase,
    t = g.t;
  let label = W.steps[g.step],
    line = W.mark,
    tip = '';
  const count = g.set.knocks.filter((k) => k <= t).length;
  const near = g.step && t >= g.set.first - 120;
  const playing = phase === 'hold' || phase === 'ready';
  const inDrop = phase === 'drop' && t < IMPACT;
  $('cues').dataset.beat = g.step && (((playing || phase === 'copy') && near) || inDrop) ? 'yes' : '';
  if (playing) {
    if (g.step) line = t && t < 180 && g.step === 1 ? W.keep : W.lift;
    if (phase === 'ready') {
      if (g.path.length) {
        line = earlyLift ? W.interrupted : W.regrip;
        tip = g.step ? W.lift : W.mark;
      } else tip = W.ready;
    } else if (count) {
      line = t > g.set.third + g.set.tolerance ? W.now : W.count[count - 1];
    } else if (near) {
      line = W.countIn;
      tip = W.close;
    } else {
      const x = g.path.at(-1)[3];
      tip = Math.abs(x) > LIMIT ? (x < 0 ? W.right : W.left) : t < 4 * HZ ? W.wind : W.flame;
    }
  } else if (phase === 'handoff') {
    label = W.handoff;
    line = W.habits[habit(g.current)];
  } else if (phase === 'copy') {
    label = W.follows;
    line = count ? W.copyCount[count - 1] : near ? W.nell : W.habits[habit(g.current)];
  } else if (phase === 'drop') {
    if (g.copy) label = W.copy;
    const take = g.copy || g.current;
    line = verdict(take);
    if (g.copy) tip = learned(g.current, g.copy);
    else if (!take.caught) tip = advice(take);
  } else if (phase === 'echo') {
    label = '';
    line = t >= echoedAt(g) ? W.reply : '';
    if (t > echoedAt(g) + 33) tip = W.inside;
  } else if (phase === 'window') {
    line = learned(g.current, g.copy);
    label = '';
  }
  $('cues').hidden = !playing && !['handoff', 'copy', 'drop', 'echo', 'window'].includes(phase);
  if (h.teaching) label = W.classReady;
  if (g.mode === 'production' || g.mode === 'trick') {
    const prod = g.mode === 'production';
    label = prod ? W.route(g.index + 1, g.set.route.passages, g.streak, Math.floor(g.work)) : W.trick;
    if (playing && !near) {
      line = g.phase === 'ready' ? W.resumeWindow : g.rest && prod && g.bank ? W.rest : W.window;
      if (g.lastBeat && t - g.lastBeat.at < 42) tip = g.lastBeat.ok ? W.steadyNow : W.broke;
    }
    if (g.bank && g.phase === 'ready') {
      show('bank', true);
      hud('bank', W.bank(Math.floor(g.work)));
      tip = '';
    } else show('bank', false);
  }
  $('tip').hidden = !tip;
  $('part').hidden = !label;
  $('skip').hidden = phase !== 'copy' || !canSkip();
  if (!$('skip').hidden) hud('skip', t < g.set.first - HZ ? W.skip : W.skipLate);
  hud('part', label);
  hud('line', line);
  hud('tip', tip);
}
function canSkip() {
  return g.t < g.copy.path.length - HZ && (g.t < g.set.first - HZ || g.t > g.set.third + HZ);
}
function resultCard() {
  const prod = result.mode === 'production',
    n = Math.floor(result.banked);
  $('card').dataset.mode = 'result';
  for (const id of ['high', 'factor', 'scores', 'retry']) show(id, true);
  hud(
    'kind',
    prod
      ? W.streak(result.streak, result.hits, result.attempts)
      : result.band
        ? W.trickWon(result.band)
        : W.noBand
  );
  hud('verdict', prod ? W.banked(n) : W.total(result.take ? moon.unpack(result.take).score : 0));
  hud('high', W.best(Math.floor(h.best[result.mode])));
  hud('factor', prod ? W.recordLater : h.earned ? W.stars(h.earned) : W.starsBest(s.stars, s.bands[0]));
  $('scores').replaceChildren(
    ...Object.values(result.parts).map((value, i) => {
      const cell = document.createElement('div'),
        b = document.createElement('b'),
        label = document.createElement('span');
      label.textContent = (prod ? W.productionParts : W.parts)[i];
      b.textContent = W.pct(Math.round(value * 100));
      cell.append(label, b);
      return cell;
    })
  );
  hud('advice', prod ? (h.replaced ? W.betterShow : W.productionHelp) : W.bandTip);
  hud('go', W.goHome);
}
function showScreen() {
  show('title', title);
  const home = h.screen === 'house' && !title;
  const report = h.screen === 'result' && !title;
  const score = !title && h.screen === 'play' && sim.done();
  stage.inert = title || home || report;
  g.pupils = h.teaching;
  stage.dataset.hold = title ? '' : home ? 'house' : g.phase;
  show('house', home);
  show('card', report || score);
  show('returning', !!away && !home);
  if (away && !home) {
    hud('returning', away);
    cue('away');
  }
  for (const id of ['skip', 'bank', 'tip', 'cues']) show(id, false);
  if (title) {
    show('meter', false);
    return;
  }
  if (home || report) {
    ghost = moon.replay(selectedTake());
    if (home) {
      pupils();
      displayHouse();
    } else resultCard();
  } else {
    if (score) scoreCard();
    else prompts();
  }
  if (houseMode !== (home || report)) install();
  else renderer.resize();
  updateMeter(view(s));
  checkpoint();
}
function play(mode, again = false) {
  startRun();
  clearGrip();
  preview = null;
  selected = '';
  const repeatPractice = again && mode === 'learn' && g.step === 1;
  const set = mode === 'production' ? moon.sets(s.seed, again ? Math.max(1, h.n) : h.n + 1, s.venue) : null;
  h.mode = mode;
  h.screen = 'play';
  sim = moon.create({ mode, seed: s.seed, set, pace: options.pace, practice: repeatPractice });
  g = sim.view();
  audio.paper();
  showScreen();
}
function home() {
  clearGrip();
  audio.cancel();
  preview = null;
  selected = '';
  h.screen = 'house';
  h.copy = null;
  h.age = 0;
  h.teaching = false;
  if (s.reveals.length) act(s, { type: 'reveal', job: 1 });
  if (away) cue('away');
  showScreen();
}
function keep(t) {
  if (!validate(t)) return false;
  const before = selectedTake();
  if (before && (!t.passed || (before.passed && quality(t.parts) <= quality(before.parts)))) return false;
  // The completed lesson is required even if the first real drop missed.
  // Nell forgives that drop. She still shows its exact timing on the rod.
  const parts = Object.values(t.parts);
  if (!act(s, { type: 'take', job: 1, parts, taught: !before, style: [clamp(t.style.bias, -1, 1)] }))
    return false;
  const j = s.jobs[0];
  h.library[j.last.id] = t;
  act(s, { type: 'assign', job: 1, id: j.last.id });
  for (const id of Object.keys(h.library)) if (!j.takes.some((t) => String(t.id) === id)) delete h.library[id];
  return true;
}
function teach() {
  const t = sim.result().take;
  h.copy = t;
  h.age = 0;
  sim = moon.replay(t);
  g = sim.view();
  h.screen = 'replay';
  reveal('copy');
  audio.paper();
  showScreen();
}
function finish() {
  const r = sim.result();
  audio.cancel();
  if (h.mode === 'production' || h.mode === 'trick') {
    if (h.mode === 'production') {
      h.n = Math.max(h.n, g.set.route.n);
      const { seconds, work, streak, banked, hits, attempts, passed, parts } = r;
      act(s, { type: 'production', job: 1, seconds, streak, banked });
      event('production', { job: 1, n: h.n, seconds, work, streak, banked, hits, attempts, passed, parts });
      h.replaced = !!r.take && keep(r.take);
      if (h.replaced) {
        cue('better');
        h.best.take = Math.max(h.best.take, moon.unpack(r.take).score);
      }
      h.best.production = Math.max(h.best.production, work);
    } else {
      const old = s.stars;
      if (r.band) act(s, { trick: 1, band: r.band });
      h.earned = s.stars - old;
      if (r.band) reveal('stars');
      event('trick', { job: 1, band: r.band, earned: h.earned, parts: r.parts });
      h.best.trick = Math.max(h.best.trick, g.current.score);
    }
    result = r;
    h.screen = 'result';
  }
  showScreen();
}
function beginGame() {
  title = false;
  if (saved) returnFrom(loadedAt);
  audio.start();
  startRun();
  if (h.screen === 'play' || h.screen === 'replay') g = sim.view();
  if (away && h.screen === 'house') cue('away');
  last = null;
  showScreen();
}
click('begin', beginGame);
click('perform', () => play('production'));
click('retake', () => play('take'));
click('trick', () => play('trick'));
click('bank', () => {
  if (!sim.done() && g.bank) {
    sim.step({ key: 'bank' });
    if (sim.done()) finish();
  }
});
click('go', () => {
  if (h.teaching) {
    const t = sim.result().take;
    if (t?.passed) keep(t);
    event('class', { job: 1, passed: !!t?.passed });
    home();
  } else if (h.screen === 'result') home();
  else if (h.mode === 'learn') play('take');
  else teach();
});
click('skip', () => {
  if (h.screen === 'replay') {
    const t = g.t;
    sim.step({ key: 'skip' });
    h.age += g.t - t;
    audio.cancel();
    prompts();
    checkpoint();
  }
});
click('retry', () => {
  event('retry', { job: 1, mode: h.mode });
  play(h.mode, true);
});
function clearGrip() {
  const old = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof old === 'number' && stage.hasPointerCapture(old)) stage.releasePointerCapture(old);
}
function begin(id, x) {
  if (title || sheet.open || h.screen !== 'play' || g.phase !== 'ready' || pointer !== null) return;
  pointer = id;
  earlyLift = false;
  edge = trim = 0;
  previousX = origin = x;
  hand = base = g.path.at(-1)?.[2] ?? 0;
  audio.start();
  audio.paper();
  show('bank', false);
}
function interrupt() {
  clearGrip();
  sim.pause?.();
  audio.cancel();
  if (!title && h.screen === 'play' && !sim.done()) prompts();
  checkpoint();
}
const travel = (dx) => (0.9 * dx) / radius(stage.clientWidth, stage.clientHeight);
const limit = () => (g.set.route ? 5 : 3.5);
const aim = (v) => {
  hand = clamp(v + trim, -limit(), limit());
};
stage.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || pointer !== null) {
    e.stopImmediatePropagation();
    return;
  }
  advance(e.timeStamp);
  begin(e.pointerId, e.clientX);
  if (pointer === e.pointerId) stage.setPointerCapture(e.pointerId);
});
stage.addEventListener('pointermove', (e) => {
  if (pointer !== e.pointerId || e.clientX === previousX) return;
  advance(e.timeStamp);
  edge =
    e.clientX <= 10 && e.clientX < previousX
      ? -1
      : e.clientX >= stage.clientWidth - 10 && e.clientX > previousX
        ? 1
        : 0;
  previousX = e.clientX;
});
const steer = drag(stage, {
  playing: () => pointer !== null && pointer !== 'key',
  paused: () => false,
  from: () => base,
  travel,
  settle: 0,
  aim,
  mouse: (e) => {
    if (pointer === e.pointerId) aim(base + travel(e.clientX - origin));
  },
});
for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
  stage.addEventListener(name, (e) => {
    if (pointer !== e.pointerId) return;
    if (name !== 'pointerup') {
      interrupt();
      return;
    }
    advance(e.timeStamp);
    aim(base + travel(e.clientX - origin));
    clearGrip();
  });
stage.addEventListener('contextmenu', (e) => e.preventDefault());
function openSheet() {
  if (sheet.open) return;
  interrupt();
  audio.stop();
  show('leave', s.completed && h.screen !== 'house' && !title);
  show('paceHint', !title);
  sheet.showModal();
}
function closeSheet() {
  sheet.close();
  last = null;
  if (!title) audio.start();
  $('settings').blur();
  draw();
}
click('settings', openSheet);
click('back', closeSheet);
sheet.addEventListener('cancel', (e) => {
  e.preventDefault();
  closeSheet();
});
click('leave', () => {
  closeSheet();
  home();
});
function startFresh() {
  if ((saved || s.completed) && !confirm(W.resetAsk)) return;
  endRun('restart');
  awayEvents = [];
  if (sheet.open) closeSheet();
  h = fresh();
  s = h.company;
  away = '';
  moment = '';
  saved = false;
  title = false;
  audio.start();
  play('learn');
}
click('fresh', startFresh);
click('restart', startFresh);
onLeave(() => {
  if (title) return;
  if (document.hidden && hiddenAt === null) hiddenAt = Date.now();
  interrupt();
  audio.stop();
  last = null;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden || title || hiddenAt === null) return;
  returnFrom(hiddenAt);
  hiddenAt = null;
  last = null;
  if (!sheet.open) audio.start();
  if (away) {
    cue('away');
    if (h.screen === 'house') displayHouse();
    else {
      hud('returning', away);
      show('returning', true);
    }
  }
  checkpoint();
});
addEventListener('focus', () => {
  if (!title && !sheet.open && !document.hidden) audio.start();
});
addEventListener('pagehide', () => endRun('leave'));
const action = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? closeSheet() : openSheet();
    return;
  }
  if (sheet.open) return;
  if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if (title) beginGame();
    else if (h.screen === 'house') {
      if (preview) stopPreview(true);
      else if (selected) $(selected === 'tour' ? 'loft' : 'reset').click();
      else play('production');
    } else if (!$('card').hidden) $('go').click();
    else if (!$('skip').hidden) $('skip').click();
    else if (g.phase === 'ready') begin('key', 0);
  } else if (pointer === 'key' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.key);
  if (pointer === 'key' && action(e)) clearGrip();
});
function animate() {
  const phase = g.phase,
    step = g.step;
  if (h.screen === 'replay') {
    h.age++;
    sim.step();
    if (sim.done()) {
      const changed = keep(h.copy);
      event('promotion', { job: 1, changed, quality: quality(h.copy.parts) });
      home();
      return;
    }
  } else {
    if (sim.done() || (phase === 'ready' && pointer === null)) return;
    if (pointer === 'key') aim(hand + 0.075 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))));
    else if (pointer !== null && edge) {
      const before = hand;
      hand = clamp(hand + edge * 0.045, -limit(), limit());
      trim += hand - before;
    }
    sim.step({ x: 0.5 + hand / 10, y: 0.5, down: pointer !== null });
    if (g.step !== step) {
      origin = previousX;
      hand = base = trim = edge = 0;
      steer.rebase();
    }
    if (phase === 'hold' && g.phase === 'ready') {
      earlyLift = true;
      audio.cancel();
    }
    if (phase === 'hold' && g.phase === 'drop') {
      audio.paper();
      const t = g.current;
      event('take', { job: 1, mode: h.mode, ...stats(t) });
      if (h.mode === 'take') {
        reveal('knock');
        h.improved = h.best.take > 0 && t.score > h.best.take;
        h.best.take = Math.max(h.best.take, t.score);
      }
    }
    if (sim.done()) {
      finish();
      return;
    }
  }
  if (g.phase === 'hold' || g.phase === 'copy') {
    if (g.set.gusts.some((v) => v.at === g.t + 18)) audio.gust();
    if (g.lastBeat?.at === g.t) {
      if (g.lastBeat.ok) audio.note(Math.min(3, Math.floor(g.streak / 3)));
      else audio.paper();
    }
  } else if (g.phase === 'drop') {
    if (g.t === IMPACT) {
      audio.cancel();
      if ((g.copy || g.current).caught) audio.knock(true);
      else audio.paper();
    }
    if (h.mode === 'take' && !g.copy && h.improved && g.t >= 32 && (g.t - 32) % 10 === 0)
      audio.note((g.t - 32) / 10);
  } else if (g.phase === 'echo' && g.t === echoedAt(g)) audio.echo();
  else if (g.phase === 'window' && g.t === 55) audio.paper();
  if (phase !== g.phase || step !== g.step) {
    stage.dataset.hold = g.phase;
    prompts();
    checkpoint();
  } else if (g.t % 3 === 0 || g.set.knocks.includes(g.t)) prompts();
}
function tick() {
  ticks++;
  if (s.completed) {
    const boundary = s.pulse + 1 / 60 >= 300 - 1e-8;
    const previous = boundary
      ? [s.encores, s.tours, s.schools, s.jobs[0].rehearsal.openings, ...Object.values(s.gear)]
      : null;
    step(s, 1 / 60);
    if (boundary) {
      const now = [s.encores, s.tours, s.schools, s.jobs[0].rehearsal.openings];
      for (const [i, tier] of now.entries())
        if (tier > previous[i]) {
          event('reset', { type: resets[i], tier, auto: true });
          cue(resets[i]);
        }
      for (const [i, item] of props.entries())
        if (s.gear[item] > previous[4 + i]) event('purchase', { item, tier: s.gear[item], auto: true });
    }
  }
  if (!sheet.open) {
    age += 1 / 60;
    if (moment === 'encore' && [60, 78, 93, 105].includes(Math.round(age * 60)))
      audio.note([60, 78, 93, 105].indexOf(Math.round(age * 60)));
    if (moment && age > (moment === 'away' ? 5 : 2.35)) {
      if (moment === 'away') {
        away = '';
        show('returning', false);
      }
      moment = '';
    }
    if (houseMode) {
      ghost.step();
      const pose = ghost.view();
      if (pose.phase === 'drop' && pose.t === IMPACT) audio.knock(true);
      if (pose.phase === 'echo') ghost = moon.replay(h.library[preview] ?? selectedTake());
      if (h.screen === 'house' && ticks % 12 === 0) displayHouse();
    } else animate();
  }
  if (ticks % 15 === 0 && s.completed && h.screen !== 'house') {
    const v = view(s);
    progress(v);
    updateMeter(v);
  }
  if (ticks % 180 === 0) checkpoint();
}
function advance(ms) {
  if (!Number.isFinite(ms) || document.hidden || title) return;
  if (last === null) last = ms;
  const delta = Math.max(0, ms - last);
  last += delta;
  if (delta > 500) {
    offline(s, delta / 1000);
    interrupt();
    return;
  }
  debt += delta * 60;
  while (debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function frame(now) {
  advance(now);
  if (!document.hidden && !sheet.open) {
    if (!title && !houseMode) {
      if (g.phase === 'hold' || g.phase === 'copy') audio.rhythm(g.set, g.t + debt / 1000);
      else if (g.phase === 'drop' && g.t < IMPACT)
        audio.rhythm(g.set, (g.copy || g.current).path.length - 1 + g.t + debt / 1000);
    }
    draw();
  }
  requestAnimationFrame(frame);
}
install();
showScreen();
requestAnimationFrame(frame);
