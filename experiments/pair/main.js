// Know Each Other: the page. game.js holds the rules; this file shows, listens, sounds and saves.
import { newGame, act, done, subject, guesser, result, labSummary, sheetFor, readNotes, keepSheet, dropSheet, aboutSeat, full, N, NOTES_KEY, NOTES_CAP } from './game.js';
import { BANK, OPTION, t, lang, apply, setLang, say as sayIn } from './words.js';
import { icon, HUES } from './art.js';
import { readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { onLeave, isPauseKey } from '../kit/pause.js';
import { screens } from '../kit/screens.js';
import { lab, agentRun } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home } from '../kit/home.js';

playZoom({ surface: null }); // all of it zooms: play is taps on buttons (WCAG 1.4.4); no double-tap zoom (note #74)
const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const loadAt = performance.now();
const QUESTION = new Map(BANK.map(q => [q.id, q]));

// ---------------------------------------------------------------- saves
// pair:prefs holds sound, games finished and the two names (on this phone only). pair:notes:v1 holds kept cheat sheets.
// A game in progress is not saved: it is five minutes, and a half-told secret should not wait on a shared phone.
const PREFS = 'pair:prefs';
const prefs = { v: 1, sound: true, games: 0, names: ['', ''], ...readJson(PREFS, {}) };
if (!Array.isArray(prefs.names)) prefs.names = ['', ''];
const storePrefs = () => writeJson(PREFS, prefs);
const latestNotes = () => readNotes(readJson(NOTES_KEY, null), id => OPTION.has(id));
let notes = latestNotes();
// Keep and Delete start from what is stored now, not from this tab's copy, so another tab's change is not undone.
const changeNotes = f => { notes = f(latestNotes()); writeJson(NOTES_KEY, notes); };

// ---------------------------------------------------------------- sound and feedback
const snd = sound({ on: () => prefs.sound });
const tone = (f, d, v, type = 'triangle', slide = 0) => { if (snd.ctx) snd.tone(f, d, v, type, slide); };
const noise = (d, v, hz) => { if (snd.ctx) snd.noise(d, v, hz); };
const { fx, bump, log: fxLog } = feedback({ canSound: () => prefs.sound });
const voice = {
  button: () => tone(600, 0.07, 0.04),
  tap: n => tone(520 + n * 90, 0.09, 0.05, 'sine'),
  lock: () => { tone(660, 0.12, 0.05, 'sine'); setTimeout(() => tone(880, 0.18, 0.04, 'sine'), 80); },
  pass: () => { noise(0.25, 0.03, 900); tone(330, 0.3, 0.03, 'sine', 120); },
  flip: () => noise(0.08, 0.04, 2600),
  match: n => [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f + n * 10, 0.4, 0.05, 'sine'), i * 90)),
  miss: () => { tone(330, 0.25, 0.05, 'triangle', -90); setTimeout(() => tone(247, 0.35, 0.04, 'triangle', -40), 150); },
  tick: n => tone(440 + n * 44, 0.06, 0.04, 'sine'),
  end: () => [392, 494, 587, 784, 988].forEach((f, i) => setTimeout(() => tone(f, 0.5, 0.045, 'sine'), i * 130)),
  sparkle: () => [1175, 1397, 1568].forEach((f, i) => setTimeout(() => tone(f, 0.25, 0.03, 'sine'), i * 70)),
  keep: () => { tone(587, 0.15, 0.04, 'sine'); setTimeout(() => tone(784, 0.3, 0.04, 'sine'), 90); },
  drop: () => tone(300, 0.25, 0.04, 'triangle', -120),
};

// ---------------------------------------------------------------- lab and options
// The lab hears that a game started, finished or was left, the score, the settings, the screen size and page errors. Never
// a tap, an answer, a guess, a question or a name: the kit keeps no input in the trace for this game (trace: false).
const labRec = lab('pair', { lang, trace: false }); // no input trace: the cheat sheet and notes taps stay on the phone
const rec = home(labRec, { slug: 'pair', back: ['#menu > .card'], lang });
const opts = settings('pair', {
  hints: { values: ['on', 'off'], def: 'on' },
  pace: { values: ['show', 'quick'], def: 'show' },
}, { rec: labRec });
const hintsOn = () => opts.get('hints') === 'on';
const quick = () => reduced || opts.get('pace') === 'quick';
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- state
let held = null, stale = false; // a pick that came due while paused; words changed while paused
let screen = 'menu', paused = false, g = null, busy = false, startedAt = null, firstTapAt = null, gameNo = 0, viewer = 0, keptThis = false;
const cards = screens(['menu', 'pass', 'ask', 'reveal', 'end', 'look', 'sheet', 'notes', 'paused']);
const nameOf = p => (g?.names[p] || prefs.names[p] || '').trim() || t(p ? 'p2' : 'p1');
const playing = () => ['pass', 'ask', 'reveal'].includes(screen);
const sayNow = text => { $('say').textContent = text; };
const later = (fn, ms) => setTimeout(fn, quick() ? Math.min(ms, 120) : ms);

