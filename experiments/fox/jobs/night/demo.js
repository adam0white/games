import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { keyBoard, arrow } from '../../../kit/keys.js';
import { drag } from '../../../kit/drag.js';
import { playZoom } from '../../../kit/zoom.js';
import { quality } from '../../take.js';
import { makeSound } from '../../sound.js';
import { create, replay, sets, unpack, primary } from './rules.js';
import { clamp } from './course.js';
import { examples } from './players.js';
import { mount } from './view.js';
import { captions, words as W } from './text.js';

// Offline preview only. The host owns the lab recorder and fox:run:v1.
const key = 'fox:night:demo:v1';
const $ = (id) => document.getElementById(id);
const board = $('board'),
  menu = $('mode'),
  sheet = $('sheet');
let canvas = $('stage');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:night:demo:' + id,
  live: id === 'motion',
});
const prefs = settings('fox', {
  sound: option('sound', ['on', 'off']),
  look: option('look', ['a', 'b', 'c'], 'b'),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
  example: option('example', ['quiet', 'wide']),
});
const audio = makeSound(() => prefs.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const modeOf = (value) => (value.startsWith('production') ? 'production' : value);
const number = (value) => Number(value.slice(10)) || 1;
let example;
const arrows = new Set();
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
for (const id of ['name', 'version', 'again', 'go', 'controls', 'back', 'fallback', 'info'])
  $(id).textContent = W[id];
$('shortcut').textContent = W.keys;
$('storage').textContent = W.unsaved;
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
  $('storage').hidden = writeJson(key, {
    version: W.version,
    choice,
    example,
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
  arrows.clear();
  if (typeof id === 'number' && board.hasPointerCapture(id)) board.releasePointerCapture(id);
}
function begin(value, saved, used = 0) {
  drop();
  choice = menu.value = choices.includes(value) && (value !== 'replay' || lastTake) ? value : 'learn';
  menu.blur();
  $('card').hidden = true;
  replayItem.disabled = !lastTake;
  done = paused = false;
  last = null;
  debt = 0;
  example = Object.hasOwn(examples, saved?.example) ? saved.example : prefs.get('example');
  if (choice === 'replay') {
    sim = replay(lastTake, sets(lastTake.seed, 10, 'square'));
    if (Number.isInteger(saved?.age) && saved.age >= 0 && saved.age <= 36000)
      for (let t = 0; t < saved.age && !sim.done(); t++) sim.step();
  } else {
    const checkpoint = saved?.scene;
    if (checkpoint && (checkpoint.mode !== modeOf(choice) || checkpoint.set?.n !== number(choice)))
      throw Error();
    sim = create({
      mode: modeOf(choice),
      set: sets(12, number(choice)),
      inherit: examples[example],
      used,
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
  const id = [choice, sim.view().pace, example].join('/');
  best[id] = Math.max(score, best[id] || 0);
  const verdict =
    r.mode === 'production'
      ? r.passed
        ? W.paid(r.banked)
        : W.lost(r.forfeit)
      : r.mode === 'trick'
        ? W.stars(r.band)
        : r.passed
          ? W.clear
          : W.missed;
  $('score').textContent = [verdict, W.score(score, best[id])].join(' · ');
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([id, n], i) => {
      const el = document.createElement('span');
      el.textContent = W.contribution(id, n);
      const line = document.createElement('small');
      line.textContent = W.evidence(r)[i];
      el.append(line);
      return el;
    })
  );
  $('tip').textContent = W.tip[r.tip];
  $('weight').textContent = W.rule;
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
  begin(choice, null, sim.view().reminders);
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
  if (pointer === 'key') {
    point.x = clamp(point.x + 0.003 * (+arrows.has('ArrowRight') - +arrows.has('ArrowLeft')));
    point.y = clamp(point.y + 0.003 * (+arrows.has('ArrowDown') - +arrows.has('ArrowUp')));
  }
  const before = g.tickCount,
    phase = g.phase,
    reason = g.reason;
  sim.step({ ...point, down: pointer !== null });
  if (sim.done()) return report();
  if (g.phase !== phase || g.reason !== reason || (g.tickCount !== before && g.tickCount % 180 === 0)) save();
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
  if (e.pointerId === pointer) point.y = position(e).y;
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
  if (sheet.open) return;
  if (pointer === 'key' && arrow(e)) {
    arrows.add(e.key);
    e.preventDefault();
    return;
  }
  if (pointer !== null) return;
  if (action(e)) {
    e.preventDefault();
    if (e.repeat) return;
    if (done) $('go').click();
    else if (choice === 'replay') $('action').click();
    else {
      point = { ...primary(sim.view()) };
      press('key', e.timeStamp);
    }
  } else if (e.key.toLowerCase() === 'b' && sim.view().bank) $('action').click();
  else if (sim.view().bank && /^[1234s]$/i.test(e.key)) {
    e.preventDefault();
    sim.step({ key: e.key.toLowerCase() === 's' ? 'split' : e.key });
    save();
  }
});
addEventListener('keyup', (e) => {
  arrows.delete(e.key);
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
    for (const id of Object.keys(saved.best ?? {}))
      if (
        /^(learn|take|production(10|40)?|replay|trick)\/(standard|gentler)\/(quiet|wide)$/.test(id) &&
        Number.isInteger(saved.best[id])
      )
        best[id] = clamp(saved.best[id], 0, 100);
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
