import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { keyBoard, arrow } from '../../../kit/keys.js';
import { drag } from '../../../kit/drag.js';
import { playZoom } from '../../../kit/zoom.js';
import { quality } from '../../take.js';
import { makeSound } from '../../sound.js';
import { create, replay, sets, unpack, primary } from './rules.js';
import { clamp } from './street.js';
import { mount } from './view.js';
import { captions, words as W } from './text.js';

// Offline preview only. The host owns the lab recorder and fox:run:v1.
const key = 'fox:street:demo:v1';
const $ = (id) => document.getElementById(id);
const board = $('board'),
  menu = $('mode'),
  sheet = $('sheet');
let canvas = $('stage');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:street:demo:' + id,
  live: id === 'motion',
});
const prefs = settings('fox', {
  sound: option('sound', ['on', 'off']),
  look: option('look', ['a', 'b', 'c'], 'b'),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
  example: option('example', ['calm', 'wide']),
});
const audio = makeSound(() => prefs.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const modeOf = (value) => (value.startsWith('production') ? 'production' : value);
const number = (value) => Number(value.slice(10)) || 1;
const sample = () =>
  prefs.get('example') === 'wide'
    ? {
        moon: { amplitude: 0.71, hz: 0.77 },
        bird: { width: 0.89 },
        bite: { reach: 6 },
        call: { offset: 11 },
        lamp: { side: -0.16, shake: 0.42, distance: 0.77 },
      }
    : { moon: { amplitude: 0.12, hz: 0.33 }, bird: { width: 0.42 }, bite: { reach: -24 } };
let sim,
  choice,
  renderer,
  lastTake,
  last,
  best = {},
  pointer = null,
  point = {},
  debt = 0,
  paused = false,
  done = false;
let sampled = true,
  replayItem,
  usingGL = false,
  fallback = false;
const query = new URLSearchParams(location.search);
if (query.has('look')) prefs.set('look', query.get('look'));
if (query.has('example')) prefs.set('example', query.get('example'));
document.title = W.title;
for (const id of ['name', 'version', 'again', 'go', 'controls', 'back', 'fallback'])
  $(id).textContent = W[id];
$('shortcut').textContent = W.keys;
menu.setAttribute('aria-label', W.choose);
board.setAttribute('aria-label', W.stage);
for (const entry of choices) {
  const el = document.createElement('option');
  el.value = entry;
  el.textContent = W.mode[modeOf(entry)] + (modeOf(entry) === 'production' ? ' ' + number(entry) : '');
  menu.append(el);
  if (entry === 'replay') replayItem = el;
}
playZoom({ surface: '#board' });
keyBoard(board, () => W.keys).el.hidden = true;

function fresh() {
  const next = document.createElement('canvas');
  next.id = 'stage';
  if (canvas.replaceWith) {
    canvas.replaceWith(next);
    canvas = next;
  }
}
function fit(failed = false) {
  renderer?.dispose();
  const opt = prefs.snapshot();
  if (failed) fallback = true;
  const look = fallback ? 'a' : opt.look;
  if (usingGL || look === 'c') fresh();
  usingGL = look === 'c';
  $('fallback').hidden = !fallback;
  try {
    renderer = mount(canvas, { ...opt, look, sound: audio });
  } catch (err) {
    if (!usingGL) throw err;
    renderer = null;
    fit(true);
  }
}
function save() {
  writeJson(key, {
    version: W.version,
    choice,
    scene: sim.checkpoint?.() ?? null,
    age: sim.view().tickCount,
    lastTake,
    best,
  });
}
function drop() {
  const id = pointer;
  pointer = null;
  steer.reset();
  if (typeof id === 'number' && board.hasPointerCapture(id)) board.releasePointerCapture(id);
}
function begin(value, saved) {
  drop();
  choice = menu.value = choices.includes(value) && (value !== 'replay' || lastTake) ? value : 'learn';
  menu.blur();
  $('card').hidden = true;
  replayItem.disabled = !lastTake;
  done = paused = false;
  last = null;
  debt = 0;
  if (choice === 'replay') {
    sim = replay(lastTake, sets(lastTake.seed, 10, 'square'));
    if (Number.isInteger(saved?.age)) for (let t = 0; t < saved.age && !sim.done(); t++) sim.step();
  } else {
    const checkpoint = saved?.scene;
    if (checkpoint && (checkpoint.mode !== modeOf(choice) || checkpoint.set?.n !== number(choice)))
      throw Error();
    sim = create({
      mode: modeOf(choice),
      set: sets(12, number(choice)),
      inherit: sample(),
      pace: prefs.get('pace'),
      ...checkpoint,
      checkpoint,
    });
  }
  if (!renderer) fit();
  if (sim.done()) report();
  else save();
}
function report() {
  done = true;
  drop();
  const r = sim.result(),
    score = Math.round(100 * quality(r.parts));
  if (r.take) lastTake = r.take;
  replayItem.disabled = !lastTake;
  $('card').hidden = false;
  $('action').hidden = true;
  best[choice] = Math.max(score, best[choice] || 0);
  const verdict =
    r.mode === 'production'
      ? W.paid(r.banked)
      : r.mode === 'trick'
        ? W.stars(r.band)
        : r.passed
          ? W.clear
          : W.practice;
  $('score').textContent = [verdict, score, W.best(best[choice])].join(' · ');
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([id, n]) => {
      const el = document.createElement('span');
      el.textContent = W.parts[id] + ' ' + Math.round(100 * n);
      return el;
    })
  );
  $('tip').textContent = W.tip[r.tip];
  save();
}
function pause() {
  drop();
  sim.pause?.();
  paused = true;
  last = null;
  debt = 0;
  audio.stop();
  save();
}
function resume() {
  paused = false;
  last = null;
  audio.start();
}
function options() {
  pause();
  sheet.showModal();
}
const redraw = prefs.panel($('prefs'), {
  label: (id) => W[id],
  name: (_, v) => W[v],
  onChange(id) {
    if (id === 'sound') {
      if (prefs.get('sound') === 'on') {
        audio.start();
        audio.knock();
      } else audio.stop();
    }
    if (id === 'look') fallback = false;
    if (id === 'look' || id === 'motion') fit();
  },
});
system.addEventListener('change', () => {
  redraw();
  fit();
});
sheet.addEventListener('close', () => {
  resume();
  $('controls').blur();
});
$('controls').addEventListener('click', options);
menu.addEventListener('change', () => {
  audio.start();
  begin(menu.value);
});
$('again').addEventListener('click', () => {
  audio.start();
  begin(choice);
});
$('go').addEventListener('click', () => {
  audio.start();
  begin(choices[(choices.indexOf(choice) + 1) % choices.length]);
});
$('action').addEventListener('click', () => {
  if (done || !(sim.view().bank || choice === 'replay')) return;
  audio.start();
  sim.step({ key: choice === 'replay' ? 'skip' : 'bank' });
  if (sim.done()) report();
});

