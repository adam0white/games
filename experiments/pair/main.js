// Know Each Other: the page. sim.js holds the rules, net.js the two-phone wire, link.js the line to the table, saves.js
// what this phone keeps, extra.js the other games for two; this file shows, listens, sounds and saves.
import { newGame, act, done, turn, both, pick, hits, keeps, result, labSummary, labStart, labRound, labEnd, sheetFor, readNotes, keepSheet, dropSheet, aboutSeat, full, colours, cleanDetails,
  dotsFor, askView, streakAt, twoStep, applyVotes, canMore, animalPair, guideShown, isExtra, argueOf, argueResult, argueLab, cleanTally, ARGUES, ARGUE_MS, N, EXTRA, NOTES_KEY, NOTES_CAP, COLOURS, AGES, GENDERS, TAGS } from './sim.js';
import { BANK, OPTION, FUN, ANIMALS, source, t, lang, apply, setLang, say as sayIn } from './words.js';
import { icon, HUES, ICONS } from './art.js';
import { checkIcons, fromHex, fromWire, EMOJIS } from './net.js';
import { duo } from './link.js';
import { ME, LOCAL, PAIRS, KEYS, PREFS, HIDE, FILLED, EXTRAS_KEY, UI, TAB, readMe, readLocal, readPairs, rememberPair, forgetPair, readKeys, readHide, readFilled, readExtra, readUi, readTab } from './saves.js';
import { drawGames, drawPromo, promoStep, promoLab, clubOffer, FOLLOW, followIndex, followName, followHref } from './extra.js';
import { codeFromLink, linkFor, shareLink, newCode } from '../kit/room.js';
import { makeClub, joinClub, clubLink } from '../kit/club.js';
import { read, readJson, writeJson } from '../kit/save.js';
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
// The reactions two phones can send each other: an index into this list, never text (net.js EMOJIS is its length).
const EMOJI = ['❤️', '😂', '😮', '🤔', '👏', '🔥'];
const NUDGE_GAP = 10000, EMOJI_GAP = 1500; // the least time between two nudges, two emojis, from one phone

// ---------------------------------------------------------------- saves
// pair:prefs (sound, games finished, the old names) and pair:notes:v1 keep their shapes. saves.js lists every key.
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
const hideStore = () => readHide(readJson(HIDE, null));
const filledStore = () => readFilled(readJson(FILLED, null));
const extraStore = () => readExtra(readJson(EXTRAS_KEY, null));
const changeExtra = f => { const x = extraStore(); f(x); writeJson(EXTRAS_KEY, x); };
const latestNotes = () => readNotes(readJson(NOTES_KEY, null), id => !!source(id));
let notes = latestNotes();
// Keep and Delete start from what is stored now, not from this tab's copy, so another tab's change is not undone.
// The write comes first: when the phone refuses it (storage full or blocked) nothing changes and the answer is false.
const changeNotes = f => { const next = f(latestNotes()); if (!writeJson(NOTES_KEY, next)) return false; notes = next; return true; };
// The mode played last on this phone ('one' or 'two'): the menu offers it first.
const ui = readUi(readJson(UI, null));
const lastMode = m => { if (ui.mode !== m) { ui.mode = m; writeJson(UI, ui); } };
// The table this tab sits at (sessionStorage: this tab only, gone when it closes): a reload keeps "this phone made the
// code" and the tick beside it.
const tabStore = { read: code => { try { return readTab(JSON.parse(sessionStorage.getItem(TAB)), code); } catch { return null; } }, write: v => { try { v ? sessionStorage.setItem(TAB, JSON.stringify(v)) : sessionStorage.removeItem(TAB); } catch {} } };
// Players with no name get a friendly animal, drawn afresh on each visit (two phones: from the table's seed, so both agree).
const animals = animalPair(ANIMALS.length);
const seedAnimals = seed => { const n = ANIMALS.length, a = seed % n; return [a, (a + 1 + ((seed >>> 8) % (n - 1))) % n]; };
const animalName = i => sayIn(ANIMALS[i] ?? ANIMALS[0]);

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
  nudge: () => { tone(180, 0.12, 0.06, 'square'); setTimeout(() => tone(180, 0.12, 0.06, 'square'), 160); },
};

// ---------------------------------------------------------------- lab and options
// The lab hears (sim.js labStart, labRound, labEnd): the mode, each answer by its option id with whether the guess was
// right, how long it took, how often it changed and which row came first; play styles; keep going and stop early; the
// details players ticked, as ids, and who gave them. Never a name, a colour, a code, a seed, a pair or anything typed.
// On two phones each phone tells only about its own player.
const labRec = lab('pair', { lang, trace: false });
const rec = home(labRec, { slug: 'pair', back: ['#menu > .card'], lang });
const opts = settings('pair', {
  hints: { values: ['on', 'off'], def: 'on' },
  pace: { values: ['show', 'quick'], def: 'show' },
  flow: { values: ['turns', 'batch'], def: 'turns' },
}, { rec: labRec });
const hintsOn = () => opts.get('hints') === 'on';
const quick = () => reduced || opts.get('pace') === 'quick';
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- state
let held = null, stale = false; // a submit that came due while paused; words changed while paused
let screen = 'menu', paused = false, g = null, mode = 'one', busy = false, startedAt = null, firstTapAt = null, gameNo = 0, viewer = 0, keptThis = false, seat = 0;
let ahead = false; // two phones: this player chose to answer on while the other catches up
let runOpen = false; // a lab run is open: events inside it stay with it; none are sent after it ended
const cards = screens(['menu', 'link', 'pass', 'ask', 'wait', 'reveal', 'more', 'stop', 'fun', 'argue', 'end', 'learned', 'about', 'teaser', 'look', 'sheet', 'notes', 'paused']);
const nameOf = p => (g?.names[p] || '').trim() || (mode === 'two' && p === seat && me.name) || animalName(g ? g.animals[p] : animals[p]);
const colourOf = p => g?.colours[p] ?? (p ? 'teal' : 'coral');
const playing = () => ['pass', 'ask', 'wait', 'reveal', 'more', 'stop', 'fun', 'argue'].includes(screen);
const sayNow = text => { $('say').textContent = text; };
const later = (fn, ms) => setTimeout(fn, quick() ? Math.min(ms, 120) : ms);
const labSeats = () => (mode === 'two' ? [seat] : [0, 1]);
// any: also between runs (a tap on the end screen), as its own small record (kit/lab.js).
const event = (type, data, any = false) => { if (runOpen || any) rec.event(type, data); };
const until = (ok, ms) => new Promise(done => { const t0 = Date.now(), tick = () => (ok() || Date.now() - t0 > ms ? done() : setTimeout(tick, 50)); tick(); });

// Whose turn it is: the page takes that player's colour, and a band at the top names them (never colour alone).
function tint(p) {
  const on = p !== null && p !== undefined && g;
  document.body.classList.toggle('tinted', !!on);
  if (on) { document.body.style.setProperty('--tint', HEX[colourOf(p)]); $('whoseName').textContent = nameOf(p); }
}
// The nudge and emoji bar shows on the screens marked data-pokes in index.html (screen-rule.js counts the Nudge there).
const pokesShown = () => mode === 'two' && !!g && $(screen)?.dataset.pokes !== undefined && linkView?.status === 'live';
// One [data-step] group of a screen shows at a time (screen-rule.js: each is one view of the screen).
function steps(id, name) { for (const el of $(id).querySelectorAll('[data-step]')) el.hidden = el.dataset.step !== name; }
function show(name) {
  screen = name; paused = false;
  cards(name);
  $('pause').style.display = playing() ? 'grid' : 'none';
  if (!['pass', 'ask', 'wait', 'stop'].includes(name)) tint(null);
  $('pokes').hidden = !pokesShown();
  if (name === 'menu') menuLabels();
}
// A short line over the screen: a nudge, an emoji, "would like to stop". `go` adds a button.
let noticeKind = '', noticeTimer = 0;
function notice(text, kind = 'note', go = null) {
  clearTimeout(noticeTimer); noticeKind = kind;
  $('noticeText').textContent = text; $('noticeGo').hidden = !go; if (go) $('noticeGo').textContent = go;
  $('notice').hidden = false; sayNow(text);
  if (kind === 'note') noticeTimer = setTimeout(() => { $('notice').hidden = true; noticeKind = ''; }, 3500);
}
const unnotice = kind => { if (noticeKind === kind) { $('notice').hidden = true; noticeKind = ''; } };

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
function begin(first = prefs.games % 2, seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0, flow = opts.get('flow')) {
  snd.unlock?.(); snd.release?.();
  link.leave(); mode = 'one'; seat = 0; lastMode('one');
  // A fresh game: none of the questions of the game before it on this phone, while the bank can fill a game without them.
  g = newGame(BANK, { seed, first, names: local.names, animals, details: local.details, colours: colours(...local.colours), flow, skip: lastOne?.qs ?? [] });
  lastOne = g;
  started();
  render();
  fx('begin', voice.pass, () => bump('#passTitle'));
}
let lastOne = null; // the one-phone game before this one (its questions, the extra sets too)
function started() {
  gameNo++; keptThis = false; startedAt = performance.now(); busy = false; asked = []; ahead = false; runOpen = true;
  rec.start({ ...opts.snapshot(), lang: lang(), mode, ...labStart(labGame(), { mode, seats: labSeats(), filled: filledLocal() }) });
}
function endRun(outcome, summary) { if (!runOpen) return; runOpen = false; rec.end(outcome, summary); }

