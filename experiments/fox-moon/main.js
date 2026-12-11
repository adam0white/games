import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { readJson, writeJson } from '../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { drag } from '../kit/drag.js';
import { playZoom } from '../kit/zoom.js';
import { keyBoard } from '../kit/keys.js';
import { version, HZ, IMPACT, create, restore, save, clamp, grip, lift, tick, primary, retry, pause, echoedAt } from './sim.js';
import { words as W } from './text.js';
import { makeSound } from './sound.js';
import { radius } from './looks/theatre.js';
import * as a from './looks/a.js';
import * as b from './looks/b.js';

const looks = { a, b };
const $ = id => document.getElementById(id);
const stage = $('stage'), sheet = $('sheet');
const rec = lab('fox-moon', { version, notice: 'b' });
const system = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings('fox-moon', {
  look: { values: Object.keys(looks), def: 'a' },
  sound: { values: ['on', 'off'], def: 'on' },
  motion: { values: ['full', 'reduced'], live: true, def: () => system.matches ? 'reduced' : 'full' },
  pace: { values: ['standard', 'gentler'], def: 'standard' }
}, { rec });
const key = 'fox-moon:run:v1';
const saved = restore(readJson(key));
const g = saved ?? create();
const view = { g, title: true, reduced: false };
let options, renderer, shown, pointer = null, hand = 0, base = 0, origin = 0;
let previousGrip = null, edge = 0, trim = 0, previousX = 0;
let time = 0, last = 0, accumulated = 0;
const keys = new Set();
const audio = makeSound(() => options.sound === 'on');
const hud = (id, text) => {
  const el = $(id);
  if (el.textContent !== text) el.textContent = text;
};
document.title = W.title;
for (const id of ['place', 'options', 'back', 'fallback', 'restart']) hud(id, W[id]);
hud('lead', W.titleLead);
hud('last', W.titleLast);
hud('begin', saved ? W.resume : W.begin);
hud('version', W.build(version));
hud('paceHint', W.nextPace);
hud('retry', W.again);
hud('alert', W.storage);
$('settings').setAttribute('aria-label', W.settings);
stage.setAttribute('aria-label', W.stage);
stage.setAttribute('role', 'application');
playZoom({ surface: '#stage' });
keyBoard(stage, () => W.keys);
rec.notice($('notice'));
rec.toggle($('recording'));
const requested = new URLSearchParams(location.search).get('look');
if (Object.hasOwn(looks, requested)) prefs.set('look', requested);
options = prefs.snapshot();
view.reduced = options.motion === 'reduced';

function install(name) {
  renderer?.dispose();
  renderer = looks[name];
  const canvas = document.createElement('canvas');
  stage.replaceChildren(canvas);
  shown = name;
  try {
    if (renderer.init(canvas) === false) return fallback();
    renderer.resize();
    $('fallback').hidden = true;
  } catch (e) {
    if (name === 'a') throw e;
    fallback();
  }
}
function fallback() {
  install('a');
  prefs.set('look', 'a');
  $('fallback').hidden = false;
}
function draw() {
  try {
    if (renderer.draw(view, time) === false && shown !== 'a') fallback();
  } catch (e) {
    if (shown === 'a') throw e;
    fallback();
  }
}
const redraw = prefs.panel($('choices'), {
  label: id => W[id], name: (_, value) => W[value],
  onChange(id) {
    options = prefs.snapshot();
    view.reduced = options.motion === 'reduced';
    if (id === 'look' && shown !== options.look) install(options.look);
    if (id === 'sound') {
      if (options.sound === 'on') { audio.start(); audio.knock(); }
      else audio.stop();
    }
    draw();
  }
});
system.addEventListener('change', () => {
  options = prefs.snapshot();
  view.reduced = options.motion === 'reduced';
  redraw();
});
install(options.look);
addEventListener('resize', () => { renderer.resize(); draw(); });

