// Know Each Other: the page. sim.js holds the rules, net.js the two-phone wire, link.js the line to the table, saves.js
// what this phone keeps, extra.js the other games for two; this file shows, listens, sounds and saves.
import { newGame, act, done, turn, both, pick, hits, keeps, result, labSummary, labStart, labRound, labEnd, sheetFor, readNotes, keepSheet, dropSheet, aboutSeat, colours, cleanDetails,
  dotsFor, askView, answerOrder, canBatch, streakAt, twoStep, applyVotes, canMore, animalPair, guideShown, isExtra, argueOf, argueResult, argueLab, cleanTally, cluesFor, funLab, cuesLab, ARGUES, ARGUE_MS, N, EXTRA, NOTES_KEY, COLOURS, AGES, GENDERS, TAGS } from './sim.js';
import { BANK, OPTION, FUN, ANIMALS, source, t, lang, apply, setLang, say as sayIn } from './words.js';
import { icon, HUES, ICONS } from './art.js';
import { checkIcons, fromHex, fromWire, EMOJIS, STATES, argTry, knownBoth, pastBits } from './net.js';
import { duo } from './link.js';
import { ME, LOCAL, PAIRS, KEYS, PREFS, HIDE, FILLED, EXTRAS_KEY, UI, TAB, readMe, readLocal, readPairs, rememberPair, forgetPair, readKeys, readHide, readFilled, readExtra, readUi, readTab, PAST, WHO, readPast, rememberPast, mergeWho, secondName } from './saves.js';
import { drawGames, drawPromo, promoStep, promoLab, clubOffer, FOLLOW, followIndex, followName, followHref } from './extra.js';
import { codeFromLink, linkFor, shareLink, newCode } from '../kit/room.js';
import { makeClub, joinClub, clubLink } from '../kit/club.js';
import { roomTrouble } from '../kit/room-trouble.js';
import { myName, typedName, lentLabel, lendLabel } from '../kit/my-name.js';
import { read, readJson, writeJson } from '../kit/save.js';
import { sound } from '../kit/audio.js';
import { onLeave, isPauseKey } from '../kit/pause.js';
import { arrow, keyLine } from '../kit/keys.js';
import { screens } from '../kit/screens.js';
import { lab, agentRun } from '../kit/lab.js';
import { hint } from '../kit/hint.js';
import { playZoom } from '../kit/zoom.js';
import { settings } from '../kit/settings.js';
import { feedback } from '../kit/fx.js';
import { home } from '../kit/home.js';
import { siteMark } from '../kit/mark.js';
const tip = keyLine(() => t('keys')); // with ?keys=1 (docs/agent-play.md)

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
// Round 6: this phone's player is one person in both ways to play. pair:me:v1 leads; player 1 of pair:local:v1 follows it
// (saves.js mergeWho: the one-time merge, nothing dropped). A shared site identity (kit, /today/) would plug in here:
// these two setters and `me` are the only places this game reads or writes "my name and colour".
const merged = mergeWho(readJson(WHO, null), me, local);
if (merged.changed) { storeMe(); storeLocal(); writeJson(WHO, merged.who); }
me.name = myName(me.name, 14); { const n = myName(local.names[0], 14); if (n !== local.names[1]) local.names[0] = n; } // the name typed last in any game (kit/my-name.js), unless it is this phone's second player; stored with the next change here
const setMyName = v => { me.name = String(v ?? '').slice(0, 14); local.names[0] = me.name; storeMe(); storeLocal(); };
const setMyColour = c => { me.colour = c; local.colours[0] = c; if (local.colours[1] === c) local.colours[1] = COLOURS[(COLOURS.indexOf(c) + 1) % COLOURS.length]; storeMe(); storeLocal(); };
// What was answered the last time each question came up (saves.js pair:past:v1): a question may then come back.
const pastStore = () => readPast(readJson(PAST, null));
// Who gave each one-phone answer, { question: 'name|name' }: two other people on this phone never read this pair's answers as their own.
const PAST_WHO = 'pair:pastwho:v1';
const oneNames = () => JSON.stringify([0, 1].map(s => (g?.names[s] || '').trim().toLowerCase()));
const sameNames = qid => readJson(PAST_WHO, null)?.[qid] === oneNames();
const pairs = () => readPairs(readJson(PAIRS, null));
const hideStore = () => readHide(readJson(HIDE, null));
const filledStore = () => readFilled(readJson(FILLED, null));
const extraStore = () => readExtra(readJson(EXTRAS_KEY, null));
const changeExtra = f => { const x = extraStore(); f(x); writeJson(EXTRAS_KEY, x); };
const latestNotes = () => readNotes(readJson(NOTES_KEY, null), id => !!source(id));
let notes = latestNotes();
// Keep and Delete start from what is stored now, not from this tab's copy, so another tab's change is not undone.
// The write comes first: when the phone refuses it (storage full or blocked) nothing changes and the answer is false.
const storeNotes = next => { if (!writeJson(NOTES_KEY, next)) return false; notes = next; return true; };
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
// The name offered to a player who has none: the club's label for them, or an animal that stays the same in this tab.
const unnamed = () => { if (!lentLabel(14)) lendLabel(animalName(animals[0])); return lentLabel(14) || animalName(animals[0]); };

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
siteMark('#end > .card', { lang });
const opts = settings('pair', {
  hints: { values: ['on', 'off'], def: 'on' },
  pace: { values: ['show', 'quick'], def: 'show' },
  flow: { values: ['turns', 'batch'], def: 'turns' },
  labels: { values: ['on', 'off'], def: 'on' },
}, { rec: labRec });
const hintsOn = () => opts.get('hints') === 'on';
const labelsOn = () => opts.get('labels') === 'on';
const quick = () => reduced || opts.get('pace') === 'quick';
rec.notice($('menu').firstElementChild);
rec.toggle($('paused').firstElementChild);

// ---------------------------------------------------------------- state
let held = null, stale = false; // a submit that came due while paused; words changed while paused
let screen = 'menu', paused = false, g = null, mode = 'one', busy = false, startedAt = null, firstTapAt = null, gameNo = 0, viewer = 0, keptThis = false, seat = 0;
let ahead = false; // two phones: this player chose to answer on while the other catches up
let runOpen = false; // a lab run is open: events inside it stay with it; none are sent after it ended
const cards = screens(['menu', 'link', 'pass', 'ask', 'wait', 'reveal', 'more', 'stop', 'end', 'learned', 'about', 'look', 'sheet', 'notes', 'paused']);
const nameOf = p => (g ? (g.names[p] || '').trim() || (mode === 'two' && p === seat && me.name) : p === 0 ? me.name : secondName(local, pairs())) || animalName(g ? g.animals[p] : animals[p]);
const put = (id, text) => { const el = $(id); if (el.textContent !== text) el.textContent = text; };
const colourOf = p => g?.colours[p] ?? (p ? 'teal' : 'coral');
const playing = () => ['pass', 'ask', 'wait', 'reveal', 'more', 'stop'].includes(screen);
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
  if (screen !== name || name === 'reveal') sayNow('');
  screen = name; paused = false;
  cards(name);
  $('pause').style.display = playing() ? 'grid' : 'none';
  if (!['pass', 'ask', 'wait', 'stop'].includes(name)) tint(null);
  $('pokes').hidden = !pokesShown();
  if (name === 'menu') menuLabels();
  if (funOpen && !$(name).contains($('funPanel'))) funClose();
  strip(); tell(); wake();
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