// Draw the screen for the game's phase.
function render() {
  if (!g) return show('menu');
  if (done(g)) return ending();
  if (g.phase === 'more') return moreCard();
  const q = QUESTION.get(g.qs[g.i]), num = t('qOf', { n: g.i + 1, of: g.qs.length });
  const p = mode === 'two' ? seat : turn(g), o = 1 - p;
  if (g.phase === 'pass') {
    const all = g.flow === 'batch' && g.i === g.from;
    $('passNum').textContent = all ? '' : num;
    // The holder does not change between one question's second answer and the next one's first: say so (sim.js keeps).
    const stay = keeps(g);
    $('passTitle').textContent = all ? t('passAll', { name: nameOf(p), n: g.qs.length - g.from }) : t(stay ? 'passKeep' : 'passTo', { name: nameOf(p) });
    $('passSub').textContent = all ? t('passAllSub', { other: nameOf(o) }) : t(stay ? 'passKeepSub' : 'passAnswer', { other: nameOf(o) });
    $('pass').classList.toggle('stay', stay && !all);
    $('flowGo').hidden = !(g.flow === 'turns' && g.sets === 1 && g.picks.every(x => !x[0] && !x[1]));
    show('pass'); tint(p);
  } else if (g.phase === 'answer') {
    askCard(q, p, o, num);
    show('ask'); tint(p);
  } else if (g.phase === 'wait') {
    waitCard(num);
    show('wait'); tint(p);
  } else if (g.phase === 'reveal') {
    revealCard(q);
    show('reveal');
  }
}
function dots(el) {
  el.replaceChildren(...dotsFor(g).map(c => { const d = document.createElement('i'); d.className = c; return d; }));
}

// ---------------------------------------------------------------- the ask screen: both answers on one screen
// Two rows of the same answers: "You" (your own pick) and "Them" (your guess for the other). Either can change until
// Submit. The cards are radios in two radiogroups, each named by the words on it (aria-labelledby). The lab keeps no
// input trace on this page (`trace: false` above; page-check.mjs fails when it is turned on) and kit/lab.js never names
// a custom radio, so the words of an answer do not reach a record. Their order is shuffled each time with an unrecorded
// random draw; "None of these" and "Something else" stay last. Each row carries its player's colour as a badge.
let order = [], orderFor = null, draft = null;
function askCard(q, p, o, num) {
  const key = `${gameNo}:${g.i}:${g.step}:${q.id}:${p}`;
  if (orderFor !== key) {
    const v = askView(g);
    order = q.opts.map((x, k) => ({ o: x, k, r: isExtra(x.id) ? 2 + k : Math.random() })).sort((x, y) => x.r - y.r);
    orderFor = key; draft = { self: v.self, guess: v.guess, at: performance.now(), ch: 0, them: null };
  }
  $('askNum').textContent = num; dots($('askDots'));
  $('askWho').textContent = t('askWho', { name: nameOf(p) });
  $('askQ').textContent = sayIn(q);
  $('youLabel').textContent = t('rowYou'); $('youLabel').style.setProperty('--c', HEX[colourOf(p)]);
  $('themLabel').textContent = t('rowThem', { other: nameOf(o) }); $('themLabel').style.setProperty('--c', HEX[colourOf(o)]);
  for (const row of ['self', 'guess']) $(row === 'self' ? 'choices' : 'guesses').replaceChildren(...order.map(({ o: x, k }, n) => {
    const c = document.createElement('div'), on = draft[row] === x.id;
    c.className = 'choice' + (on ? ' chosen' : '') + (isExtra(x.id) ? ' extra' : ''); c.setAttribute('role', 'radio'); c.setAttribute('aria-checked', String(on));
    c.tabIndex = on || (!draft[row] && n === 0) ? 0 : -1;
    c.style.setProperty('--hue', isExtra(x.id) ? '#eee4de' : HUES[k % HUES.length]); c.style.setProperty('--d', `${n * 30}ms`);
    const words = document.createElement('span'); words.className = 'w'; words.id = `${row}w${n}`; words.textContent = sayIn(x);
    c.setAttribute('aria-labelledby', words.id);
    c.innerHTML = icon(x.icon); c.append(words);
    c.dataset.n = n; c.dataset.row = row;
    return c;
  }));
  $('submit').disabled = !(draft.self && draft.guess);
  $('askHelp').textContent = draft.self && draft.guess ? '' : t('pickBoth');
}
function choose(row, n) {
  if (busy || !g || paused || screen !== 'ask') return;
  const chosen = order[n]; if (!chosen) return;
  firstTapAt ??= performance.now(); help.done();
  if (draft[row] && draft[row] !== chosen.o.id) draft.ch++;
  draft.them ??= row === 'guess';
  draft[row] = chosen.o.id;
  const box = $(row === 'self' ? 'choices' : 'guesses'), els = [...box.children];
  els.forEach((el, i) => { el.classList.toggle('chosen', i === n); el.setAttribute('aria-checked', String(i === n)); el.tabIndex = i === n ? 0 : -1; });
  $('submit').disabled = !(draft.self && draft.guess);
  $('askHelp').textContent = draft.self && draft.guess ? '' : t('pickBoth');
  fx(row === 'self' ? 'answer' : 'guess', () => voice.tap(n % 4), () => bump(els[n]));
}
for (const id of ['choices', 'guesses']) {
  $(id).addEventListener('click', e => { const c = e.target.closest('.choice'); if (c) choose(c.dataset.row, Number(c.dataset.n)); });
  $(id).addEventListener('keydown', e => {
    const c = e.target.closest('.choice'); if (!c) return;
    const n = Number(c.dataset.n), els = [...$(id).children];
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(c.dataset.row, n); return; }
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (step) { e.preventDefault(); const m = (n + step + els.length) % els.length; els.forEach((el, i) => { el.tabIndex = i === m ? 0 : -1; }); els[m].focus(); }
  });
}
$('submit').addEventListener('click', () => {
  if (busy || !g || paused || screen !== 'ask') return;
  if (!(draft.self && draft.guess)) { bump('#askHelp'); return; }
  busy = true;
  const game = g, at = g.i, step = g.step, { self, guess } = draft, meta = { ms: performance.now() - draft.at, ch: draft.ch, them: !!draft.them };
  fx('submit', voice.lock, () => bump('#submit'));
  // The answer belongs to this game and this step: a game left or replaced meanwhile drops it, and a pause holds it.
  later(function commit() {
    if (g !== game || game.i !== at || game.step !== step) { busy = false; return; }
    if (paused) { held = commit; return; }
    busy = false;
    if (mode === 'two') return twoSubmit(self, guess, meta);
    act(g, { t: 'submit', self, guess, meta }, BANK);
    render();
  }, 260);
});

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
  const i = g.i, p = g.picks[i], h = hits(g, i), streak = streakAt(g, i);
  $('revNum').textContent = t('qOf', { n: i + 1, of: g.qs.length }); dots($('revDots'));
  $('revQ').textContent = sayIn(q);
  const hue = id => (isExtra(id) ? '#eee4de' : HUES[q.opts.findIndex(x => x.id === id) % HUES.length]);
  for (const s of [0, 1]) {
    const row = $('row' + s); row.style.setProperty('--c', HEX[colourOf(s)]);
    const self = OPTION.get(p[s].self), guess = OPTION.get(p[1 - s].guess);
    row.replaceChildren(mini(t('picked', { name: nameOf(s) }), self, hue(self.id)), mini(t('guessed', { name: nameOf(1 - s) }), guess, hue(guess.id), h[1 - s] ? 'yes' : 'no'));
  }
  const card = $('reveal').firstElementChild, allRight = h[0] && h[1], any = h[0] || h[1];
  card.classList.remove('go', 'hit', 'miss'); void card.offsetWidth;
  card.classList.add('go'); card.classList.toggle('fast', quick()); card.classList.toggle('slow', !quick());
  $('verdict').textContent = ''; $('streakLine').textContent = ''; $('scoreLine').textContent = '';
  $('next').textContent = t(i + 1 >= g.qs.length && (g.stopped || !canMore(BANK, g)) ? 'seeScore' : 'next');
  $('next').disabled = true;
  later(() => {
    if (screen !== 'reveal' || g?.i !== i) return;
    card.classList.add(any ? 'hit' : 'miss');
    const right = h[0] ? 0 : 1;
    $('verdict').textContent = (allRight ? t('v_both') : any ? t('v_one', { name: nameOf(right) }) : t('v_none')) + (p[0].self === p[1].self ? ' ' + t('v_same') : '');
    $('streakLine').textContent = allRight && streak >= 2 ? t('streak', { n: streak }) : '';
    $('scoreLine').textContent = t('score', { n: result(g).score });
    $('next').disabled = false;
    sayNow(t(allRight ? 'say_match' : any ? 'say_one' : 'say_miss'));
    fx(any ? 'match' : 'miss', () => (any ? voice.match(streak) : voice.miss()), () => { bump('#verdict'); if (any) burst($('burst'), (allRight ? 14 : 6) + 4 * Math.min(4, streak)); });
  }, 900);
}
// The lab hears each revealed question once, from the phone(s) that answered it.
function recordRound(i) { for (const s of labSeats()) if (g.picks[i]?.[s]) event('round', labRound(g, i, s, mode)); }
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