function show(name) {
  screen = name; paused = false;
  cards(name);
  $('pause').style.display = playing() ? 'grid' : 'none';
  if (name === 'menu') menuLabels();
}

function begin(first = prefs.games % 2, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  snd.unlock?.(); snd.release?.();
  g = newGame(BANK, { seed, first, names: prefs.names });
  gameNo++; keptThis = false; startedAt = performance.now(); busy = false;
  rec.start({ ...opts.snapshot(), lang: lang() });
  render();
  fx('begin', voice.pass, () => bump('#passTitle'));
}

// Draw the screen for the game's phase.
function render() {
  if (!g) return show('menu');
  if (done(g)) return ending();
  const q = QUESTION.get(g.qs[g.i]), a = nameOf(subject(g)), b = nameOf(guesser(g));
  const num = t('qOf', { n: g.i + 1, of: g.qs.length });
  if (g.phase === 'pass' || g.phase === 'handover') {
    $('passNum').textContent = num;
    const toGuess = g.phase === 'handover';
    $('passTitle').textContent = toGuess ? t('passGuess', { name: b }) : t('passTo', { name: a });
    $('passSub').textContent = toGuess ? t('passGuessSub', { other: a }) : t('passAnswer', { other: b });
    show('pass');
  } else if (g.phase === 'answer' || g.phase === 'guess') {
    const guessing = g.phase === 'guess';
    $('askNum').textContent = num; dots($('askDots'));
    $('askWho').textContent = guessing ? t('theirPick', { name: b, other: a }) : t('yourPick', { name: a });
    $('askSub').textContent = t(guessing ? 'theirPickSub' : 'yourPickSub');
    $('askQ').textContent = sayIn(q);
    choices(q);
    show('ask');
  } else if (g.phase === 'reveal') {
    revealCard(q, a, b);
    show('reveal');
  }
}
function dots(el) {
  el.replaceChildren(...g.qs.map((_, i) => { const d = document.createElement('i'); d.className = i < g.i ? (g.hits[i] ? 'hit' : 'miss') : i === g.i ? 'now' : ''; return d; }));
}

// The four answer cards. Not buttons: the lab's input trace names buttons by their words, so these are radios in a
// radiogroup, labelled "Answer 1" to "Answer 4" for the trace and described by their words for a screen reader.
// Their order is shuffled each time with an unrecorded random draw, so a tap position says nothing either.
let order = [], orderFor = null;
function choices(q) {
  // Drawn again (a language change) for the same question and phase: the cards keep their places.
  const key = `${gameNo}:${g.i}:${g.phase}:${q.id}`;
  if (orderFor !== key) { order = q.opts.map((o, k) => ({ o, k, r: Math.random() })).sort((x, y) => x.r - y.r); orderFor = key; }
  const box = $('choices');
  box.replaceChildren(...order.map(({ o, k }, n) => {
    const c = document.createElement('div');
    c.className = 'choice'; c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', 'false'); c.tabIndex = n === 0 ? 0 : -1;
    c.setAttribute('aria-label', t('option', { n: n + 1 }));
    c.style.setProperty('--hue', HUES[k % HUES.length]); c.style.setProperty('--d', `${n * 50}ms`);
    const words = document.createElement('span'); words.className = 'w'; words.id = `cw${n}`; words.textContent = sayIn(o);
    c.setAttribute('aria-describedby', words.id);
    c.innerHTML = icon(o.icon); c.append(words);
    c.dataset.n = n;
    return c;
  }));
}
function choose(n) {
  if (busy || !g || paused || screen !== 'ask') return;
  const pick = order[n]; if (!pick) return;
  busy = true; firstTapAt ??= performance.now(); help.done();
  const els = [...$('choices').children];
  els.forEach((el, i) => { el.classList.toggle('chosen', i === n); el.classList.toggle('faded', i !== n); el.setAttribute('aria-checked', String(i === n)); });
  const guessing = g.phase === 'guess';
  fx(guessing ? 'guess' : 'answer', () => voice.tap(n), () => bump(els[n]));
  // The pick belongs to this game and this step: a game left or replaced meanwhile drops it, and a pause holds it.
  const game = g, phase = g.phase, at = g.i;
  later(function commit() {
    if (g !== game || game.phase !== phase || game.i !== at) return;
    if (paused) { held = commit; return; }
    act(g, { t: guessing ? 'guess' : 'answer', opt: pick.o.id });
    busy = false;
    if (guessing) { fx('flip', voice.flip, null); } else fx('lock', voice.lock, null);
    render();
  }, 520);
}
$('choices').addEventListener('click', e => { const c = e.target.closest('.choice'); if (c) choose(Number(c.dataset.n)); });
$('choices').addEventListener('keydown', e => {
  const c = e.target.closest('.choice'); if (!c) return;
  const n = Number(c.dataset.n), els = [...$('choices').children];
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(n); return; }
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) { e.preventDefault(); const m = (n + step + els.length) % els.length; els.forEach((el, i) => { el.tabIndex = i === m ? 0 : -1; }); els[m].focus(); }
});