// ---------------------------------------------------------------- the other player, always at the top (two phones)
// One strip says what the other player is doing: answering, locked in, paused, away, on a fun question, reading the
// result, at the argue card, flying through, taking their time. It is the one place for it, on every screen of a
// two-phone game (round 6; before, lines were scattered over the wait, keep-going and argue cards). What they are doing
// comes over the table as a small move (net.js STATE, sent after everything else); away, fast and slow are worked out here.
let lockTimes = [], funSeen = [], funOpen = false, tellTimer = 0, sinceAt = Date.now();
const FAST_MS = 7000, SLOW_MS = 40000;
const stripOn = () => mode === 'two' && !!g && !!linkView?.key && !['menu', 'link', 'notes'].includes(screen);
const myState = () => (paused ? 'paused' : funOpen ? 'fun' : argueShown() ? 'argue' : { pass: 'answer', ask: 'answer', wait: 'wait', reveal: 'reveal', more: 'more', stop: 'more', about: 'about', end: 'end', learned: 'end', look: 'end', sheet: 'end' }[screen] ?? '');
function tell() {
  clearTimeout(tellTimer);
  tellTimer = setTimeout(() => { const i = STATES.indexOf(myState()); if (stripOn() && i >= 0) link.status(i); }, 400);
}
function theirState() {
  const s = linkView, o = 1 - seat, v = s.view, now = Date.now();
  if (!s.seats[o]?.on) return 'away';
  const st = STATES[v.states[o]] ?? 'none';
  if (st === 'more' && v.votes[o].more > g.sets) return 'wantsMore';
  if (st !== 'answer') return st;
  const last = lockTimes.slice(-3);
  if (last.length === 3 && last[2] - last[0] < 2 * FAST_MS && now - last[2] < FAST_MS) return 'fast';
  if (now - (lockTimes.at(-1) ?? sinceAt) > SLOW_MS) return 'slow';
  return st;
}
function strip() {
  const on = stripOn(), el = $('strip');
  document.body.classList.toggle('two', on); el.hidden = !on;
  if (!on) return;
  const o = 1 - seat, what = theirState(), len = g.qs.length;
  const n = Math.min(len, Object.entries(linkView.view.locks).filter(([r, l]) => Number(r) < len && l[o]).length);
  let text = t('strip', { other: nameOf(o), what: t('is_' + what) });
  const run = g.rev > 0 ? streakAt(g, g.rev - 1) : 0;
  if (['answer', 'fast', 'slow', 'wait', 'none', 'paused', 'away'].includes(what) && !done(g) && n < len) text += ' · ' + t('stripOf', { n, of: len });
  else if (run >= 2 && ['reveal', 'more'].includes(what)) text += ' · ' + t('stripStreak', { n: run });
  put('stripText', text); el.title = text;
  el.className = what + (['answer', 'fast', 'slow', 'fun', 'argue'].includes(what) ? ' busy' : '');
  el.style.setProperty('--c', HEX[colourOf(o)]);
}
setInterval(() => { if (stripOn()) strip(); }, 5000);
// While a two-phone game runs the other player needs this phone awake: its answers open only from here. Ask the phone
// not to sleep (it may refuse; nothing depends on it).
let wakeLock = null, waking = false;
async function wake() {
  const need = mode === 'two' && !!g && !done(g) && screen !== 'menu' && document.visibilityState === 'visible';
  if (waking || need === !!wakeLock) return;
  waking = true;
  try {
    if (need) { wakeLock = (await navigator.wakeLock?.request('screen')) ?? null; wakeLock?.addEventListener?.('release', () => { wakeLock = null; }); }
    else { const w = wakeLock; wakeLock = null; await w.release(); }
  } catch { wakeLock = null; }
  waking = false;
}
document.addEventListener('visibilitychange', () => { wake(); });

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
  g = newGame(BANK, { seed, first, names: [me.name, secondName(local, pairs())], animals, details: local.details, colours: colours(me.colour, local.colours[1]), flow, skip: lastOne?.qs ?? [], known: Object.keys(pastStore().local) });
  lastOne = g;
  started();
  render();
  fx('begin', voice.pass, () => bump('#passTitle'));
}
let lastOne = null; // the one-phone game before this one (its questions, the extra sets too)
function started() {
  gameNo++; keptThis = false; startedAt = performance.now(); busy = false; asked = []; ahead = false; runOpen = true; lockTimes = []; funSeen = []; sinceAt = Date.now(); argueStop(); argue = null;
  g.before = [0, 1].map(pastSelf); // what each picked the last time, before this game writes over it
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
    const all = g.flow === 'batch' && g.i + 1 < g.qs.length;
    $('passNum').textContent = all ? '' : num;
    // The holder does not change between one question's second answer and the next one's first: say so (sim.js keeps).
    const stay = keeps(g);
    $('passTitle').textContent = all ? t(stay ? 'passKeepAll' : 'passAll', { name: nameOf(p), n: g.qs.length - g.i }) : t(stay ? 'passKeep' : 'passTo', { name: nameOf(p) });
    $('passSub').textContent = all ? t('passAllSub', { other: nameOf(o) }) : t(stay ? 'passKeepSub' : 'passAnswer', { other: nameOf(o) });
    $('pass').classList.toggle('stay', stay);
    $('flowGo').hidden = !canBatch(g);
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
// a custom radio, so the words of an answer do not reach a record. Scales keep their order. Other answers shuffle
// with "None of these" last. Each row carries its player's colour as a badge.
let order = [], orderFor = null, draft = null;
function askCard(q, p, o, num) {
  const key = `${gameNo}:${g.i}:${g.step}:${q.id}:${p}`;
  if (orderFor !== key) {
    const v = askView(g);
    order = answerOrder(q, Math.random);
    orderFor = key; draft = { self: v.self, guess: v.guess, at: performance.now(), ch: 0, them: null };
  }
  $('askNum').textContent = num; dots($('askDots'));
  $('askWho').textContent = t('askWho', { name: nameOf(p) });
  $('askQ').textContent = sayIn(q); $('askAgain').hidden = !g.again?.includes(q.id);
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
    const dir = arrow(e);
    if (!dir) return;
    e.preventDefault();
    // Up and Down wrap within the rendered column. The two grids differ in landscape.
    const cards = dir[1] ? els.filter(el => el.offsetLeft === c.offsetLeft) : els;
    const next = cards[(cards.indexOf(c) + (dir[1] || dir[0]) + cards.length) % cards.length];
    els.forEach(el => { el.tabIndex = el === next ? 0 : -1; });
    next.focus();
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
    // Two phones: a pause never holds an answer back. It is locked and sent at once (the other player may be waiting
    // for it); only this phone's own screen waits for Resume. One phone: the answer waits with the screen.
    if (paused && mode !== 'two') { held = commit; return; }
    busy = false;
    if (mode === 'two') return twoSubmit(self, guess, meta);
    act(g, { t: 'submit', self, guess, meta }, BANK);
    render();
  }, 260);
});