// ---------------------------------------------------------------- keep going, stop early
function moreCard() {
  $('moreTitle').textContent = t('moreTitle', { n: g.qs.length });
  $('moreSub').textContent = t('moreSub', { k: EXTRA });
  let line = '';
  if (mode === 'two' && linkView) {
    const v = linkView.view.votes, mine = v[seat].more > g.sets, theirs = v[1 - seat].more > g.sets;
    line = mine && !theirs ? t('moreWait', { other: nameOf(1 - seat) }) : theirs && !mine ? t('moreTheirs', { other: nameOf(1 - seat) }) : '';
    $('moreGo').disabled = mine;
  } else $('moreGo').disabled = false;
  $('moreLine').textContent = line;
  $('moreGo').hidden = !canMore(BANK, g);
  show('more');
  promo();
}
// Other games for two, a little stronger each set (extra.js promoStep): drawn once per set, told to the lab once.
let promoFor = '', promoDrawn = '', promoShown = [], promoNow = 'none';
async function promo() {
  const key = `${gameNo}:${g.sets}`, k = g.sets + Math.min(2, prefs.games), step = promoStep(k);
  if (promoDrawn === key + lang()) return;
  promoDrawn = key + lang(); promoNow = step;
  const first = promoFor !== key; promoFor = key;
  promoShown = await drawPromo($('promoBox'), step, result(g, id => OPTION.get(id)).pairTrait, k, (e, x) => leaveFor(e, x, step));
  if (first && promoShown.length) event('promo', promoLab(step, promoShown));
}
// A tap on another game: the lab hears which; on two phones the partner is told (and, for a game with rooms, given the
// same fresh room code), then this phone goes. A game in progress ends as left.
async function leaveFor(e, x, step) {
  e.preventDefault();
  event('promo', promoLab(step, step === 'end' ? [] : promoShown, x.slug), true);
  if (g && !done(g)) endRun('left', { at: g.i, of: N });
  let href = x.href;
  const f = followIndex(x.slug);
  if (mode === 'two' && linkView?.status === 'live' && linkView.key && f >= 0) {
    const room = FOLLOW[f].room ? newCode() : '';
    link.go(f, room); href = followHref(f, room);
    await until(() => link.state.view.go[seat]?.game === f, 2500);
  }
  location.href = href;
}
$('moreGo').addEventListener('click', () => {
  if (!g || paused) return;
  fx('more', voice.button, () => bump('#moreGo'));
  if (mode === 'two') { link.vote('more', g.sets + 1); moreCard(); return; }
  if (act(g, { t: 'more' }, BANK)) event('more', { sets: g.sets });
  render();
});
$('finishGo').addEventListener('click', () => {
  if (!g || paused) return;
  fx('finish', voice.button, null);
  if (mode === 'two') { link.vote('finish', g.sets); g.phase = 'done'; return render(); }
  act(g, { t: 'finish' }); render();
});
function stopCard() {
  const two = mode === 'two', v = two && linkView ? linkView.view.votes : null;
  const on = s => (two ? v?.[s]?.stop === 1 : !!g.stop[s]);
  for (const [id, s] of [['stopA', two ? seat : 0], ['stopB', 1]]) {
    const b = $(id); b.textContent = two ? t('stopYes') : t('stopAgree', { name: nameOf(s) });
    b.setAttribute('aria-pressed', String(on(s))); b.classList.toggle('on', on(s));
  }
  $('stopB').hidden = two;
  $('stopLine').textContent = two ? (on(seat) && !on(1 - seat) ? t('stopWait', { other: nameOf(1 - seat) }) : on(1 - seat) && !on(seat) ? t('stopAsked', { other: nameOf(1 - seat) }) : '') : '';
}
function openStop() { if (!g || done(g) || g.stopped) return; unnotice('stop'); stopCard(); show('stop'); fx('stop', voice.button, null); }
for (const b of document.querySelectorAll('.stopGo')) b.addEventListener('click', openStop);
function agree(s) {
  if (!g || paused) return;
  fx('agree', voice.button, null);
  if (mode === 'two') { link.vote('stop', linkView?.view.votes[seat].stop ? 0 : 1); stopCard(); return; }
  act(g, { t: g.stop[s] ? 'unstop' : 'stop', seat: s });
  if (g.stopped) { event('stop', { k: g.qs.length }); return render(); }
  stopCard();
}
$('stopA').addEventListener('click', () => agree(0));
$('stopB').addEventListener('click', () => agree(1));
$('stopBack').addEventListener('click', () => {
  fx('back', voice.button, null);
  if (mode === 'two') { link.vote('stop', 0); return twoRender(true); }
  act(g, { t: 'unstop', seat: 0 }); act(g, { t: 'unstop', seat: 1 });
  render();
});

