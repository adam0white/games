// Know Each Other: the page. sim.js holds the rules, net.js the two-phone wire, link.js the line to the table, saves.js
// what this phone keeps; this file shows, listens, sounds and saves.
import { newGame, act, done, turn, both, pick, hits, result, labSummary, sheetFor, readNotes, keepSheet, dropSheet, aboutSeat, full, colours, cleanDetails, N, NOTES_KEY, NOTES_CAP, COLOURS, AGES, GENDERS, TAGS } from './sim.js';
import { BANK, OPTION, source, t, lang, apply, setLang, say as sayIn } from './words.js';
import { icon, HUES, ICONS } from './art.js';
import { checkIcons, fromHex, fromWire } from './net.js';
import { duo } from './link.js';
import { ME, LOCAL, PAIRS, KEYS, PREFS, readMe, readLocal, readPairs, rememberPair, forgetPair, readKeys } from './saves.js';
import { codeFromLink, linkFor, shareLink } from '../kit/room.js';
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
// Each at least 3:1 against white (the tick on a swatch, WCAG 1.4.11); check.mjs line 8 measures them.
const HEX = { coral: '#e8574a', teal: '#1f9e8f', violet: '#8a6cf0', gold: '#b97a12', green: '#3d8a4c', blue: '#3b82e0' };

// ---------------------------------------------------------------- saves
// pair:prefs (sound, games finished, the old names) and pair:notes:v1 keep their shapes. New: saves.js lists the keys.
const prefs = { v: 1, sound: true, games: 0, names: ['', ''], ...readJson(PREFS, {}) };
if (!Array.isArray(prefs.names)) prefs.names = ['', ''];
const storePrefs = () => writeJson(PREFS, prefs);
const randomHex = n => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, '0')).join('');
const me = readMe(readJson(ME, null), prefs, () => randomHex(16));
const storeMe = () => writeJson(ME, me);
storeMe(); // the salt is made once and kept
const local = readLocal(readJson(LOCAL, null), prefs); // migration: the old names come along
const storeLocal = () => writeJson(LOCAL, local);
const pairs = () => readPairs(readJson(PAIRS, null));
const latestNotes = () => readNotes(readJson(NOTES_KEY, null), id => !!source(id));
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
// The lab hears that a game started, finished or was left, on one phone or two, the score, the settings, the screen size
// and page errors. Never a tap, an answer, a guess, a question, a name, a colour, a detail or a pair (trace: false).
const labRec = lab('pair', { lang, trace: false });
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
let screen = 'menu', paused = false, g = null, mode = 'one', busy = false, startedAt = null, firstTapAt = null, gameNo = 0, viewer = 0, keptThis = false, seat = 0;
const cards = screens(['menu', 'link', 'pass', 'ask', 'wait', 'reveal', 'end', 'learned', 'about', 'teaser', 'look', 'sheet', 'notes', 'paused']);
const nameOf = p => (g?.names[p] || '').trim() || (mode === 'two' ? (p === seat ? me.name : '') || t('someone') : t(p ? 'p2' : 'p1'));
const colourOf = p => g?.colours[p] ?? (p ? 'teal' : 'coral');
const playing = () => ['pass', 'ask', 'wait', 'reveal'].includes(screen);
const sayNow = text => { $('say').textContent = text; };
const later = (fn, ms) => setTimeout(fn, quick() ? Math.min(ms, 120) : ms);

// Whose turn it is: the page takes that player's colour, and a band at the top names them (never colour alone).
function tint(p) {
  const on = p !== null && p !== undefined && g;
  document.body.classList.toggle('tinted', !!on);
  if (on) { document.body.style.setProperty('--tint', HEX[colourOf(p)]); $('whoseName').textContent = nameOf(p); }
}
function show(name) {
  screen = name; paused = false;
  cards(name);
  $('pause').style.display = playing() ? 'grid' : 'none';
  if (!['pass', 'ask', 'wait'].includes(name)) tint(null);
  if (name === 'menu') menuLabels();
}

// ---------------------------------------------------------------- colour swatches (one phone, two phones)
// Radio buttons: each says its colour's name to a screen reader; the chosen one carries a tick, the one the other
// player holds is crossed and cannot be picked.
function swatches(box, chosen, taken, onPick, who) {
  box.replaceChildren(...COLOURS.map(c => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'swatch'; b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(c === chosen));
    b.setAttribute('aria-label', t('colourAria', { colour: t('c_' + c), name: who })); b.style.setProperty('--c', HEX[c]);
    b.disabled = c === taken; b.classList.toggle('on', c === chosen); b.classList.toggle('taken', c === taken);
    b.addEventListener('click', () => { onPick(c); fx('colour', voice.button, () => bump(b)); });
    return b;
  }));
}

