import { onLeave, onControl, isPauseKey } from '../../../kit/pause.js';
import { playZoom } from '../../../kit/zoom.js';
import { drag } from '../../../kit/drag.js';
import { keyBoard, arrow } from '../../../kit/keys.js';
import { settings } from '../../../kit/settings.js';
import { readJson, writeJson } from '../../../kit/save.js';
import { makeSound } from '../../sound.js';
import { quality } from '../../take.js';
import * as moon from '../moon/rules.js';
import * as bird from '../bird/rules.js';
import * as bite from '../bite/rules.js';
import { create, replay, unpack, sets } from './rules.js';
import { clamp } from './helpers.js';
import { mount } from './view.js';
import { words as W, captions } from './text.js';

// The host owns fox:run:v1 and lab recording. A preview never replaces
// the player's company or sends a scripted helper to the lab.
const prefix = 'fox:lamp:demo:',
  storage = prefix + 'v1';
const element = (id) => document.getElementById(id);
const sheet = element('sheet'),
  mode = element('mode'),
  action = element('action');
let canvas = element('stage');
const media = matchMedia('(prefers-reduced-motion: reduce)');
const option = (id, values, def = values[0]) => ({ key: prefix + id, values, def, live: id === 'motion' });
const prefs = settings('fox', {
  look: option('look', ['a', 'b', 'c']),
  sound: option('sound', ['on', 'off']),
  motion: option('motion', ['full', 'reduced'], () => (media.matches ? 'reduced' : 'full')),
  pace: option('pace', ['standard', 'gentler']),
  earlier: option('earlier', ['calm', 'rough']),
});
const query = new URLSearchParams(location.search);
if (query.has('look')) prefs.set('look', query.get('look'));
const audio = makeSound(() => prefs.get('sound') === 'on');
const modes = ['learn', 'take', 'replay', 'production', 'production10', 'production40', 'trick'];
const kind = (choice) => (choice.startsWith('production') ? 'production' : choice);
const earlier = new Map();
function company(style) {
  if (earlier.has(style)) return earlier.get(style);
  const inherit = {};
  for (const job of [moon, bird, bite]) {
    const sim = job.create({ mode: 'take', seed: 12, inherit });
    const play = style === 'calm' ? job.bots.careful : job.bots.retry;
    for (let i = 0; !sim.done() && i < 19000; i++) sim.step(play(sim));
    inherit[job.meta.id] = sim.result().take;
  }
  earlier.set(style, inherit);
  return inherit;
}

let sim, renderer, choice, best, lastTake, previous, debt, pointer, point, steer, replayOption;
let paused = false,
  fallback = false;
const keys = new Set();
const put = (el, text) => {
  if (el.textContent !== text) el.textContent = text;
};

document.title = W.title;
for (const name of ['name', 'options', 'again', 'go', 'back']) put(element(name), W[name]);
put(element('build'), W.version);
put(element('shortcut'), W.keys);
mode.setAttribute('aria-label', W.select);
for (const id of modes) {
  const item = document.createElement('option');
  item.value = id;
  put(item, W.mode[kind(id)] + (kind(id) === 'production' ? ' ' + (id.slice(10) || 1) : ''));
  if (id === 'replay') replayOption = item;
  mode.append(item);
}
playZoom();