// ---------------------------------------------------------------- two phones
// link.js keeps the move list. This page builds the game from it once both profiles are in; sim.js twoStep says which
// screen this phone shows: answer, wait (with things to do meanwhile), reveal, keep going, or the end.
const link = duo({
  me: () => ({ name: me.name, colour: me.colour, details: me.details, hide: hideMine() }),
  store: {
    keys: () => readKeys(readJson(KEYS, null)),
    saveKeys: (code, jwk) => { const k = readKeys(readJson(KEYS, null)); if (jwk) k.keys[code] = { jwk, at: Date.now() }; else delete k.keys[code]; writeJson(KEYS, k); },
    pairs,
    savePair: p => { const all = rememberPair(pairs(), p); writeJson(PAIRS, all); return all.pairs.find(x => x.id === p.id); },
    salt: () => fromHex(me.salt),
  },
  onChange: s => linkChanged(s),
  onPoke: (kind, n) => poked(kind, n),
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
const theirs = () => (linkView?.key && linkView.seat !== null ? fromWire(linkView.view.profiles[1 - linkView.seat]) : null);
function linkChanged(s) {
  linkView = s;
  roomInAddress(s.status !== 'off' && s.code ? s.code : '');
  tabNote();
  const v = s.view, otherSeat = s.seat === null ? 1 : 1 - s.seat;
  rememberHide();
  // Remember the other phone's player as last seen.
  const them = theirs();
  if (them && s.pair) {
    const p = s.pair;
    if (p.name !== them.name || p.colour !== them.colour || JSON.stringify(p.details) !== JSON.stringify(them.details)) writeJson(PAIRS, rememberPair(pairs(), { id: p.id, name: them.name, colour: them.colour, details: them.details ?? p.details }));
    if (g && mode === 'two') { g.names[otherSeat] = them.name; if (them.details) g.details[otherSeat] = cleanDetails(them.details); }
  }
  // A game: both first profiles are in. Built once for this table game; questions both answered (a reload) are behind.
  const key = `${s.code}:${s.game.game}:${s.game.seed}`;
  if (s.key && s.ready && v.firsts[0] && v.firsts[1] && gameKey !== key) {
    const p = v.firsts.map(fromWire);
    const prev = g, prevMode = mode, prevSeat = seat;
    g = newGame(BANK, { seed: s.game.seed, details: p.map(x => x.details), names: p.map(x => x.name), animals: seedAnimals(s.game.seed), colours: colours(p[0].colour, p[1].colour) });
    mode = 'two'; seat = s.seat; twoSync(true);
    const finished = g.picks.every((_, i) => both(g, i)) && (g.stopped || Math.max(v.votes[0].finish, v.votes[1].finish) >= g.sets);
    if (finished && screen === 'link') { g = prev; mode = prevMode; seat = prevSeat; gameKey = key; link.again(); return linkScreen(); } // an old finished game: start a new one
    gameKey = key; snd.unlock?.();
    while (g.rev < g.qs.length && both(g, g.rev)) g.rev++;
    started(); twoSync(); sendFill(); twoRender(true); fx('begin', voice.pass, null);
    return;
  }
  if (g && mode === 'two' && gameKey === key) { twoSync(); stopNotice(); twoRender(); $('pokes').hidden = !pokesShown(); argueCheck(); followCheck(); clubNotice(); if (screen === 'end') clubCard(); }
  if (screen === 'link') linkScreen();
}
// What the list says, into this phone's game: answers both opened, this phone's own locked ones, and the votes.
function twoSync(quiet = false) {
  const v = linkView.view, sets = g.sets, wasStopped = g.stopped;
  for (const [r, o] of Object.entries(v.opens)) {
    const i = Number(r), q = QUESTION.get(g.qs[i]);
    if (!q || !o[0] || !o[1]) continue;
    for (const s of [0, 1]) if (!g.picks[i][s]) pick(g, s, i, q.opts[o[s].self]?.id, q.opts[o[s].guess]?.id);
  }
  for (const [r, m] of Object.entries(linkView.mine)) {
    const i = Number(r), q = QUESTION.get(g.qs[i]);
    if (q && !g.picks[i][seat]) pick(g, seat, i, q.opts[m.self]?.id, q.opts[m.guess]?.id);
  }
  applyVotes(BANK, g, v);
  if (quiet) return;
  if (g.sets > sets) { event('more', { sets: g.sets }); ahead = false; }
  if (g.stopped && !wasStopped) event('stop', { k: g.qs.length });
}
// Which screen now. It moves this phone on by itself only from a screen that waits (or when the game stopped): a player
// in the middle of answering, reading a reveal, or playing a fun question is never pulled away.
function twoRender(force = false) {
  if (!g || mode !== 'two') return;
  if (paused) { stale = true; return; }
  const st = twoStep(g, seat, ahead);
  if (st.phase === 'done') { if (['end', 'learned', 'about', 'teaser', 'look', 'sheet'].includes(screen)) return; g.phase = 'done'; return render(); }
  const auto = force || ['wait', 'more', 'link'].includes(screen) || (g.stopped && ['ask', 'stop', 'fun'].includes(screen));
  if (!auto) { if (screen === 'stop') stopCard(); return; }
  g.i = st.i; g.phase = st.phase; render();
}
function twoSubmit(self, guess, meta) {
  const q = QUESTION.get(g.qs[g.i]), idx = x => q.opts.findIndex(o => o.id === x), i = g.i;
  pick(g, seat, i, self, guess, undefined, meta);
  link.answer(i, idx(self), idx(guess));
  twoSync(); twoRender(true);
}
function waitCard(num) {
  const v = linkView.view, len = g.qs.length, o = 1 - seat;
  const theirsDone = Math.min(len, Object.entries(v.locks).filter(([r, l]) => Number(r) < len && l[o]).length);
  $('waitNum').textContent = num;
  $('waitSub').textContent = t('waitSub', { other: nameOf(o) });
  $('waitProgress').textContent = t('waitProgress', { other: nameOf(o), n: theirsDone, of: len });
  $('aheadGo').hidden = $('waitHint').hidden = g.stopped || g.picks.every(p => p[seat]);
}
$('aheadGo').addEventListener('click', () => { fx('ahead', voice.button, null); ahead = true; twoRender(true); });
$('funGo').addEventListener('click', () => { fx('fun', voice.sparkle, null); funCard(); });
$('aboutGo').addEventListener('click', () => { fx('about', voice.button, null); aboutFor(seat, () => twoRender(true)); });
// Stop: the other player's vote shows as a line with a button, wherever this player is.
function stopNotice() {
  const v = linkView.view.votes;
  if (!g.stopped && !done(g) && v[1 - seat].stop && !v[seat].stop && screen !== 'stop') { if (noticeKind !== 'stop') notice(t('stopAsked', { other: nameOf(1 - seat) }), 'stop', t('stopOpen')); }
  else unnotice('stop');
  if (screen === 'stop') stopCard();
  if (screen === 'more') moreCard();
}
$('noticeGo').addEventListener('click', () => {
  if (noticeKind === 'stop') return openStop();
  if (noticeKind === 'argue') return argueOpen(argueAsk);
  if (noticeKind === 'go') return follow();
  if (noticeKind === 'club') { unnotice('club'); if (g && done(g)) { toEnd(); clubCard(); } else $('clubGo').click(); }
});

// Just for fun, while waiting: a silly question nobody scores, keeps or sends.
let funQ = null, funOrder = [];
function funCard() {
  funQ = FUN[Math.floor(Math.random() * FUN.length)];
  funOrder = funQ.opts.slice().sort(() => Math.random() - 0.5);
  $('funQ').textContent = sayIn(funQ); $('funLine').textContent = '';
  $('funChoices').replaceChildren(...funOrder.map((x, n) => {
    const c = document.createElement('button'); c.type = 'button'; c.className = 'choice'; c.style.setProperty('--hue', HUES[n % HUES.length]);
    const w = document.createElement('span'); w.className = 'w'; w.textContent = sayIn(x);
    c.innerHTML = icon(x.icon); c.append(w);
    c.addEventListener('click', () => { [...$('funChoices').children].forEach(el => el.classList.toggle('chosen', el === c)); $('funLine').textContent = t('funPicked'); fx('funPick', () => voice.tap(n), () => bump(c)); });
    return c;
  }));
  show('fun');
}
$('funNext').addEventListener('click', () => { fx('fun', voice.button, null); funCard(); });
$('funBack').addEventListener('click', () => { fx('back', voice.button, null); twoRender(true); });

// Nudges and emojis: sent as small moves (net.js), shown on the other phone as a buzz or a shake, and a line.
let lastNudge = 0, lastEmoji = 0, argueAsk = null;
function poke(k) { event('poke', { kind: k }); }
$('nudgeGo').addEventListener('click', () => {
  const now = Date.now();
  if (now - lastNudge < NUDGE_GAP || !link.nudge()) return bump('#nudgeGo');
  lastNudge = now; poke('nudge'); fx('nudge', voice.button, () => bump('#nudgeGo'));
});
$('emojiBar').replaceChildren(...EMOJI.slice(0, EMOJIS).map((e, n) => {
  const b = document.createElement('button'); b.type = 'button'; b.className = 'emoji'; b.textContent = e;
  b.setAttribute('aria-label', t('emojiAria', { e })); b.dataset.n = n;
  b.addEventListener('click', () => {
    const now = Date.now();
    if (now - lastEmoji < EMOJI_GAP || !link.emoji(n)) return bump(b);
    lastEmoji = now; poke('emoji'); fx('emoji', voice.button, () => bump(b));
  });
  return b;
}));
function poked(kind, n) {
  if (!g || mode !== 'two') return;
  const who = nameOf(1 - seat);
  if (kind === 'nudge') {
    try { navigator.vibrate?.([80, 60, 80]); } catch {}
    if (!reduced) { document.body.classList.remove('shake'); void document.body.offsetWidth; document.body.classList.add('shake'); }
    notice(t('nudged', { other: who })); fx('nudged', voice.nudge, null);
  } else if (kind === 'argue') {
    if (argue?.n === n && argue.phase !== 'intro') return argueCheck();
    if (screen === 'argue' && argue?.phase === 'intro' && argue.n === n) return;
    argueAsk = n; notice(t('argueAsked', { other: who }), 'argue', t('argueJoin'));
  } else if (kind === 'emoji' && EMOJI[n]) {
    notice(t('gotEmoji', { other: who, e: EMOJI[n] }));
    if (!reduced) { const f = document.createElement('i'); f.className = 'floatEmoji'; f.textContent = EMOJI[n]; f.setAttribute('aria-hidden', 'true'); document.body.append(f); setTimeout(() => f.remove(), 1600); }
    fx('emojiIn', voice.sparkle, null);
  }
}

// The two-phone screen, one step at a time (index.html [data-step]; steps() shows one):
//   who     1  this phone's name and colour (skipped once it has a name; "change" brings it back)
//   way     2  make a code, or join one. An invited phone (a link with a code it has never sat at) sees this step as
//              "You are invited": its name and colour, Join as the one main button, no Make button.
//   share   3  the phone that made the code: the code, Send the link, and who it waits for
//   check   4  both phones show the same two pictures; Start
//   status     everything that waits or went wrong: one line that says what, one hint, at most one next step
// `made`: true on the phone that made the code, false on one that joined, null after a reload with nothing remembered
// (then the first seat counts as the maker), 'again' for a remembered pair, Play again, and after Start.
let invite = '', whoOpen = false, startedHere = false, copiedAt = 0;
// A link with a code is an invite unless this phone has sat at that table before (kit/room.js keeps a seat key per
// table; link.js keeps its half of a pairing; a finished pairing keeps the code): then it is a reload, or the same link
// tapped twice, and the phone goes straight back to its seat.
const invited = code => !(read(`kit-room:pair:${code}`) || readKeys(readJson(KEYS, null)).keys[code] || pairs().pairs.some(p => p.code === code));
const myNameNow = () => { const typed = $('myName').value.trim().slice(0, 14); if (typed !== me.name) { me.name = typed; storeMe(); } };
function linkScreen() {
  const s = linkView ?? link.state, live = s.status !== 'off';
  const head = (n, title, sub = '') => { $('linkStep').textContent = n ? t('stepOf', { n, of: 5 }) : ''; $('linkStep').hidden = !n; $('linkTitle').textContent = title; $('linkSub').textContent = sub; $('linkSub').hidden = !sub; };
  const who = on => {
    $('whoRow').hidden = !on; if (!on) return;
    if (document.activeElement !== $('myName')) $('myName').value = me.name || animalName(animals[0]);
    swatches($('swMe'), me.colour, null, c => { me.colour = c; storeMe(); linkScreen(); }, me.name || t('yourName'));
  };
  $('hideBox').hidden = true;
  if (!live) {
    const first = !invite && (whoOpen || !me.name);
    who(first || !!invite);
    if (first) { head(1, t('st_who'), t('whoSub')); return steps('link', 'who'); }
    head(invite ? 0 : 2, t(invite ? 'invitedTitle' : 'st_way'), t(invite ? 'invitedSub' : 'linkSub'));
    for (const id of ['makeRow', 'orLine', 'code', 'whoEdit']) $(id).hidden = !!invite;
    $('ownGo').hidden = !invite; $('joinGo').classList.toggle('main', !!invite);
    $('whoEdit').textContent = t('whoEdit', { name: me.name || animalName(animals[0]) });
    if (invite) $('code').value = invite;
    pairsList($('pairsList'), true); $('pairsMore').hidden = !!invite || !pairs().pairs.length;
    return steps('link', 'way');
  }
  who(false);
  const otherSeat = s.seat === null ? 1 : 1 - s.seat, other = s.seats[otherSeat], theirName = s.pair?.name || t('someone');
  const bad = { unreachable: 'unreachable', full: 'full', version: 'version', closed: 'closed', stranger: 'stranger', failed: 'unreachable' }[s.status];
  const maker = made === true || (made === null && s.seat === 0), inviting = s.mode === 'invite' && !s.key;
  // The tick beside the code, on the phone that made it, until Start (the tick rides in the profile Start sends).
  const tick = () => { $('hideBox').hidden = false; $('hideTick').checked = hideNow; };
  const status = (line, hint = '', next = '') => {
    head(startedHere && !bad ? 5 : 0, t(bad ? 'st_bad' : 'st_wait'));
    $('linkStatus').textContent = line; $('linkHint').textContent = hint; $('linkHint').hidden = !hint;
    $('linkRetry').hidden = next !== 'retry' && next !== 'reload'; $('linkRetry').textContent = t(next === 'reload' ? 'reload' : 'tryAgain');
    $('linkOwn').hidden = next !== 'own'; $('linkHere').hidden = !bad;
    steps('link', 'status');
  };
  if (bad) return status(t(bad), bad === 'full' ? t('fullHint') : '', bad === 'version' ? 'reload' : bad === 'full' || bad === 'stranger' ? 'own' : 'retry');
  if (s.status === 'connecting') return status(t('connecting'));
  if (inviting && maker) {
    head(3, t('st_share'), t('codeHelp'));
    $('codeShown').textContent = s.code;
    $('shareLine').textContent = Date.now() - copiedAt < 4000 ? t('copied') : '';
    $('shareWait').textContent = other ? t('pairing') : t('shareWait');
    tick();
    return steps('link', 'share');
  }
  // A phone that came to join: nobody at the code (a wrong or old code), or the friend's phone is away. It keeps
  // waiting (the phones pair if the friend arrives) and offers a code of its own.
  if (inviting && !other) return status(t('alone'), t('aloneHint'), 'own');
  if (inviting && !other.on) return status(t('away'), t('awayHint'), 'own');
  if (inviting) return status(t('pairing'));
  if (s.mode === 'pair' && !s.ready && made !== 'again') {
    head(4, t('st_check'));
    $('checkIcons').innerHTML = checkIcons(s.key, ICONS).map(icon).join('');
    if (maker) tick();
    return steps('link', 'check');
  }
  status(startedHere ? t('startWait', { name: theirName }) : t('pairWait', { name: theirName }));
}
function pairsList(box, withForget) {
  const list = pairs().pairs;
  // The menu shows the pair played with last; the rest are under "Saved partners" on the two-phone screen.
  box.replaceChildren(...list.slice(0, withForget ? 12 : 1).map(p => {
    const row = document.createElement('p'); row.className = 'pairRow';
    const go = document.createElement('button'); go.className = withForget ? '' : 'pairGo main'; go.style.setProperty('--c', HEX[p.colour]);
    go.textContent = t('pairAgain', { name: p.name || t('someone') });
    go.addEventListener('click', () => { fx('pairGo', voice.button, null); openPair(p); });
    row.append(go);
    if (withForget) {
      const x = document.createElement('button'); x.className = 'quiet forget rowCtl'; x.textContent = '×'; x.setAttribute('aria-label', t('forget', { name: p.name || t('someone') }));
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
const atTable = how => { snd.unlock?.(); made = how; gameKey = ''; hideNow = false; startedHere = false; copiedAt = 0; invite = ''; whoOpen = false; lastMode('two'); };
function openPair(p) { firstTapAt ??= performance.now(); atTable('again'); link.openPair(p); show('link'); linkScreen(); }
function makeCode() { atTable(true); link.make(); linkScreen(); }
$('two').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('two', voice.button, null); link.leave(); made = false; invite = ''; whoOpen = false; show('link'); linkScreen(); });
$('myName').addEventListener('input', e => { me.name = e.target.value.slice(0, 14); storeMe(); });
$('myName').addEventListener('keydown', e => { if (e.key === 'Enter') (invite ? $('joinGo') : $('whoNext')).click(); });
$('whoNext').addEventListener('click', () => { fx('next', voice.button, null); myNameNow(); whoOpen = false; if (!me.name) { me.name = animalName(animals[0]).slice(0, 14); storeMe(); } linkScreen(); });
$('whoEdit').addEventListener('click', () => { fx('who', voice.button, null); whoOpen = true; linkScreen(); $('myName').focus({ preventScroll: true }); });
$('make').addEventListener('click', () => { fx('make', voice.button, null); makeCode(); });
$('code').addEventListener('input', e => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 4); });
const joinTyped = () => {
  const code = invite || $('code').value;
  if (!/^[A-Z]{4}$/.test(code)) return bump('#code');
  if (invite) myNameNow();
  fx('join', voice.button, null); atTable(false); link.join(code); linkScreen();
};
$('joinGo').addEventListener('click', joinTyped);
$('code').addEventListener('keydown', e => { if (e.key === 'Enter') joinTyped(); });
// "Start my own instead" on the invited screen: the plain make-or-join step, with the name as typed.
$('ownGo').addEventListener('click', () => { fx('own', voice.button, null); myNameNow(); invite = ''; $('code').value = ''; roomInAddress(''); linkScreen(); });
// The one next step after a join that failed: a code of this phone's own, ready to send.
$('linkOwn').addEventListener('click', () => { fx('make', voice.button, null); link.leave(); makeCode(); });
$('shareGo').addEventListener('click', async () => {
  const how = await shareLink(linkFor(link.state.code), t('shareWords'));
  if (how === 'copied') { copiedAt = Date.now(); $('shareLine').textContent = t('copied'); sayNow(t('copied')); setTimeout(() => { if (screen === 'link') linkScreen(); }, 4100); }
  fx('share', voice.button, () => bump('#shareGo'));
});
$('startGo').addEventListener('click', () => { fx('start', voice.button, null); made = 'again'; startedHere = true; link.start(); linkScreen(); });
$('linkRetry').addEventListener('click', () => { fx('retry', voice.button, null); if (link.state.status === 'version') return location.reload(); link.retry(); linkScreen(); });
$('linkHere').addEventListener('click', () => { fx('play', voice.button, null); begin(); });
// Back: from a code this phone made, to make-or-join; from anything else, to the menu.
$('linkBack').addEventListener('click', () => {
  fx('back', voice.button, null);
  const live = link.state.status !== 'off', mine = made === true;
  if (live) link.leave();
  if (live && mine) { made = false; return linkScreen(); }
  if (whoOpen && me.name) { whoOpen = false; return linkScreen(); }
  invite = ''; roomInAddress(''); show('menu');
});

// ---------------------------------------------------------------- argue it out
// Offered on the keep-going card. Looks like a button-mashing contest (the bar follows the pushes); the reveal says the
// one who gave way wins (sim.js argueResult). On two phones each plays blind on their own phone; the tallies meet over
// the table and the reveal waits for both.
let argue = null;
const argueTry = () => { let n = 0; while (linkView?.view.argues[n]?.[seat]) n++; return n; };
function argueOpen(n = null) {
  if (!g) return;
  const two = mode === 'two';
  if (two) n ??= argueTry();
  const v = two ? argueOf(g.seed + n) : argueOf(extraStore().argues);
  clearInterval(argue?.timer);
  argue = { n, v, phase: 'intro', tallies: [{ push: 0, give: 0 }, { push: 0, give: 0 }], sides: two ? [seat] : [0, 1], t0: 0, timer: 0, recorded: false };
  unnotice('argue');
  argueDraw(); show('argue'); fx('argue', voice.sparkle, null);
}
function argueDraw() {
  const a = argue, two = mode === 'two';
  $('argueTitle').textContent = t('argueTitle_' + a.v);
  $('argueSub').textContent = two ? t('argueSubTwo', { other: nameOf(1 - seat) }) : t('argueSub');
  for (const s of [0, 1]) {
    const side = $('side' + s), mine = a.sides.includes(s), gave = a.tallies[s].give > 0;
    side.hidden = !mine; side.style.setProperty('--c', HEX[colourOf(s)]);
    $('argueName' + s).textContent = nameOf(s);
    $('argueCount' + s).textContent = a.tallies[s].push;
    $('push' + s).textContent = t('push_' + a.v); $('give' + s).textContent = gave ? t('argueGave') : t('give_' + a.v);
    $('push' + s).disabled = $('give' + s).disabled = a.phase !== 'live' || gave;
  }
  const lead = two ? -Math.min(40, a.tallies[seat].push) * (seat ? -1 : 1) : a.tallies[1].push - a.tallies[0].push;
  $('argueMark').style.left = `${Math.max(6, Math.min(94, 50 + lead * 1.5))}%`;
  $('argueStartRow').hidden = a.phase !== 'intro';
  $('argueClock').textContent = a.phase === 'count' ? String(a.count) : a.phase === 'live' ? String(Math.max(0, Math.ceil((ARGUE_MS - (performance.now() - a.t0)) / 1000))) : '';
  $('argueResult').hidden = a.phase !== 'done'; $('argue').classList.toggle('done', a.phase === 'done'); // the reveal needs the room on a small phone
  $('argueWaitLine').textContent = a.phase === 'wait' ? t('argueWait', { other: nameOf(1 - seat) }) : '';
}
$('argueStart').addEventListener('click', () => {
  const a = argue; if (!a || a.phase !== 'intro') return;
  a.phase = 'count'; a.count = quick() ? 1 : 3; argueDraw(); fx('count', () => voice.tick(0), null);
  a.timer = setInterval(() => {
    if (argue !== a) return clearInterval(a.timer);
    if (a.phase === 'count') {
      if (--a.count > 0) { fx('count', () => voice.tick(3 - a.count), null); return argueDraw(); }
      a.phase = 'live'; a.t0 = performance.now(); fx('go', voice.lock, null); return argueDraw();
    }
    if (a.phase === 'live' && performance.now() - a.t0 >= ARGUE_MS) { clearInterval(a.timer); return argueDone(); }
    argueDraw();
  }, quick() ? 250 : 1000 / 4);
});
for (const s of [0, 1]) {
  $('push' + s).addEventListener('click', () => {
    const a = argue; if (!a || a.phase !== 'live' || a.tallies[s].give) return;
    a.tallies[s].push = Math.min(400, a.tallies[s].push + 1); argueDraw(); fx('push', () => voice.tap(a.tallies[s].push % 4), () => bump('#argueCount' + s));
  });
  $('give' + s).addEventListener('click', () => {
    const a = argue; if (!a || a.phase !== 'live' || a.tallies[s].give) return;
    a.tallies[s].give = Math.max(1, Math.round(performance.now() - a.t0)); argueDraw(); fx('give', voice.keep, () => bump('#side' + s));
  });
}
function argueDone() {
  const a = argue;
  if (mode !== 'two') { changeExtra(x => { x.argues++; }); return argueReveal(a.tallies); }
  link.argue(a.n, ARGUES.indexOf(a.v), cleanTally(a.tallies[seat]));
  a.phase = 'wait'; argueDraw(); argueCheck();
}
// Two phones: both tallies in, reveal.
function argueCheck() {
  const a = argue; if (!a || mode !== 'two' || a.phase !== 'wait') return;
  const both = linkView?.view.argues[a.n];
  if (both?.[0] && both?.[1]) argueReveal(both.map(cleanTally));
}
function argueReveal(tallies) {
  const a = argue, r = argueResult(tallies); if (!r) return;
  a.phase = 'done'; a.tallies = tallies.map(x => ({ ...x }));
  const hi = Math.max(tallies[0].push, tallies[1].push), lo = Math.min(tallies[0].push, tallies[1].push);
  $('argueLoudLine').textContent = r.loud === null ? t('argueTie', { a: hi }) : t('argueLoud', { name: nameOf(r.loud), a: hi, b: lo });
  $('argueRealLine').textContent = r.kind === 'none' ? t('argueNone') : r.kind === 'both' ? t('argueBoth') : `${t('argueTwist')} ${t('argueReal_' + a.v, { name: nameOf(r.win[0] ? 0 : 1) })}`;
  $('argueFirstLine').textContent = r.first === null ? '' : t('argueFirst', { name: nameOf(r.first) });
  if (!a.recorded) { a.recorded = true; event('argue', argueLab(a.v, tallies, labSeats())); }
  argueDraw(); sayNow($('argueRealLine').textContent);
  fx('argueEnd', () => (r.kind === 'none' ? voice.miss() : voice.match(1)), () => { bump('#argueRealLine'); if (r.kind !== 'none') burst($('burst3'), 12); });
}
$('argueOffer').addEventListener('click', () => argueOpen());
$('argueBack').addEventListener('click', () => {
  clearInterval(argue?.timer); argue = null; fx('back', voice.button, null);
  if (mode === 'two') return twoRender(true);
  render();
});

// ---------------------------------------------------------------- follow the partner, make a club
// The other phone went to another game ([GO] over the table): a line with a button to follow, with the same room code.
let goSeen = null, goPending = null, clubSeen = '';
function followCheck() {
  const go = linkView?.view.go?.[1 - seat];
  if (!go || !g || mode !== 'two' || go.at === goSeen) return;
  goSeen = go.at; goPending = go;
  notice(t('followGo', { other: nameOf(1 - seat), game: followName(go.game) }), 'go', t('followJoin'));
}
function follow() {
  const go = goPending; if (!go) return;
  const slug = FOLLOW[go.game]?.slug; if (!slug) return;
  event('promo', promoLab('follow', [slug], slug), true);
  if (g && !done(g)) endRun('left', { at: g.i, of: N });
  location.href = followHref(go.game, go.room);
}
// A club for a pair that keeps playing (extra.js clubOffer): made on one phone, its code sealed over the table, joined
// on the other with one tap. kit/club.js does the rest; the club lives on /today/.
function clubCard() {
  const box = $('clubBox'), id = pairId();
  if (mode !== 'two' || !id || !linkView?.key) { box.hidden = true; return; }
  const mine = extraStore().clubs[id], theirs = linkView.view.club?.[1 - seat], games = pairs().pairs.find(p => p.id === id)?.games ?? 0;
  box.dataset.act = mine ? '' : theirs ? 'join' : clubOffer(games, false) ? 'make' : '';
  box.hidden = !mine && !box.dataset.act;
  $('clubLine').textContent = mine ? (linkView.view.club?.[seat] === mine ? t('clubMade', { other: nameOf(1 - seat) }) : t('clubJoined')) : theirs ? t('clubAsked', { other: nameOf(1 - seat) }) : t('clubSub');
  $('clubGo').hidden = !box.dataset.act; $('clubGo').textContent = t(box.dataset.act === 'join' ? 'clubJoin' : 'clubMake');
  $('clubOpen').hidden = !mine; if (mine) $('clubOpen').href = clubLink(mine);
}
$('clubGo').addEventListener('click', async () => {
  const act = $('clubBox').dataset.act, id = pairId(); if (!act || !id) return;
  $('clubGo').disabled = true; fx('club', voice.button, null);
  let code = '';
  if (act === 'make') { const out = await makeClub(t('clubName', { a: animalName(g.animals[0]), b: animalName(g.animals[1]) })); code = out.code ?? ''; }
  else { const c = linkView?.view.club?.[1 - seat]; const out = c ? await joinClub(c) : { error: 'none' }; code = out.error ? '' : c; }
  $('clubGo').disabled = false;
  if (!code) { $('clubLine').textContent = t('clubFail'); return; }
  changeExtra(x => { x.clubs[id] = code; });
  if (act === 'make') link.club(code);
  event('club', { kind: act }, true); unnotice('club'); fx('clubDone', voice.keep, null);
  clubCard();
});
function clubNotice() {
  const c = linkView?.view.club?.[1 - seat], id = pairId();
  if (!c || !id || c === clubSeen || extraStore().clubs[id]) return;
  clubSeen = c;
  if (screen === 'end') return clubCard();
  notice(t('clubAsked', { other: nameOf(1 - seat) }), 'club', t('clubJoin'));
}

// ---------------------------------------------------------------- the end, and the cheat sheet
let asked = [];
function ending() {
  const r = result(g, id => OPTION.get(id));
  if (!g.ended) {
    g.ended = true; prefs.games++; storePrefs();
    if (mode === 'two' && linkView?.pair) writeJson(PAIRS, rememberPair(pairs(), { id: linkView.pair.id, games: (pairs().pairs.find(p => p.id === linkView.pair.id)?.games ?? 0) + 1, at: Date.now() }));
    endRun('finished', { ...labSummary(g), ...labEnd(g, labSeats()), seconds: Math.round((performance.now() - (startedAt ?? loadAt)) / 1000) });
    fx('end', voice.end, null);
    drawGames($('gamesBox'), r.pairTrait, (e, x) => leaveFor(e, x, 'end'));
  }
  endCard(r); clubCard();
  show('end');
  countUp(r.score);
}
function endCard(r) {
  $('ofShown').textContent = '/' + r.of;
  $('endTitle').textContent = t('endTitle', { n: r.score, of: r.of });
  $('endFun').textContent = t(r.title);
  $('endEach').textContent = t('endEach', { a: nameOf(0), x: r.each[0], b: nameOf(1), y: r.each[1], k: r.asked });
  $('endStreak').textContent = t('endStreak', { n: r.best });
  steps('end', g.sheetsSeen ? 'after' : 'first');
  $('sheetLater').hidden = !g.sheetsSkipped || !mayShowSheet();
}
let counting = 0;
function countUp(score) {
  const mine = ++counting;
  if (quick()) { $('countUp').textContent = score; if (score >= 8) burst($('burst2'), 24); return; }
  let n = 0; $('countUp').textContent = '0';
  const tick = () => {
    if (mine !== counting || screen !== 'end') return;
    if (n >= score) { bump('#countUp'); if (score >= 8) burst($('burst2'), 24); return; }
    n++; $('countUp').textContent = n; fx('tick', () => voice.tick(n), null); setTimeout(tick, 90);
  };
  setTimeout(tick, 300);
}
// Share the score (never an answer): the game's address and one line.
$('shareScore').addEventListener('click', async () => {
  if (!g) return;
  const r = result(g);
  const how = await shareLink(new URL('./', location.href).href, t('shareScoreWords', { n: r.score, of: r.of }));
  if (how === 'copied') notice(t('copied'));
  fx('shareScore', voice.button, () => bump('#shareScore'));
});
// What you found out: the pair profile, each one's play style, the question you were most in sync on, where you picked
// the same, and what each one picked that the other missed.
function learnedCard() {
  const r = result(g, id => OPTION.get(id));
  $('pairName').textContent = t('pp_' + (r.pairTrait || 'cosy'));
  $('pairLine').textContent = t('pairLine', { a: nameOf(0), ta: t('pr_' + (r.trait[0] || 'cosy')), b: nameOf(1), tb: t('pr_' + (r.trait[1] || 'cosy')) });
  $('styleLines').replaceChildren(...[0, 1].map(s => { const p = document.createElement('p'); p.className = 'small'; p.textContent = t('styleLine', { name: nameOf(s), st: t('st_' + r.style[s]), stl: t('stl_' + r.style[s]) }); return p; }));
  $('syncLine').textContent = r.sync ? t('syncLine', { q: sayIn(QUESTION.get(r.sync)) }) : '';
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
// Then, once per player, a few facts about themself (skipped forever with Skip; details the other one filled in are
// shown to be checked), then the cheat sheet teaser.
$('learnedNext').addEventListener('click', () => { fx('next', voice.button, null); afterLearned(); });
function afterLearned() {
  const f = filledStore();
  const who = mode === 'two' ? (me.details ? [] : [seat]) : [0, 1].filter(p => !local.details[p] || f.local[p]);
  const next = who.find(p => !asked.includes(p));
  if (next !== undefined) { asked.push(next); return aboutFor(next, afterLearned); }
  teaser();
}
// About you, or (fill) about the other player: on one phone player `fill`, on two phones 'partner'.
let aboutWho = 0, fillFor = null, aboutThen = null, draftDetails = null;
const pairId = () => linkView?.pair?.id ?? null;
function aboutFor(p, then, fill = null) {
  aboutWho = p; fillFor = fill; aboutThen = then;
  let had;
  if (fill === 'partner') had = filledStore().pairs[pairId()] ?? null;
  else if (fill !== null) had = local.details[fill];
  else if (p === 'me') had = me.details;
  else if (mode === 'two') had = me.details ?? linkView?.view.fills[1 - seat] ?? null;
  else had = local.details[p];
  draftDetails = cleanDetails(had) ?? { age: '', gender: 'n', tags: [] };
  aboutCard(); show('about');
}
const theirDetails = () => (mode === 'two' ? theirs()?.details ?? null : null);
function aboutCard() {
  const name = aboutWho === 'me' ? (me.name || local.names[0] || animalName(animals[0])) : g ? nameOf(aboutWho) : animalName(animals[0]);
  const fillName = fillFor === 'partner' ? nameOf(1 - seat) : fillFor !== null ? nameOf(fillFor) : '';
  $('aboutTitle').textContent = fillFor !== null ? t('fillTitle', { name, other: fillName }) : t('aboutTitle', { name });
  $('aboutSub').textContent = fillFor !== null ? t('fillSub', { other: fillName }) : t('aboutSub') + (mode === 'two' && aboutWho !== 'me' ? ' ' + t('aboutTwo') : '');
  // Filled in by the other player: say so, so they can check it.
  let note = '';
  if (fillFor === null && mode === 'two' && aboutWho !== 'me' && !me.details && linkView?.view.fills[1 - seat]) note = t('filledBy', { name: nameOf(1 - seat) });
  if (fillFor === null && mode === 'one' && typeof aboutWho === 'number' && filledStore().local[aboutWho]) note = t('filledBy', { name: nameOf(1 - aboutWho) });
  $('aboutNote').textContent = note; $('aboutNote').hidden = !note;
  // Offer to fill in for the other player, when they have given nothing.
  const target = aboutWho === 'me' ? null : mode === 'two' ? (g && !theirDetails() ? 'partner' : null) : typeof aboutWho === 'number' && !local.details[1 - aboutWho] ? 1 - aboutWho : null;
  $('fillGo').hidden = fillFor !== null || target === null;
  $('fillGo').textContent = target === null ? '' : t('fillFor', { other: target === 'partner' ? nameOf(1 - seat) : nameOf(target) });
  $('fillGo').dataset.target = target ?? '';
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
  const f = filledStore();
  if (fillFor === 'partner') { if (pairId()) { f.pairs[pairId()] = d; writeJson(FILLED, f); } link.fill(d); return; }
  if (fillFor !== null) { local.details[fillFor] = d; storeLocal(); f.local[fillFor] = true; writeJson(FILLED, f); if (g && mode === 'one') g.details[fillFor] = d; return; }
  if (aboutWho === 'me') { me.details = d; local.details[0] = d; storeMe(); storeLocal(); f.local[0] = false; writeJson(FILLED, f); }
  else if (mode === 'two') { me.details = d; storeMe(); if (g) g.details[seat] = d; link.profile(); }
  else { local.details[aboutWho] = d; storeLocal(); f.local[aboutWho] = false; writeJson(FILLED, f); if (g) g.details[aboutWho] = d; }
}
$('aboutSave').addEventListener('click', () => { fx('save', voice.keep, null); saveAbout(cleanDetails(draftDetails)); aboutThen?.(); });
// Skip remembers "asked" only for a player with nothing saved: it never wipes details given before.
$('aboutSkip').addEventListener('click', () => {
  fx('skip', voice.button, null);
  if (fillFor === null) {
    const had = aboutWho === 'me' || mode === 'two' ? me.details : local.details[aboutWho];
    if (!had) saveAbout({ age: '', gender: 'n', tags: [] });
  }
  aboutThen?.();
});
// "Fill in for them": keeps this player's own answers first, then the same card about the other player.
$('fillGo').addEventListener('click', () => {
  const target = $('fillGo').dataset.target; if (target === '') return;
  fx('fill', voice.button, null);
  saveAbout(cleanDetails(draftDetails));
  aboutFor(aboutWho, aboutThen, target === 'partner' ? 'partner' : Number(target));
});
$('aboutStart').addEventListener('click', () => { fx('about', voice.button, null); aboutFor('me', () => show('menu')); });
// Two phones: details this player filled in for this partner before go again with each game.
function sendFill() { const d = pairId() && filledStore().pairs[pairId()]; if (d) link.fill(d); }

// The hidden cheat sheet (two phones). The phone that makes a code may tick "keep the gift ideas for me": the tick is
// beside the code and stays until Start, on every phone that makes one (round 5; before, only a phone that had seen a
// sheet was offered it). The tick rides in this phone's sealed profile; the other phone then builds no sheet, shows no
// teaser and no "show me" button: it plays the plain game. This phone still gets its sheet.
let hideNow = false;
// This tab's table, kept for a reload: the code, whether this phone made it, and the tick.
function tabNote() {
  const s = linkView ?? link.state;
  if (s.status === 'off' || !s.code) return tabStore.write(null);
  if (made !== 'again') tabStore.write({ v: 1, code: s.code, made: made === true || (made === null && !!tabStore.read(s.code)?.made), hide: hideNow });
}
$('hideTick').addEventListener('change', e => { hideNow = e.target.checked; fx('hide', voice.button, null); tabNote(); rememberHide(true); });
// The pairs this phone hides the sheet with. `both`: the tick was just changed by hand, so an untick is kept too.
function rememberHide(both = false) {
  const id = pairId(); if (!id || (!hideNow && !both)) return;
  const h = hideStore(), has = h.pairs.includes(id);
  if (hideNow && !has) writeJson(HIDE, { ...h, pairs: [...h.pairs, id] });
  if (!hideNow && has) writeJson(HIDE, { ...h, pairs: h.pairs.filter(x => x !== id) });
}
const hideMine = () => hideNow || (!!pairId() && hideStore().pairs.includes(pairId()));
const theirsHide = () => !!theirs()?.hide;
function mayShowSheet() { return mode !== 'two' || guideShown(hideMine(), theirsHide()); }
// The one place a sheet is built. On one phone a player's details filled in by the other count as the other's guess.
function sheetIds() {
  if (!mayShowSheet()) return [];
  return sheetFor(labGame(), viewer, source, filledAbout(1 - viewer));
}
function labGame() { const f = filledStore().local; return mode === 'two' ? g : { ...g, details: g.details.map((d, p) => (f[p] ? null : d)) }; }
const filledLocal = () => (mode === 'two' ? [null, null] : [0, 1].map(p => (filledStore().local[p] ? local.details[p] : null)));
const filledAbout = p => (mode === 'two' ? (pairId() && filledStore().pairs[pairId()]) || null : filledLocal()[p]);
const toEnd = () => { g.sheetsSeen = true; endCard(result(g, id => OPTION.get(id))); $('countUp').textContent = result(g).score; show('end'); clubCard(); };

function teaser() {
  if (!mayShowSheet()) return toEnd();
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
// One idea per pick on screen (the first), so a sheet fits a small phone without scrolling. `another` (the kept notes,
// which scroll): a pick with a second idea gets "Another idea", which swaps the line shown.
function ideaItems(picks, another = false) {
  const out = [];
  for (const id of picks) {
    const o = source(id); if (!o) continue;
    const ideas = o.ideas[lang()] ?? o.ideas.en; if (!ideas.length) continue;
    const li = document.createElement('li'), b = document.createElement('b'), why = document.createElement('span');
    b.textContent = ideas[0]; why.className = 'why';
    why.textContent = o.style ? t('sheet_becauseCue') : o.filled ? t('sheet_becauseFill', { tag: t('tag_' + o.tag) }) : o.tag ? t('sheet_becauseTag', { tag: t('tag_' + o.tag) }) : t('sheet_because', { pick: sayIn(o) });
    const pic = document.createElement('span'); pic.className = 'ico'; pic.innerHTML = icon(o.icon);
    li.append(pic, b, why);
    if (another && ideas.length > 1) {
      let k = 0;
      const more = document.createElement('button'); more.type = 'button'; more.className = 'link rowCtl another'; more.textContent = t('notes_another');
      more.addEventListener('click', () => { k = (k + 1) % ideas.length; b.textContent = ideas[k]; sayNow(ideas[k]); fx('another', voice.button, () => bump(b)); });
      li.append(more);
    }
    out.push(li);
  }
  return out;
}
let sheetPicks = [], fullAsked = false;
// A sheet fits the phone without scrolling: the surprises first, then tastes, then up to two lines from details and play.
function sheetCard() {
  const all = sheetIds(), side = id => /^[dfc]\./.test(id), small = innerHeight < 640, extras = all.filter(side).slice(0, small ? 1 : 2);
  sheetPicks = [...all.filter(id => !side(id)).slice(0, (small ? 4 : 6) - extras.length), ...extras];
  $('sheetSub').textContent = t('sheet_sub', { other: nameOf(1 - viewer) });
  const items = ideaItems(sheetPicks);
  if (!items.length) { const li = document.createElement('li'); li.textContent = t('sheet_empty'); items.push(li); }
  $('ideas').replaceChildren(...items);
  $('keep').hidden = !sheetPicks.length || keptThis; $('keptLine').hidden = !keptThis;
  fullAsked = false; $('fullLine').hidden = true;
  $('sheetNext').textContent = t(mode === 'one' && viewer === 0 ? 'sheet_passOn' : 'sheet_done');
}
function openSheet() {
  const h = hideStore(); if (!h.seen) writeJson(HIDE, { ...h, seen: true });
  sheetCard(); show('sheet'); fx('sheet', voice.sparkle, () => bump('#ideas'));
}
const firstViewer = () => (mode === 'two' ? seat : 0);
$('sheetGo').addEventListener('click', () => { fx('sheetGo', voice.button, null); lookAt(firstViewer()); });
$('sheetSkip').addEventListener('click', () => { fx('sheetSkip', voice.button, null); g.sheetsSkipped = true; toEnd(); });
$('sheetLater').addEventListener('click', () => { if (!mayShowSheet()) return; fx('sheetGo', voice.button, null); g.sheetsSkipped = false; $('sheetLater').hidden = true; lookAt(firstViewer()); });
$('lookGo').addEventListener('click', () => openSheet());
$('keep').addEventListener('click', () => {
  if (!g || !sheetPicks.length) return;
  // Full notes: the first tap says the oldest sheet would go; a second tap keeps this one in its place.
  if (full(latestNotes()) && !fullAsked) { fullAsked = true; $('fullLine').textContent = t('sheet_full', { n: NOTES_CAP }); $('fullLine').hidden = false; fx('full', voice.button, () => bump('#fullLine')); return; }
  $('fullLine').hidden = true;
  // The phone refused the write: nothing is kept, the screen says so and Keep stays for another try.
  if (!changeNotes(n => keepSheet(n, { id: `${Date.now().toString(36)}-${gameNo}-${viewer}`, at: Date.now(), about: (g.names[1 - viewer] || '').trim(), picks: sheetPicks }))) {
    $('fullLine').textContent = t('sheet_failed'); $('fullLine').hidden = false; fx('keepFail', voice.miss, () => bump('#fullLine')); return;
  }
  keptThis = true;
  $('keep').hidden = true; $('keptLine').hidden = false;
  fx('keep', voice.keep, () => bump('#keptLine'));
});
$('sheetNext').addEventListener('click', () => {
  fx('sheetNext', voice.button, null);
  if (mode === 'one' && viewer === 0) return lookAt(1);
  toEnd();
});

// ---------------------------------------------------------------- notes
let sure = false;
const notesFail = () => { $('notesLine').textContent = t('notes_failed'); $('notesLine').hidden = false; fx('dropFail', voice.miss, () => bump('#notesLine')); };
function notesCard() {
  notes = latestNotes(); sure = false; $('deleteAll').textContent = t('notes_deleteAll'); $('notesLine').hidden = true;
  const list = notes.sheets.map(s => {
    const box = document.createElement('div'); box.className = 'note';
    const h = document.createElement('h3'); h.textContent = t('notes_about', { name: s.about || t(aboutSeat(s.id) === 0 ? 'p1' : 'p2') });
    const when = document.createElement('p'); when.className = 'small'; when.textContent = new Date(s.at).toLocaleDateString(lang());
    const ul = document.createElement('ul'); ul.className = 'ideas'; ul.append(...ideaItems(s.picks, true));
    const del = document.createElement('button'); del.className = 'quiet del rowCtl'; del.textContent = t('notes_delete');
    // Deleted only once the phone has taken the write; otherwise the sheet stays on screen with a line that says so.
    del.addEventListener('click', () => { if (!changeNotes(n => dropSheet(n, s.id))) return notesFail(); fx('drop', voice.drop, null); notesCard(); });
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
  let gone = false;
  try { localStorage.removeItem(NOTES_KEY); gone = localStorage.getItem(NOTES_KEY) === null; } catch {}
  if (!gone) { sure = false; $('deleteAll').textContent = t('notes_deleteAll'); return notesFail(); }
  notes = { v: 1, sheets: [] };
  fx('deleteAll', voice.drop, null); notesCard();
});

// ---------------------------------------------------------------- menu, pause
function menuLabels() {
  $('notesLink').hidden = !notes.sheets.length;
  pairsList($('pairsMenu'), false);
  // One main button, and it is first: the pair played with last; with none, the way played last (one phone at first).
  const has = !!pairs().pairs.length, two = !has && ui.mode === 'two';
  $('play').classList.toggle('main', !has && !two); $('two').classList.toggle('main', two);
  $('menuPlay').classList.toggle('twoFirst', two);
  const cs = colours(...local.colours);
  for (const p of [0, 1]) {
    const el = $('name' + p); el.placeholder = animalName(animals[p]); el.setAttribute('aria-label', t('nameAria', { n: p + 1 }));
    if (document.activeElement !== el) el.value = local.names[p] ?? '';
    swatches($('sw' + p), cs[p], cs[1 - p], c => { local.colours[p] = c; storeLocal(); menuLabels(); }, local.names[p] || animalName(animals[p]));
  }
}
const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() {
  apply(); document.title = t('title'); menuLabels(); soundLabel(); redrawOpts();
  $('emojiBar').querySelectorAll('.emoji').forEach(b => b.setAttribute('aria-label', t('emojiAria', { e: b.textContent })));
  if (playing() && g && !busy && !['more', 'stop', 'fun'].includes(screen)) { if (paused) stale = true; else render(); }   // under Pause the card waits for Resume
  if (screen === 'more' && g) moreCard();
  if (screen === 'stop' && g) stopCard();
  if (screen === 'fun' && funQ) { $('funQ').textContent = sayIn(funQ); [...$('funChoices').children].forEach((c, n) => { c.querySelector('.w').textContent = sayIn(funOrder[n]); }); }
  if (screen === 'end' && g) { endCard(result(g, id => OPTION.get(id))); drawGames($('gamesBox'), result(g, id => OPTION.get(id)).pairTrait, (e, x) => leaveFor(e, x, 'end')); clubCard(); }
  if (screen === 'argue' && argue) { argueDraw(); if (argue.phase === 'done') argueReveal(argue.tallies); }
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
// Names and colours, about you, the options, sound and the kept notes: one folded area under the two ways to play.
$('moreButton').addEventListener('click', () => { const open = $('menuMore').hidden; $('menuMore').hidden = !open; $('menu').firstElementChild.classList.toggle('naming', open); $('moreButton').setAttribute('aria-expanded', String(open)); fx('names', voice.button, () => bump('#moreButton')); });
$('play').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('play', voice.button, () => bump('#play')); begin(); });
$('ready').addEventListener('click', () => {
  if (!g || paused) return;
  firstTapAt ??= performance.now(); help.done();
  if (act(g, { t: 'ready' })) { fx('ready', voice.button, null); render(); }
});
// "Less passing": before anyone has answered, switch this game (and the setting) to all in one go.
$('flowGo').addEventListener('click', () => {
  if (!g || g.flow !== 'turns' || g.picks.some(p => p[0] || p[1])) return;
  g.flow = 'batch'; g.step = 0; opts.set('flow', 'batch'); redrawOpts();
  fx('flow', voice.button, () => bump('#passTitle')); render();
});
$('next').addEventListener('click', () => {
  if (!g || paused || $('next').disabled) return;
  recordRound(g.i);
  if (mode === 'two') { g.rev = Math.max(g.rev, g.i + 1); fx('next', voice.pass, null); return twoRender(true); }
  act(g, { t: 'next' }, BANK);
  fx('next', voice.pass, null); render();
});
$('again').addEventListener('click', () => {
  fx('again', voice.button, () => bump('#again'));
  if (mode === 'two' && linkView?.status === 'live') { gameKey = ''; made = 'again'; startedHere = false; link.again(); show('link'); linkScreen(); return; }
  begin();
});
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); g = null; link.leave(); show('menu'); });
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
  if (due) due(); else if (stale && mode === 'one') render();
  stale = false;
  if (mode === 'two' && g) twoRender(); // the other phone may have moved on meanwhile
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (g && !done(g)) endRun('left', { at: g.i, of: N });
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
  flow: g?.flow ?? null, sets: g?.sets ?? null, rev: g?.rev ?? null, stopped: g?.stopped ?? null, sheetShown: g ? mayShowSheet() : null,
  turn: g && mode === 'one' && !done(g) ? turn(g) : null, result: g && done(g) ? result(g, id => OPTION.get(id)) : null, notes: notes.sheets.length,
  colours: g?.colours ?? null, names: g?.names ?? null, shownNames: g ? [nameOf(0), nameOf(1)] : null, details: g?.details ?? null, tint: document.body.classList.contains('tinted') ? getComputedStyle(document.body).getPropertyValue('--tint').trim() : null,
  link: linkView && { status: linkView.status, code: linkView.code, game: linkView.game.game, seat: linkView.seat, mode: linkView.mode, paired: !!linkView.key, ready: linkView.ready, moves: linkView.view.locks && Object.keys(linkView.view.locks).length, pair: linkView.pair?.id ?? null, votes: linkView.view.votes, nudges: linkView.view.nudges, emojis: linkView.view.emojis, go: linkView.view.go, club: linkView.view.club, argues: linkView.view.argues },
  pairs: pairs().pairs.map(p => ({ id: p.id, name: p.name, colour: p.colour, games: p.games })),
  argue: argue && { v: argue.v, n: argue.n, phase: argue.phase, tallies: argue.tallies, result: argue.phase === 'done' ? argueResult(argue.tallies) : null }, promo: { step: promoNow, shown: promoShown }, extra: extraStore(),
  firstTapMs: firstTapAt === null ? null : Math.round(firstTapAt - loadAt), fx: fxLog().slice(-30), hint: !!help?.shown, notice: $('notice').hidden ? '' : $('noticeText').textContent,
});
// Checks only: start a game with a given first player, seed and flow, or show any question of the bank on a screen.
if (agentRun()) window.pairCheck = {
  begin: (first, seed, flow) => begin(first, seed, flow),
  // The option ids of the cards on screen, in order (both rows share it), so a check can tap a known answer.
  cards: () => order.map(({ o }) => o.id),
  // The option ids of the question on screen, in the bank's order (what a two-phone answer index means).
  opts: () => QUESTION.get(g.qs[g.i]).opts.map(o => o.id),
  question: (id, phase = 'answer') => {
    mode = 'one';
    g = newGame(BANK, { seed: 1, first: 0, names: local.names, animals, colours: colours(...local.colours) }); g.qs[0] = id; g.phase = phase; busy = false;
    const q = QUESTION.get(id), long = q.opts.slice().sort((a, b) => sayIn(b).length - sayIn(a).length);
    if (phase === 'reveal') { g.picks[0] = [{ self: long[0].id, guess: long[1].id }, { self: long[1].id, guess: long[2].id }]; }
    render();
    if (phase === 'answer') { draft.self = long[0].id; draft.guess = long[1].id; render(); }
  },
  end: () => { g.qs = g.qs.slice(0, Math.max(1, g.picks.filter(p => p[0] && p[1]).length)); g.picks = g.picks.slice(0, g.qs.length); g.phase = 'done'; render(); },
};

localize();
show('menu');
// A link with a code (?room=CODE). A phone that has never sat at that table is invited: it sees the invited screen and
// joins with one tap. A phone that has (a reload, the same link again) goes straight back to its seat.
const fromLink = codeFromLink();
if (fromLink && invited(fromLink)) { invite = fromLink; made = false; show('link'); linkScreen(); }
else if (fromLink) { const tab = tabStore.read(fromLink); mode = 'two'; made = tab ? tab.made : null; hideNow = !!tab?.hide; lastMode('two'); show('link'); link.join(fromLink); linkScreen(); }
