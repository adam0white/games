import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onControl } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { dailyText, dayIndex, level } from './daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { shareText, dayShare } from '../kit/share.js';
import { sound, musicSwitch } from '../kit/audio.js';
import { fnv1a, askedDay } from '../kit/seed.js';
import { parse, start, step, stars, happy, lit, far, WAIT, GO } from './sim.js';
import { ready, BUILD_CAP, movesLeft, wayOut, hintWay, nextGoal, isLost, pushes, mayEnd, missed, foresee, cleanSave, mergeSave, starsOf, SAMPLE, plotFrom, plotText, cells, paint, resize } from './play.js';
import { newWalk, offer, enter, burn, settle, way, rescue, canUndo, canHint, choices, sit, packWalk, openWalk } from './walk.js';
import { CHAPTERS, WALK } from './rooms.js';
import { tables, lineFor } from './words.js';
import { stage } from './view.js';
import { LOOKS } from './looks.js';
import { hasPage, pageIn, shelf } from './diary.js';

const $ = id => document.getElementById(id);
const text = (id, v) => { $(id).textContent = v; };
const query = new URLSearchParams(location.search);
const auto = query.get('auto') === '1';
const { t, lang, setLang, apply } = words(tables);
playZoom({ surface: '#board' });
const rec = auto ? null : lab('shadow', { lang, version: '1', notice: 'a' });
rec?.notice($('notice')); rec?.toggle($('record'));
hubLink('#more', { lang }); hubLink('#moreEnd', { lang });

// ---- what is kept: one key, never reshaped ----
const KEY = 'shadow:save';
const stored = () => cleanSave(auto ? null : readJson(KEY));
const data = stored();
// Another tab may have saved since: take in what it knows before every use of the save and every write.
// The draft is written only by the edit that made it (own), so a later save keeps the other tab's newer one.
let warned = false;
const maxOf = id => chapters.flat().find(r => r.id === id)?.max || 0;
function pull(own = false) { if (!auto) Object.assign(data, mergeSave(stored(), data, maxOf, own)); }
function persist(own) { pull(own); if (!auto && !writeJson(KEY, data) && !warned) { warned = true; warn('storage'); } }
// The walk she is on has a key of its own: one walk for this browser, the last write wins, and only its own end clears it.
const RUN = 'shadow:run', keptWalk = () => (auto ? null : openWalk(readJson(RUN)));
function keepWalk(walk, k = -1, g = {}) { if (!auto && !writeJson(RUN, packWalk(walk, k, g.trail, g)) && !warned) { warned = true; warn('storage'); } }
function dropWalk(walk) { if (!auto && readJson(RUN)?.seed === walk.seed) writeJson(RUN, null); }
// One warning line. A lasting one stays; one about a link goes when the player opens another screen.
let lasting = '', passing = '';
function drawWarning() { const key = passing || lasting; text('warning', key ? t(key) : ''); $('warning').hidden = !key; }
function warn(key, once = false) { if (once) passing = key; else lasting = key; drawWarning(); }

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const HATS = [['none', 0], ['cap', 8], ['bow', 20], ['star', 40], ['crown', 80]];
const set = settings('shadow', {
  peek: { values: ['on', 'off'], def: 'on' }, stuck: { values: ['on', 'off'], def: 'on' },
  motion: { values: ['full', 'still'], def: () => (reduced() ? 'still' : 'full'), live: true },
  sound: { values: ['on', 'off'], def: 'on' }, hat: { values: HATS.map(h => h[0]), def: 'none' },
}, { rec });
const music = musicSwitch({ rec, lang, buttons: ['music'] });
const snd = sound({ on: () => !auto && set.get('sound') === 'on', music: { preset: 'bell', bpm: 72, volume: .2, seed: 77 } });
const cue = {
  step() { snd.tone(420, .06, .05, 'triangle', 60); },
  no() { snd.tone(240, .18, .09, 'triangle', -70); snd.tone(180, .22, .06, 'sine', -40); },
  own() { snd.tone(520, .1, .05, 'sine', 120); snd.tone(660, .12, .04, 'sine', 90); },
  got() { for (const [i, hz] of [660, 880, 1175].entries()) setTimeout(() => snd.tone(hz, .3, .05, 'sine'), i * 70); },
  click() { snd.tone(300, .08, .07, 'square', -90); },
  won() { for (const [i, hz] of [392, 523, 659, 784, 1047].entries()) setTimeout(() => snd.tone(hz, .5, .05, 'triangle'), i * 90); },
  lost() { snd.tone(220, .5, .08, 'triangle', -90); },
  undo() { snd.tone(360, .05, .04, 'sine', -60); },
};

// ---- the rooms ----
const idOf = textOf => fnv1a(textOf).toString(36);
const chapters = CHAPTERS.map(list => list.map(textOf => ({ text: textOf, id: idOf(textOf), max: /h0$/.test(textOf) ? 2 : 3 })));
const solvedIn = c => chapters[c].filter(r => data.rooms[r.id]).length;
const isOpen = c => c === 0 || solvedIn(c - 1) >= Math.min(3, chapters[c - 1].length);
const totalStars = () => Object.values(data.rooms).reduce((n, r) => n + (r.s || 0), 0);
const allStars = chapters.flat().reduce((n, r) => n + r.max, 0);
function nextUp() {
  for (let c = 0; c < chapters.length; c++) if (isOpen(c)) for (let i = 0; i < chapters[c].length; i++) if (!data.rooms[chapters[c][i].id]) return [c, i];
  return [0, 0];
}
const today = () => askedDay(query.get('day'), utcDay());