function tick() {
  sampled = true;
  const g = sim.view();
  const pos = pointer === 'key' ? primary(g) : point;
  const before = g.tickCount,
    bank = g.bank;
  sim.step({ ...pos, down: pointer !== null });
  if (sim.done()) return report();
  if (g.bank !== bank || (g.tickCount !== before && g.tickCount % 180 === 0)) save();
}
function advance(now) {
  if (paused || done || sheet.open || document.hidden) return;
  if (last === null) last = now;
  if (now - last > 500) return pause();
  debt += Math.max(0, now - last) * 60;
  last = Math.max(last, now);
  while (!done && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function press(id, now) {
  advance(now);
  if (paused) {
    resume();
    last = now;
  }
  if (pointer !== null || done || sheet.open || choice === 'replay') return;
  pointer = id;
  sampled = false;
  audio.start();
}
function position(e) {
  const box = board.getBoundingClientRect();
  return {
    x: clamp((e.clientX - box.left) / board.clientWidth),
    y: clamp((e.clientY - box.top) / board.clientHeight),
  };
}
board.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || pointer !== null || e.button !== 0 || done) return e.stopImmediatePropagation();
  press(e.pointerId, e.timeStamp);
  if (pointer === e.pointerId) {
    point = position(e);
    board.setPointerCapture(pointer);
  }
});
board.addEventListener('pointermove', (e) => {
  if (pointer !== e.pointerId) return e.stopImmediatePropagation();
  advance(e.timeStamp);
});
const steer = drag(board, {
  playing: () => typeof pointer === 'number',
  paused: () => false,
  settle: 0,
  from: () => point.x,
  travel: (dx) => dx / board.clientWidth,
  aim: (x) => {
    point.x = clamp(x);
  },
  mouse: (e) => {
    point = position(e);
  },
});
function release(now) {
  advance(now);
  // Do not lose a click that fits entirely between two frames.
  if (!sampled && pointer !== null && !done && !paused) {
    tick();
    debt -= 1000;
  }
  drop();
}
board.addEventListener('pointerup', (e) => {
  if (pointer !== e.pointerId) return;
  release(e.timeStamp);
});
for (const event of ['lostpointercapture', 'pointercancel'])
  board.addEventListener(event, (e) => {
    if (pointer === e.pointerId) pause();
  });
board.addEventListener('contextmenu', (e) => e.preventDefault());
const action = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? sheet.close() : options();
    return;
  }
  if (sheet.open || pointer !== null) return;
  if (action(e)) {
    e.preventDefault();
    if (e.repeat) return;
    if (done) $('go').click();
    else if (choice === 'replay') $('action').click();
    else press('key', e.timeStamp);
  } else if (e.key.toLowerCase() === 'b' && sim.view().bank) $('action').click();
  else if (arrow(e) && sim.view().phase === 'place') {
    e.preventDefault();
    sim.step({ key: e.key });
    save();
  }
});
addEventListener('keyup', (e) => {
  if (pointer === 'key' && action(e)) {
    release(e.timeStamp);
  }
});
onLeave(pause);
addEventListener('focus', () => {
  if (!sheet.open && choice === 'replay') resume();
});
addEventListener('resize', () => renderer.resize());
try {
  const saved = readJson(key);
  if (saved?.version === W.version) {
    for (const id of choices)
      if (Number.isInteger(saved.best?.[id])) best[id] = clamp(saved.best[id], 0, 100);
    if (saved.lastTake) {
      unpack(saved.lastTake);
      lastTake = saved.lastTake;
    }
  }
  const value = query.get('mode') || saved?.choice;
  begin(value, saved?.version === W.version && value === saved.choice ? saved : null);
} catch {
  begin('learn');
}
function frame(now) {
  advance(now);
  const g = sim.view();
  $('action').hidden = done || !(g.bank || g.copy);
  const label = g.copy ? W.skip : W.bank;
  if ($('action').textContent !== label) $('action').textContent = label;
  const line = Object.values(captions(g)).filter(Boolean).join(' · ');
  if ($('spoken').textContent !== line) $('spoken').textContent = line;
  if (renderer.draw(g, now / 1000) === false) fit(true);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