function mini(el, label, opt, hue) {
  el.replaceChildren();
  const top = document.createElement('p'); top.className = 'who'; top.textContent = label;
  const pic = document.createElement('div'); pic.className = 'pic'; pic.innerHTML = icon(opt.icon);
  const w = document.createElement('p'); w.className = 'w'; w.textContent = sayIn(opt);
  el.style.setProperty('--hue', hue);
  el.append(top, pic, w);
}
function revealCard(q, a, b) {
  const i = g.i, ans = OPTION.get(g.answers[i]), gu = OPTION.get(g.guesses[i]), hit = g.hits[i];
  $('revNum').textContent = t('qOf', { n: i + 1, of: g.qs.length }); dots($('revDots'));
  $('revQ').textContent = sayIn(q);
  const hue = o => HUES[q.opts.findIndex(x => x.id === o.id) % HUES.length];
  mini($('revA'), t('picked', { name: a }), ans, hue(ans));
  mini($('revB'), t('guessed', { name: b }), gu, hue(gu));
  const card = $('reveal').firstElementChild;
  card.classList.remove('go', 'hit', 'miss'); void card.offsetWidth;
  card.classList.add('go', quick() ? 'fast' : 'slow'); card.classList.toggle('fast', quick()); card.classList.toggle('slow', !quick());
  $('verdict').textContent = ''; $('streakLine').textContent = ''; $('scoreLine').textContent = '';
  $('next').textContent = t(i + 1 >= g.qs.length ? 'seeScore' : 'next');
  $('next').disabled = true;
  later(() => {
    if (screen !== 'reveal' || g?.i !== i) return;
    card.classList.add(hit ? 'hit' : 'miss');
    $('verdict').textContent = t(hit ? 'match' : 'miss');
    $('streakLine').textContent = hit && g.streak >= 2 ? t('streak', { n: g.streak }) : '';
    $('scoreLine').textContent = t('score', { n: g.hits.filter(Boolean).length });
    $('next').disabled = false;
    sayNow(t(hit ? 'say_match' : 'say_miss'));
    fx(hit ? 'match' : 'miss', () => (hit ? voice.match(g.streak) : voice.miss()), () => { bump('#verdict'); if (hit) burst($('burst'), 14 + 4 * Math.min(4, g.streak)); });
  }, 900);
}
// Little hearts and dots that fly out of a spot. CSS animates them; reduced motion gets none.
function burst(where, n) {
  if (reduced) return;
  const bits = [];
  for (let k = 0; k < n; k++) {
    const s = document.createElement('i'), a = Math.random() * Math.PI * 2, r = 60 + Math.random() * 90;
    s.className = k % 3 ? 'dot' : 'heart';
    s.style.setProperty('--x', `${Math.cos(a) * r}px`); s.style.setProperty('--y', `${Math.sin(a) * r - 30}px`);
    s.style.setProperty('--c', ['#ff6f61', '#ffb347', '#7cc6a4', '#9d8cf0'][k % 4]); s.style.setProperty('--r', `${(Math.random() - 0.5) * 120}deg`);
    bits.push(s);
  }
  where.replaceChildren(...bits);
  setTimeout(() => { if (where.firstChild === bits[0]) where.replaceChildren(); }, 1400);
}