// ---- screens ----
let view = null, screen = 'menu', from = 'menu';
try { view = stage($('stage')); } catch (error) { console.error(error); warn('nogl'); }
let shown = false;
const show = screens(['menu', 'rooms', 'game', 'landing', 'end', 'book', 'diary', 'build', 'options'], page => {
  const moved = page !== screen; if (moved) passing = '';
  screen = document.body.dataset.screen = page; window.scrollTo(0, 0); drawWarning();
  // Focus goes to the heading or the board, never to a button: Space and Enter belong to a focused button, and in a room they are moves.
  if (shown && moved) { const el = page === 'game' ? $('board') : $(page).querySelector('h1, h2'); el.tabIndex = -1; el.focus({ preventScroll: true }); }
  shown = true;
  if (page === 'game') requestAnimationFrame(() => view?.fit());
});
for (const b of document.querySelectorAll('.backBtn')) b.onclick = () => (from === 'game' && screen === 'options' ? (show('game'), draw(true)) : screen === 'diary' && diaryFrom === 'end' ? show('end') : screen === 'diary' ? (drawBook(), show('book')) : menu());
// Draw a list of buttons again and keep the keyboard on the one that was pressed.
function keepFocus(ids, redraw) {
  const id = ids.find(x => $(x).contains(document.activeElement)), at = id ? [...$(id).querySelectorAll('button')].indexOf(document.activeElement) : -1;
  redraw();
  if (at >= 0) $(id).querySelectorAll('button')[at]?.focus({ preventScroll: true });
}

// Off, but still focusable: a button that turns off under the player's own press must not drop the keyboard to the page.
const off = (b, no) => b.setAttribute('aria-disabled', String(no)), isOff = b => b.getAttribute('aria-disabled') === 'true';

function menu() {
  stopEnd(); pull(); apply(); document.title = t('title');
  langLabel($('language'), lang()); music.draw();
  const [c, i] = nextUp(), fresh = !Object.keys(data.rooms).length;
  text('play', fresh ? t('play') : `${t('play')} · ${t('chapter' + c)} ${i + 1}`);
  const day = today();
  text('toDaily', `${t('daily')} · ${t(level(parse(dailyText(day))))}${data.days[day] ? ' ✓' : ''}`);
  const kept = keptWalk(); text('toWalk', kept ? t('walkGoOn', { n: kept.walk.n + 1 }) : t('walk'));
  text('totals', totalStars() ? t('total', { a: totalStars(), b: allStars }) + (data.walk ? ' · ' + t.count('walkBest', data.walk) : '') : '');
  from = 'menu'; show('menu');
}
$('language').onclick = () => { setLang(targetOf(lang())); menu(); };
$('play').onclick = () => { const [c, i] = nextUp(); playRoom(c, i); };
$('toRooms').onclick = () => { drawRooms(); show('rooms'); };
$('toDaily').onclick = () => playDaily();
$('toWalk').onclick = () => startWalk();
$('toBuild').onclick = () => {
  pull(); if (plot && !warned && data.draft && data.draft !== plotText(plot)) { plot = null; good = ''; }      // another tab built on
  drawBuild(); if (good) text('buildSay', t.count('buildOk', goodMoves)); show('build');
};
$('toBook').onclick = () => { drawBook(); show('book'); };
$('toOptions').onclick = () => { from = 'menu'; drawOptions(); show('options'); };

function drawRooms() {
  const box = $('chapters'); box.replaceChildren();
  chapters.forEach((list, c) => {
    const open = isOpen(c), el = document.createElement('div');
    el.className = 'chapter' + (open ? '' : ' shut');
    const h = document.createElement('h3'); h.textContent = t('chapter' + c);
    const count = document.createElement('span'); count.textContent = `${solvedIn(c)}/${list.length}`; h.append(count);
    const p = document.createElement('p');
    p.textContent = open ? t('blurb' + c) : t('locked', { n: Math.min(3, chapters[c - 1].length) - solvedIn(c - 1), where: t('chapter' + (c - 1)) });
    el.append(h, p);
    if (open) {
      const doors = document.createElement('div'); doors.className = 'doors';
      list.forEach((r, i) => {
        const b = document.createElement('button'), got = data.rooms[r.id]?.s || 0, s = document.createElement('small');
        b.textContent = i + 1; s.textContent = '★'.repeat(got) + '☆'.repeat(r.max - got); b.append(s);
        const lies = pageIn(r.id) >= 0, have = !!data.pages[r.id];
        if (lies) b.append(Object.assign(document.createElement('i'), { textContent: '📄', className: have ? '' : 'not' }));
        b.setAttribute('aria-label', `${t('chapter' + c)} ${i + 1}, ${t.count('stars', got)}${lies ? ', ' + t(have ? 'pageHave' : 'pageMiss') : ''}`);
        b.onclick = () => playRoom(c, i);
        doors.append(b);
      });
      el.append(doors);
    }
    box.append(el);
  });
}

// ---- a room in play ----
let game = null;     // { mode, room, id, look, page, trail, label, tip, intro, hint, hinted, undos, c, i, day, walk }
// game.hint: { st, cells, shown } for the state it was asked in. shown: the button it named, after the second press.
const GOAL = { moth: 'goalMoth', gem: 'goalGem', lamp: 'goalLamp', gate: 'goalGate', mirror: 'goalMirror', push: 'goalPush', own: 'goalOwn', flee: 'goalFlee', doors: 'goalDoors' };
const cur = () => game.trail[game.trail.length - 1];
const free = () => ({ ...game.room, limit: 0 });
const TIPS = { '0/0': 'tip0', '0/1': 'tip1', '1/0': 'tipWish', '1/1': 'tipPush', '2/0': 'tipPlan', '3/0': 'tipSwitch', '3/2': 'tipTurn', '4/0': 'tipGate', '5/0': 'tipBeam', '6/0': 'tipMirror' };