// ---------------------------------------------------------------- one phone
function begin(first = prefs.games % 2, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0) {
  snd.unlock?.(); snd.release?.();
  link.leave(); mode = 'one'; seat = 0;
  g = newGame(BANK, { seed, first, names: local.names, details: local.details, colours: colours(...local.colours) });
  started();
  render();
  fx('begin', voice.pass, () => bump('#passTitle'));
}
function started() {
  gameNo++; keptThis = false; startedAt = performance.now(); busy = false; asked = [];
  rec.start({ ...opts.snapshot(), lang: lang(), mode });
}

// Draw the screen for the game's phase.
function render() {
  if (!g) return show('menu');
  if (done(g)) return ending();
  const q = QUESTION.get(g.qs[g.i]), num = t('qOf', { n: g.i + 1, of: g.qs.length });
  const p = mode === 'two' ? seat : turn(g), o = 1 - p;
  if (g.phase === 'pass') {
    $('passNum').textContent = num;
    $('passTitle').textContent = t('passTo', { name: nameOf(p) });
    $('passSub').textContent = t('passAnswer', { other: nameOf(o) });
    show('pass'); tint(p);
  } else if (g.phase === 'answer' || g.phase === 'guess') {
    const guessing = g.phase === 'guess';
    $('askNum').textContent = num; dots($('askDots'));
    $('askWho').textContent = guessing ? t('askGuess', { name: nameOf(p), other: nameOf(o) }) : t('askSelf', { name: nameOf(p) });
    $('askSub').textContent = guessing ? t('askGuessSub', { other: nameOf(o) }) : t('askSelfSub');
    $('askQ').textContent = sayIn(q);
    $('mineRow').hidden = !guessing;
    if (guessing) $('mineLine').textContent = t('mine', { pick: sayIn(OPTION.get(g.draft)) });
    choices(q);
    show('ask'); tint(p);
  } else if (g.phase === 'wait') {
    $('waitNum').textContent = num;
    $('waitSub').textContent = t('waitSub', { other: nameOf(o) });
    show('wait'); tint(p);
  } else if (g.phase === 'reveal') {
    revealCard(q);
    show('reveal');
  }
}
function dots(el) {
  el.replaceChildren(...g.qs.map((_, i) => { const d = document.createElement('i'); const h = hits(g, i).filter(Boolean).length; d.className = i < g.i ? (h === 2 ? 'hit' : h ? 'half' : 'miss') : i === g.i ? 'now' : ''; return d; }));
}

// The four answer cards. Not buttons: the lab's input trace names buttons by their words, so these are radios in a
// radiogroup, labelled "Answer 1" to "Answer 4" for the trace and described by their words for a screen reader.
// Their order is shuffled each time with an unrecorded random draw, so a tap position says nothing either.
let order = [], orderFor = null;
function choices(q) {
  // Drawn again (a language change) for the same question and phase: the cards keep their places.
  const key = `${gameNo}:${g.i}:${g.step}:${g.phase}:${q.id}`;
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
  const chosen = order[n]; if (!chosen) return;
  busy = true; firstTapAt ??= performance.now(); help.done();
  const els = [...$('choices').children];
  els.forEach((el, i) => { el.classList.toggle('chosen', i === n); el.classList.toggle('faded', i !== n); el.setAttribute('aria-checked', String(i === n)); });
  const guessing = g.phase === 'guess';
  fx(guessing ? 'guess' : 'answer', () => voice.tap(n), () => bump(els[n]));
  // The pick belongs to this game and this step: a game left or replaced meanwhile drops it, and a pause holds it.
  const game = g, phase = g.phase, at = g.i, step = g.step;
  later(function commit() {
    if (g !== game || game.phase !== phase || game.i !== at || game.step !== step) return;
    if (paused) { held = commit; return; }
    busy = false;
    if (mode === 'two') twoPick(chosen.o.id);
    else act(g, { t: guessing ? 'guess' : 'answer', opt: chosen.o.id });
    fx('lock', voice.lock, null);
    render();
  }, 420);
}
$('choices').addEventListener('click', e => { const c = e.target.closest('.choice'); if (c) choose(Number(c.dataset.n)); });
$('choices').addEventListener('keydown', e => {
  const c = e.target.closest('.choice'); if (!c) return;
  const n = Number(c.dataset.n), els = [...$('choices').children];
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(n); return; }
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (step) { e.preventDefault(); const m = (n + step + els.length) % els.length; els.forEach((el, i) => { el.tabIndex = i === m ? 0 : -1; }); els[m].focus(); }
});
$('changeMine').addEventListener('click', () => { if (!g || busy || g.phase !== 'guess') return; fx('change', voice.button, null); g.draft = null; g.phase = 'answer'; render(); });