function checkpoint() {
  if (!view.title) $('alert').hidden = writeJson(key, save(g));
}
function stats(take) {
  const { steady, release, quiet, score, pictures, passed, caught, lift, pace } = take;
  return { steady, release, quiet, score, pictures, passed, caught, lift, pace };
}
function start() {
  rec.start({ version, ...prefs.snapshot(), step: g.step + 1, attempt: g.attempts + 1 });
}
function verdict(take) {
  if (take.caught) return W.caught;
  if (Math.abs(take.lift) <= g.set.tolerance) return W.wide;
  return take.lift < 0 ? W.early : W.late;
}
function scoreCard() {
  const end = g.phase === 'end', practice = g.phase === 'practice';
  const take = end ? g.chosen : g.current;
  const status = verdict(take);
  hud('kind', end ? W.audience : practice ? W.practice : W.result(status, take.pictures));
  hud('verdict', practice ? status : W.total(take.score));
  $('high').hidden = $('scores').hidden = practice;
  $('retry').hidden = end;
  if (!practice) {
    hud('high', !end && g.improved ? W.newBest : W.best(g.best.score));
    const parts = [take.steady, take.release, take.quiet];
    $('scores').replaceChildren(...parts.map((n, i) => {
      const cell = document.createElement('div'), label = document.createElement('span'), value = document.createElement('b');
      label.textContent = W.parts[i];
      value.textContent = W.outOf(n, [40, 40, 20][i]);
      cell.append(label, value);
      return cell;
    }));
  }
  const note = g.chosen !== g.current ? W.kept : g.previous ? W.better : '';
  hud('advice', end ? [note, W.bird].filter(Boolean).join(' ') :
    practice ? (take.caught ? W.you : W.lift) : W.aim);
  hud('go', end ? W.retake : W.next);
}
function prompts() {
  const phase = g.phase, t = g.t;
  let label = W.steps[g.step], line = W.mark, tip = '';
  const count = g.set.knocks.filter(k => k <= t).length;
  const near = g.step && t >= g.set.first - 120;
  const playing = phase === 'hold' || phase === 'ready';
  if (playing) {
    if (g.step && (!t || near || phase === 'ready')) line = W.lift;
    if (phase === 'ready') tip = previousGrip !== null ? W.rest : g.path.length ? W.regrip : W.ready;
    else if (count) {
      line = t > g.set.third + 22 ? W.now : W.count[count - 1];
    } else if (near) tip = W.close;
    else {
      const x = g.path.at(-1)[3];
      tip = Math.abs(x) > 0.85 ? (x < 0 ? W.right : W.left) :
        !g.step && t > 240 && t < 520 ? W.wind : W.flame;
    }
  } else if (phase === 'handoff') {
    label = W.copy;
    line = W.handoff;
  } else if (phase === 'copy') {
    label = W.copy;
    line = count ? W.copyCount[count - 1] : W.learns;
  } else if (phase === 'drop') {
    if (g.copy) label = W.copy;
    line = t < IMPACT ? '' : (g.copy || g.current).caught ? W.caught : W.dropped;
  } else if (phase === 'echo') {
    label = '';
    line = t >= echoedAt(g) ? W.reply : '';
    if (t > echoedAt(g) + 33) tip = W.inside;
  }
  $('cues').hidden = !playing && !['handoff', 'copy', 'drop', 'echo'].includes(phase);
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
function show() {
  $('title').hidden = !view.title;
  stage.inert = view.title;
  stage.dataset.hold = view.title ? '' : g.phase;
  if (view.title) return;
  $('card').hidden = !['practice', 'score', 'end'].includes(g.phase);
  if (!$('card').hidden) scoreCard();
  prompts();
  checkpoint();
}
function changed(from) {
  if (from === 'hold') {
    if (g.phase === 'ready' && g.step === 1 && !g.path.length) previousGrip = pointer;
    clearGrip();
    if (g.phase === 'drop') {
      audio.paper();
      rec.event('take', { step: g.step + 1, ...stats(g.current) });
    } else if (g.step === 1 && !g.path.length) {
      audio.knock();
    }
  }
  if (g.phase === 'handoff') {
    audio.paper();
    rec.event('promotion', { ...stats(g.current), copy: stats(g.copy) });
  }
  if (g.phase === 'drop' && g.copy) audio.paper();
  if (g.phase === 'end') {
    const result = { ...stats(g.chosen), attempts: g.attempts, replaced: g.chosen === g.current };
    rec.event('end', result);
    rec.end('window', result);
  }
  show();
}
function next(again = false) {
  audio.start();
  if (view.title) {
    start();
    view.title = false;
    audio.paper();
    if (g.phase === 'end') rec.end('resume', stats(g.chosen));
    show();
    return;
  }
  const from = g.phase;
  if (from === 'end') start();
  if (again || from === 'end') rec.event('retry', { step: g.step + 1, ...stats(g.current) });
  if (again) retry(g, options.pace);
  else primary(g, options.pace);
  changed(from);
}
for (const id of ['begin', 'go', 'skip']) $(id).addEventListener('click', () => next());
$('retry').addEventListener('click', () => next(true));

// Keep the same grip through canvas swaps. A cancelled drag freezes the
// current frame. Only a deliberate up can release the moon.
function begin(id, x) {
  if (view.title || sheet.open || g.phase !== 'ready' || pointer !== null) return;
  pointer = id;
  previousGrip = null;
  edge = trim = 0;
  previousX = origin = x;
  base = hand = g.path.at(-1)?.[2] ?? 0;
  grip(g, options.pace);
  audio.start();
  audio.paper();
  accumulated = 0;
  last = performance.now();
  show();
}
function clearGrip() {
  const old = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof old === 'number' && stage.hasPointerCapture(old)) stage.releasePointerCapture(old);
}
function release(cancel) {
  if (cancel) pause(g);
  else lift(g, hand);
  changed('hold');
}
stage.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button !== 0 || pointer !== null || g.phase !== 'ready') {
    e.stopImmediatePropagation();
    return;
  }
  begin(e.pointerId, e.clientX);
  if (pointer === e.pointerId) stage.setPointerCapture(e.pointerId);
});
const travel = dx => 1.24 * dx / radius(stage.clientWidth, stage.clientHeight);
stage.addEventListener('pointermove', e => {
  if (pointer !== e.pointerId) return;
  // Continue a drag at either screen edge, retaining the new centre when
  // the player turns back. A stationary press never starts steering.
  if (e.clientX === previousX) return;
  edge = e.clientX <= 10 && e.clientX < previousX ? -1 :
    e.clientX >= stage.clientWidth - 10 && e.clientX > previousX ? 1 : 0;
  previousX = e.clientX;
});
const steer = drag(stage, {
  playing: () => pointer !== null && pointer !== 'key' && g.phase === 'hold',
  paused: () => false, from: () => base, travel, settle: 0,
  aim: v => { hand = clamp(v + trim, -3.5, 3.5); },
  mouse(e) { if (pointer === e.pointerId) hand = clamp(base + trim + travel(e.clientX - origin), -3.5, 3.5); }
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  stage.addEventListener(type, e => {
    if (pointer !== e.pointerId) return;
    if (type === 'pointerup') hand = clamp(base + trim + travel(e.clientX - origin), -3.5, 3.5);
    release(type !== 'pointerup');
  });
}
stage.addEventListener('contextmenu', e => e.preventDefault());
function rested(id) {
  if (previousGrip !== id) return;
  previousGrip = null;
  prompts();
}
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, e => rested(e.pointerId));

