import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { keyBoard } from '../../../kit/keys.js';
import { drag } from '../../../kit/drag.js';
import { playZoom } from '../../../kit/zoom.js';
import { quality } from '../../take.js';
import { makeSound } from '../../sound.js';
import { create, replay, sets, unpack, primary } from './rules.js';
import { clamp } from './score.js';
import { examples } from './examples.js';
import { mount } from './view.js';
import { captions, words as W } from './text.js';

// Isolated offline demo. Only the host owns fox:run:v1 and the lab session.
const key = 'fox:answer:demo:v1';
const $ = (id) => document.getElementById(id);
const board = $('board'),
  menu = $('mode'),
  sheet = $('sheet');
let canvas = $('stage');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:answer:demo:' + id,
  live: id === 'motion',
});
const prefs = settings('fox', {
  sound: option('sound', ['on', 'off']),
  look: option('look', ['a', 'b', 'c'], 'c'),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
  example: option('example', Object.keys(examples)),
});
const audio = makeSound(() => prefs.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const modeOf = (v) => (v.startsWith('production') ? 'production' : v);
const number = (v) => Number(v.slice(10)) || 1;
let sim, choice, renderer, lastTake, last, replayItem;
let best = {},
  pointer = null,
  point = {},
  debt = 0,
  paused = false,
  done = false;
let sampled = true,
  keyAge = 0,
  fast = false,
  usingGL = false,
  fallback = false;
const query = new URLSearchParams(location.search);
for (const id of ['look', 'example', 'pace', 'motion']) if (query.has(id)) prefs.set(id, query.get(id));
document.title = W.title;
for (const id of ['name', 'version', 'again', 'go', 'controls', 'back', 'fallback', 'assist', 'storage'])
  $(id).textContent = W[id];
$('shortcut').textContent = W.keys;
$('resume').textContent = W.paused;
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

function fit(failed = false) {
  renderer?.dispose();
  renderer = null;
  const opt = prefs.snapshot();
  if (failed) fallback = true;
  const look = fallback ? 'a' : opt.look;
  if (usingGL || look === 'c') {
    const next = document.createElement('canvas');
    next.id = 'stage';
    if (canvas.replaceWith) {
      canvas.replaceWith(next);
      canvas = next;
    }
  }
  usingGL = look === 'c';
  $('fallback').hidden = !fallback;
  try {
    renderer = mount(canvas, { ...opt, look, sound: audio });
  } catch (err) {
    if (!usingGL) throw err;
    fit(true);
  }
}
function save() {
  $('storage').hidden = writeJson(key, {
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
  point = {};
  steer.reset();
  if (typeof id === 'number' && board.hasPointerCapture(id)) board.releasePointerCapture(id);
}
function begin(value, saved, used = 0) {
  drop();
  choice = menu.value = choices.includes(value) && (value !== 'replay' || lastTake) ? value : 'learn';
  menu.blur();
  $('card').hidden = $('resume').hidden = true;
  replayItem.disabled = !lastTake;
  done = paused = false;
  last = null;
  debt = 0;
  if (choice === 'replay') {
    sim = replay(lastTake, sets(lastTake.seed, 10, 'square'), { inherit: examples[prefs.get('example')] });
    if (Number.isInteger(saved?.age)) for (let t = 0; t < saved.age && !sim.done(); t++) sim.step();
  } else {
    const checkpoint = saved?.scene;
    if (checkpoint && (checkpoint.mode !== modeOf(choice) || checkpoint.set?.n !== number(choice)))
      throw Error();
    sim = create({
      mode: modeOf(choice),
      set: sets(12, number(choice)),
      inherit: examples[prefs.get('example')],
      pace: prefs.get('pace'),
      used,
      ...checkpoint,
      checkpoint,
    });
  }
  if (!renderer) fit();
  if (sim.done()) report();
  else if (saved?.age > 0 && choice !== 'learn') pause();
  else save();
}
function report() {
  done = true;
  drop();
  const r = sim.result(),
    score = Math.round(100 * quality(r.parts));
  if (r.take && (r.mode === 'take' || !lastTake || quality(r.parts) > quality(lastTake.parts)))
    lastTake = r.take;
  replayItem.disabled = !lastTake;
  $('card').hidden = false;
  $('action').hidden = true;
  const paid = r.mode === 'production';
  const learn = r.mode === 'learn';
  const value = paid ? r.banked : score;
  best[choice] = Math.max(value, best[choice] || 0);
  const verdict = paid ? W.paid(r.banked) : r.mode === 'trick' ? W.band(r.band) : r.passed ? W.pass : W.retry;
  $('score').textContent = learn
    ? W.ready
    : [verdict, paid ? '' : W.points(score), W.best(paid ? best[choice].toFixed(1) : best[choice])]
        .filter(Boolean)
        .join(' · ');
  $('parts').hidden = learn;
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([id, n]) => {
      const el = document.createElement('span');
      el.textContent = W.parts[id] + ' ' + Math.round(100 * n);
      return el;
    })
  );
  $('evidence').textContent =
    W.count(r.hits, r.attempts) + (r.hits && r.mode !== 'learn' ? ' · ' + W.average(r.meanMs) : '');
  $('tip').textContent = W.tip[r.tip];
  save();
}
function pause() {
  if (paused || done) return audio.stop();
  drop();
  sim.pause?.();
  paused = true;
  $('resume').hidden = false;
  last = null;
  debt = 0;
  audio.stop();
  save();
}
function resume() {
  paused = false;
  $('resume').hidden = true;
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
$('resume').addEventListener('click', resume);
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
  const g = sim.view(),
    phase = g.phase;
  const pos = pointer === 'key' ? primary(g, keyAge++ * (fast ? 2 : 1)) : point;
  sampled = true;
  sim.step({ ...pos, down: pointer !== null });
  if (sim.done()) return report();
  if (g.phase !== phase || (g.tickCount && g.tickCount % 180 === 0 && !g.bank)) save();
}
function advance(now) {
  if (paused || done || sheet.open || document.hidden) return;
  if (last === null) last = now;
  if (now - last > 500) return pause();
  if (now - last > 125) {
    last = now;
    debt = 0;
    return;
  }
  debt += Math.max(0, now - last) * 60;
  last = Math.max(last, now);
  while (!done && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function press(id, now) {
  advance(now);
  if (paused || pointer !== null || done || sheet.open || choice === 'replay') return;
  pointer = id;
  sampled = false;
  keyAge = 0;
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
function sampleStart() {
  if (!sampled && pointer !== null && !done && !paused) {
    tick();
    debt -= 1000;
  }
}
board.addEventListener('pointermove', (e) => {
  if (pointer !== e.pointerId) return e.stopImmediatePropagation();
  advance(e.timeStamp);
  sampleStart();
  point.y = position(e).y;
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
function release(e) {
  advance(e.timeStamp);
  sampleStart();
  if (pointer === null) return;
  const up = pointer === 'key' ? {} : position(e);
  drop();
  // Preserve the release position even when a tap fits between two paints.
  point = up;
  tick();
  point = {};
  debt -= 1000;
}
board.addEventListener('pointerup', (e) => {
  if (pointer === e.pointerId) release(e);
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
    if (paused) resume();
    else if (done) $('go').click();
    else if (choice === 'replay' || sim.view().bank) $('action').click();
    else {
      fast = e.shiftKey;
      press('key', e.timeStamp);
    }
  } else if (sim.view().bank && !paused && !e.repeat) {
    if (e.key.toLowerCase() === 'b') $('action').click();
    if (e.key.toLowerCase() === 'c') {
      sim.step({ key: 'continue' });
      save();
    }
  }
});
addEventListener('keyup', (e) => {
  if (pointer === 'key' && action(e)) release(e);
});
onLeave(pause);
addEventListener('resize', () => renderer.resize());
try {
  const saved = readJson(key);
  if (saved?.version === W.version) {
    for (const id of choices)
      if (Number.isFinite(saved.best?.[id])) best[id] = clamp(saved.best[id], 0, 10000);
    if (saved.lastTake) {
      unpack(saved.lastTake);
      lastTake = saved.lastTake;
    }
  }
  const value = query.get('mode') || saved?.choice;
  begin(value, saved?.version === W.version && value === saved.choice && !query.has('mode') ? saved : null);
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
  if (renderer.draw(g, paused ? g.tickCount / 60 : now / 1000) === false) fit(true);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
