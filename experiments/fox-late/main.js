import * as g from './sim.js';
import { draw } from './art.js';
import { T } from './text.js';
import { lab } from '../kit/lab.js';
import { settings } from '../kit/settings.js';
import { readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { playZoom } from '../kit/zoom.js';
import { onLeave, isPauseKey, onControl } from '../kit/pause.js';

const $ = (id) => document.getElementById(id);
const text = (id, v) => {
  if ($(id).textContent !== v) $(id).textContent = v;
};
const canvas = $('stage'),
  ctx = canvas.getContext('2d'),
  menu = $('menu');
const { version } = g;
const rec = lab('fox-late', { version, notice: 'b' });
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const prefs = settings(
  'fox-late',
  {
    sound: { values: ['on', 'off'], def: 'on' },
    motion: { values: ['full', 'reduced'], live: true, def: () => (motion.matches ? 'reduced' : 'full') },
    pace: { values: ['standard', 'gentler'], def: 'standard' }
  },
  { rec }
);
const audio = sound({ on: () => prefs.get('sound') === 'on' });
const key = 'fox-late:run:v1';
const saved = g.restore(readJson(key));
let resume = saved?.run,
  best = saved?.best ?? {},
  s = null;
let pointer = null,
  recorded = false,
  storageOK = true;
let options = prefs.snapshot(),
  count = 3,
  view = '',
  fresh = false;
let clock = 0,
  last = 0,
  acc = 0,
  lastSave = 0,
  lastPaint = -1000;
playZoom({ surface: '#stage' });
document.title = T.title;
canvas.setAttribute('aria-label', T.title);
for (const id of ['first', 'last', 'options', 'pause', 'skip', 'other', 'leave']) text(id, T[id]);
text('tagline', T.line);
text('retake', T.again);
text('build', T.version(version));
text('settings', T.options);
text('info', T.info);
text('storage', T.lost);
for (const hand of ['steady', 'quick']) {
  const b = $(hand);
  b.querySelector('strong').textContent = T[hand];
  b.querySelector('small').textContent = hand === 'steady' ? T.quiet : T.brisk;
  b.addEventListener('click', () => launch(g.create(hand, options.pace)));
}
function updateOptions() {
  options = prefs.snapshot();
  if (s) g.setPace(s, options.pace);
}
const redraw = prefs.panel($('choices'), {
  label: (id) => T[id],
  name: (_, value) => T[value],
  onChange: updateOptions
});
motion.addEventListener('change', () => {
  updateOptions();
  redraw();
});
rec.notice($('notice'));
rec.toggle($('switch'));

function save() {
  if (!s) return;
  const body = g.saveState(s, best);
  resume = body.run;
  storageOK = writeJson(key, body);
  lastSave = clock;
}
function record(resumed) {
  rec.start({ version, hand: s.hand, stage: s.stage, resumed, ...options });
  rec.event('start', { version, hand: s.hand, stage: s.stage, resumed, ...options });
  recorded = true;
}
function launch(run) {
  audio.release();
  audio.unlock();
  s = run;
  g.setPace(s, options.pace);
  fresh = false;
  if (s.mode !== 'end') record(s === resume);
  save();
  show();
  audio.tone(196, 0.32, 0.063, 'triangle', 9);
  audio.tone(s.hand === 'quick' ? 494 : 392, 0.6, 0.036, 'sine');
}
function knock(i) {
  const f = [183, 164, 211][i];
  audio.noise(0.049, 0.098, 1340);
  audio.tone(f, 0.156, 0.11, 'triangle', -43);
  audio.tone(f * 2.32, 0.072, 0.044, 'sine', -66);
}
function hear(kind, val) {
  if (kind === 'knock' || kind === 'chick') knock(val);
  if (kind === 'sweep') {
    audio.noise(0.156, 0.038, 710);
    audio.tone(290 + val * 80, 0.24, 0.041, 'sine', -72);
  }
  if (kind === 'light') {
    const note = [196, 247, 294, 370, 440, 392, 330, 294][val % 8];
    audio.tone(note, 0.48, 0.051);
    audio.tone(note * 2, 0.18, 0.017, 'triangle');
  }
  if (kind === 'glass') {
    audio.noise(0.14, 0.06, 3500);
    for (const n of [1174, 1744, 2637]) audio.tone(n, 0.42, 0.018, 'sine', -245);
  }
  if (kind === 'cut' || kind === 'promotion') {
    for (const n of [196, 294, 392, 494]) audio.tone(n, kind === 'promotion' ? 1.6 : 0.36, 0.024, 'sine', 8);
  }
}
const bestKey = (stage, pace) => [s.hand, stage, pace].join('/');
function drain() {
  let refresh = false;
  for (const [kind, v] of s.events) {
    hear(kind, v);
    if (kind === 'take') {
      const { stage } = s,
        { parts, passed, pace, score } = s.scores[stage - 7];
      const id = bestKey(stage, pace);
      fresh = best[id] !== undefined && score > best[id];
      best[id] = Math.max(best[id] ?? 0, score);
      const [a, b, c] = parts;
      const marks =
        stage === 7
          ? { apart: a, phrases: b, joined: c }
          : stage === 8
            ? { continuity: a, clues: b, towns: c }
            : { shape: a, moon: b, release: c };
      rec.event(kind, { stage, score, pace, passed, ...marks });
      if (stage === 7 && passed) audio.noise(0.19, 0.08, 1900);
      if (stage === 9) audio.tone(390, 0.86, 0.057, 'sine', -220);
      refresh = true;
    }
    if (kind === 'retry' || kind === 'promotion') {
      rec.event(kind, { stage: v, pace: options.pace });
      refresh = true;
    }
    if (kind === 'end') {
      const scores = s.scores.map((x) => x.score);
      rec.event(kind, { scores, hand: s.hand });
      rec.end('finished', { street: scores[0], towns: scores[1], harbour: scores[2] });
      recorded = false;
      refresh = true;
    }
  }
  s.events.length = 0;
  if (refresh || view !== s.stage + s.mode) {
    save();
    show();
  }
}
function perform(key) {
  if (key === 'retry' && !recorded) record(true);
  g.action(s, key);
  drain();
}

function node(tag, value) {
  const el = document.createElement(tag);
  if (value !== undefined) el.textContent = value;
  return el;
}
function report() {
  const end = s.mode === 'end',
    job = s.stage;
  text('verdict', end ? T.take : T.name[job]);
  const current = s.scores.at(-1);
  text('story', current.passed ? T.story[job] : T.rough[job]);
  const host = $('scores');
  host.replaceChildren();
  s.scores.forEach(({ parts, score, pace }, i) => {
    const n = i + 7;
    if (!end && n !== job) return;
    const section = node('div');
    section.className = 'sheet';
    const title = node('h3');
    title.append(node('span', end ? T.name[n] : T[s.hand]), node('b', T.score(score)));
    section.append(title);
    parts.forEach((v, j) => {
      const row = node('p');
      row.append(node('span', T.parts[n][j]), node('b', T.number(v)));
      section.append(row);
    });
    const top = best[bestKey(n, pace)] ?? score;
    const line = T.total(T[pace], T.best(top));
    section.append(node('small', fresh && n === job ? T.total(T.newBest, line) : line));
    host.append(section);
  });
  text('future', end ? T.fullGame.join('\n') : current.passed ? '' : T.tryMore[job]);
  text('retry', T.again);
  text('next', end ? T.replay : T.next);
  $('other').hidden = !end;
}
function show() {
  pointer = null;
  last = 0;
  acc = 0;
  lastPaint = -1000;
  view = s ? s.stage + s.mode : 'title';
  const result = s?.mode === 'end' || s?.mode === 'result';
  $('opening').hidden = !!s;
  $('theatre').classList.toggle('poster', !s);
  document.querySelector('header').hidden = !s;
  document.querySelector('footer').hidden = !s;
  $('result').hidden = !result;
  canvas.inert = !s || result;
  $('pause').inert = result;
  if (!s) {
    $('resume').hidden = !resume;
    $('storage').hidden = storageOK;
    if (resume) text('resume', T.resume(resume.stage, T[resume.hand]));
    return;
  }
  text('name', T.name[s.stage]);
  text('index', T.index(s.stage));
  text('audience', T.audience[s.stage]);
  $('skip').hidden = !['promote', 'hatch'].includes(s.mode);
  $('retake').hidden = s.mode !== 'hatch';
  if (result) report();
  else canvas.focus({ preventScroll: true });
  hud();
}
function hud() {
  let title = '',
    help = '',
    echo = '',
    ratio = 0;
  const t = g.time(s);
  if (s.mode === 'promote' || s.mode === 'hatch') {
    const pulling = s.mode === 'promote';
    title = pulling ? T.name[s.stage + 1] : T.hatch;
    ratio = s.age / g.Hz / (pulling ? g.promotion : g.finale);
    help = pulling ? T.pull[s.stage] : T.story[9];
  } else if (s.mode === 'play') {
    const f = s.feedback;
    if (f && t - f.at < 1.34) echo = T.feedback[f.kind];
    if (s.stage === 7) {
      const q = s.cue,
        n = s.calls.length;
      title = T.phrase(q.phrase + 1, n === 32 ? 8 : (n % 8) + 1);
      ratio = n / 32;
      help = s.drag?.sent
        ? T.restart
        : n < 3
          ? T.firstSweep
          : n % 4 === 1
            ? T.faster
            : n % 4 === 3
              ? T.slower
              : T.follow;
    } else if (s.stage === 8) {
      const n = s.cuts.length;
      title = T.cut(n + 1, T.clues[n]);
      if (!echo) echo = T.tally(s.cuts.filter((c) => c.clue).length, new Set(s.cuts.map((c) => c.town)).size);
      ratio = n / 9;
      help = s.drag ? T.switch : T.incoming;
    } else {
      const end = s.mark === s.route.length;
      title = end ? T.knock(s.knocks) : T.marks(s.mark - 1, s.route.length - 1);
      help = end
        ? s.knocks === 3
          ? T.releaseNow
          : T.hold
        : s.mark <= 1
          ? T.lead
          : s.mark === s.route.length - 1
            ? T.lastLight
            : T.lights;
      ratio = (s.mark - 1) / (s.route.length - 1);
    }
  } else {
    title = T[s.hand];
    ratio = 1;
    help = T.name[s.stage];
  }
  if (!storageOK) echo = T.unsaved;
  text('help', help);
  text('progress', title);
  text('echo', echo);
  $('fill').style.transform = 'scaleX(' + ratio + ')';
  if (canvas.ariaLabel !== help) canvas.setAttribute('aria-label', help);
}

function pause() {
  if (menu.open) return;
  pointer = null;
  if (s) {
    g.cancel(s);
    save();
  }
  audio.hold();
  text('back', s ? T.continue : T.back);
  text('hints', s ? T.hints[s.stage].join('\n') : '');
  $('leave').hidden = !s;
  menu.showModal();
  $('back').focus();
}
function back() {
  menu.close();
  last = 0;
  acc = 0;
  audio.release();
  if (s) canvas.focus({ preventScroll: true });
}
onLeave(() => {
  if (s && !['end', 'result'].includes(s.mode)) pause();
  else save();
});
menu.addEventListener('cancel', (e) => {
  e.preventDefault();
  back();
});
function click(id, fn) {
  $(id).addEventListener('click', fn);
}
click('options', pause);
click('pause', pause);
click('back', back);
click('leave', () => {
  save();
  if (recorded) rec.end('left', { stage: s.stage });
  recorded = false;
  s = null;
  back();
  show();
});
click('resume', () => launch(resume));
click('retry', () => perform('retry'));
click('retake', () => perform('retry'));
click('next', () => (s.mode === 'end' ? launch(g.create(s.hand, options.pace)) : perform('next')));
click('other', () => launch(g.create(s.hand === 'quick' ? 'steady' : 'quick', options.pace)));
click('skip', () => perform('next'));

function handle(e, type) {
  if (!s || menu.open || s.mode !== 'play') return;
  if (type === 'down') {
    if (pointer !== null || e.button !== 0 || !e.isPrimary) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.focus({ preventScroll: true });
    audio.unlock();
  } else if (pointer !== e.pointerId) return;
  e.preventDefault();
  const b = canvas.getBoundingClientRect();
  g.input(s, type, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height, count);
  if (type === 'up' || type === 'cancel') pointer = null;
  drain();
  if (type === 'up') save();
}
for (const type of ['down', 'move', 'up', 'cancel']) canvas.addEventListener('pointer' + type, (e) => handle(e, type));
canvas.addEventListener('lostpointercapture', (e) => {
  if (e.pointerId === pointer) handle(e, 'cancel');
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('keydown', (e) => {
  if (onControl(e)) return;
  if (isPauseKey(e)) {
    e.preventDefault();
    if (!e.repeat && (!s || !['end', 'result'].includes(s.mode))) menu.open ? back() : pause();
    return;
  }
  if (e.key !== ' ' && e.key !== 'Enter') return;
  e.preventDefault();
  if (e.repeat) return;
  if (menu.open) $('back').click();
  else if (!s) $(resume ? 'resume' : 'steady').click();
  else if (s.mode === 'end' || s.mode === 'result') $('next').click();
  else if (s.mode === 'promote' || s.mode === 'hatch') $('skip').click();
  else if (s.stage === 9) g.input(s, 'hold');
});
addEventListener('keyup', (e) => {
  if (s?.space && !menu.open && (e.key === ' ' || e.key === 'Enter')) {
    g.input(s, 'free');
    drain();
  }
});

function paint(ms) {
  const delta = last ? Math.min(0.1, (ms - last) / 1000) : 0;
  last = ms;
  if (!menu.open) {
    clock += delta;
    if (s && s.mode !== 'result' && s.mode !== 'end') {
      acc += delta * g.Hz;
      while (acc >= 1) {
        acc--;
        g.step(s);
        drain();
      }
      hud();
      if (clock - lastSave > 1.5) save();
    }
  }
  const atRest = menu.open || s?.mode === 'result' || s?.mode === 'end';
  const interval = atRest ? 200 : !s ? 1000 / 30 : 0;
  if (ms - lastPaint < interval) {
    requestAnimationFrame(paint);
    return;
  }
  lastPaint = ms;
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  count = w < 660 ? 2 : 3;
  if (w && h) {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
    draw(ctx, w, h, s, { count, clock, reduced: options.motion === 'reduced' });
  }
  requestAnimationFrame(paint);
}
show();
requestAnimationFrame(paint);