// One plain line of the reveal: "Ada picked [tea]", or "Bo guessed [coffee]" with a tick or a cross and the word.
function rline(label, opt, hue, mark = '') {
  const el = document.createElement('p'); el.className = 'rline ' + mark;
  const who = document.createElement('span'); who.className = 'who'; who.textContent = label;
  const what = document.createElement('span'); what.className = 'what'; what.style.setProperty('--hue', hue); what.innerHTML = icon(opt.icon);
  const w = document.createElement('span'); w.className = 'w'; w.textContent = sayIn(opt); what.append(w);
  el.append(who, what);
  if (mark) { const m = document.createElement('span'); m.className = 'mark ' + mark; m.textContent = `${mark === 'yes' ? '✓' : '✗'} ${t(mark === 'yes' ? 'right' : 'wrong')}`; el.append(m); }
  return el;
}
// On one phone the history is kept by seat, not by person. Without both names typed it may belong to someone else: a new pair
// was told "Hedgehog knew this last time" (2026-12-15 playtest). Then nothing is said about who knew what.
const sameSeats = () => mode === 'two' || [0, 1].every(s => (g?.names[s] || '').trim());
// The last time this question came up for these two, by seat: { self: [option ids], hit: [bool, bool] }, or null.
function wasAsked(qid) {
  const p = pastStore();
  if (!sameSeats()) return null;
  if (mode !== 'two') { const r = sameNames(qid) ? p.local[qid] : null; return r ? { self: [r[0], r[1]], hit: [!!r[2], !!r[3]] } : null; }
  const r = p.pairs[pairId() ?? '']?.[qid]; if (!r) return null;
  return seat === 0 ? { self: [r[0], r[1]], hit: [!!r[2], !!r[3]] } : { self: [r[1], r[0]], hit: [!!r[3], !!r[2]] };
}
// What each seat picked for themself the last time, { question: option id }: the cheat sheet's "picked this again" clue.
function pastSelf(s) {
  if (!sameSeats()) return {};
  const out = {}, p = pastStore(), rows = mode === 'two' ? p.pairs[pairId() ?? ''] ?? {} : p.local;
  for (const [q, r] of Object.entries(rows)) if (mode === 'two' || sameNames(q)) out[q] = mode === 'two' ? r[s === seat ? 0 : 1] : r[s];
  return out;
}
let revealTimer;
function revealCard(q) {
  clearTimeout(revealTimer);
  const rows = $('reveal').querySelector('.rows');
  rows.setAttribute('aria-hidden', 'true');
  const i = g.i, p = g.picks[i], h = hits(g, i), streak = streakAt(g, i);
  const again = !!g.again?.includes(q.id), was = again ? ((g.was ??= {})[i] ??= wasAsked(q.id)) : null;
  $('revAgain').hidden = !again; $('againLine').textContent = '';
  const rightSoFar = k => g.picks.slice(0, k).reduce((n, _, j) => n + hits(g, j).filter(Boolean).length, 0);
  $('revNum').textContent = t('qOf', { n: i + 1, of: g.qs.length }); dots($('revDots'));
  $('revQ').textContent = sayIn(q);
  const hue = id => (isExtra(id) ? '#eee4de' : HUES[q.opts.findIndex(x => x.id === id) % HUES.length]);
  for (const s of [0, 1]) {
    const row = $('row' + s); row.style.setProperty('--c', HEX[colourOf(s)]);
    const self = OPTION.get(p[s].self), guess = OPTION.get(p[1 - s].guess);
    row.replaceChildren(rline(t('picked', { name: nameOf(s) }), self, hue(self.id)), rline(t('guessed', { name: nameOf(1 - s) }), guess, hue(guess.id), h[1 - s] ? 'yes' : 'no'));
  }
  const card = $('reveal').firstElementChild, allRight = h[0] && h[1], any = h[0] || h[1];
  card.classList.remove('go', 'hit', 'miss'); void card.offsetWidth;
  card.classList.add('go'); card.classList.toggle('fast', quick()); card.classList.toggle('slow', !quick());
  // The running score sits in one place and only its number changes: before the cards turn it is the score so far.
  $('verdict').textContent = ''; $('streakLine').textContent = ''; $('scoreLine').textContent = t('scoreSoFar', { n: rightSoFar(i), of: 2 * i });
  $('next').textContent = t(i + 1 >= g.qs.length && (g.stopped || !canMore(BANK, g)) ? 'seeScore' : 'next');
  $('next').disabled = true;
  revealTimer = later(() => {
    if (screen !== 'reveal' || g?.i !== i) return;
    rows.removeAttribute('aria-hidden');
    card.classList.add(any ? 'hit' : 'miss');
    const right = h[0] ? 0 : 1;
    $('verdict').textContent = (allRight ? t('v_both') : any ? t('v_one', { name: nameOf(right) }) : t('v_none')) + (p[0].self === p[1].self && !isExtra(p[0].self) ? ' ' + t('v_same') : '');
    $('streakLine').textContent = allRight && streak >= 2 ? t('streak', { n: streak }) : '';
    $('scoreLine').textContent = t('scoreSoFar', { n: rightSoFar(i + 1), of: 2 * (i + 1) });
    // A question that came back: did each guess get better? (The guesser is the one named.)
    if (was) $('againLine').textContent = [0, 1].map(s => t(h[s] ? (was.hit[s] ? 'again_keep' : 'again_up') : was.hit[s] ? 'again_down' : 'again_same', { name: nameOf(s) })).join(' ');
    $('next').disabled = false;
    sayNow(t(allRight ? 'say_match' : any ? 'say_one' : 'say_miss'));
    fx(any ? 'match' : 'miss', () => (any ? voice.match(streak) : voice.miss()), () => { bump('#verdict'); if (any) burst($('burst'), (allRight ? 14 : 6) + 4 * Math.min(4, streak)); });
  }, 900);
}
// The lab hears each revealed question once, from the phone(s) that answered it.
// Then this phone remembers what was answered (pair:past:v1), so the question can come back one day.
function recordRound(i) {
  const p = g.picks[i], h = hits(g, i);
  for (const s of labSeats()) if (p?.[s]) event('round', labRound(g, i, s, mode, g.was?.[i]?.hit[s] ?? null));
  if (!p?.[0] || !p[1] || (g.kept ??= {})[i]) return;
  g.kept[i] = true;
  const where = mode === 'two' ? pairId() : 'local', a = mode === 'two' ? seat : 0;
  if (where) writeJson(PAST, rememberPast(pastStore(), where, g.qs[i], { self: p[a].self, hit: h[a] }, { self: p[1 - a].self, hit: h[1 - a] }));
  if (where === 'local') { const kept = pastStore().local, who = readJson(PAST_WHO, null) ?? {}; writeJson(PAST_WHO, Object.fromEntries(Object.entries({ ...who, [g.qs[i].id ?? g.qs[i]]: oneNames() }).filter(([q]) => kept[q]))); }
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

// ---------------------------------------------------------------- keep going, stop early
function moreCard() {
  $('moreTitle').textContent = t('moreTitle', { n: g.qs.length });
  $('moreSub').textContent = t('moreSub', { k: EXTRA });
  // Two phones: whether the other one wants to keep going is on the strip at the top.
  $('moreGo').disabled = mode === 'two' && !!linkView && linkView.view.votes[seat].more > g.sets;
  $('moreGo').hidden = !canMore(BANK, g);
  if (!argueShown()) steps('more', 'choose');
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
  promoLabels();
  if (first && promoShown.length) event('promo', promoLab(step, promoShown));
}
function promoLabels() {
  const why = $('promoBox').querySelector('.promoWhy');
  if (why) why.hidden = !labelsOn();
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
    // Which questions this phone has answered with this partner before (a bit per question; the list of all zeros when
    // none): a question may come back only when both phones remember it.
    past: id => pastBits(BANK, Object.keys(pastStore().pairs[id] ?? {})),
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
  // An argue round that started while this phone was not listening (it was reconnecting): join now, late rather than never.
  if (argue && mode === 'two' && ['asked', 'invited'].includes(argue.phase) && (s.view.args?.[argue.n]?.start ?? null) !== null) argueGo(argue.n);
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
  if (s.key && s.ready && v.firsts[0] && v.firsts[1] && v.pasts[0] && v.pasts[1] && gameKey !== key) {
    const p = v.firsts.map(fromWire);
    const prev = g, prevMode = mode, prevSeat = seat;
    g = newGame(BANK, { seed: s.game.seed, details: p.map(x => x.details), names: p.map(x => x.name), animals: seedAnimals(s.game.seed), colours: colours(p[0].colour, p[1].colour), known: knownBoth(BANK, v) });
    mode = 'two'; seat = s.seat; twoSync(true);
    const finished = g.picks.every((_, i) => both(g, i)) && (g.stopped || Math.max(v.votes[0].finish, v.votes[1].finish) >= g.sets);
    if (finished && screen === 'link') { g = prev; mode = prevMode; seat = prevSeat; gameKey = key; link.again(); return linkScreen(); } // an old finished game: start a new one
    gameKey = key; snd.unlock?.();
    while (g.rev < g.qs.length && both(g, g.rev)) g.rev++;
    started(); twoSync(); sendFill(); twoRender(true); fx('begin', voice.pass, null);
    return;
  }
  if (g && mode === 'two' && gameKey === key) { twoSync(); stopNotice(); twoRender(); $('pokes').hidden = !pokesShown(); argueCheck(); if (argueShown()) argueDraw(); followCheck(); clubNotice(); if (screen === 'end') { clubCard(); if (!argueShown()) hubDraw(); } strip(); }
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
  // How the two played together, the same on both phones (sim.js cues): who gave way in an argument, who cheered,
  // who mostly locked first.
  const firstShare = s => { let n = 0, k = 0; for (const a of Object.values(v.lockAt)) if (a[0] !== null && a[1] !== null) { n++; if (a[s] < a[1 - s]) k++; } return n ? k / n : 0; };
  g.social = [0, 1].map(s => ({ gave: Object.values(v.argues).filter(a => a[0] && a[1] && a[s].give > 0).length, cheers: v.emojis[s], early: firstShare(s) }));
  if (quiet) return;
  if (g.sets > sets) { event('more', { sets: g.sets }); ahead = false; }
  if (g.stopped && !wasStopped) event('stop', { k: g.qs.length });
}
// Which screen now. It moves this phone on by itself only from a screen that waits (or when the game stopped): a player
// in the middle of answering, reading a reveal, or playing a fun question is never pulled away.
function twoRender(force = false) {
  if (!g || mode !== 'two') return;
  if (paused) { stale = true; return; }
  if (!force && argueShown()) return; // at the argue card: stay until Done
  const st = twoStep(g, seat, ahead);
  if (st.phase === 'done') { if (['end', 'learned', 'about', 'look', 'sheet'].includes(screen)) return; g.phase = 'done'; return render(); }
  const auto = force || ['wait', 'more', 'link'].includes(screen) || (g.stopped && ['ask', 'stop'].includes(screen));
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
  const o = 1 - seat, here = !!linkView.seats[o]?.on;
  $('waitNum').textContent = num;
  // What the other player is doing is on the strip at the top. Here: what "locked" means, or why nothing moves.
  put('waitSub', here ? t('waitSub') : t('awayHint2', { other: nameOf(o) }));
  $('aheadGo').hidden = $('waitHint').hidden = g.stopped || g.picks.every(p => p[seat]);
  // About you; once that is given, the same button fills in the other player's details for them.
  const forThem = !!me.details && !theirDetails();
  $('aboutGo').textContent = forThem ? t('fillFor', { other: nameOf(o) }) : t('aboutGo'); $('aboutGo').dataset.fill = forThem ? '1' : '';
  $('aboutGo').hidden = !!me.details && !forThem;
}
$('aheadGo').addEventListener('click', () => { fx('ahead', voice.button, null); ahead = true; twoRender(true); });
$('aboutGo').addEventListener('click', () => { fx('about', voice.button, null); aboutFor(seat, () => twoRender(true), $('aboutGo').dataset.fill ? 'partner' : null); });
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
  if (noticeKind === 'argue') return argueOpen();
  if (noticeKind === 'go') return follow();
  if (noticeKind === 'club') { unnotice('club'); if (g && done(g)) toHub(); else $('clubGo').click(); }
});