// ---------------------------------------------------------------- the end, and the cheat sheet
function ending() {
  const r = result(g);
  if (!g.ended) {
    g.ended = true; prefs.games++; storePrefs();
    rec.end('finished', { ...labSummary(g), seconds: Math.round((performance.now() - (startedAt ?? loadAt)) / 1000) });
    fx('end', voice.end, null);
  }
  endCard(r);
  show('end');
  countUp(r.score);
  $('teaser').hidden = true; $('endButtons').hidden = true; $('sheetLater').hidden = true;
  later(() => { if (screen === 'end' && !g.sheetsSeen) { $('teaser').hidden = false; fx('teaser', voice.sparkle, () => bump('#teaser')); } else $('endButtons').hidden = false; }, 1600);
  if (g.sheetsSeen) $('endButtons').hidden = false;
}
function endCard(r) {
  $('endTitle').textContent = t('endTitle', { n: r.score, of: r.of });
  $('endFun').textContent = t(r.title);
  $('endEach').textContent = t('endEach', { a: nameOf(0), x: r.each[0], ofa: r.asked[0], b: nameOf(1), y: r.each[1], ofb: r.asked[1] });
  $('endStreak').textContent = t('endStreak', { n: r.best });
}
let counting = 0;
function countUp(score) {
  const me = ++counting;
  if (quick()) { $('countUp').textContent = score; if (score >= 6) burst($('burst2'), 24); return; }
  let n = 0; $('countUp').textContent = '0';
  const tick = () => {
    if (me !== counting || screen !== 'end') return;
    if (n >= score) { bump('#countUp'); if (score >= 6) burst($('burst2'), 24); return; }
    n++; $('countUp').textContent = n; fx('tick', () => voice.tick(n), null); setTimeout(tick, 110);
  };
  setTimeout(tick, 300);
}
function lookAt(p) {
  viewer = p; keptThis = false;
  $('lookTitle').textContent = t('sheet_onlyLooks', { name: nameOf(p) });
  $('lookSub').textContent = t('sheet_onlyLooksSub', { other: nameOf(1 - p) });
  show('look');
  fx('look', voice.pass, () => bump('#lookTitle'));
}
function ideaItems(picks) {
  const out = [];
  for (const id of picks) {
    const o = OPTION.get(id); if (!o) continue;
    // One idea per pick on screen (the first), so a sheet fits a small phone without scrolling.
    for (const idea of (o.ideas[lang()] ?? o.ideas.en).slice(0, 1)) {
      const li = document.createElement('li'), b = document.createElement('b'), why = document.createElement('span');
      b.textContent = idea; why.className = 'why'; why.textContent = t('sheet_because', { pick: sayIn(o) });
      const pic = document.createElement('span'); pic.className = 'ico'; pic.innerHTML = icon(o.icon);
      li.append(pic, b, why); out.push(li);
    }
  }
  return out;
}
let sheetPicks = [], fullAsked = false;
function sheetCard() {
  sheetPicks = sheetFor(g, viewer, id => OPTION.get(id));
  $('sheetSub').textContent = t('sheet_sub', { other: nameOf(1 - viewer) });
  const items = ideaItems(sheetPicks);
  if (!items.length) { const li = document.createElement('li'); li.textContent = t('sheet_empty'); items.push(li); }
  $('ideas').replaceChildren(...items);
  $('keep').hidden = !sheetPicks.length || keptThis; $('keptLine').hidden = !keptThis;
  fullAsked = false; $('fullLine').hidden = true;
  $('sheetNext').textContent = t(viewer === 0 ? 'sheet_passOn' : 'sheet_done');
}
function openSheet() { sheetCard(); show('sheet'); fx('sheet', voice.sparkle, () => bump('#ideas')); }
$('sheetGo').addEventListener('click', () => { fx('sheetGo', voice.button, null); lookAt(0); });
$('sheetSkip').addEventListener('click', () => { fx('sheetSkip', voice.button, null); g.sheetsSeen = true; $('teaser').hidden = true; $('endButtons').hidden = false; $('sheetLater').hidden = false; });
$('sheetLater').addEventListener('click', () => { fx('sheetGo', voice.button, null); $('sheetLater').hidden = true; lookAt(0); });
$('lookGo').addEventListener('click', () => openSheet());
$('keep').addEventListener('click', () => {
  if (!g || !sheetPicks.length) return;
  // Full notes: the first tap says the oldest sheet would go; a second tap keeps this one in its place.
  if (full(latestNotes()) && !fullAsked) { fullAsked = true; $('fullLine').textContent = t('sheet_full', { n: NOTES_CAP }); $('fullLine').hidden = false; fx('full', voice.button, () => bump('#fullLine')); return; }
  $('fullLine').hidden = true;
  changeNotes(n => keepSheet(n, { id: `${Date.now().toString(36)}-${gameNo}-${viewer}`, at: Date.now(), about: (g.names[1 - viewer] || '').trim(), picks: sheetPicks }));
  keptThis = true;
  $('keep').hidden = true; $('keptLine').hidden = false;
  fx('keep', voice.keep, () => bump('#keptLine'));
});
$('sheetNext').addEventListener('click', () => {
  fx('sheetNext', voice.button, null);
  if (viewer === 0) return lookAt(1);
  g.sheetsSeen = true; show('end'); endCard(result(g)); $('countUp').textContent = result(g).score; $('teaser').hidden = true; $('endButtons').hidden = false;
});