// One row of the reveal: what player s picked for themself, and what the other guessed for them.
function mini(label, opt, hue, mark = '') {
  const el = document.createElement('div'); el.className = 'mini'; el.style.setProperty('--hue', hue);
  const top = document.createElement('p'); top.className = 'who'; top.textContent = label;
  const pic = document.createElement('div'); pic.className = 'pic'; pic.innerHTML = icon(opt.icon);
  const w = document.createElement('p'); w.className = 'w'; w.textContent = sayIn(opt);
  el.append(top, pic, w);
  if (mark) { const m = document.createElement('p'); m.className = 'mark ' + mark; m.textContent = t(mark === 'yes' ? 'right' : 'wrong'); el.append(m); el.classList.add(mark); }
  return el;
}
function revealCard(q) {
  const i = g.i, p = g.picks[i], h = hits(g, i);
  $('revNum').textContent = t('qOf', { n: i + 1, of: g.qs.length }); dots($('revDots'));
  $('revQ').textContent = sayIn(q);
  const hue = id => HUES[q.opts.findIndex(x => x.id === id) % HUES.length];
  for (const s of [0, 1]) {
    const row = $('row' + s); row.style.setProperty('--c', HEX[colourOf(s)]);
    const self = OPTION.get(p[s].self), guess = OPTION.get(p[1 - s].guess);
    row.replaceChildren(mini(t('picked', { name: nameOf(s) }), self, hue(self.id)), mini(t('guessed', { name: nameOf(1 - s) }), guess, hue(guess.id), h[1 - s] ? 'yes' : 'no'));
  }
  const card = $('reveal').firstElementChild, allRight = h[0] && h[1], any = h[0] || h[1];
  card.classList.remove('go', 'hit', 'miss'); void card.offsetWidth;
  card.classList.add('go'); card.classList.toggle('fast', quick()); card.classList.toggle('slow', !quick());
  $('verdict').textContent = ''; $('streakLine').textContent = ''; $('scoreLine').textContent = '';
  $('next').textContent = t(i + 1 >= g.qs.length ? 'seeScore' : 'next');
  $('next').disabled = true;
  later(() => {
    if (screen !== 'reveal' || g?.i !== i) return;
    card.classList.add(any ? 'hit' : 'miss');
    const right = h[0] ? 0 : 1;
    $('verdict').textContent = (allRight ? t('v_both') : any ? t('v_one', { name: nameOf(right) }) : t('v_none')) + (p[0].self === p[1].self ? ' ' + t('v_same') : '');
    $('streakLine').textContent = allRight && g.streak >= 2 ? t('streak', { n: g.streak }) : '';
    $('scoreLine').textContent = t('score', { n: result(g).score });
    $('next').disabled = false;
    sayNow(t(allRight ? 'say_match' : any ? 'say_one' : 'say_miss'));
    fx(any ? 'match' : 'miss', () => (any ? voice.match(g.streak) : voice.miss()), () => { bump('#verdict'); if (any) burst($('burst'), (allRight ? 14 : 6) + 4 * Math.min(4, g.streak)); });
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

// ---------------------------------------------------------------- two phones
// link.js keeps the move list. This page builds the game from it once both profiles are in, and walks its own screens:
// own pick, guess, then "locked in" until the table holds both locks and both opens for that question.
const link = duo({
  me: () => ({ name: me.name, colour: me.colour, details: me.details }),
  store: {
    keys: () => readKeys(readJson(KEYS, null)),
    saveKeys: (code, jwk) => { const k = readKeys(readJson(KEYS, null)); if (jwk) k.keys[code] = { jwk, at: Date.now() }; else delete k.keys[code]; writeJson(KEYS, k); },
    pairs,
    savePair: p => { const all = rememberPair(pairs(), p); writeJson(PAIRS, all); return all.pairs.find(x => x.id === p.id); },
    salt: () => fromHex(me.salt),
  },
  onChange: s => linkChanged(s),
});
let linkView = null, made = false, gameKey = '';
// The table's code rides in the address (?room=CODE) while this phone is at a table, so a reload comes straight back.
function roomInAddress(code) {
  try {
    const u = new URL(location.href);
    if ((u.searchParams.get('room') ?? '') === code) return;
    if (code) u.searchParams.set('room', code); else u.searchParams.delete('room');
    history.replaceState(history.state, '', u);
  } catch {}
}
function linkChanged(s) {
  linkView = s;
  roomInAddress(s.status !== 'off' && s.code ? s.code : '');
  const v = s.view, other = s.seat === null ? 1 : 1 - s.seat;
  // Remember the other phone's player as last seen.
  const theirs = s.key && fromWire(v.profiles[other]);
  if (theirs && s.pair) {
    const p = s.pair;
    if (p.name !== theirs.name || p.colour !== theirs.colour || JSON.stringify(p.details) !== JSON.stringify(theirs.details)) link.state.pair && writeJson(PAIRS, rememberPair(pairs(), { id: p.id, name: theirs.name, colour: theirs.colour, details: theirs.details ?? p.details }));
    if (g && mode === 'two') { g.names[other] = theirs.name; if (theirs.details) g.details[other] = cleanDetails(theirs.details); }
  }
  // A game: both first profiles are in. Built once for this table game; rounds already played (a reload) are skipped.
  const key = `${s.code}:${s.game.game}:${s.game.seed}`;
  if (s.key && s.ready && v.firsts[0] && v.firsts[1] && gameKey !== key) {
    const p = v.firsts.map(fromWire);
    const finished = Object.values(v.opens).filter(o => o[0] && o[1]).length >= N;
    if (finished && screen === 'link') { link.again(); gameKey = key; return linkScreen(); } // an old finished game: start a new one
    gameKey = key; mode = 'two'; seat = s.seat; snd.unlock?.();
    g = newGame(BANK, { seed: s.game.seed, details: p.map(x => x.details), names: p.map(x => x.name), colours: colours(p[0].colour, p[1].colour) });
    g.phase = 'answer';
    started(); syncPicks(); jumpToOpen(); render(); fx('begin', voice.pass, null);
    return;
  }
  if (g && mode === 'two' && gameKey === key) { const before = g.phase; syncPicks(); if (g.phase === 'wait' && both(g)) { g.phase = 'reveal'; render(); } else if (before !== g.phase) render(); }
  if (screen === 'link') linkScreen();
}
function syncPicks() {
  const v = linkView.view;
  for (const [r, o] of Object.entries(v.opens)) {
    const i = Number(r), q = QUESTION.get(g.qs[i]);
    if (!q || !o[0] || !o[1] || g.picks[i][0]) continue;
    for (const s of [0, 1]) pick(g, s, i, q.opts[o[s].self].id, q.opts[o[s].guess].id);
  }
}
// After a reload: questions both phones answered are behind; the page opens at the first one that is not.
function jumpToOpen() {
  while (g.i < g.qs.length && both(g)) g.i++;
  if (g.i >= g.qs.length) { g.phase = 'done'; return; }
  g.phase = linkView.mine[g.i] ? 'wait' : 'answer';
}
function twoPick(id) {
  if (g.phase === 'answer') { g.draft = id; g.phase = 'guess'; return; }
  const q = QUESTION.get(g.qs[g.i]), idx = x => q.opts.findIndex(o => o.id === x);
  link.answer(g.i, idx(g.draft), idx(id)); g.draft = null;
  g.phase = 'wait'; syncPicks();
  if (both(g)) g.phase = 'reveal';
}
function twoNext() {
  g.i++;
  if (g.i >= g.qs.length) { g.phase = 'done'; return; }
  g.phase = linkView?.mine[g.i] ? (both(g) ? 'reveal' : 'wait') : 'answer';
}

// The two-phone screen: set up (name, colour, remembered pairs, make or join), then the table's progress.
function linkScreen() {
  const s = linkView ?? link.state, live = s.status !== 'off';
  $('linkSetup').hidden = live; $('linkLive').hidden = !live;
  if (!live) {
    $('myName').value = me.name; $('myName').placeholder = t('yourName');
    swatches($('swMe'), me.colour, null, c => { me.colour = c; storeMe(); linkScreen(); }, me.name || t('yourName'));
    pairsList($('pairsList'), true);
    return;
  }
  const v = s.view, other = s.seat === null ? 1 : 1 - s.seat, theirs = s.pair?.name || t('someone');
  const bad = { unreachable: 'unreachable', full: 'full', version: 'version', closed: 'closed', stranger: 'stranger', failed: 'unreachable' }[s.status];
  $('codeBox').hidden = !(s.mode === 'invite' && !s.key && !(s.seats[0] && s.seats[1]) && !bad);
  $('codeShown').textContent = s.code;
  $('checkBox').hidden = !(s.key && s.mode === 'pair' && !s.ready && !bad && made !== 'again');
  if (!$('checkBox').hidden) $('checkIcons').innerHTML = checkIcons(s.key, ICONS).map(icon).join('');
  let line = '';
  if (bad) line = t(bad);
  else if (s.status === 'connecting') line = t('connecting');
  else if (!(s.seats[0] && s.seats[1]) || (s.seats[other] && !s.seats[other].on)) line = s.pair?.name ? t('pairWait', { name: theirs }) : t('waitFriend');
  else if (!s.key) line = t('pairing');
  else if (s.ready && !v.firsts[other]) line = t('pairWait', { name: theirs });
  else if (s.key) line = t('pairWait', { name: theirs }); // e.g. Play again: waiting for the other phone's tap
  $('linkStatus').textContent = line;
  $('linkRetry').hidden = !(bad && bad !== 'stranger'); $('linkHere').hidden = !bad;
}
function pairsList(box, withForget) {
  const list = pairs().pairs;
  box.replaceChildren(...list.slice(0, withForget ? 12 : 3).map(p => {
    const row = document.createElement('p'); row.className = 'pairRow';
    const go = document.createElement('button'); go.className = withForget ? '' : 'pairGo'; go.style.setProperty('--c', HEX[p.colour]);
    go.textContent = t('pairAgain', { name: p.name || t('someone') });
    go.addEventListener('click', () => { fx('pairGo', voice.button, null); openPair(p); });
    row.append(go);
    if (withForget) {
      const x = document.createElement('button'); x.className = 'quiet forget'; x.textContent = '×'; x.setAttribute('aria-label', t('forget', { name: p.name || t('someone') }));
      x.addEventListener('click', () => {
        if (x.dataset.sure !== '1') { x.dataset.sure = '1'; x.textContent = t('forgetSure', { name: p.name || t('someone') }); x.classList.add('sure'); return; }
        writeJson(PAIRS, forgetPair(pairs(), p.id)); fx('forget', voice.drop, null); linkScreen();
      });
      row.append(x);
    }
    return row;
  }));
  box.hidden = !list.length;
}
function openPair(p) { snd.unlock?.(); firstTapAt ??= performance.now(); made = 'again'; gameKey = ''; link.openPair(p); show('link'); linkScreen(); }
$('two').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('two', voice.button, null); link.leave(); made = false; show('link'); linkScreen(); });
$('myName').addEventListener('input', e => { me.name = e.target.value.slice(0, 14); storeMe(); });
$('make').addEventListener('click', () => { snd.unlock?.(); fx('make', voice.button, null); made = true; gameKey = ''; link.make(); linkScreen(); });
$('code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
const joinTyped = () => { if (!/^[A-Z]{4}$/.test($('code').value)) return bump('#code'); snd.unlock?.(); fx('join', voice.button, null); made = false; gameKey = ''; link.join($('code').value); linkScreen(); };
$('joinGo').addEventListener('click', joinTyped);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinTyped(); });
$('shareGo').addEventListener('click', async () => {
  const how = await shareLink(linkFor(link.state.code), t('shareWords'));
  if (how === 'copied') { $('linkStatus').textContent = t('copied'); }
  fx('share', voice.button, () => bump('#shareGo'));
});
$('startGo').addEventListener('click', () => { fx('start', voice.button, null); made = 'again'; link.start(); linkScreen(); });
$('linkRetry').addEventListener('click', () => { fx('retry', voice.button, null); link.retry(); linkScreen(); });
$('linkHere').addEventListener('click', () => { fx('play', voice.button, null); begin(); });
$('linkBack').addEventListener('click', () => {
  fx('back', voice.button, null);
  if (link.state.status !== 'off') { link.leave(); linkScreen(); return; }
  show('menu');
});

