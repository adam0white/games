import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { playZoom } from '../../../kit/zoom.js';
import { keyBoard } from '../../../kit/keys.js';
import { drag } from '../../../kit/drag.js';
import { makeSound } from '../../sound.js';
import { quality } from '../../take.js';
import { create, replay, sets, unpack } from './rules.js';
import { mount } from './view.js';
import { clamp } from './flight.js';
import { words as W, captions } from './text.js';

// This isolated preview never reads or rewrites a host run. The real
// house owns the recording notice, recorder and company-wide save.
const version = '0.1.0',
  key = 'fox:bird:demo:v1';
const $ = (id) => document.getElementById(id);
const canvas = $('stage'),
  selector = $('mode'),
  sheet = $('sheet');
const system = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({
  values,
  def,
  key: 'fox:bird:demo:' + id,
  live: id === 'motion',
});
const prefs = settings('fox', {
  look: option('look', ['a', 'b']),
  sound: option('sound', ['on', 'off']),
  motion: option('motion', ['full', 'reduced'], () => (system.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
});
const audio = makeSound(() => prefs.get('sound') === 'on');
const choices = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const modeOf = (value) => (value.startsWith('production') ? 'production' : value);
let renderer,
  sim,
  choice,
  lastTake,
  best,
  last,
  debt,
  pointer,
  x,
  done,
  paused = false;
const keys = new Set();

document.title = W.title;
for (const id of ['name', 'controls', 'back', 'again', 'go']) $(id).textContent = W[id];
$('build').textContent = version;
$('shortcut').textContent = W.keys;
selector.setAttribute('aria-label', W.choose);
canvas.setAttribute('aria-label', W.stage);
let replayOption;
for (const value of choices) {
  const entry = document.createElement('option');
  entry.value = value;
  entry.textContent =
    W.mode[modeOf(value)] + (modeOf(value) === 'production' ? ' ' + (value.slice(10) || 1) : '');
  selector.append(entry);
  if (value === 'replay') replayOption = entry;
}
playZoom();
keyBoard(canvas, () => W.keys);

function fit() {
  renderer?.dispose();
  renderer = mount(canvas, { ...prefs.snapshot(), sound: audio });
}
function save() {
  const scene = choice !== 'replay' ? sim.checkpoint() : null;
  writeJson(key, {
    version,
    choice,
    scene,
    lastTake,
    best,
    age: choice === 'replay' ? sim.view().tickCount : 0,
  });
}
function resetGrip() {
  const old = pointer;
  pointer = null;
  keys.clear();
  steer.reset();
  if (typeof old === 'number' && canvas.hasPointerCapture(old)) canvas.releasePointerCapture(old);
}
function begin(value, saved) {
  resetGrip();
  if (!choices.includes(value) || (value === 'replay' && !lastTake)) value = 'learn';
  selector.value = choice = value;
  done = paused = false;
  last = null;
  debt = 0;
  $('card').hidden = true;
  $('action').hidden = value !== 'replay';
  replayOption.disabled = !lastTake;
  if (choice === 'replay') {
    sim = replay(lastTake);
    const age = clamp(saved?.age || 0, 0, lastTake.ticks);
    for (let i = 0; i < age; i++) sim.step();
  } else {
    const checkpoint = saved?.scene;
    const n = Number(choice.slice(10)) || 1;
    if (checkpoint && (checkpoint.mode !== modeOf(choice) || checkpoint.set?.n !== n)) throw Error();
    sim = create({
      mode: modeOf(choice),
      set: sets(12, n),
      pace: prefs.get('pace'),
      ...checkpoint,
      checkpoint,
    });
  }
  x = sim.view().rod;
  fit();
  if (sim.done()) report();
  else save();
}
function report() {
  done = true;
  resetGrip();
  const r = sim.result(),
    score = Math.round(100 * quality(r.parts));
  if (choice === 'take') lastTake = r.take;
  replayOption.disabled = !lastTake;
  $('action').hidden = true;
  $('card').hidden = false;
  best[choice] = Math.max(best[choice] || 0, score);
  let status = r.passed ? W.clear : W.practice;
  if (r.mode === 'trick') status = W.stars(r.band);
  if (r.mode === 'production') status = W.work(r.banked) + ' · ' + W.burstCount(r.bursts);
  $('score').textContent = status + ' · ' + score + ' · ' + W.best(best[choice]);
  $('parts').replaceChildren(
    ...Object.entries(r.parts).map(([part, v]) => {
      const el = document.createElement('span');
      el.textContent = W[part] + ' ' + Math.round(v * 100);
      return el;
    })
  );
  $('tip').textContent = W.tip[r.tip];
  renderer.resize();
  save();
}
function pause() {
  resetGrip();
  sim.pause?.();
  paused = true;
  audio.stop();
  last = null;
  debt = 0;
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
  name: (_, value) => W[value],
  onChange(id) {
    if (id === 'sound') {
      if (prefs.get(id) === 'on') {
        audio.start();
        audio.knock();
      } else audio.stop();
    }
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
selector.addEventListener('change', () => {
  selector.blur();
  audio.start();
  begin(selector.value);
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
  sim.step({ key: choice === 'replay' ? 'skip' : 'bank' });
  if (sim.done()) report();
});
function tick() {
  if (pointer === 'keys')
    x = clamp(x + 0.015 * (Number(keys.has('ArrowRight')) - Number(keys.has('ArrowLeft'))), 0.1, 0.9);
  const g = sim.view();
  sim.step({ x, down: pointer !== null });
  if (sim.done()) return report();
  if (g.tickCount && g.tickCount % 180 === 0 && !g.wait && g.phase !== 'ready') save();
}
function advance(now) {
  if (paused || done || sheet.open || document.hidden) return;
  if (last === null) last = now;
  if (now - last > 500) {
    pause();
    return;
  }
  debt += Math.max(0, now - last) * 60;
  last = Math.max(last, now);
  while (!done && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function grip(id, now) {
  advance(now);
  if (paused) resume();
  if (done || choice === 'replay' || pointer !== null || sheet.open) return;
  pointer = id;
  audio.start();
  x = sim.view().rod;
}
const position = (e) => clamp((e.clientX - canvas.getBoundingClientRect().left) / canvas.clientWidth);
canvas.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button !== 0 || pointer !== null || done) return e.stopImmediatePropagation();
  grip(e.pointerId, e.timeStamp);
  if (pointer === e.pointerId) {
    x = position(e);
    canvas.setPointerCapture(pointer);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (pointer !== e.pointerId) return e.stopImmediatePropagation();
  advance(e.timeStamp);
});
const steer = drag(canvas, {
  playing: () => typeof pointer === 'number',
  paused: () => false,
  from: () => x,
  travel: (dx) => dx / canvas.clientWidth,
  settle: 0,
  aim: (pos) => {
    x = clamp(pos);
  },
  mouse: (e) => {
    x = position(e);
  },
});
canvas.addEventListener('pointerup', (e) => {
  if (pointer === e.pointerId) {
    advance(e.timeStamp);
    x = position(e);
    resetGrip();
  }
});
for (const name of ['pointercancel', 'lostpointercapture'])
  canvas.addEventListener(name, (e) => {
    if (pointer === e.pointerId) pause();
  });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const action = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? sheet.close() : options();
    return;
  }
  if (sheet.open) return;
  if (action(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if (done) $('go').click();
    else if (sim.view().bank || choice === 'replay') $('action').click();
    else grip('keys', e.timeStamp);
  } else if (pointer === 'keys' && ['ArrowLeft', 'ArrowRight'].includes(e.key)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.key);
  if (pointer === 'keys' && action(e)) {
    advance(e.timeStamp);
    resetGrip();
  }
});
onLeave(pause);
addEventListener('focus', () => {
  if (!sheet.open && choice === 'replay') resume();
});
addEventListener('resize', () => renderer.resize());

const query = new URLSearchParams(location.search);
if (query.has('look')) prefs.set('look', query.get('look'));
try {
  const saved = readJson(key);
  lastTake = saved?.lastTake || null;
  if (lastTake) unpack(lastTake);
  best = {};
  for (const id of choices) if (Number.isInteger(saved?.best?.[id])) best[id] = clamp(saved.best[id], 0, 100);
  const valid = saved?.version === version;
  begin(query.get('mode') || (valid && saved.choice), valid && !query.has('mode') ? saved : null);
} catch {
  best = {};
  lastTake = null;
  begin('learn');
}
function frame(now) {
  advance(now);
  const g = sim.view();
  const hidden = done || !(g.bank || g.copy);
  if ($('action').hidden !== hidden) $('action').hidden = hidden;
  const actionText = g.copy ? W.skip : W.bank;
  if ($('action').textContent !== actionText) $('action').textContent = actionText;
  const line = Object.values(captions(g)).filter(Boolean).join(' · ');
  if ($('spoken').textContent !== line) $('spoken').textContent = line;
  if (g.phase === 'hold' && !('play' in canvas.dataset)) canvas.dataset.play = '';
  else if (g.phase !== 'hold') delete canvas.dataset.play;
  renderer.draw(g, now / 1000);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