function release() {
  const id = pointer;
  pointer = null;
  keys.clear();
  steer?.reset();
  if (typeof id === 'number' && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
}

function surface() {
  if (renderer) {
    renderer.dispose();
    renderer = null;
    replace();
  }
  const options = { ...prefs.snapshot(), sound: audio };
  if (!fallback) {
    try {
      renderer = mount(canvas, options);
    } catch (error) {
      if (options.look !== 'c') throw error;
      fallback = true;
      replace();
    }
  }
  renderer ??= mount(canvas, { ...options, look: 'a' });
  put(element('shortcut'), W.join([fallback && W.fallback, W.keys]));
}
let hint;
function replace() {
  release();
  hint.el.remove();
  const fresh = document.createElement('canvas');
  fresh.id = 'stage';
  canvas.replaceWith(fresh);
  canvas = fresh;
  bind();
}

function save() {
  writeJson(storage, {
    version: W.version,
    choice,
    best,
    lastTake,
    scene: sim.checkpoint?.() ?? null,
    age: choice === 'replay' ? sim.view().tickCount : 0,
  });
}

function begin(id, saved) {
  release();
  if (!modes.includes(id) || (id === 'replay' && !lastTake)) id = 'learn';
  mode.value = choice = id;
  paused = false;
  previous = null;
  debt = 0;
  action.hidden = id !== 'replay';
  element('card').hidden = true;
  replayOption.disabled = !lastTake;
  if (choice === 'replay') {
    sim = replay(lastTake);
    const age = clamp(saved?.age || 0, 0, lastTake.ticks);
    for (let i = 0; i < age; i++) sim.step();
  } else {
    const n = Number(choice.slice(10)) || 1;
    const checkpoint = saved?.scene;
    if (checkpoint && (checkpoint.mode !== kind(id) || checkpoint.set.n !== n)) throw Error();
    sim = checkpoint
      ? create({ ...checkpoint, checkpoint })
      : create({
          mode: kind(id),
          set: sets(12, n),
          pace: prefs.get('pace'),
          inherit: company(prefs.get('earlier')),
        });
  }
  point = { ...sim.view().hand };
  if (sim.done()) report();
  else save();
}

function report() {
  release();
  const r = sim.result();
  const score = Math.round(100 * quality(r.parts));
  if (r.take) lastTake = r.take;
  replayOption.disabled = !lastTake;
  best[choice] = Math.max(score, best[choice] ?? 0);
  const title =
    r.mode === 'trick'
      ? W.stars(r.band)
      : r.mode === 'production'
        ? W.banked(r.banked)
        : r.passed
          ? W.won
          : W.miss;
  put(element('score'), W.join([title, String(score), W.best(best[choice])]));
  element('parts').replaceChildren(
    ...Object.entries(r.parts).map(([part, value]) => {
      const span = document.createElement('span');
      put(span, W[part] + ' ' + Math.round(100 * value));
      return span;
    })
  );
  put(element('tip'), W.tips[r.tip]);
  element('card').hidden = false;
  action.hidden = true;
  save();
}

function pause() {
  paused = true;
  release();
  sim.pause?.();
  previous = null;
  debt = 0;
  audio.stop();
  save();
}
function resume() {
  paused = false;
  previous = null;
  audio.start();
}
function options() {
  pause();
  sheet.showModal();
}
const redraw = prefs.panel(element('prefs'), {
  label: (id) => W[id],
  name: (_, value) => W[value],
  onChange(id) {
    if (id === 'look') fallback = false;
    if (id === 'look' || id === 'motion') surface();
    if (id === 'sound') {
      if (prefs.get('sound') === 'off') audio.stop();
      else {
        audio.start();
        audio.knock();
      }
    }
  },
});
media.addEventListener('change', () => {
  redraw();
  if (renderer) {
    pause();
    surface();
    if (!sheet.open) resume();
  }
});
sheet.addEventListener('close', () => {
  element('options').blur();
  resume();
});
element('options').addEventListener('click', options);
mode.addEventListener('change', () => {
  mode.blur();
  audio.start();
  begin(mode.value);
});
element('again').addEventListener('click', () => {
  audio.start();
  begin(choice);
});
element('go').addEventListener('click', () => {
  audio.start();
  begin(modes[(modes.indexOf(choice) + 1) % modes.length]);
});
action.addEventListener('click', () => {
  if (sim.done() || (!sim.view().bank && choice !== 'replay')) return;
  sim.step({ key: choice === 'replay' ? 'skip' : 'bank' });
  if (sim.done()) report();
});

function tick() {
  if (pointer === 'keys') {
    point.x = clamp(point.x + 0.015 * (+keys.has('ArrowRight') - +keys.has('ArrowLeft')), 0.08, 0.92);
    point.y = clamp(point.y + 0.015 * (+keys.has('ArrowDown') - +keys.has('ArrowUp')), 0.565, 0.893);
  }
  const before = sim.view().tickCount;
  sim.step({ ...point, down: pointer !== null });
  const g = sim.view();
  if (sim.done()) report();
  else if (g.tickCount !== before && (g.tickCount % 180 === 0 || (g.bank && g.t === g.p.shut))) save();
}
function advance(now) {
  if (paused || sim.done() || sheet.open || document.hidden) return;
  if (previous === null) previous = now;
  if (now - previous > 500) return pause();
  debt += Math.max(0, now - previous) * 60;
  previous = Math.max(previous, now);
  while (!sim.done() && debt >= 1000 - 1e-6) {
    debt -= 1000;
    tick();
  }
}
function grip(id, now) {
  advance(now);
  if (sim.done() || sheet.open || pointer !== null) return;
  if (paused) resume();
  if (choice === 'replay') return;
  pointer = id;
  point = { ...sim.view().hand };
  audio.start();
}
function bind() {
  canvas.setAttribute('aria-label', W.stage);
  hint = keyBoard(canvas, () => W.keys);
  const at = (e) => {
    const box = canvas.getBoundingClientRect();
    point = {
      x: clamp((e.clientX - box.left) / canvas.clientWidth),
      y: clamp((e.clientY - box.top) / canvas.clientHeight),
    };
  };
  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0 || pointer !== null) return e.stopImmediatePropagation();
    grip(e.pointerId, e.timeStamp);
    if (pointer === e.pointerId) {
      at(e);
      canvas.setPointerCapture(pointer);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointer !== e.pointerId) return e.stopImmediatePropagation();
    advance(e.timeStamp);
    if (pointer === e.pointerId)
      point.y = clamp((e.clientY - canvas.getBoundingClientRect().top) / canvas.clientHeight);
  });
  steer = drag(canvas, {
    playing: () => typeof pointer === 'number',
    paused: () => false,
    from: () => point.x,
    travel: (dx) => dx / canvas.clientWidth,
    settle: 0,
    aim: (x) => {
      point.x = clamp(x);
    },
    mouse: at,
  });
  canvas.addEventListener('pointerup', (e) => {
    if (pointer === e.pointerId) {
      advance(e.timeStamp);
      release();
      if (sim.view().bank) save();
    }
  });
  for (const name of ['pointercancel', 'lostpointercapture'])
    canvas.addEventListener(name, (e) => {
      if (pointer === e.pointerId) pause();
    });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
}