// ---------------------------------------------------------------- the end, and the cheat sheet
let asked = [];
function ending() {
  const r = result(g, id => OPTION.get(id));
  if (!g.ended) {
    g.ended = true; prefs.games++; storePrefs();
    if (mode === 'two' && linkView?.pair) writeJson(PAIRS, rememberPair(pairs(), { id: linkView.pair.id, games: (pairs().pairs.find(p => p.id === linkView.pair.id)?.games ?? 0) + 1, at: Date.now() }));
    rec.end('finished', { ...labSummary(g), seconds: Math.round((performance.now() - (startedAt ?? loadAt)) / 1000) });
    fx('end', voice.end, null);
  }
  endCard(r);
  show('end');
  countUp(r.score);
}
function endCard(r) {
  $('ofShown').textContent = '/' + r.of;
  $('endTitle').textContent = t('endTitle', { n: r.score, of: r.of });
  $('endFun').textContent = t(r.title);
  $('endEach').textContent = t('endEach', { a: nameOf(0), x: r.each[0], b: nameOf(1), y: r.each[1], k: r.asked });
  $('endStreak').textContent = t('endStreak', { n: r.best });
  $('learnedGo').hidden = !!g.sheetsSeen;
  $('endButtons').hidden = !g.sheetsSeen;
  $('sheetLater').hidden = !g.sheetsSkipped;
}
let counting = 0;
function countUp(score) {
  const me = ++counting;
  if (quick()) { $('countUp').textContent = score; if (score >= 8) burst($('burst2'), 24); return; }
  let n = 0; $('countUp').textContent = '0';
  const tick = () => {
    if (me !== counting || screen !== 'end') return;
    if (n >= score) { bump('#countUp'); if (score >= 8) burst($('burst2'), 24); return; }
    n++; $('countUp').textContent = n; fx('tick', () => voice.tick(n), null); setTimeout(tick, 90);
  };
  setTimeout(tick, 300);
}
// What you found out: the pair profile, where you picked the same, and what each one picked that the other missed.
function learnedCard() {
  const r = result(g, id => OPTION.get(id));
  $('pairName').textContent = t('pp_' + (r.pairTrait || 'cosy'));
  $('pairLine').textContent = t('pairLine', { a: nameOf(0), ta: t('pr_' + (r.trait[0] || 'cosy')), b: nameOf(1), tb: t('pr_' + (r.trait[1] || 'cosy')) });
  const li = id => { const o = OPTION.get(id), el = document.createElement('li'); el.innerHTML = icon(o.icon); const w = document.createElement('span'); w.textContent = sayIn(o); el.append(w); return el; };
  const same = r.same.slice(0, 3);
  $('sameList').replaceChildren(...(same.length ? same.map(li) : [Object.assign(document.createElement('li'), { textContent: t('sameNone'), className: 'none' })]));
  for (const s of [0, 1]) {
    const box = $('secret' + s), h = document.createElement('h3'), ul = document.createElement('ul');
    h.textContent = t('secretTitle', { name: nameOf(s) }); h.style.setProperty('--c', HEX[colourOf(s)]); h.className = 'tag';
    ul.className = 'picks';
    const list = r.secret[s].slice(0, 3);
    ul.replaceChildren(...(list.length ? list.map(li) : [Object.assign(document.createElement('li'), { textContent: t('secretNone', { other: nameOf(1 - s) }), className: 'none' })]));
    box.replaceChildren(h, ul);
  }
}
$('learnedGo').addEventListener('click', () => { fx('learned', voice.sparkle, null); learnedCard(); show('learned'); });
// Then, once per player, a few facts about themself (skipped forever with Skip), then the cheat sheet teaser.
$('learnedNext').addEventListener('click', () => { fx('next', voice.button, null); afterLearned(); });
function afterLearned() {
  const who = mode === 'two' ? (me.details ? [] : [seat]) : [0, 1].filter(p => !local.details[p]);
  const next = who.find(p => !asked.includes(p));
  if (next !== undefined) { asked.push(next); return aboutFor(next, afterLearned); }
  teaser();
}
let aboutWho = 0, aboutThen = null, draftDetails = null;
function aboutFor(p, then) {
  aboutWho = p; aboutThen = then;
  const had = mode === 'two' || p === 'me' ? me.details : local.details[p];
  draftDetails = cleanDetails(had) ?? { age: '', gender: 'n', tags: [] };
  aboutCard(); show('about');
}
function aboutCard() {
  const name = aboutWho === 'me' ? (me.name || local.names[0] || t('p1')) : g ? nameOf(aboutWho) : t('p1');
  $('aboutTitle').textContent = t('aboutTitle', { name });
  $('aboutSub').textContent = t('aboutSub') + (mode === 'two' && aboutWho !== 'me' ? ' ' + t('aboutTwo') : '');
  const chip = (box, values, word, isOn, flip, radio) => box.replaceChildren(...values.map(v => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = word(v);
    b.setAttribute('role', radio ? 'radio' : 'checkbox'); b.setAttribute('aria-checked', String(isOn(v))); b.classList.toggle('on', isOn(v));
    b.addEventListener('click', () => { flip(v); aboutCard(); fx('chip', voice.button, null); });
    return b;
  }));
  chip($('ages'), AGES, v => t('age_' + v), v => draftDetails.age === v, v => { draftDetails.age = draftDetails.age === v ? '' : v; }, true);
  chip($('genders'), GENDERS, v => t('g_' + v), v => draftDetails.gender === v, v => { draftDetails.gender = v; }, true);
  chip($('tags'), TAGS, v => t('tag_' + v), v => draftDetails.tags.includes(v), v => { draftDetails.tags = draftDetails.tags.includes(v) ? draftDetails.tags.filter(x => x !== v) : [...draftDetails.tags, v]; }, false);
}
function saveAbout(d) {
  if (aboutWho === 'me') { me.details = d; local.details[0] = d; storeMe(); storeLocal(); }
  else if (mode === 'two') { me.details = d; storeMe(); if (g) g.details[seat] = d; link.profile(); }
  else { local.details[aboutWho] = d; storeLocal(); if (g) g.details[aboutWho] = d; }
}
$('aboutSave').addEventListener('click', () => { fx('save', voice.keep, null); saveAbout(cleanDetails(draftDetails)); aboutThen?.(); });
// Skip remembers "asked" only for a player with nothing saved: it never wipes details given before.
$('aboutSkip').addEventListener('click', () => {
  fx('skip', voice.button, null);
  const had = aboutWho === 'me' || mode === 'two' ? me.details : local.details[aboutWho];
  if (!had) saveAbout({ age: '', gender: 'n', tags: [] });
  aboutThen?.();
});
$('aboutStart').addEventListener('click', () => { fx('about', voice.button, null); aboutFor('me', () => show('menu')); });

