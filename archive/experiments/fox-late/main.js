import * as g from './sim.js';
import { timeline, pointer as mapPointer } from './clock.js';
import { guide, card } from './guide.js';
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
  ctx = canvas.getContext('2d', { alpha: false }),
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
  away = false,
  returning = false,
  countFrom = null,
  view = '',
  fresh = false;
let clock = 0,
  last = null,
  lastSave = 0,
  lastPaint = -1000;
const timer = timeline(
  () => g.step(s),
  () => {
    if (s?.mode === 'play' && !s.lesson && !away && !document.hidden && !menu.open) pause(true);
    else timer.reset();
  }
);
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
  if (kind === 'knock' || kind === 'chick' || kind === 'practiceKnock') knock(val);
  if (kind === 'ready') {
    audio.tone(392, 0.46, 0.07, 'triangle');
    audio.tone(587, 0.64, 0.042);
  }
  if (kind === 'chorus' || kind === 'scatter') {
    const root = [147, 165, 196, 220, 247, 294, 247, 196][Math.floor(val / 3)];
    if (kind === 'chorus') {
      const note = root * [1, 1.5, 2][val % 3];
      audio.tone(root / 2, 0.85, 0.095, 'triangle', -6);
      audio.tone(note, 1.14, 0.065);
      audio.tone(note * 2, 0.85, 0.029);
      audio.noise(0.35, 0.038, 690 + (val % 3) * 310);
    } else {
      audio.tone(root * 0.87, 0.18, 0.047, 'triangle', -33);
      audio.noise(0.15, 0.05, 415);
    }
  }
  if (kind === 'fall') audio.tone(740, 0.38, 0.032, 'sine', -380);
  if (kind === 'meet') audio.tone(659, 0.22, 0.038, 'triangle');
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
    if (kind === 'teach' || kind === 'ready') save();
    if (kind === 'take') {
      const { stage } = s,
        { parts, passed, pace, score } = s.scores[stage - 7];
      const id = bestKey(stage, pace);
      fresh = best[id] !== undefined && score > best[id];
      best[id] = Math.max(best[id] ?? 0, score);
      const [a, b, c] = parts;
      const marks =
        stage === 7
          ? { landed: a, timing: b }
          : stage === 8
            ? { pieces: a, continuity: b }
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
  const advice = card(s);
  s.scores.forEach(({ points, score, pace }, i) => {
    const n = i + 7;
    if (!end && n !== job) return;
    const section = node('div');
    section.className = 'sheet';
    const title = node('h3');
    title.append(node('span', end ? T.name[n] : T[s.hand]), node('b', T.score(score)));
    section.append(title);
    if (n === job)
      points?.forEach((v, j) => {
        const row = node('p');
        row.append(node('span', T.parts[n][j]), node('b', T.points(v, g.budgets[n][j])));
        section.append(row, node('small', advice.lines[j]));
      });
    const top = best[bestKey(n, pace)] ?? score;
    const line = T.total(T[pace], T.best(top));
    section.append(node('small', fresh && n === job ? T.total(T.newBest, line) : line));
    host.append(section);
  });
  text('future', advice.tip);
  text('retry', T.again);
  text('next', end ? T.replay : T.next);
  $('other').hidden = !end;
}
function show() {
  pointer = null;
  timer.reset();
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
  if (s.mode === 'promote' || s.mode === 'hatch') {
    const pulling = s.mode === 'promote';
    title = pulling ? T.name[s.stage + 1] : T.hatch;
    ratio = s.age / g.Hz / (pulling ? g.promotion : g.finale);
    help = pulling ? T.pull[s.stage] : T.story[9];
  } else if (s.mode === 'play') {
    const v = guide(s, canvas.clientWidth, canvas.clientHeight);
    const f = s.feedback;
    if (s.stage === 7) {
      const n = s.calls.length;
      const round = s.cue.phrase;
      const hits = s.calls.slice(round * 8, round * 8 + 8).filter((c) => c.hit).length;
      title = T.calls(n, s.hits);
      echo = T.group(round + 1, hits);
      ratio = n / 32;
      help = s.lesson ? T.firstSweep : n === 32 ? T.lastCall : T.follow;
    } else if (s.stage === 8) {
      const n = s.cuts.length;
      title = T.cut(n);
      echo = T.unbroken;
      ratio = n / g.pieces;
      help = s.lesson ? T.learnTown : T.incoming;
    } else {
      const end = v.knocks !== undefined;
      title = T.marks(s.mark - 1, s.route.length - 1);
      echo = end ? T.flash(s.knocks) : s.strain > 0.081 ? T.loose : s.held ? T.still : '';
      if (end && !s.lesson && !s.drag && !s.space) help = T.holdAgain;
      else if (end) help = v.word === T.lift ? T.releaseNow : T.hold;
      else if (!s.drag && pointer !== null) help = T.regrip;
      else if (s.lesson || !s.drag) help = T.lead;
      else if (s.mark >= s.route.length - 2) help = T.lastLight;
      else help = v.word === T.holdDown ? T.waiting : T.lights;
      ratio = (s.mark - 1) / (s.route.length - 1);
    }
    if (s.lesson) {
      if (s.rehearsing) {
        title = T.reasons[s.reason];
        echo = '';
      } else {
        title = T.practice;
        if (v.knocks === undefined) echo = T.feedback[f?.kind] ?? T.untimed;
      }
    } else if (f?.kind === 'ready' && g.time(s) - f.at < 1.4) echo = T.feedback.ready;
  } else {
    title = T[s.hand];
    ratio = 1;
    help = T.name[s.stage];
  }
  if (!storageOK) echo = T.unsaved;
  text('help', help);
  text('progress', title);
  text('echo', echo);
  const rail = $('rail');
  const hide = !!s.lesson && s.mode === 'play';
  if (rail.hidden !== hide) rail.hidden = hide;
  const value = String(Math.round(ratio * 100));
  if (rail.dataset.value !== value) {
    rail.dataset.value = value;
    rail.setAttribute('aria-valuenow', value);
    $('fill').style.transform = 'scaleX(' + ratio + ')';
  }
  if (canvas.ariaLabel !== help) canvas.setAttribute('aria-label', help);
}