function openSheet() {
  if (sheet.open) return;
  if (pointer !== null) release(true);
  audio.stop();
  $('restart').hidden = !g.chosen;
  $('paceHint').hidden = !(g.path.length || g.copy);
  sheet.showModal();
  checkpoint();
}
function closeSheet() {
  sheet.close();
  last = performance.now();
  if (!view.title) audio.start();
  if (document.activeElement === $('settings')) $('settings').blur();
  show();
}
$('settings').addEventListener('click', openSheet);
$('back').addEventListener('click', closeSheet);
sheet.addEventListener('cancel', e => { e.preventDefault(); closeSheet(); });
$('restart').addEventListener('click', () => {
  const { best, chosen, previous, attempts } = g;
  const fresh = view.title || g.phase === 'end';
  Object.assign(g, create(options.pace, g.seed), { best, chosen, previous, attempts });
  if (fresh) start();
  rec.event('retry', { step: 1, attempts });
  view.title = false;
  closeSheet();
});
onLeave(() => {
  previousGrip = null;
  if (pointer !== null) release(true);
  checkpoint();
  audio.stop();
  if (!view.title && !sheet.open && ['handoff', 'copy', 'drop', 'window', 'echo'].includes(g.phase)) openSheet();
});
const action = e => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', e => {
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
    if (!view.title && g.phase === 'ready') begin('key', 0);
    else if (view.title || !$('card').hidden || !$('skip').hidden) next();
  } else if (pointer === 'key' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', e => {
  keys.delete(e.key);
  if (action(e)) rested('key');
  if (pointer === 'key' && action(e)) release(false);
});

function advance() {
  const phase = g.phase;
  if (pointer === 'key') {
    const direction = Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'));
    hand = clamp(hand + direction * 0.075, -3.5, 3.5);
  } else if (pointer !== null && edge) {
    const old = hand;
    hand = clamp(hand + edge * 0.067, -3.5, 3.5);
    trim += hand - old;
  }
  tick(g, hand);
  if (g.phase !== phase) return changed(phase);
  if (phase === 'hold' || phase === 'copy') {
    if (g.set.knocks.includes(g.t)) audio.knock();
    if (g.set.gusts.some(v => v.at === g.t + 18)) audio.gust();
    if (g.t % 120 === 0) checkpoint();
    if (g.t % 3 === 0 || g.set.knocks.includes(g.t)) prompts();
  } else if (phase === 'drop') {
    const take = g.copy || g.current;
    if (g.t < IMPACT && g.set.knocks.includes(take.path.length - 1 + g.t)) audio.knock();
    if (g.t === IMPACT) {
      if (take.caught) audio.knock(true);
      else audio.paper();
      prompts();
    }
    if (g.step === 2 && !g.copy && g.improved && g.t >= 32 && (g.t - 32) % 10 === 0) audio.note((g.t - 32) / 10);
  } else if (phase === 'echo') {
    if (g.t === echoedAt(g)) audio.echo();
    prompts();
  } else if (phase === 'window' && g.t === 55) audio.paper();
}
function frame(now) {
  const dt = last ? clamp((now - last) / 1000, 0, 0.1) : 0;
  last = now;
  if (!document.hidden && !sheet.open) {
    time += dt;
    if (!view.title) {
      accumulated += dt * HZ;
      while (accumulated >= 1) { advance(); accumulated--; }
    }
    draw();
  }
  requestAnimationFrame(frame);
}
show();
requestAnimationFrame(frame);