function teaser() {
  $('teaserSub').textContent = mode === 'two' ? t('sheet_teaserTwo', { other: nameOf(1 - seat) }) : t('sheet_teaserSub');
  show('teaser'); fx('teaser', voice.sparkle, () => bump('#teaser .card'));
}
function lookAt(p) {
  viewer = p; keptThis = false;
  if (mode === 'two') return openSheet();
  $('lookTitle').textContent = t('sheet_onlyLooks', { name: nameOf(p) });
  $('lookSub').textContent = t('sheet_onlyLooksSub', { other: nameOf(1 - p) });
  show('look');
  fx('look', voice.pass, () => bump('#lookTitle'));
}
function ideaItems(picks) {
  const out = [];
  for (const id of picks) {
    const o = source(id); if (!o) continue;
    // One idea per pick on screen (the first), so a sheet fits a small phone without scrolling.
    for (const idea of (o.ideas[lang()] ?? o.ideas.en).slice(0, 1)) {
      const li = document.createElement('li'), b = document.createElement('b'), why = document.createElement('span');
      b.textContent = idea; why.className = 'why';
      why.textContent = o.tag ? t('sheet_becauseTag', { tag: t('tag_' + o.tag) }) : t('sheet_because', { pick: sayIn(o) });
      const pic = document.createElement('span'); pic.className = 'ico'; pic.innerHTML = icon(o.icon);
      li.append(pic, b, why); out.push(li);
    }
  }
  return out;
}
let sheetPicks = [], fullAsked = false;
// A sheet fits the phone without scrolling: the surprises first, then tastes, then up to two detail lines.
const sheetMax = () => (innerHeight < 640 ? 4 : 6);
function sheetCard() {
  const all = sheetFor(g, viewer, source), details = all.filter(id => id.startsWith('d.')).slice(0, innerHeight < 640 ? 1 : 2), SHEET_MAX = sheetMax();
  sheetPicks = [...all.filter(id => !id.startsWith('d.')).slice(0, SHEET_MAX - details.length), ...details];
  $('sheetSub').textContent = t('sheet_sub', { other: nameOf(1 - viewer) });
  const items = ideaItems(sheetPicks);
  if (!items.length) { const li = document.createElement('li'); li.textContent = t('sheet_empty'); items.push(li); }
  $('ideas').replaceChildren(...items);
  $('keep').hidden = !sheetPicks.length || keptThis; $('keptLine').hidden = !keptThis;
  fullAsked = false; $('fullLine').hidden = true;
  $('sheetNext').textContent = t(mode === 'one' && viewer === 0 ? 'sheet_passOn' : 'sheet_done');
}
function openSheet() { sheetCard(); show('sheet'); fx('sheet', voice.sparkle, () => bump('#ideas')); }
const firstViewer = () => (mode === 'two' ? seat : 0);
$('sheetGo').addEventListener('click', () => { fx('sheetGo', voice.button, null); lookAt(firstViewer()); });
$('sheetSkip').addEventListener('click', () => { fx('sheetSkip', voice.button, null); g.sheetsSeen = true; g.sheetsSkipped = true; endCard(result(g, id => OPTION.get(id))); $('countUp').textContent = result(g).score; show('end'); });
$('sheetLater').addEventListener('click', () => { fx('sheetGo', voice.button, null); g.sheetsSkipped = false; $('sheetLater').hidden = true; lookAt(firstViewer()); });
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
  if (mode === 'one' && viewer === 0) return lookAt(1);
  g.sheetsSeen = true; endCard(result(g, id => OPTION.get(id))); $('countUp').textContent = result(g).score; show('end');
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
  pairsList($('pairsMenu'), false);
  const cs = colours(...local.colours);
  for (const p of [0, 1]) {
    const el = $('name' + p); el.placeholder = t(p ? 'p2' : 'p1'); el.setAttribute('aria-label', t('nameAria', { n: p + 1 }));
    if (document.activeElement !== el) el.value = local.names[p] ?? '';
    swatches($('sw' + p), cs[p], cs[1 - p], c => { local.colours[p] = c; storeLocal(); menuLabels(); }, local.names[p] || t(p ? 'p2' : 'p1'));
  }
}
const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() {
  apply(); document.title = t('title'); menuLabels(); soundLabel(); redrawOpts();
  if (playing() && g && !busy) { if (paused) stale = true; else render(); }   // under Pause the card waits for Resume
  if (screen === 'end' && g) endCard(result(g, id => OPTION.get(id)));
  if (screen === 'learned') learnedCard();
  if (screen === 'about') aboutCard();
  if (screen === 'teaser') teaser();
  if (screen === 'link') linkScreen();
  if (screen === 'sheet') sheetCard();
  if (screen === 'look') { $('lookTitle').textContent = t('sheet_onlyLooks', { name: nameOf(viewer) }); $('lookSub').textContent = t('sheet_onlyLooksSub', { other: nameOf(1 - viewer) }); }
  if (screen === 'notes') notesCard();
}
for (const b of document.querySelectorAll('.language')) b.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); localize(); fx('lang', voice.button, () => bump(b)); });
const toggleSound = () => { prefs.sound = !prefs.sound; storePrefs(); soundLabel(); if (prefs.sound) { snd.unlock?.(); if (!paused) snd.release?.(); } else snd.hold?.(); fx('sound', voice.button, () => bump('#sound')); };
$('sound').addEventListener('click', toggleSound); $('sound2').addEventListener('click', toggleSound);
for (const p of [0, 1]) $('name' + p).addEventListener('input', e => { local.names[p] = e.target.value.slice(0, 14); storeLocal(); });
$('namesButton').addEventListener('click', () => { const open = $('namesBox').hidden; $('namesBox').hidden = !open; $('menu').firstElementChild.classList.toggle('naming', open); $('namesButton').setAttribute('aria-expanded', String(open)); fx('names', voice.button, () => bump('#namesButton')); });
$('play').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('play', voice.button, () => bump('#play')); begin(); });
$('ready').addEventListener('click', () => {
  if (!g || paused) return;
  firstTapAt ??= performance.now(); help.done();
  if (act(g, { t: 'ready' })) { fx('ready', voice.button, null); render(); }
});
$('next').addEventListener('click', () => {
  if (!g || paused || $('next').disabled) return;
  if (mode === 'two') twoNext(); else act(g, { t: 'next' });
  fx('next', voice.pass, null); render();
});
$('again').addEventListener('click', () => {
  fx('again', voice.button, () => bump('#again'));
  if (mode === 'two' && linkView?.status === 'live') { gameKey = ''; made = 'again'; link.again(); show('link'); linkScreen(); return; }
  begin();
});
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); g = null; link.leave(); show('menu'); });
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
  if (mode === 'two' && g) render(); // the other phone may have moved on meanwhile
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (g && !done(g)) rec.end('left', { at: g.i, of: N });
  g = null; paused = false; held = null; stale = false; link.leave(); snd.release?.(); fx('menu', voice.button, null); show('menu');
});
addEventListener('keydown', e => { if (isPauseKey(e) && !e.target.closest?.('input')) { if (playing() || paused) { paused ? resume() : pause(); } } });
// A private sheet left open (app switch, lock) is covered again on return: the next person sees "Only ... looks" first.
const cover = () => { if (screen === 'sheet' && g && mode === 'one') { const kept = keptThis; lookAt(viewer); keptThis = kept; } };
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
  screen, paused, sound: prefs.sound, settings: opts.snapshot(), lang: lang(), mode,
  phase: g?.phase ?? null, i: g?.i ?? null, step: g?.step ?? null, first: g?.first ?? null, score: g ? result(g).score : null, qs: g?.qs ?? null,
  turn: g && mode === 'one' && !done(g) ? turn(g) : null, result: g && done(g) ? result(g, id => OPTION.get(id)) : null, notes: notes.sheets.length,
  colours: g?.colours ?? null, names: g?.names ?? null, details: g?.details ?? null, tint: document.body.classList.contains('tinted') ? getComputedStyle(document.body).getPropertyValue('--tint').trim() : null,
  link: linkView && { status: linkView.status, code: linkView.code, game: linkView.game.game, seat: linkView.seat, mode: linkView.mode, paired: !!linkView.key, ready: linkView.ready, moves: linkView.view.locks && Object.keys(linkView.view.locks).length, pair: linkView.pair?.id ?? null },
  pairs: pairs().pairs.map(p => ({ id: p.id, name: p.name, colour: p.colour, games: p.games })),
  firstTapMs: firstTapAt === null ? null : Math.round(firstTapAt - loadAt), fx: fxLog().slice(-30), hint: !!help?.shown,
});
// Checks only: start a game with a given first player and seed, or show any question of the bank on the answer screen.
if (agentRun()) window.pairCheck = {
  begin: (first, seed) => begin(first, seed),
  // The words of the cards on screen, in order, so a check can tap a known answer.
  cards: () => order.map(({ o }) => o.id),
  // The option ids of the question on screen, in the bank's order (what a two-phone answer index means).
  opts: () => QUESTION.get(g.qs[g.i]).opts.map(o => o.id),
  question: (id, phase = 'answer') => {
    mode = 'one';
    g = newGame(BANK, { seed: 1, first: 0, names: local.names, colours: colours(...local.colours) }); g.qs[0] = id; g.phase = phase; busy = false;
    const q = QUESTION.get(id), long = q.opts.slice().sort((a, b) => sayIn(b).length - sayIn(a).length);
    if (phase === 'guess') g.draft = long[0].id;
    if (phase === 'reveal') { g.picks[0] = [{ self: long[0].id, guess: long[1].id }, { self: long[1].id, guess: long[2].id }]; }
    render();
  },
  end: () => { g.i = g.qs.length; g.phase = 'done'; render(); },
};

localize();
show('menu');
// A shared link (?room=CODE): straight to the two-phone screen, joining that table.
// A new player first gives a name and a colour (the code is filled in); one who has played before joins at once.
const fromLink = codeFromLink();
if (fromLink && !me.name && !pairs().pairs.length) { show('link'); linkScreen(); $('code').value = fromLink; $('myName').focus({ preventScroll: true }); }
else if (fromLink) { mode = 'two'; made = false; show('link'); link.join(fromLink); linkScreen(); }