// The end card comes a second after the last move, so the doors can open. Undo, Restart, leaving or a new room calls it off.
let ending = 0;
function stopEnd() { clearTimeout(ending); ending = 0; }
addEventListener('pagehide', () => { if (ending) finish(game, cur()); });      // a win is saved even when the page closes in that second
function begin(g) {
  stopEnd(); game = { trail: [start(g.room)], hinted: false, undos: 0, look: 0, ...g };
  // A paper of her diary, unless it was found before. One room explains it, once ever: the first with no tip of its own, or whose own tip is known. A tap on the paper asks again.
  game.page = game.mode === 'rooms' ? pageIn(game.id, data.pages) : -1;
  if (game.tip === 'tipPage') game.tip = '';
  const none = !Object.keys(data.pages).length && !data.told;
  if (game.page >= 0 && none && (!game.tip || data.rooms[game.id])) { game.tip = 'tipPage'; data.told = 1; persist(); }
  // told: the player knows what the papers are. The end card speaks of a page left behind only then.
  game.told = !none || game.tip === 'tipPage' || chapters.some((list, c) => list.some((r, i) => data.rooms[r.id] && pageIn(r.id) >= 0 && !TIPS[`${c}/${i}`]));
  for (const [n, name] of ['--skyA', '--skyB'].entries()) $('board').style.setProperty(name, LOOKS[game.look].sky[n]);
  snd.unlock();
  view?.load(game.room, { look: game.look, page: game.page }); if (view) { view.still = set.get('motion') === 'still'; view.hat = set.get('hat'); }
  rec?.start({ ...set.snapshot(), ...music.snapshot(), mode: game.mode, room: game.id, label: game.label, bond: game.room.bond, page: game.page >= 0, ...(game.walk ? { n: game.walk.n, candle: game.walk.candle, offered: game.offered, sits: game.walk.sits, resumed: !!game.resumed } : {}),
    ...(game.mode === 'build' || game.mode === 'friend' ? { text: game.room.text } : {}) });
  from = 'game'; show('game');
  say(game.intro || t(game.tip || 'goal'), 'tip');
  draw(true); if (game.walk) watch();
}
function playRoom(c, i) {
  const r = chapters[c][i];
  begin({ mode: 'rooms', room: parse(r.text), id: r.id, c, i, look: c, label: `${t('chapter' + c)} · ${t('roomN', { n: i + 1 })}`, tip: TIPS[`${c}/${i}`] });
}
const roundOf = n => ((n % LOOKS.length) + LOOKS.length) % LOOKS.length;      // the daily and the walk go through all colour sets
function playDaily() {
  const day = today(), textOf = dailyText(day), room = parse(textOf);
  begin({ mode: 'daily', room, id: idOf(textOf), day, look: roundOf(dayIndex(day)), label: `${t('dailyFor', { day: t.day(day) })} · ${t(level(room))}` });
}
function playMade(textOf, mode) {
  const { room } = ready(textOf, { cap: BUILD_CAP });
  if (!room) return false;
  begin({ mode, room, id: idOf(textOf), label: t(mode === 'friend' ? 'friendRoom' : 'yours') });
  return true;
}
function startWalk() {
  const kept = keptWalk();
  if (kept) return kept.k < 0 ? backToDoors(kept.walk) : playWalk(kept.walk, kept.k, kept.room, { trail: kept.trail, hinted: kept.hinted, undos: kept.undos, resumed: true, intro: walkIntro(kept.walk) });
  const walk = newWalk((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, data.walk);
  walkRoom(walk, offer(walk)[0].k);      // the first door opens by itself, so a new player learns the candle before the choice
}
const walkIntro = walk => t('walkIntro', { n: walk.rules.moth });
function walkRoom(walk, k) {
  const offered = walk.doors, { room, add } = enter(walk, k);
  playWalk(walk, k, room, { offered, intro: walk.n ? t('walkMore', { n: add }) : walkIntro(walk) });
}
function playWalk(walk, k, room, more) { begin({ mode: 'walk', room, id: idOf(WALK[k]), walk, k, look: roundOf(walk.n), label: t('walkRoom', { n: walk.n + 1 }), ...more }); }
// A walk that was left between two rooms. The end card needs a game: the last room, already won.
function backToDoors(walk) {
  const k = [...walk.used].at(-1), room = parse(WALK[k]);
  game = { mode: 'walk', room, id: idOf(WALK[k]), walk, k, page: -1, look: roundOf(walk.n), trail: [{ ...start(room), out: 'won' }], hinted: false, undos: 0 };
  landing(walk, '');
}
// Between two rooms: what is left, two doors, and a rest when her trust is low. A door the candle cannot pay for says so and stays shut.
function landing(walk, line) {
  if (!offer(walk).length) return finish(game, cur(), true);
  const { doors, sit: rest } = choices(walk), over = !doors.some(d => d.pays);
  text('landTitle', t.count('walkDone', walk.n)); text('landSay', [line, over ? t(rest ? 'walkShortSit' : 'walkShort') : ''].filter(Boolean).join(' · '));
  text('landState', `${t('candle', { n: walk.candle })} · ♥ ${pips(walk.bond, 3)} ${t('bond' + walk.bond)}`);
  $('landPick').hidden = over; $('landEnd').classList.toggle('primary', over && !rest); $('landKeep').hidden = over && !rest;
  $('doorList').replaceChildren(...doors.map(d => {
    const b = document.createElement('button'), part = (tag, words, className = '') => b.append(Object.assign(document.createElement(tag), { textContent: words, className }), ' ');
    part('b', t('doorBest', { n: d.best })); part('b', t('doorAdd', { n: d.add }));
    if (!d.pays) part('small', t('doorShort'), 'short');
    if (rest && d.after) part('small', t('doorSat', { n: d.after }));
    if (d.has.length) part('small', d.has.map(p => (p === 'beam' ? `${ICON.light} ${t('s_light')}` : `${ICON[p]} ${named(p)}`)).join(' · '));
    if (!d.pays) off(b, true);
    b.onclick = () => { if (d.pays) walkRoom(walk, d.k); }; return b;
  }));
  $('sit').replaceChildren(t('sitTogether'), Object.assign(document.createElement('small'), { textContent: t('sitCost', { n: walk.rules.sit }) }));
  $('sit').hidden = !rest;
  $('sit').onclick = () => { if (!sit(walk)) return; landing(walk, t('bondTip' + walk.bond)); $('landTitle').focus({ preventScroll: true }); };
  keepWalk(walk); show('landing');
}
$('landEnd').onclick = () => endWalk();
// To the menu with the walk kept as it is. From the options a room is still running.
for (const b of document.querySelectorAll('.keepWalk')) b.onclick = () => { stopEnd(); if (screen === 'options') rec?.end('left', { t: cur().t, n: game.walk.n, kept: true }); game = null; menu(); };

function say(line, kind = '') { const el = $('say'); el.textContent = line; el.className = kind; }
function pick(key, n) { const v = t(key); return Array.isArray(v) ? v[n % v.length] : v; }
function emote(mark) {
  const el = $('emote');
  if (!mark || !view) { el.hidden = true; return; }
  const [x, y] = view.spot(cur().s); el.style.left = x + 'px'; el.style.top = y + 'px'; el.textContent = mark; el.hidden = false;
  clearTimeout(emote.timer); emote.timer = setTimeout(() => { el.hidden = true; }, 1400);
}
const pips = (n, of) => '●'.repeat(n) + '○'.repeat(of - n);
// Does showing the move cost anything? Not when the star is won already, lost to an earlier hint, or out of reach.
const starAtStake = asked => !game.hinted && !(game.mode === 'rooms' && data.rooms[game.id]?.p) && asked.st.t + asked.best <= game.room.par;
function draw(snap) {
  const st = cur(), room = game.room;
  text('eyebrow', game.label);
  const walking = game.mode === 'walk';
  text('movesLeft', walking ? t('candle', { n: game.walk.candle }) : t.count('left', movesLeft(game, st)));
  text('parNote', walking ? '' : t('par', { n: room.par }));
  $('bond').innerHTML = ''; $('bond').append('♥ ', Object.assign(document.createElement('b'), { textContent: pips(st.bond, 3) }), ' ' + t('bond' + st.bond));
  $('pat').innerHTML = '';
  if (st.pat < 4) $('pat').append(t('pat') + ' ', Object.assign(document.createElement('b'), { textContent: pips(st.pat, 3) }));
  $('pat').hidden = st.pat > 3; $('flip').hidden = !st.mir;
  const held = hasPage(game.trail, game.page), sheet = $('page'); sheet.hidden = game.page < 0; sheet.className = held ? 'held' : '';
  text('page', held ? '📄 ✓' : '📄'); sheet.setAttribute('aria-label', t(held ? 'pageHeld' : 'pageHere'));
  off($('undo'), game.trail.length < 2 || (walking && !canUndo(game.walk)));
  // The walk has no Restart. In a dead end the button becomes the way to the end card.
  $('restart').classList.toggle('gone', walking && !st.lost);
  text('restart', t(walking ? 'endWalk' : 'restart')); text('undoCost', walking ? t('burns', { n: game.walk.rules.undo }) : '');
  // The first press in a position says where, the second shows the button.
  const asked = game.hint?.st === st ? game.hint : null;
  text('hintName', t(asked ? 'hintMove' : 'hint')); text('hintCost', walking ? t('burns', { n: game.walk.rules.hint }) : asked ? (starAtStake(asked) ? t('hintCost') : '') : t('hintFree'));
  view?.mark(asked ? asked.cells : []);
  // What she would do for each button, straight from the rules.
  const peek = set.get('peek') === 'on';
  for (const b of document.querySelectorAll('#pad [data-act]')) {
    const act = +b.dataset.act, mark = b.querySelector('i'); b.classList.toggle('lit', asked?.shown === act);
    const [sign, cls, will] = peek && !st.out ? foresee(step(free(), { ...st, last: undefined }, act).last) : ['', '', ''];
    mark.textContent = sign; mark.className = cls;
    b.setAttribute('aria-label', t(act === WAIT ? 'wait' : act === GO ? 'go' : 'dir' + act) + (will ? ', ' + t(will) : ''));
    if (act === GO) off(b, st.pat > 3);      // no plan left: her turn would only cost a move
  }
  text('roomText', readRoom(room, st)); text('where', readTurn(room, st));
  view?.show(st, snap, held);
  if (walking && !st.out) keepWalk(game.walk, game.k, game);      // after every move, Undo and Hint: a phone may drop the page at any time
}

// ---- the room in words, for a screen reader ----
const NAME = { '.': 'floor', K: 'floor', S: 'floor', '#': 'wall', D: 'door', d: 'dark', w: 'moth', v: 'gem', '*': 'light', A: 'button', B: 'button', a: 'lamp', b: 'lamp', g: 'gate', p: 'plate', m: 'mirror', 1: 'beam1', 2: 'beam2', 3: 'beam3' };
const named = name => t('p_' + name).split(':')[0];
function readRoom(room, st) {
  const rows = [];
  for (let y = 0; y < room.h; y++) rows.push(t('srRow', { n: y + 1, list: [...room.g.slice(y * room.w, (y + 1) * room.w)].map((c, x) => {
    const i = y * room.w + x, wish = room.wishes.indexOf(i);
    let name = named(wish >= 0 && st.done >> wish & 1 ? 'floor' : NAME[c]);
    if (c !== '*' && lit(room, i, st.lamps, st.t)) name = t('srLit', { name });
    if (c === 'g' && st.gate) name = t('srOpen', { name });
    if (i === game.page && !hasPage(game.trail, i)) name += ' + ' + t('pageHere');
    return name + (i === st.k ? ' + ' + named('you') : '') + (i === st.s ? ' + ' + named('shade') : '');
  }).join(', ') }));
  return rows.join(' ');
}
function readTurn(room, st) {
  const at = (key, i, n) => t(key, { r: (i / room.w | 0) + 1, c: i % room.w + 1, n: far(room)[n][i] });
  return [st.last && st.last.act < 4 && !st.last.kidMoved ? t('srBump') : '', at('srWhere', st.k, 0), at('srHer', st.s, 1), game.mode === 'walk' ? t.count('srCandle', game.walk.candle) : $('movesLeft').textContent, ...(game.hint?.st === st ? game.hint.cells.map(i => t('srGlow', { r: (i / room.w | 0) + 1, c: i % room.w + 1 })) : [])].filter(Boolean).join(' ');
}

function act(a) {
  if (!game || screen !== 'game' || cur().out || (a === GO && cur().pat > 3)) return;
  const g = game, before = cur(), st = step(g.mode === 'walk' ? free() : g.room, { ...before, last: undefined }, a);
  const gain = g.walk ? burn(g.walk, st) : 0;
  g.hint = null; g.trail.push(st); st.lost = before.lost;
  const last = st.last, pushed = pushes(g.trail), found = hasPage(g.trail, g.page) && !hasPage(g.trail.slice(0, -1), g.page), key = lineFor(last, before, st, pushed > 0) || (found ? 'gotPage' : null);
  rec?.event('move', { a, t: st.t, did: last.action, verdict: last.verdict, reason: last.reason, bond: st.bond, pat: st.pat });
  // The first sulk and the first push in the Bedroom each get one plain line after hers. A move with nothing to say clears the old line.
  const why = !st.bond && before.bond ? 'bondTip0' : last.pushed && pushed === 1 && g.c === 0 ? 'tipPush' : '';
  // The child on the paper: nothing happens, so say who can take it.
  const mine = st.k === g.page && before.k !== st.k && !hasPage(g.trail, g.page);
  if (mine) g.told = true;
  say((key ? pick(key, st.t) : '') + (mine ? (key ? ' ' : '') + t('tipPage') : '') + (gain ? ' ' + t('walkGain', { n: gain }) : '') + (why ? ' ' + t(why) : ''), key ? 'her' : '');
  if (last.got >= 0) { cue.got(); emote('♥'); }
  else if (found) { cue.got(); emote('📄'); }
  else if (last.verdict === 'refused' || last.verdict === 'modified') { cue.no(); emote('✕'); }
  else if (last.verdict === 'deferred') { cue.own(); emote('!'); }
  else if (before.lamps !== st.lamps || before.gate !== st.gate) cue.click();
  else cue.step();
  draw();
  if (st.out) {
    if (st.out === 'won') { cue.won(); say(waited(g) ? t('wonTurn') : pick('wonSay', st.t), 'her'); } else { cue.lost(); say(t('lost'), 'tip'); }
    stopEnd(); ending = setTimeout(finish, auto ? 0 : 1000, g, st);
    return;
  }
  watch();
}
// The first way out of a room that nobody leaves in time without "Your turn": places 3, 5 and 7 of the Living room and the Kitchen.
const waited = g => g.mode === 'rooms' && !data.rooms[g.id] && [3, 4].includes(g.c) && [2, 4, 6].includes(g.i);
// Looks for a way out after the move is drawn. In the walk it counts the candle, and the moths on the way.
const wayWalk = (walk, st, opts) => way(game.room, st, walk, opts);
function watch() {
  const g = game, st = cur();
  if (st.lost) return sayLost(st);
  if (set.get('stuck') === 'on') setTimeout(() => {
    if (game !== g || cur() !== st || st.out) return;
    const out = g.walk && wayWalk(g.walk, st, { cap: 12000 });
    if (out ? out.path || out.capped : !isLost(g.room, st, movesLeft(g, st))) return;
    rec?.event('stuck', { t: st.t }); sayLost(st);
  }, 0);
}
function sayLost(st) {
  st.lost = true;
  const back = game.walk ? rescue(game.room, game.trail, game.walk) : 0;
  say(!game.walk ? t('stuckSay') : back ? t.count('walkBack', back) : t('walkLost'), 'her'); draw();
}
function undo() {
  if (!game || screen !== 'game' || game.trail.length < 2 || (game.walk && !canUndo(game.walk))) return;
  stopEnd(); game.trail.pop(); game.undos++; game.hint = null; if (game.walk) game.walk.candle -= game.walk.rules.undo;
  cue.undo(); rec?.event('undo', { t: cur().t }); say(''); draw(true);
  if (game.walk) watch(); else if (cur().lost) sayLost(cur());      // still no way out: one Undo was not enough
}
function restart() {      // the same try: a hint still costs the moves star. "Try again" is a new one.
  if (!game || screen !== 'game' || game.mode === 'walk') return;
  stopEnd(); game.trail.length = 1; game.hint = null; rec?.event('restart', {}); say(game.tip ? t(game.tip) : '', 'tip'); draw(true);
}
function endWalk() { if (game?.mode === 'walk') finish(game, cur(), true); }
// Hint in two steps. First press: what comes first and where, free in a room. Second press in the same position: the button, for the moves star.
// In the walk each press burns candle, and one that would leave too little to get out is refused.
function hint() {
  if (!game || screen !== 'game' || cur().out) return;
  const st = cur(), walk = game.walk, asked = game.hint?.st === st ? game.hint : null;
  if (asked?.shown !== undefined) return;      // it is on the screen already
  let { path, capped } = walk ? wayWalk(walk, st, { trust: 2 }) : hintWay(game.room, st, movesLeft(game, st));
  if (path && walk) {
    const left = { ...walk, candle: walk.candle - walk.rules.hint };
    path = canHint(walk) && wayWalk(left, st, { trust: 2 }).path;
    if (!path) return say(t('walkPoor', { n: walk.rules.hint }), 'her');
    walk.candle = left.candle;
  }
  const goal = path && nextGoal(game.room, path, st);
  rec?.event('hint', { t: st.t, ok: !!path, step: asked ? 2 : 1, kind: goal?.kind });
  if (!path) return capped ? say(t('hintNone'), 'her') : sayLost(st);
  if (asked) { game.hinted = true; asked.shown = path[0]; } else game.hint = { st, cells: goal.cells, best: path.length };
  say(asked ? t('hintSay', { dir: t('dir' + path[0]) }) : t(GOAL[goal.kind]), 'her'); draw();
}
for (const b of document.querySelectorAll('#pad [data-act]')) b.onclick = () => act(+b.dataset.act);
$('undo').onclick = undo; $('restart').onclick = () => (game?.mode === 'walk' ? endWalk() : restart()); $('hint').onclick = hint;
$('bond').onclick = () => { if (!cur().out) say(t('bondTip' + cur().bond), 'tip'); };
$('page').onclick = () => { if (cur().out) return; game.told = true; if (!data.told) { data.told = 1; persist(); } say(t(hasPage(game.trail, game.page) ? 'pageHeld' : 'tipPage'), 'tip'); };
$('pat').onclick = () => { if (!cur().out) say(t('rule4'), 'tip'); };
$('leave').onclick = () => { if (cur().out) return finish(game, cur()); from = 'game'; drawOptions(); show('options'); };
$('quit').onclick = () => { if (game.mode === 'walk') return endWalk(); stopEnd(); rec?.end('left', { t: cur().t }); game = null; menu(); };
addEventListener('keydown', e => {
  if (onControl(e) || screen !== 'game' || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), map = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3, ' ': WAIT, '.': WAIT, g: GO, enter: GO };
  // A held key is one move: repeats would burn the move limit, or the candle.
  if (k in map) { e.preventDefault(); if (!e.repeat) act(map[k]); } else if (e.repeat) return; else if (k === 'z' || k === 'backspace') undo(); else if (k === 'r') restart(); else if (k === 'h') hint();
});
// Swipe on the room, or tap the side of it you want to walk to.
let down = null;
$('board').addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
$('board').addEventListener('pointerup', e => {
  if (!down || !game || !view) return;
  let dx = e.clientX - down[0], dy = e.clientY - down[1]; down = null;
  if (Math.hypot(dx, dy) < 22) {
    const box = $('board').getBoundingClientRect(), cell = view.cellAt(e.clientX - box.left, e.clientY - box.top), st = cur();
    if (cell < 0) return;
    if (cell === st.k) return act(WAIT);
    dx = cell % game.room.w - st.k % game.room.w; dy = (cell / game.room.w | 0) - (st.k / game.room.w | 0);
  }
  act(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
});

// ---- the end of a room ----
const STICKER = ['star', 'moth', 'gem', 'lamp', 'gate', 'light', 'mirror', 'attic'];
const ICON = { moth: '🦋', gem: '💎', star: '⭐', lamp: '💡', gate: '🗝️', light: '🗼', mirror: '🪞', attic: '🏠', daily: '☀️', walk: '🕯️', build: '🧱',
  diary: '📖', first: '🌙', kind: '🤝', sharp: '🎯', floor: '🚪', house: '🏡', walk5: '👣', daily3: '📅', maker: '🛠️', none: '🚫', cap: '🧢', bow: '🎀', crown: '👑' };
function award(list, name, kind, out) { if (!list.includes(name)) { list.push(name); out.push(t(kind, { name: t((kind === 'sticker' ? 's_' : 'm_') + name) })); } }
function prizes() {
  const out = [], rooms = Object.values(data.rooms);
  if (rooms.length) award(data.medals, 'first', 'medal', out);
  if (rooms.filter(r => r.k).length >= 5) award(data.medals, 'kind', 'medal', out);
  if (rooms.filter(r => r.s >= 2 && r.p).length >= 10) award(data.medals, 'sharp', 'medal', out);
  chapters.forEach((list, c) => { if (list.some(r => data.rooms[r.id]?.h)) award(data.stickers, STICKER[c], 'sticker', out); });
  if (chapters.some((list, c) => solvedIn(c) === list.length)) award(data.medals, 'floor', 'medal', out);
  if (chapters.every((list, c) => solvedIn(c) === list.length)) award(data.medals, 'house', 'medal', out);
  if (shelf(chapters, data.pages).every(s => s.got === s.all)) award(data.medals, 'diary', 'medal', out);
  const days = Object.keys(data.days).length;
  if (days) award(data.stickers, 'daily', 'sticker', out);
  if (days >= 3) award(data.medals, 'daily3', 'medal', out);
  if (data.walk >= 3) award(data.stickers, 'walk', 'sticker', out);
  if (data.walk >= 5) award(data.medals, 'walk5', 'medal', out);
  if (data.made) { award(data.stickers, 'build', 'sticker', out); award(data.medals, 'maker', 'medal', out); }
  return out;
}
// g and st are the game and the last move this card is for. ended: the player ended the walk.
function finish(g, st, ended = false) {
  if (!mayEnd(game, g, st, ended)) return;
  stopEnd(); pull();
  const room = game.room, won = st.out === 'won' && !ended, walk = game.mode === 'walk' ? game.walk : null, before = totalStars();
  if (walk && won) {
    settle(data, walk, st); const news = prizes(); walk.news.push(...news); persist();
    rec?.end('won', { t: st.t, n: walk.n, candle: walk.candle, hinted: game.hinted, undos: game.undos });
    return landing(walk, [walk.calmed ? t('walkRest') : '', ...news].filter(Boolean).join(' · '));
  }
  let n = stars(room, st) - (won && game.hinted && st.t <= room.par ? 1 : 0), fresh = false;
  const isHappy = won && happy(room, st), pushed = pushes(game.trail), first = game.mode === 'daily' ? data.days[game.day] : null;
  if (won && game.mode === 'rooms') {
    const old = data.rooms[game.id];
    fresh = !!old && st.t < old.m;
    const rec0 = { m: Math.min(st.t, old?.m || 999), p: old?.p || (st.t <= room.par && !game.hinted), h: old?.h || isHappy, k: old?.k || !pushed };
    data.rooms[game.id] = { s: starsOf(rec0, room.hap === 0 ? 2 : 3), ...rec0 };   // stars add up over tries
  }
  // The paper counts when she has it at the door. In each chapter the first one found is its first page.
  const held = won && hasPage(game.trail, game.page);
  if (held) data.pages[game.id] = 1;
  if (won && game.mode === 'daily' && !data.days[game.day]) data.days[game.day] = { s: n, m: st.t };
  if (won && game.mode === 'rooms') n = data.rooms[game.id].s;
  const news = [...(walk?.news || []), ...prizes()]; persist(); if (walk) dropWalk(walk);
  for (const [h, need] of HATS) if (need > before && need <= totalStars()) news.push(t('hatNew', { name: t('hat_' + h) }));
  // The last won walk room has its own record already.
  if (!(walk && st.out === 'won')) rec?.end(won ? 'won' : ended ? 'left' : 'lost', { t: st.t, stars: n, pushes: pushed, hinted: game.hinted, undos: game.undos, walk: walk?.n, page: held });
  text('outcome', walk ? t.count(ended ? 'walkOver' : 'walkEnd', walk.n) : t(won ? 'won' : 'lost'));
  const max = room.hap === 0 ? 2 : 3;
  text('starRow', walk ? '💨' : '★'.repeat(won ? n : 0) + '☆'.repeat(max - (won ? n : 0)));
  const list = $('starList'), miss = won && missed(room, st); list.replaceChildren();
  if (won) [[true, t('star1')], [game.mode === 'rooms' ? data.rooms[game.id].p : st.t <= room.par && !game.hinted, t('star2', { n: room.par }) + (game.hinted && !(game.mode === 'rooms' && data.rooms[game.id].p) ? ' · ' + t('noHint') : '')], [game.mode === 'rooms' ? data.rooms[game.id].h : isHappy, t('star3') + (miss && !(game.mode === 'rooms' && data.rooms[game.id].h) ? ' · ' + t(miss) : '')]].slice(0, max).forEach(([ok, label]) => {
    const li = document.createElement('li'); li.textContent = (ok ? '★ ' : '☆ ') + label; li.className = ok ? 'yes' : ''; list.append(li);
  });
  if (won && game.page >= 0 && !held && game.told) list.append(Object.assign(document.createElement('li'), { textContent: '📄 ' + t('pageLeft') }));
  $('pageCard').hidden = !held;
  if (held) {
    const all = shelf(chapters, data.pages), { got, all: of } = all[game.c], whole = all.every(s => s.got === s.all);
    text('pageTitle', `📄 ${t('diary')} · ${t('chapter' + game.c)} ${got}/${of} ▸`); text('pageText', t('page' + game.c)[got - 1] + (whole ? ' ' + t('pageLast') : ''));
    $('pageCard').onclick = () => openDiary('end', whole ? chapters.length : game.c);
  }
  text('report', walk ? (walk.n > walk.record && walk.n >= data.walk ? t('walkNew') : t.count('walkBest', data.walk)) : !won ? t('lostWhy') : t.count('moves', st.t) + (fresh ? ' · ' + t('newBest') : '')
    + (first ? ' · ' + t('firstWin', { stars: t.count('stars', first.s), moves: t.count('moves', first.m) }) : ''));
  text('prizes', news.join(' · '));
  const more = game.mode === 'rooms' && won && following();
  text('forward', more ? t('next') : won || game.mode === 'walk' ? t('menu') : t('again'));
  $('forward').onclick = more ? () => playRoom(...more) : won || game.mode === 'walk' ? menu : again;
  text('again', t(walk ? 'walkAgain' : 'again')); $('again').onclick = walk ? startWalk : again;
  $('again').hidden = !walk && !won; $('endMenu').hidden = won && !more || !!walk;
  dayCard.show(won && game.mode === 'daily');
  tomorrow('#tomorrow', { on: game.mode === 'daily', zone: 'utc', day: game.day, lang });
  show('end');
  if (auto) document.body.dataset.done = String((+document.body.dataset.done || 0) + 1);
}
function following() {
  const { c, i } = game;
  if (i + 1 < chapters[c].length) return [c, i + 1];
  return c + 1 < chapters.length && isOpen(c + 1) ? [c + 1, 0] : null;
}
function again() { const g = game; begin({ mode: g.mode, room: g.room, id: g.id, c: g.c, i: g.i, day: g.day, look: g.look, label: g.label, tip: g.tip }); }
$('endMenu').onclick = menu;
const dayCard = dayShare($('shareDay'), () => {
  const d = data.days[game?.day]; if (!d) return '';
  return `${t('title')} · ${t.day(game.day)}\n${'★'.repeat(d.s)}${'☆'.repeat(Math.max(0, 3 - d.s))} · ${t.count('moves', d.m)}\n${location.origin}/shadow/`;
}, { lang });

// ---- scrapbook ----
function tile(icon, label, have, tag = 'div') {
  const el = document.createElement(tag); el.className = have ? 'have' : 'not';
  el.append(Object.assign(document.createElement('b'), { textContent: icon }), label); return el;
}
function drawBook() {
  text('bookTotal', t('total', { a: totalStars(), b: allStars }));
  const papers = shelf(chapters, data.pages), sum = k => papers.reduce((n, s) => n + s[k], 0); text('toDiary', `📖 ${t('diary')} · ${sum('got')}/${sum('all')}`);
  $('stickers').replaceChildren(...['moth', 'star', 'lamp', 'gate', 'light', 'mirror', 'attic', 'daily', 'walk', 'build', 'gem'].map(s => tile(ICON[s], t('s_' + s), data.stickers.includes(s))));
  $('medals').replaceChildren(...['first', 'kind', 'sharp', 'floor', 'house', 'walk5', 'daily3', 'maker', 'diary'].map(m => tile(ICON[m], t('m_' + m), data.medals.includes(m))));
  $('hats').replaceChildren(...HATS.map(([h, need]) => {
    const have = totalStars() >= need, b = tile(ICON[h], have ? t('hat_' + h) : t.count('stars', need), have, 'button');
    b.disabled = !have; b.setAttribute('aria-pressed', String(set.get('hat') === h));
    b.onclick = () => { set.set('hat', h); if (view) view.hat = h; keepFocus(['hats'], drawBook); };
    return b;
  }));
}

// ---- her diary: a spread for each chapter, and one more for the last page ----
const ART = ['🌙🛏️🧦', '🦋🚪👟', '💎🪜💎', '🛋️💡🍰', '🍪🧊🦋', '🗼🌊⛵', '👤🪞👤', '🦋✨🦋'];
let spread = 0, diaryFrom = 'book';
function openDiary(where, at) { diaryFrom = where; spread = at; drawDiary(); show('diary'); }
$('toDiary').onclick = () => { const left = shelf(chapters, data.pages).findIndex(s => s.got < s.all); openDiary('book', left < 0 ? chapters.length : left); };
$('spreadBack').onclick = () => { if (spread > 0) { spread--; drawDiary(); } };
$('spreadNext').onclick = () => { if (spread < chapters.length) { spread++; drawDiary(); } };
function drawDiary() {
  const all = shelf(chapters, data.pages), end = spread === chapters.length, missing = all.reduce((n, s) => n + s.all - s.got, 0), { got = 0, all: of = 0, left = [] } = all[spread] || {};
  off($('spreadBack'), spread === 0); $('spreadBack').setAttribute('aria-label', t('pagePrev')); off($('spreadNext'), end); $('spreadNext').setAttribute('aria-label', t('pageNext'));
  text('spreadName', end ? t('lastPage') : `${t('chapter' + spread)} · ${got}/${of}`);
  text('spreadArt', end ? (missing ? '' : '🌌') : got === of ? ART[spread] : '');
  const lines = end ? (missing ? [] : t('pageEnd')) : t('page' + spread).slice(0, got);
  $('spread').replaceChildren(...lines.map(line => Object.assign(document.createElement('p'), { textContent: line })));
  text('spreadSay', end ? (missing ? t.count('pagesToGo', missing) : '') : !left.length ? '' : isOpen(spread) ? t('pagesIn') : t('pagesShut'));
  $('spreadRooms').replaceChildren(...(end || !isOpen(spread) ? [] : left).map(i => {
    const b = document.createElement('button'), c = spread; b.textContent = t('roomN', { n: i + 1 }); b.onclick = () => playRoom(c, i); return b;
  }));
}

// ---- options ----
function drawOptions() {
  apply(); music.draw(); $('quit').hidden = from !== 'game'; text('quit', t(game?.mode === 'walk' ? 'endWalk' : 'leave')); $('keepWalk').hidden = from !== 'game' || game?.mode !== 'walk';
  const box = $('prefs'); box.replaceChildren();
  for (const [id, values] of [['peek', ['on', 'off']], ['stuck', ['on', 'off']], ['motion', ['full', 'still']], ['sound', ['on', 'off']]]) {
    const row = document.createElement('div'), label = document.createElement('span'); label.textContent = t('set_' + id) + ':'; row.append(label);
    for (const v of values) {
      const b = document.createElement('button'); b.textContent = t(v); b.setAttribute('aria-pressed', String(set.get(id) === v));
      if (set.get(id) === v) b.classList.add('primary');
      b.onclick = () => { set.set(id, v); if (view) view.still = set.get('motion') === 'still'; keepFocus(['prefs'], drawOptions); if (from === 'game') draw(true); };
      row.append(b);
    }
    box.append(row);
  }
}

// ---- build a room ----
const PIECES = [['.', '·'], ['#', '■'], ['K', '🧒', 'you'], ['S', '👤', 'shade'], ['D', '🚪'], ['d', '🌑'], ['w', '🦋'], ['*', '☀️'], ['A', '🔴'], ['a', '💡'], ['g', '🚧'], ['p', '🔵'], ['m', '🪞'], ['1', '1'], ['2', '2'], ['3', '3']];
const pieceName = c => PIECES.find(p => p[0] === c)[2] || NAME[c];
let plot = null, piece = '#', good = '', goodMoves = 0;
function edited(change) { change(); good = ''; data.draft = plotText(plot); persist(true); keepFocus(['palette', 'plot', 'sizes'], drawBuild); }
function drawBuild() {
  apply();
  plot ||= (data.draft && plotFrom(data.draft)) || plotFrom(SAMPLE);
  const pal = $('palette'); pal.replaceChildren();
  for (const [c, icon] of PIECES) {
    const b = document.createElement('button'); b.textContent = icon; b.setAttribute('aria-pressed', String(piece === c)); b.setAttribute('aria-label', named(pieceName(c)));
    b.onclick = () => { piece = c; keepFocus(['palette'], drawBuild); }; pal.append(b);
  }
  text('pieceSay', t('p_' + pieceName(piece)));
  const el = $('plot'); el.replaceChildren(); el.style.gridTemplateColumns = `repeat(${plot.w}, 1fr)`;
  cells(plot).forEach((c, i) => {
    const b = document.createElement('button'); b.textContent = c === '.' || c === '#' ? '' : PIECES.find(p => p[0] === c)[1];
    b.className = c === '#' ? 'wall' : '*a123'.includes(c) ? 'light' : ''; b.setAttribute('aria-label', t('srCell', { r: (i / plot.w | 0) + 1, c: i % plot.w + 1, name: named(pieceName(c)) }));
    b.onclick = () => edited(() => paint(plot, i, piece));
    el.append(b);
  });
  for (const [id, key, n, dw, dh, min, max] of [['sizeW', 'wide', plot.w, 1, 0, 3, 7], ['sizeH', 'tall', plot.h, 0, 1, 3, 8]]) {
    const label = t(key, { n }), [less, more] = $(id).querySelectorAll('button'); $(id).querySelector('span').textContent = label;
    less.setAttribute('aria-label', `− ${label}, ${t('smaller')}`); more.setAttribute('aria-label', `+ ${label}, ${t('bigger')}`);
    off(less, n <= min); off(more, n >= max);
    less.onclick = () => { if (!isOff(less)) edited(() => resize(plot, -dw, -dh)); }; more.onclick = () => { if (!isOff(more)) edited(() => resize(plot, dw, dh)); };
  }
  $('buildPlay').disabled = $('buildShare').disabled = !good;
  if (!good) text('buildSay', '');
}
$('test').onclick = () => {
  if (isOff($('test'))) return;
  text('buildSay', t('buildWait')); off($('test'), true);       // a big room takes a second or more: let the words show first
  setTimeout(() => {
    off($('test'), false);
    const textOf = plotText(plot); let hit = { room: null, capped: false }, need = false, news = [];
    try { hit = ready(textOf, { cap: BUILD_CAP }); } catch { need = true; }
    good = hit.room ? textOf : ''; goodMoves = hit.room?.best || 0;
    if (good && good !== SAMPLE && !data.made) { pull(); data.made = 1; news = prizes(); persist(); }
    rec?.event('build', { ok: !!good, n: hit.room?.best || 0, size: plot.w * plot.h, capped: hit.capped });
    drawBuild();
    text('buildSay', [need ? t('buildNeed') : good ? t.count('buildOk', hit.room.best) : t(hit.capped ? 'buildBig' : 'buildNo'), ...news].join(' · '));
  }, 30);
};
$('buildPlay').onclick = () => { if (good) playMade(good, 'build'); };
$('buildShare').onclick = async () => {
  const out = await shareText(`${location.origin}/shadow/?room=${encodeURIComponent(good)}`);
  if (out === 'copied') text('buildSay', t('copied'));
};

// ---- go ----
let lastTime = 0;
function loop(now) {
  const dt = Math.min(.05, (now - lastTime) / 1000 || 0); lastTime = now;
  if (screen === 'game' && game) view?.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
addEventListener('resize', () => view?.fit());
menu();
const friend = query.get('room');
if (friend !== null) {
  let ok = friend.length <= 140 && /^[#.KSDdwv*aAbBgpm123/]+(;[bplr\d]+)?$/.test(friend);
  if (ok) try { const r = parse(friend), opts = (friend.split(';')[1] || '').match(/[bp][0-3]/g) || []; ok = r.w <= 7 && r.h <= 8 && playMade(friend.split(';')[0] + ';' + (opts.join('') || 'b2'), 'friend'); } catch { ok = false; }
  if (!ok) warn('linkBad', true);
}
// ?auto=1 : the page plays itself through real buttons, for the phone check.
if (auto) {
  const want = [[0, 0], [0, 1], [1, 0], [2, 0]];
  let at = 0;
  const tick = () => {
    if (screen === 'end') {
      if (++at >= want.length) { document.body.dataset.auto = 'won'; return; }
      playRoom(...want[at]);
    } else if (screen === 'menu') $('play').click();
    else if (screen === 'game' && !cur().out) {
      const { path } = wayOut(game.room, cur(), movesLeft(game, cur()));
      document.querySelector(`#pad [data-act="${path[0]}"]`).click();
    }
    setTimeout(tick, 40);
  };
  setTimeout(tick, 100);
}