function pause(slow = false) {
  if (menu.open) return;
  returning = false;
  $('countdown').hidden = true;
  timer.reset();
  $('slow').hidden = slow !== true;
  text('slow', slow === true ? T.retrySlow : '');
  text('settings', slow === true ? T.tooSlow : T.options);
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
  timer.reset();
  audio.release();
  if (s) canvas.focus({ preventScroll: true });
}
onLeave(() => {
  if (away) return;
  away = true;
  returning = false;
  $('countdown').hidden = true;
  pointer = null;
  timer.reset();
  audio.hold();
  if (s?.mode === 'play') g.cancel(s);
  save();
});
function returnToShow() {
  if (!away || document.hidden) return;
  away = false;
  last = countFrom = null;
  timer.reset();
  if (menu.open) return;
  returning = s?.mode === 'play';
  if (!returning) audio.release();
}
document.addEventListener('visibilitychange', returnToShow);
addEventListener('focus', returnToShow);
addEventListener('pageshow', returnToShow);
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
  if (!s || menu.open || away || document.hidden || returning || s.mode !== 'play') return;
  if (type !== 'down' && pointer !== e.pointerId) return;
  const fraction = timer.input(e.timeStamp);
  drain();
  if (menu.open || s.mode !== 'play') return;
  if (type === 'down') {
    if (pointer !== null || e.button !== 0 || !e.isPrimary) return;
    pointer = e.pointerId;
    canvas.setPointerCapture(pointer);
    canvas.focus({ preventScroll: true });
    audio.unlock();
  } else if (pointer !== e.pointerId) return;
  e.preventDefault();
  const b = canvas.getBoundingClientRect();
  g.input(s, type, ...mapPointer(e, b), 2, fraction);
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
  if (away || returning || document.hidden || onControl(e)) return;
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
  else if (s.stage === 9) {
    const fraction = timer.input(e.timeStamp);
    if (!menu.open) g.input(s, 'hold', 0, 0, 2, fraction);
    drain();
  }
});
addEventListener('keyup', (e) => {
  if (s?.space && !menu.open && !away && !returning && !document.hidden && (e.key === ' ' || e.key === 'Enter')) {
    const fraction = timer.input(e.timeStamp);
    if (!menu.open) g.input(s, 'free', 0, 0, 2, fraction);
    drain();
  }
});

function paint(ms) {
  const delta = last === null ? 0 : (ms - last) / 1000;
  last = ms;
  if (away || document.hidden) {
    requestAnimationFrame(paint);
    return;
  }
  if (returning) {
    countFrom ??= ms;
    const remaining = 3 - Math.floor((ms - countFrom) / 500);
    returning = remaining > 0;
    $('countdown').hidden = !returning;
    if (returning) text('countdown', T.number(remaining));
    else audio.release();
  }
  if (!menu.open && !returning) {
    clock += Math.min(0.125, delta);
    if (s && s.mode !== 'result' && s.mode !== 'end') {
      timer.frame(ms, s.mode === 'play' && !s.lesson);
      drain();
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
  if (w && h) {
    const dpr = Math.min(w >= 900 ? 1.25 : 2, devicePixelRatio || 1);
    const width = Math.round(w * dpr),
      height = Math.round(h * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    ctx.setTransform(width / w, 0, 0, height / h, 0, 0);
    draw(ctx, w, h, s, { clock, dpr, reduced: options.motion === 'reduced' });
  }
  requestAnimationFrame(paint);
}
show();
requestAnimationFrame(paint);