const primary = (e) => e.key === ' ' || e.key === 'Enter';
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat) sheet.open ? sheet.close() : options();
    return;
  }
  if (sheet.open) return;
  if (primary(e)) {
    e.preventDefault();
    if (e.repeat || pointer !== null) return;
    if (sim.done()) element('go').click();
    else if (choice === 'replay' || sim.view().bank) action.click();
    else grip('keys', e.timeStamp);
  } else if (pointer === 'keys' && arrow(e)) {
    e.preventDefault();
    keys.add(e.key);
  }
});
addEventListener('keyup', (e) => {
  keys.delete(e.key);
  if (primary(e) && pointer === 'keys') {
    advance(e.timeStamp);
    release();
  }
});
onLeave(pause);
addEventListener('focus', () => {
  if (!sheet.open && choice === 'replay') resume();
});
addEventListener('resize', () => renderer.resize());

bind();
surface();
try {
  const saved = readJson(storage);
  const valid = saved?.version === W.version;
  lastTake = valid && saved.lastTake ? unpack(saved.lastTake) : null;
  best = {};
  for (const key of modes)
    if (valid && Number.isInteger(saved.best?.[key])) best[key] = clamp(saved.best[key], 0, 100);
  begin(query.get('mode') || (valid && saved.choice), valid && !query.has('mode') ? saved : null);
} catch {
  best ??= {};
  lastTake ??= null;
  begin('learn');
}
function frame(now) {
  advance(now);
  const g = sim.view();
  action.hidden = sim.done() || !(g.bank || g.copy);
  put(action, g.copy ? W.skip : W.bank);
  put(element('spoken'), W.join(Object.values(captions(g))));
  if (pointer !== null) canvas.dataset.play = '';
  else delete canvas.dataset.play;
  if (!renderer.draw(g, now / 1000) && !fallback) {
    pause();
    fallback = true;
    surface();
    if (!sheet.open) resume();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