// ---------------------------------------------------------------- notes
let sure = false;
function notesCard() {
  notes = latestNotes(); sure = false; $('deleteAll').textContent = t('notes_deleteAll');
  const list = notes.sheets.map(s => {
    const box = document.createElement('div'); box.className = 'note';
    const h = document.createElement('h3'); h.textContent = t('notes_about', { name: s.about || t(aboutSeat(s.id) === 0 ? 'p1' : 'p2') });
    const when = document.createElement('p'); when.className = 'small'; when.textContent = new Date(s.at).toLocaleDateString(lang());
    const ul = document.createElement('ul'); ul.className = 'ideas'; ul.append(...ideaItems(s.picks));
    const del = document.createElement('button'); del.className = 'quiet del'; del.textContent = t('notes_delete');
    del.addEventListener('click', () => { changeNotes(n => dropSheet(n, s.id)); fx('drop', voice.drop, null); notesCard(); });
    box.append(h, when, ul, del); return box;
  });
  if (!list.length) { const p = document.createElement('p'); p.textContent = t('notes_none'); list.push(p); }
  $('notesList').replaceChildren(...list);
  $('deleteAll').hidden = !notes.sheets.length;
}
$('notesLink').addEventListener('click', () => { fx('notes', voice.button, null); notesCard(); show('notes'); });
$('notesBack').addEventListener('click', () => { fx('notesBack', voice.button, null); show('menu'); });
$('deleteAll').addEventListener('click', () => {
  if (!sure) { sure = true; $('deleteAll').textContent = t('notes_sure'); fx('sure', voice.button, () => bump('#deleteAll')); return; }
  notes = { v: 1, sheets: [] }; writeJson(NOTES_KEY, null); try { localStorage.removeItem(NOTES_KEY); } catch {}
  fx('deleteAll', voice.drop, null); notesCard();
});