// Just for fun: a silly question nobody scores. A panel under the button that opened it (the wait card, the keep-going
// card, the end hub), never a screen of its own: the wait card's lock status stays in view above it and the panel goes
// when the game moves on. Each pick is told to the lab (round 6): the question's id, the option's id, the seat and
// the time taken; ids only. One phone shows a row for each player, two phones this phone's player.
let funQ = null, funAt = 0, funPicks = {}, funSlot = '';
const FUN_GO = { funGo: 'funSlotWait', funMore: 'funSlotMore', funRow: 'funSlotEnd' };
function funDraw() {
  if (!funQ || !g) return;
  $('funQ').textContent = sayIn(funQ);
  $('funRows').replaceChildren(...labSeats().map(s => {
    const row = document.createElement('div'); row.className = 'funRow'; row.style.setProperty('--c', HEX[colourOf(s)]);
    const who = document.createElement('p'); who.className = 'who'; who.id = 'funWho' + s; who.textContent = t('funFor', { name: nameOf(s) });
    const chips = document.createElement('div'); chips.className = 'chips'; chips.setAttribute('role', 'radiogroup'); chips.setAttribute('aria-labelledby', who.id);
    chips.append(...funQ.opts.map(x => {
      const b = document.createElement('button'), on = funPicks[s] === x.id; b.type = 'button'; b.className = 'chip' + (on ? ' on' : ''); b.textContent = sayIn(x);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(on)); b.dataset.o = x.id; b.dataset.p = s;
      b.addEventListener('click', () => funPick(s, x.id));
      return b;
    }));
    row.append(who, chips); return row;
  }));
}
function funPick(s, id) {
  if (funPicks[s] === id) return;
  const changed = s in funPicks; funPicks[s] = id;
  event('fun', funLab(funQ.id, id, s, performance.now() - funAt, changed), true);
  put('funLine', t('funPicked')); funDraw(); fx('funPick', () => voice.tap(s), null);
}
function funShow(slot) {
  const pool = FUN.filter(q => !funSeen.includes(q.id)), from = pool.length ? pool : FUN;
  funQ = from[Math.floor(Math.random() * from.length)]; funSeen.push(funQ.id); funPicks = {}; funAt = performance.now(); funSlot = slot;
  $(slot).append($('funPanel')); $('funPanel').hidden = false; funOpen = true; $('funLine').textContent = '';
  for (const [id, sl] of Object.entries(FUN_GO)) { $(id).setAttribute('aria-expanded', String(sl === slot)); $(id).classList.toggle('open', sl === slot); }
  funDraw();
  if (slot === 'funSlotEnd' && g?.hub) { g.hub.fun = true; hubDraw(); }
  strip(); tell();
  $('funPanel').scrollIntoView?.({ block: 'nearest' });
}
function funClose() {
  funOpen = false; $('funPanel').hidden = true;
  for (const id of Object.keys(FUN_GO)) { $(id).setAttribute('aria-expanded', 'false'); $(id).classList.remove('open'); }
  tell();
}
for (const [id, slot] of Object.entries(FUN_GO)) $(id).addEventListener('click', () => {
  if (!g) return;
  if (funOpen && funSlot === slot) { fx('back', voice.button, null); return funClose(); }
  fx('fun', voice.sparkle, null); funShow(slot);
});
$('funNext').addEventListener('click', () => { fx('fun', voice.button, null); funShow(funSlot); });
$('funBack').addEventListener('click', () => { fx('back', voice.button, null); funClose(); });