// ---------------------------------------------------------------- menu, pause
function menuLabels() {
  $('notesLink').hidden = !notes.sheets.length;
  for (const p of [0, 1]) { const el = $('name' + p); el.placeholder = t(p ? 'p2' : 'p1'); el.setAttribute('aria-label', t('nameAria', { n: p + 1 })); if (document.activeElement !== el) el.value = prefs.names[p] ?? ''; }
}
const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() {
  apply(); document.title = t('title'); menuLabels(); soundLabel(); redrawOpts();
  if (playing() && g && !busy) { if (paused) stale = true; else render(); }   // under Pause the card waits for Resume
  if (screen === 'end' && g) endCard(result(g));
  if (screen === 'sheet') sheetCard();
  if (screen === 'look') { $('lookTitle').textContent = t('sheet_onlyLooks', { name: nameOf(viewer) }); $('lookSub').textContent = t('sheet_onlyLooksSub', { other: nameOf(1 - viewer) }); }
  if (screen === 'notes') notesCard();
}
for (const b of document.querySelectorAll('.language')) b.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); localize(); fx('lang', voice.button, () => bump(b)); });
const toggleSound = () => { prefs.sound = !prefs.sound; storePrefs(); soundLabel(); if (prefs.sound) { snd.unlock?.(); if (!paused) snd.release?.(); } else snd.hold?.(); fx('sound', voice.button, () => bump('#sound')); };
$('sound').addEventListener('click', toggleSound); $('sound2').addEventListener('click', toggleSound);
for (const p of [0, 1]) $('name' + p).addEventListener('input', e => { prefs.names[p] = e.target.value.slice(0, 14); storePrefs(); });
$('namesButton').addEventListener('click', () => { const open = $('namesBox').hidden; $('namesBox').hidden = !open; $('menu').firstElementChild.classList.toggle('naming', open); $('namesButton').setAttribute('aria-expanded', String(open)); fx('names', voice.button, () => bump('#namesButton')); });
$('play').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('play', voice.button, () => bump('#play')); begin(); });
$('ready').addEventListener('click', () => {
  if (!g || paused) return;
  firstTapAt ??= performance.now(); help.done();
  if (act(g, { t: 'ready' })) { fx('ready', voice.button, null); render(); }
});
$('next').addEventListener('click', () => { if (!g || paused || $('next').disabled) return; act(g, { t: 'next' }); fx('next', voice.pass, null); render(); });
$('again').addEventListener('click', () => { fx('again', voice.button, () => bump('#again')); begin(); });
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); g = null; show('menu'); });
$('optsButton').addEventListener('click', () => { const open = $('menuOpts').hidden; $('menuOpts').hidden = !open; $('optsButton').setAttribute('aria-expanded', String(open)); fx('options', voice.button, () => bump('#optsButton')); });
const optWords = { label: id => t('set_' + id), name: (id, v) => t('set_' + id + '_' + v) };
const redraws = [opts.panel($('menuOpts'), optWords), opts.panel($('pauseOpts'), optWords)];
function redrawOpts() { for (const r of redraws) r(); }
let pausedFrom = null;
function pause() {
  if (!playing() || paused) return;
  pausedFrom = screen; paused = true; cards('paused'); $('pause').style.display = 'none'; snd.hold?.();
  $('resume').focus({ preventScroll: true }); fx('pause', voice.button, null);
}
function resume() {
  if (!paused) return;
  paused = false; snd.release?.(); cards(pausedFrom); screen = pausedFrom; $('pause').style.display = 'grid'; fx('resume', voice.button, () => bump('#pause'));
  const due = held; held = null;
  if (due) due(); else if (stale) render();
  stale = false;
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (g && !done(g)) rec.end('left', { at: g.i, of: N });
  g = null; paused = false; held = null; stale = false; snd.release?.(); fx('menu', voice.button, null); show('menu');
});
addEventListener('keydown', e => { if (isPauseKey(e) && !e.target.closest?.('input')) { if (playing() || paused) { paused ? resume() : pause(); } } });
// A private sheet left open (app switch, lock) is covered again on return: the next person sees "Only ... looks" first.
const cover = () => { if (screen === 'sheet' && g) { const kept = keptThis; lookAt(viewer); keptThis = kept; } };
onLeave(() => { cover(); pause(); });

// ---------------------------------------------------------------- first-time help: the Ready button on the first hand-over
const help = hint($('stage'), {
  kind: 'tap', key: 'pair:hint', delay: 3000, label: t('hintTap'), manual: true,   // only Ready (or a pick) retires it, not a tap on the picture
  bottom: () => { const r = $('ready').getBoundingClientRect(); return Math.round(innerHeight - (r.top + r.height / 2)); },
  when: () => screen === 'pass' && !paused && hintsOn(),
  played: prefs.games > 0,
});

// ---------------------------------------------------------------- for checks
window.pairState = () => ({
  screen, paused, sound: prefs.sound, settings: opts.snapshot(), lang: lang(),
  phase: g?.phase ?? null, i: g?.i ?? null, first: g?.first ?? null, score: g ? g.hits.filter(Boolean).length : null,
  subject: g && !done(g) ? subject(g) : null, result: g && done(g) ? result(g) : null, notes: notes.sheets.length,
  firstTapMs: firstTapAt === null ? null : Math.round(firstTapAt - loadAt), fx: fxLog().slice(-30), hint: !!help?.shown,
});
// Checks only: start a game with a given first player and seed, or show any question of the bank on the answer screen.
if (agentRun()) window.pairCheck = {
  begin: (first, seed) => begin(first, seed),
  // The words of the cards on screen, in order, so a check can tap a known answer.
  cards: () => order.map(({ o }) => o.id),
  question: (id, phase = 'answer') => {
    g = newGame(BANK, { seed: 1, first: 0, names: prefs.names }); g.qs[0] = id; g.phase = phase; busy = false;
    if (phase === 'reveal') { const q = QUESTION.get(id), long = q.opts.slice().sort((a, b) => sayIn(b).length - sayIn(a).length); g.answers[0] = long[0].id; g.guesses[0] = long[1].id; g.hits[0] = false; }
    render();
  },
};

localize();
show('menu');