// Nudges and emojis: sent as small moves (net.js), shown on the other phone as a buzz or a shake, and a line.
let lastNudge = 0, lastEmoji = 0;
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
  } else if (kind === 'lock') {
    // The other player locked an answer: the strip's pace comes from these, and a waiting phone gives a small tick.
    lockTimes.push(Date.now()); if (screen === 'wait') { try { navigator.vibrate?.(15); } catch {} }
    strip();
  } else if (kind === 'argue') argueCheck();
  else if (kind === 'argueStart') argueGo(n);
  else if (kind === 'argueAsk') {
    if (argue?.n === n && argueShown()) { if (argue.phase === 'intro') { argue.phase = 'invited'; argueDraw(); } return; }
    // On a screen that only waits, the card opens by itself; anywhere else a line with a button says so.
    if ((screen === 'end' && !funOpen) || screen === 'wait' || (screen === 'more' && !funOpen)) return argueOpen();
    notice(t('argueAsked', { other: who }), 'argue', t('argueJoin'));
  } else if (kind === 'argueCancel') {
    unnotice('argue');
    if (argue?.n === n && ['invited', 'intro', 'asked'].includes(argue.phase)) { argueClose(); notice(t('argueCalledOff', { other: who })); }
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
const myNameNow = () => { const typed = $('myName').value.trim().slice(0, 14); if (typed !== me.name) setMyName(typed); };
let whyNot = ''; // what this page can tell about a server out of reach (kit/room-trouble.js); asked again after a retry
function linkScreen() {
  const s = linkView ?? link.state, live = s.status !== 'off';
  const head = (n, title, sub = '') => { $('linkStep').textContent = n ? t('stepOf', { n, of: 5 }) : ''; $('linkStep').hidden = !n; $('linkTitle').textContent = title; $('linkSub').textContent = sub; $('linkSub').hidden = !sub; };
  const who = on => {
    $('whoRow').hidden = !on; if (!on) return;
    if (document.activeElement !== $('myName')) $('myName').value = me.name || unnamed();
    swatches($('swMe'), me.colour, null, c => { setMyColour(c); linkScreen(); }, me.name || unnamed());
  };
  $('hideBox').hidden = true;
  if (!live) {
    const first = !invite && (whoOpen || !me.name);
    who(first || !!invite);
    if (first) { head(1, t('st_who'), t('whoSub')); return steps('link', 'who'); }
    head(invite ? 0 : 2, t(invite ? 'invitedTitle' : 'st_way'), t(invite ? 'invitedSub' : 'linkSub'));
    for (const id of ['makeRow', 'orLine', 'code', 'whoEdit']) $(id).hidden = !!invite;
    $('ownGo').hidden = !invite; $('joinGo').classList.toggle('main', !!invite);
    $('whoEdit').textContent = t('whoEdit', { name: me.name || unnamed() });
    if (invite) $('code').value = invite;
    pairsList($('pairsList'), true); $('pairsMore').hidden = !!invite || !pairs().pairs.length;
    return steps('link', 'way');
  }
  if (s.status === 'connecting') whyNot = '';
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
  if (s.status === 'unreachable' && !whyNot) roomTrouble(lang()).then(line => { whyNot = line; if (link.state.status === 'unreachable' && screen === 'link') linkScreen(); });
  if (bad) return status(t(bad), bad === 'full' ? t('fullHint') : s.status === 'unreachable' ? whyNot : '', bad === 'version' ? 'reload' : bad === 'full' || bad === 'stranger' ? 'own' : 'retry');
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
// (A player with no name takes their animal as a name here, so the name the other phone shows is one this phone keeps.)
const atTable = how => { snd.unlock?.(); if (!me.name) setMyName(unnamed()); made = how; gameKey = ''; hideNow = false; startedHere = false; copiedAt = 0; invite = ''; whoOpen = false; lastMode('two'); };
function openPair(p) { firstTapAt ??= performance.now(); atTable('again'); link.openPair(p); show('link'); linkScreen(); }
function makeCode() { atTable(true); link.make(); linkScreen(); }
$('two').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('two', voice.button, null); link.leave(); made = false; invite = ''; whoOpen = false; show('link'); linkScreen(); });
$('myName').addEventListener('input', e => setMyName(e.target.value));
$('myName').addEventListener('change', e => typedName(e.target.value));
$('myName').addEventListener('keydown', e => { if (e.key === 'Enter') (invite ? $('joinGo') : $('whoNext')).click(); });
$('whoNext').addEventListener('click', () => { fx('next', voice.button, null); myNameNow(); whoOpen = false; if (!me.name) setMyName(unnamed()); linkScreen(); });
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
// A panel inside the end hub and the keep-going card (one node, moved between the two; never a screen of its own).
// It looks like a pushing contest: holding the button down and tapping it both push, and the bar follows. The reveal
// says the one who gave way wins (sim.js argueResult).
// Two phones play it in step (round 6; before, each played blind and alone, which read as broken):
//   one player taps "Invite"; the other phone shows the card at once (and the strip says so) with "I'm in";
//   the table holds both taps (net.js ARG): the same move starts the 3-2-1 on both phones, so they go live together;
//   each phone sends its push count as it goes, so both bars move; each sends its tally at the end (ARGUE) and the
//   reveal waits for both. One phone alone can never start a round: with no "I'm in" it says the other is not there
//   and offers "Never mind".
let argue = null;
const COUNT_MS = 700, TICK_MS = 80, HOLD_MS = 160, GONE_MS = 6000, PUSH_SEND_MS = 800;
const arguePhaseShown = () => !!argue && !$('arguePanel').parentElement.hidden;
function argueShown() { return arguePhaseShown() && ['end', 'more'].includes(screen) && $(screen).contains($('arguePanel')); }
function argueStop() { if (argue) clearInterval(argue.timer); }
function argueOpen() {
  if (!g) return;
  const two = mode === 'two', home = done(g) ? 'end' : 'more';
  const n = two ? argTry(linkView.view) : null, a = two ? linkView.view.args[n] : null;
  const v = two ? argueOf(g.seed + n) : argueOf(extraStore().argues);
  argueStop();
  argue = { n, v, home, phase: a?.open[1 - seat] ? 'invited' : 'intro', tallies: [{ push: 0, give: 0 }, { push: 0, give: 0 }], sides: two ? [seat] : [0, 1], down: [false, false], heldAt: [0, 0],
    t0: 0, c0: 0, count: 3, timer: 0, recorded: false, askedAt: 0, endAt: 0, liveAt: 0, sentAt: 0 };
  unnotice('argue');
  if (funOpen) funClose();
  $(home === 'end' ? 'argueSlotEnd' : 'argueSlotMore').append($('arguePanel'));
  if (g.hub) g.hub.argue = true;
  steps(home, 'argue'); argueDraw(); show(home); fx('argue', voice.sparkle, null);
  argue.timer = setInterval(argueTick, TICK_MS);
}
// Back to where the card was opened from: the end hub, or the keep-going card (two phones: wherever the game is now).
function argueClose() {
  const a = argue; argueStop(); argue = null;
  if (!a || !g) return;
  if (a.phase === 'done') sayNow(''); // the panel closes without a screen change
  if (a.home === 'end' && done(g)) return toHub();
  steps('more', 'choose');
  if (mode === 'two') return twoRender(true);
  render();
}
function argueDraw() {
  const a = argue; if (!a) return;
  const two = mode === 'two', o = 1 - seat, other = two ? nameOf(o) : '', view = two ? linkView?.view : null, now = performance.now();
  const live = a.phase === 'live', asking = a.phase === 'intro' || a.phase === 'invited';
  // The other phone's pushes: what it has told the table so far (its final tally once that is in).
  const pushes = s => (!two || s === seat || a.phase === 'done' ? a.tallies[s].push : Math.max(view?.args[a.n]?.push[s] ?? 0, view?.argues[a.n]?.[s]?.push ?? 0));
  put('argueTitle', t('argueTitle_' + a.v));
  put('argueSub', a.phase === 'invited' ? t('argueInvited', { other }) : two ? t('argueSubTwo') : t('argueSub'));
  for (const s of [0, 1]) {
    const side = $('side' + s), mine = a.sides.includes(s), gave = a.tallies[s].give > 0;
    side.style.setProperty('--c', HEX[colourOf(s)]); side.classList.toggle('theirs', !mine);
    put('argueName' + s, nameOf(s)); put('argueCount' + s, String(pushes(s)));
    $('push' + s).hidden = $('give' + s).hidden = !mine || asking || a.phase === 'asked'; // the buttons come with the countdown: the invitation fits a small phone
    put('push' + s, t('push_' + a.v)); put('give' + s, gave ? t('argueGave') : t('give_' + a.v));
    // The push button already listens during the countdown, so a thumb held down early counts from the first moment.
    $('push' + s).disabled = !(live || a.phase === 'count') || gave; $('give' + s).disabled = !live || gave;
    $('push' + s).classList.toggle('held', live && a.down[s] && !gave);
    $('push' + s).classList.toggle('hintHold', mine && !gave && (a.phase === 'count' || (live && now - a.t0 < 1000)));
  }
  $('argueMark').style.left = `${Math.max(6, Math.min(94, 50 + (pushes(1) - pushes(0)) * 1.5))}%`;
  $('argueStartRow').hidden = !asking;
  put('argueStart', !two ? t('argueStart') : a.phase === 'invited' ? t('argueIn') : t('argueAsk', { other }));
  $('argueHow').hidden = !(asking || a.phase === 'count' || live);
  $('argueCancel').hidden = a.phase !== 'asked'; $('argueBack').hidden = ['asked', 'count', 'live'].includes(a.phase);
  put('argueClock', a.phase === 'count' ? String(a.count) : live ? String(Math.max(0, Math.ceil((ARGUE_MS - (now - a.t0)) / 1000))) : '');
  $('argueResult').hidden = a.phase !== 'done'; $('arguePanel').classList.toggle('done', a.phase === 'done'); // the reveal needs the room on a small phone
  const gone = two && (!linkView?.seats[o]?.on || Date.now() - a.askedAt > GONE_MS);
  put('argueWaitLine', a.phase === 'asked' ? t(gone ? 'argueGone' : 'argueAsking', { other }) : a.phase === 'wait' ? t(Date.now() - a.endAt > GONE_MS ? 'argueLeft' : 'argueWait', { other }) : '');
}
// The countdown and the round run off one clock per phone, started by the same move on both.
function argueGo(n = null) {
  if (mode === 'two' && (!argue || argue.n !== n || !argueShown())) return; // a start for a card this phone does not show (a reload): that try is over here
  const a = argue; if (!a || !['intro', 'asked', 'invited'].includes(a.phase)) return;
  a.phase = 'count'; a.count = 3; a.c0 = performance.now(); argueDraw(); fx('count', () => voice.tick(0), null);
}
function arguePush(s) {
  const a = argue; if (!a || a.phase !== 'live' || a.tallies[s].give) return;
  a.tallies[s].push = Math.min(400, a.tallies[s].push + 1);
  fx('push', () => voice.tap(a.tallies[s].push % 4), null);
}
function argueTick() {
  const a = argue; if (!a) return;
  const now = performance.now();
  if (a.phase === 'count') {
    const left = 3 - Math.floor((now - a.c0) / COUNT_MS);
    if (left <= 0) { a.phase = 'live'; a.t0 = now; a.liveAt = Date.now(); a.heldAt = [now, now]; for (const s of a.sides) if (a.down[s]) arguePush(s); fx('go', voice.lock, null); }
    else if (left !== a.count) { a.count = left; fx('count', () => voice.tick(3 - left), null); }
  } else if (a.phase === 'live') {
    for (const s of a.sides) if (a.down[s] && now - a.heldAt[s] >= HOLD_MS) { a.heldAt[s] = now; arguePush(s); }
    if (mode === 'two' && now - a.sentAt >= PUSH_SEND_MS) { a.sentAt = now; link.argPush(a.n, a.tallies[seat].push); }
    if (now - a.t0 >= ARGUE_MS) return argueDone();
  } else if (!['asked', 'wait'].includes(a.phase)) return;
  argueDraw();
}
$('argueStart').addEventListener('click', () => {
  const a = argue; if (!a || !['intro', 'invited'].includes(a.phase)) return;
  if (mode !== 'two') return argueGo();
  // Two phones: "I'm in". The round starts when the table holds both.
  if (a.phase === 'intro') { a.phase = 'asked'; a.askedAt = Date.now(); }
  link.argIn(a.n); argueDraw(); fx('argueIn', voice.button, null);
});
for (const s of [0, 1]) {
  const b = $('push' + s), up = () => { if (argue) argue.down[s] = false; };
  // Holding and tapping both push: a press counts once at once, then again for as long as it is held.
  b.addEventListener('pointerdown', e => { const a = argue; if (!a) return; e.preventDefault(); a.down[s] = true; a.heldAt[s] = performance.now(); arguePush(s); argueDraw(); });
  for (const type of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(type, up);
  b.addEventListener('contextmenu', e => e.preventDefault());
  b.addEventListener('click', e => { if (e.detail === 0) { arguePush(s); argueDraw(); } }); // a keyboard press
  $('give' + s).addEventListener('click', () => {
    const a = argue; if (!a || a.phase !== 'live' || a.tallies[s].give) return;
    a.tallies[s].give = Math.max(1, Math.round(performance.now() - a.t0)); a.down[s] = false; argueDraw(); fx('give', voice.keep, () => bump('#side' + s));
  });
}
function argueDone() {
  const a = argue; a.down = [false, false];
  if (mode !== 'two') { argueStop(); changeExtra(x => { x.argues++; }); return argueReveal(a.tallies); }
  link.argue(a.n, ARGUES.indexOf(a.v), cleanTally(a.tallies[seat]));
  a.phase = 'wait'; a.endAt = Date.now(); argueDraw(); argueCheck();
}
// Two phones: both tallies in, reveal.
function argueCheck() {
  const a = argue; if (!a || mode !== 'two' || a.phase !== 'wait') return;
  const both = linkView?.view.argues[a.n];
  if (both?.[0] && both?.[1]) argueReveal(both.map(cleanTally));
}
function argueReveal(tallies) {
  const a = argue, r = argueResult(tallies); if (!r) return;
  argueStop(); a.phase = 'done'; a.tallies = tallies.map(x => ({ ...x }));
  const hi = Math.max(tallies[0].push, tallies[1].push), lo = Math.min(tallies[0].push, tallies[1].push);
  $('argueLoudLine').textContent = r.loud === null ? t('argueTie', { a: hi }) : t('argueLoud', { name: nameOf(r.loud), a: hi, b: lo });
  $('argueRealLine').textContent = r.kind === 'none' ? t('argueNone') : r.kind === 'both' ? t('argueBoth') : `${t('argueTwist')} ${t('argueReal_' + a.v, { name: nameOf(r.win[0] ? 0 : 1) })}`;
  $('argueFirstLine').textContent = r.first === null ? '' : t('argueFirst', { name: nameOf(r.first) });
  if (!a.recorded) {
    a.recorded = true; event('argue', argueLab(a.v, tallies, labSeats()), true);
    // One phone: who gave way counts towards the play style (two phones read it from the table, twoSync).
    if (mode !== 'two') { g.social ??= [0, 1].map(() => ({ gave: 0, cheers: 0, early: 0 })); tallies.forEach((x, s) => { if (x.give > 0) g.social[s].gave++; }); }
  }
  argueDraw(); sayNow($('argueRealLine').textContent);
  fx('argueEnd', () => (r.kind === 'none' ? voice.miss() : voice.match(1)), () => { bump('#argueRealLine'); if (r.kind !== 'none') burst($('burst3'), 12); });
}
for (const id of ['argueOffer', 'argueRow']) $(id).addEventListener('click', () => { if (g && !paused) argueOpen(); });
$('argueCancel').addEventListener('click', () => { const a = argue; if (!a) return; fx('back', voice.button, null); if (mode === 'two' && a.phase === 'asked') link.argOut(a.n); argueClose(); });
$('argueBack').addEventListener('click', () => {
  const a = argue; fx('back', voice.button, null);
  if (a && mode === 'two' && a.phase === 'asked') link.argOut(a.n);
  argueClose();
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
    // The end hub: which of its rows this pair has been to (a tick), so the next one not yet seen is the main button.
    g.hub = { learned: false, sheet: false, argue: false, fun: false, fill: false };
    if (mode === 'two' && linkView?.pair) writeJson(PAIRS, rememberPair(pairs(), { id: linkView.pair.id, games: (pairs().pairs.find(p => p.id === linkView.pair.id)?.games ?? 0) + 1, at: Date.now() }));
    // Small cues the cheat sheet and the play style used, as ids (never words or times), before the run closes.
    for (const s of labSeats()) event('cues', cuesLab(g, s, g.before?.[s] ?? {}));
    endRun('finished', { ...labSummary(g), ...labEnd(g, labSeats()), seconds: Math.round((performance.now() - (startedAt ?? loadAt)) / 1000) });
    fx('end', voice.end, null);
    drawGames($('gamesBox'), r.pairTrait, (e, x) => leaveFor(e, x, 'end'), labelsOn());
  }
  toHub(true);
}
// The end hub: the score in plain words, then a short list of places to go. Every one of them comes back here.
const HUB = ['learnedGo', 'sheetLater', 'argueRow', 'funRow', 'fillRow'], HUB_KEY = { learnedGo: 'learned', sheetLater: 'sheet', argueRow: 'argue', funRow: 'fun', fillRow: 'fill' };
// Whose details the hub offers to fill in: the other phone's player while they have given none themself; on one phone
// the player with none of their own (or only what the other one filled in).
function fillTarget() {
  if (mode === 'two') return linkView?.key && !theirDetails() ? 'partner' : null;
  const f = filledStore().local;
  return [1, 0].find(p => !local.details[p] || f[p]) ?? null;
}
function hubDraw() {
  if (!g?.hub) return;
  const r = result(g, id => OPTION.get(id)), two = mode === 'two', o = 1 - seat;
  $('ofShown').textContent = '/' + r.of;
  $('endTitle').textContent = t('endPlain', { n: r.score, of: r.of });
  $('endEach').textContent = t('endEach', { a: nameOf(0), x: r.each[0], b: nameOf(1), y: r.each[1], k: r.asked });
  $('endFun').hidden = !labelsOn();
  $('endFun').textContent = t(r.title);
  const same = OPTION.get(r.same[0]);
  $('bothSaid').hidden = !same; $('bothSaid').textContent = same ? t('bothSaid', { pick: sayIn(same) }) : '';
  $('sheetLater').hidden = !mayShowSheet(); $('sheetLater').textContent = two ? t('sheet_hub', { other: nameOf(o) }) : t('sheet_hubOne');
  const fill = fillTarget();
  $('fillRow').hidden = fill === null; $('fillRow').textContent = fill === null ? '' : t('hub_fill', { other: fill === 'partner' ? nameOf(o) : nameOf(fill) });
  const rows = HUB.filter(id => !$(id).hidden), next = rows.find(id => !g.hub[HUB_KEY[id]]);
  for (const id of HUB) {
    const b = $(id), seen = !!g.hub[HUB_KEY[id]];
    b.classList.toggle('seen', seen); b.classList.toggle('main', id === next);
    if (seen) b.setAttribute('aria-description', t('hub_seen')); else b.removeAttribute('aria-description');
  }
  $('again').classList.toggle('main', !next);
}
function toHub(first = false) {
  if (!g) return;
  const score = result(g).score;
  steps('end', 'hub'); hubDraw(); clubCard();
  show('end');
  if (first) countUp(score); else { counting++; $('countUp').textContent = score; }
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
  $('pairName').parentElement.hidden = !labelsOn();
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
$('learnedGo').addEventListener('click', () => { fx('learned', voice.sparkle, null); g.hub.learned = true; learnedCard(); show('learned'); });
$('learnedNext').addEventListener('click', () => { fx('next', voice.button, null); toHub(); });
// The gift ideas, from the hub. First, once per player, a few facts about themself (skipped forever with Skip; details
// the other one filled in are shown to be checked); then the sheet.
function sheetFlow() {
  const f = filledStore();
  const who = mode === 'two' ? (me.details ? [] : [seat]) : [0, 1].filter(p => !local.details[p] || f.local[p]);
  const next = who.find(p => !asked.includes(p));
  if (next !== undefined) { asked.push(next); return aboutFor(next, sheetFlow); }
  lookAt(firstViewer());
}
$('fillRow').addEventListener('click', () => {
  const fill = fillTarget(); if (fill === null || !g) return;
  fx('fill', voice.button, null);
  aboutFor(fill === 'partner' ? seat : 1 - fill, () => toHub(), fill);
});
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
  const name = aboutWho === 'me' ? nameOf(mode === 'two' && g ? seat : 0) : nameOf(aboutWho);
  const fillName = fillFor === 'partner' ? nameOf(1 - seat) : fillFor !== null ? nameOf(fillFor) : '';
  $('aboutTitle').textContent = fillFor !== null ? t('fillTitle', { name, other: fillName }) : t('aboutTitle', { name });
  $('aboutSub').textContent = fillFor !== null ? t('fillSub', { other: fillName }) : t('aboutSub') + (mode === 'two' && aboutWho !== 'me' ? ' ' + t('aboutTwo') : '');
  // The roles' heading names who is being described (2026-12-14 playtest: it said "Which fit you?" about the other player).
  document.querySelector('legend[data-i18n="tagsLabel"]').textContent = fillFor !== null ? t('tagsLabelFor', { other: fillName }) : t('tagsLabel');
  // Filled in by the other player: say so, so they can check it.
  let note = '';
  if (fillFor === null && mode === 'two' && aboutWho !== 'me' && !me.details && linkView?.view.fills[1 - seat]) note = t('filledBy', { name: nameOf(1 - seat) });
  if (fillFor === null && mode === 'one' && typeof aboutWho === 'number' && filledStore().local[aboutWho]) note = t('filledBy', { name: nameOf(1 - aboutWho) });
  $('aboutNote').textContent = note; $('aboutNote').hidden = !note;
  // Offer to fill in for the other player, when they have given nothing.
  // (Also when what is there came from the other player before: it can be changed. Never what they gave themself.)
  const open = p => !local.details[p] || filledStore().local[p];
  const target = aboutWho === 'me' ? (!g && open(1) ? 1 : null) : mode === 'two' ? (g && !theirDetails() ? 'partner' : null) : typeof aboutWho === 'number' && open(1 - aboutWho) ? 1 - aboutWho : null;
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
$('aboutSave').addEventListener('click', () => {
  fx('save', voice.keep, null); saveAbout(cleanDetails(draftDetails));
  if (fillFor !== null && g?.hub) g.hub.fill = true;
  aboutThen?.();
});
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
  return sheetFor(labGame(), viewer, source, filledAbout(1 - viewer), sheetClues());
}
const sheetClues = () => (g ? cluesFor(g, 1 - viewer, g.before?.[1 - viewer] ?? {}) : {});
function labGame() { const f = filledStore().local; return mode === 'two' ? g : { ...g, details: g.details.map((d, p) => (f[p] ? null : d)) }; }
const filledLocal = () => (mode === 'two' ? [null, null] : [0, 1].map(p => (filledStore().local[p] ? local.details[p] : null)));
const filledAbout = p => (mode === 'two' ? (pairId() && filledStore().pairs[pairId()]) || null : filledLocal()[p]);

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
function ideaItems(picks, another = false, clues = {}) {
  const out = []; let clued = false;
  for (const id of picks) {
    const o = source(id); if (!o) continue;
    const ideas = o.ideas[lang()] ?? o.ideas.en; if (!ideas.length) continue;
    const li = document.createElement('li'), b = document.createElement('b'), why = document.createElement('span');
    b.textContent = ideas[0]; why.className = 'why';
    why.textContent = o.style ? t('sheet_becauseCue') : o.filled ? t('sheet_becauseFill', { tag: t('tag_' + o.tag) }) : o.tag ? t('sheet_becauseTag', { tag: t('tag_' + o.tag) }) : t('sheet_because', { pick: sayIn(o) });
    // A small clue from how they answered (sim.js cluesFor), on the first pick that has one: soft words, never a number.
    if (clues[id] && !clued) { clued = true; const c = document.createElement('span'); c.className = 'why clue'; c.textContent = t('sheet_clue_' + clues[id]); li.dataset.clue = clues[id]; why.after?.(c); li.clue = c; }
    const pic = document.createElement('span'); pic.className = 'ico'; pic.innerHTML = icon(o.icon);
    li.append(pic, b, why); if (li.clue) li.append(li.clue);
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
let sheetPicks = [];
const sheetHeading = s => t('notes_about', { name: s.about || t(aboutSeat(s.id) === 0 ? 'p1' : 'p2') });
function closeReplacement() {
  $('replaceBox').hidden = true; $('fullLine').hidden = true;
  $('keep').textContent = t('sheet_keep');
}
function chooseReplacement(current) {
  const options = current.sheets.map(s => {
    const option = document.createElement('option');
    option.value = s.id;
    option.textContent = `${sheetHeading(s)} · ${new Date(s.at).toLocaleString(lang())}`;
    return option;
  });
  $('replaceSheet').replaceChildren(...options);
  $('replaceSheet').selectedIndex = options.length - 1; // the oldest, as on the previous Keep prompt
  $('replaceLabel').textContent = t('sheet_full', { n: current.sheets.length });
  $('replaceBox').hidden = false; $('fullLine').hidden = true; $('keep').textContent = t('sheet_replace');
  $('replaceSheet').focus();
  fx('full', voice.button, () => bump('#replaceLabel'));
}
// A sheet fits the phone without scrolling: the surprises first, then tastes, then up to two lines from details and play.
function sheetCard() {
  const all = sheetIds(), side = id => /^[dfc]\./.test(id), small = innerHeight < 640, extras = all.filter(side).slice(0, small ? 1 : 2);
  sheetPicks = [...all.filter(id => !side(id)).slice(0, (small ? 4 : 6) - extras.length), ...extras];
  $('sheetSub').textContent = t('sheet_sub', { other: nameOf(1 - viewer) });
  const items = ideaItems(sheetPicks, false, sheetClues());
  if (!items.length) { const li = document.createElement('li'); li.textContent = t('sheet_empty'); items.push(li); }
  $('ideas').replaceChildren(...items);
  $('keep').hidden = !sheetPicks.length || keptThis; $('keptLine').hidden = !keptThis;
  closeReplacement();
  $('sheetNext').textContent = t(mode === 'one' && viewer === 0 ? 'sheet_passOn' : 'sheet_done');
}
function openSheet() {
  const h = hideStore(); if (!h.seen) writeJson(HIDE, { ...h, seen: true });
  sheetCard(); show('sheet'); fx('sheet', voice.sparkle, () => bump('#ideas'));
}
const firstViewer = () => (mode === 'two' ? seat : 0);
$('sheetLater').addEventListener('click', () => { if (!g || !mayShowSheet()) return; fx('sheetGo', voice.button, null); g.hub.sheet = true; sheetFlow(); });
$('lookGo').addEventListener('click', () => openSheet());
$('cancelReplace').addEventListener('click', () => { closeReplacement(); $('keep').focus(); });
$('keep').addEventListener('click', () => {
  if (!g || !sheetPicks.length || keptThis) return;
  const current = latestNotes(), target = $('replaceBox').hidden ? undefined : $('replaceSheet').value;
  const next = keepSheet(current, { id: `${Date.now().toString(36)}-${gameNo}-${viewer}`, at: Date.now(), about: (g.names[1 - viewer] || '').trim(), picks: sheetPicks }, target);
  if (!next) return chooseReplacement(current);
  if (!storeNotes(next)) {
    $('fullLine').textContent = t('sheet_failed'); $('fullLine').hidden = false; fx('keepFail', voice.miss, () => bump('#fullLine')); return;
  }
  keptThis = true; closeReplacement();
  $('keep').hidden = true; $('keptLine').hidden = false;
  fx('keep', voice.keep, () => bump('#keptLine'));
});
$('sheetNext').addEventListener('click', () => {
  fx('sheetNext', voice.button, null);
  if (mode === 'one' && viewer === 0) return lookAt(1);
  toHub();
});

// ---------------------------------------------------------------- notes
let sure = false;
const notesFail = () => { $('notesLine').textContent = t('notes_failed'); $('notesLine').hidden = false; fx('dropFail', voice.miss, () => bump('#notesLine')); };
function notesCard() {
  notes = latestNotes(); sure = false; $('deleteAll').textContent = t('notes_deleteAll'); $('notesLine').hidden = true;
  const list = notes.sheets.map(s => {
    const box = document.createElement('div'); box.className = 'note';
    const h = document.createElement('h3'); h.textContent = sheetHeading(s);
    const when = document.createElement('p'); when.className = 'small'; when.textContent = new Date(s.at).toLocaleDateString(lang());
    const ul = document.createElement('ul'); ul.className = 'ideas'; ul.append(...ideaItems(s.picks, true));
    const del = document.createElement('button'); del.className = 'quiet del rowCtl'; del.textContent = t('notes_delete');
    // Deleted only once the phone has taken the write; otherwise the sheet stays on screen with a line that says so.
    del.addEventListener('click', () => { if (!storeNotes(dropSheet(latestNotes(), s.id))) return notesFail(); fx('drop', voice.drop, null); notesCard(); });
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
  // Player 1 is this phone's own player: the same name and colour as on two phones. Player 2 is whoever sits beside
  // them: the name typed here, else the partner played with last on two phones, else an animal.
  const cs = colours(me.colour, local.colours[1]), names = [me.name, local.names[1] ?? ''];
  for (const p of [0, 1]) {
    const el = $('name' + p); el.placeholder = p ? pairs().pairs[0]?.name || animalName(animals[1]) : animalName(animals[0]); el.setAttribute('aria-label', t('nameAria', { n: p + 1 }));
    if (document.activeElement !== el) el.value = names[p];
    swatches($('sw' + p), cs[p], cs[1 - p], c => { if (p) { local.colours[1] = c; storeLocal(); } else setMyColour(c); menuLabels(); }, names[p] || el.placeholder);
  }
}
const soundLabel = () => { $('sound').textContent = $('sound2').textContent = t(prefs.sound ? 'soundOn' : 'soundOff'); };
function localize() {
  apply(); document.title = t('title'); tip.update(); menuLabels(); soundLabel(); redrawOpts();
  $('emojiBar').querySelectorAll('.emoji').forEach(b => b.setAttribute('aria-label', t('emojiAria', { e: b.textContent })));
  if (playing() && g && !busy && !['more', 'stop'].includes(screen)) { if (paused) stale = true; else render(); }   // under Pause the card waits for Resume
  if (screen === 'more' && g) moreCard();
  if (screen === 'stop' && g) stopCard();
  if (funOpen) funDraw();
  if (screen === 'end' && g) { hubDraw(); drawGames($('gamesBox'), result(g, id => OPTION.get(id)).pairTrait, (e, x) => leaveFor(e, x, 'end'), labelsOn()); clubCard(); }
  if (argue) { argueDraw(); if (argue.phase === 'done') argueReveal(argue.tallies); }
  if (screen === 'learned') learnedCard();
  if (screen === 'about') aboutCard();
  strip();
  if (screen === 'link') linkScreen();
  if (screen === 'sheet') sheetCard();
  if (screen === 'look') { $('lookTitle').textContent = t('sheet_onlyLooks', { name: nameOf(viewer) }); $('lookSub').textContent = t('sheet_onlyLooksSub', { other: nameOf(1 - viewer) }); }
  if (screen === 'notes') notesCard();
}
for (const b of document.querySelectorAll('.language')) b.addEventListener('click', () => { setLang(lang() === 'en' ? 'tr' : 'en'); localize(); fx('lang', voice.button, () => bump(b)); });
const toggleSound = () => { prefs.sound = !prefs.sound; storePrefs(); soundLabel(); if (prefs.sound) { snd.unlock?.(); if (!paused) snd.release?.(); } else snd.hold?.(); fx('sound', voice.button, () => bump('#sound')); };
$('sound').addEventListener('click', toggleSound); $('sound2').addEventListener('click', toggleSound);
$('name0').addEventListener('input', e => setMyName(e.target.value));
$('name0').addEventListener('change', e => typedName(e.target.value));
$('name1').addEventListener('input', e => { local.names[1] = e.target.value.slice(0, 14); storeLocal(); });
// Names and colours, about you, the options, sound and the kept notes: one folded area under the two ways to play.
$('moreButton').addEventListener('click', () => { const open = $('menuMore').hidden; $('menuMore').hidden = !open; $('menu').firstElementChild.classList.toggle('naming', open); $('moreButton').setAttribute('aria-expanded', String(open)); fx('names', voice.button, () => bump('#moreButton')); });
$('play').addEventListener('click', () => { firstTapAt ??= performance.now(); fx('play', voice.button, () => bump('#play')); begin(); });
$('ready').addEventListener('click', () => {
  if (!g || paused) return;
  firstTapAt ??= performance.now(); help.done();
  if (act(g, { t: 'ready' })) { fx('ready', voice.button, null); render(); }
});
// "Less passing": switch the remaining questions and keep that preference for the next game.
$('flowGo').addEventListener('click', () => {
  if (!g || paused || screen !== 'pass' || !act(g, { t: 'batch' })) return;
  opts.set('flow', 'batch');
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
$('endMenu').addEventListener('click', () => { fx('menu', voice.button, null); argueStop(); argue = null; g = null; link.leave(); show('menu'); });
const optWords = { label: id => t('set_' + id), name: (id, v) => t('set_' + id + '_' + v) };
const redraws = [opts.panel($('menuOpts'), optWords), opts.panel($('pauseOpts'), optWords)];
function redrawOpts() { for (const r of redraws) r(); }
let pausedFrom = null;
function pause() {
  if (!playing() || paused) return;
  pausedFrom = screen; paused = true; cards('paused'); $('pause').style.display = 'none'; snd.hold?.();
  $('resume').focus({ preventScroll: true }); fx('pause', voice.button, null);
  strip(); tell(); // two phones: the other player's strip says "paused"; answers, locks and opens keep flowing (link.js)
}
function resume() {
  if (!paused) return;
  paused = false; snd.release?.(); cards(pausedFrom); screen = pausedFrom; $('pause').style.display = 'grid'; fx('resume', voice.button, () => bump('#pause'));
  const due = held, was = stale; held = null; stale = false;
  if (due) due(); else if (was && mode === 'one') render();
  if (screen === 'more') promoLabels();
  // Two phones: the game went on meanwhile (this phone's own answer may have been sent under the pause): catch up.
  if (mode === 'two' && g) twoRender(was && pausedFrom !== 'stop');
  strip(); tell();
}
$('pause').addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); pause(); });
$('pause').addEventListener('click', e => { e.preventDefault(); pause(); });
$('resume').addEventListener('click', resume);
$('toMenu').addEventListener('click', () => {
  if (g && !done(g)) endRun('left', { at: g.i, of: N });
  argueStop(); argue = null; g = null; paused = false; held = null; stale = false; link.leave(); snd.release?.(); fx('menu', voice.button, null); show('menu');
});
addEventListener('keydown', e => { if (isPauseKey(e) && !e.target.closest?.('input')) { if (playing() || paused) { paused ? resume() : pause(); } } });
// A private sheet left open (app switch, lock) is covered again on return: the next person sees "Only ... looks" first.
const cover = () => { if (screen === 'sheet' && g && mode === 'one') { const kept = keptThis; lookAt(viewer); keptThis = kept; } };
onLeave(() => { cover(); if (screen !== 'pass') pause(); });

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
  argue: argue && { v: argue.v, n: argue.n, phase: argue.phase, tallies: argue.tallies, home: argue.home, shown: argueShown(), liveAt: argue.liveAt, result: argue.phase === 'done' ? argueResult(argue.tallies) : null },
  strip: $('strip').hidden ? '' : $('stripText').textContent, their: stripOn() ? theirState() : null, mine: myState(), hub: g?.hub ?? null, again: g?.again ?? null, me: { name: me.name, colour: me.colour },
  fun: { open: funOpen, slot: funSlot, q: funQ?.id ?? null, picks: { ...funPicks } }, wake: !!wakeLock, promo: { step: promoNow, shown: promoShown }, extra: extraStore(),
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
    g = newGame(BANK, { seed: 1, first: 0, names: [me.name, secondName(local, pairs())], animals, colours: colours(me.colour, local.colours[1]) }); g.qs[0] = id; g.phase = phase; busy = false;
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
// host=1: the table this player set in a club's room (today/clubroom.js). They made the code, so they get the screen that
// shares it, not an invitation. host=1 leaves the address: a copied address is a guest's link.
const hosting = !!fromLink && new URLSearchParams(location.search).get('host') === '1';
if (hosting) { const u = new URL(location.href); u.searchParams.delete('host'); history.replaceState(history.state, '', u); }
// The invited screen carries the recording notice and its switch, so a guest sees them before Join (lab-7rr: the guest
// never sees the menu, where the notice is).
if (hosting && invited(fromLink)) { atTable(true); show('link'); link.join(fromLink); linkScreen(); rec.notice($('link').firstElementChild); rec.toggle($('link').firstElementChild); }
else if (fromLink && invited(fromLink)) { invite = fromLink; made = false; show('link'); linkScreen(); rec.notice($('link').firstElementChild); rec.toggle($('link').firstElementChild); }
else if (fromLink) { const tab = tabStore.read(fromLink); mode = 'two'; made = tab ? tab.made : null; hideNow = !!tab?.hide; lastMode('two'); show('link'); link.join(fromLink); linkScreen(); }
