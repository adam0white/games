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
import { dailyText, dayIndex } from './daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { shareText, dayShare } from '../kit/share.js';
import { musicSwitch } from '../kit/audio.js';
import { fnv1a, askedDay } from '../kit/seed.js';
import { parse, start, step, stars, happy, lit, far, WAIT, GO } from './sim.js';
import { ready, BUILD_CAP, movesLeft, wayOut, hintWay, nextGoal, isLost, costs, swaps, herWay, takeBack, pushes, mayEnd, missed, foresee, cleanSave, mergeSave, starsOf, oneWay, hardness, wants, short, whyNone, SAMPLE, plotFrom, plotText, cells, paint, resize } from './play.js';
import { newWalk, offer, enter, burn, settle, way, rescue, canUndo, canHint, choices, sit, packWalk, openWalk } from './walk.js';
import { CHAPTERS, WALK } from './rooms.js';
import { tables, lineFor } from './words.js';
import * as scenes from './view.js';
import * as cuts from './flat.js';
import { cues } from './sound.js';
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
// What this browser has explained once: the rule of each trust, patience, Wait. Kept apart from the save, which keeps its shape.
const MET = 'shadow:met', met = new Set(auto ? [] : [readJson(MET)].flat().filter(x => typeof x === 'string'));
function meet(name) { if (met.has(name)) return false; met.add(name); if (!auto) writeJson(MET, [...met]); return true; }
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
  ask: { values: ['on', 'off'], def: 'on' }, sound: { values: ['on', 'off'], def: 'on' }, hat: { values: HATS.map(h => h[0]), def: 'none' },
  picture: { values: ['3d', 'paper'], def: '3d' },
}, { rec });
const music = musicSwitch({ rec, lang, buttons: ['music'] });
const cue = cues(() => !auto && set.get('sound') === 'on');
// A press on any button outside the room is heard. In the room each move has a sound of its own.
document.addEventListener('click', e => { const b = e.target.closest?.('button'); if (b && !b.closest('#game') && !isOff(b)) cue.tap(); });
// Small motion on the page itself. Nothing moves when the player or the system asked for stillness.
const moving = () => set.get('motion') === 'full';
function move(el, frames, ms = 320, delay = 0) { if (el && moving()) el.animate?.(frames, { duration: ms, delay, easing: 'cubic-bezier(.2,1.4,.4,1)', fill: 'backwards' }); }
const pop = (el, delay) => move(el, [{ transform: 'scale(.6)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380, delay);
const wobble = el => move(el, [0, -7, 7, -5, 5, 0].map(x => ({ transform: `translateX(${x}px)` })), 380);
const swell = el => move(el, [{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }, { transform: 'scale(1)' }], 420);

// ---- the rooms ----
const idOf = textOf => fnv1a(textOf).toString(36);
const chapters = CHAPTERS.map(list => list.map(textOf => ({ text: textOf, id: idOf(textOf), max: /h0$/.test(textOf) ? 2 : 3 })));
const solvedIn = c => chapters[c].filter(r => data.rooms[r.id]).length;
const isOpen = c => c === 0 || solvedIn(c - 1) >= Math.min(3, chapters[c - 1].length);
const totalStars = () => Object.values(data.rooms).reduce((n, r) => n + (r.s || 0), 0);
const allStars = chapters.flat().reduce((n, r) => n + r.max, 0);
// Three bedrooms are enough to meet the moth. From then on the Hallway comes first, and the bedrooms that are left stay open.
const toHall = () => isOpen(1) && !solvedIn(1);
const firstLeft = (c, after = -1) => { const i = chapters[c].findIndex((r, n) => n > after && !data.rooms[r.id]); return i < 0 ? null : [c, i]; };
function nextUp() {
  if (toHall()) return [1, 0];
  for (let c = chapters.length - 1; c >= 0; c--) if (solvedIn(c) && firstLeft(c)) return firstLeft(c);      // where the player is
  for (let c = 0; c < chapters.length; c++) if (isOpen(c)) for (let i = 0; i < chapters[c].length; i++) if (!data.rooms[chapters[c][i].id]) return [c, i];
  return [0, 0];
}
const solvedAll = () => chapters.flat().filter(r => data.rooms[r.id]).length;
// The other ways to play come to the menu when enough rooms are out for them to make sense. Anything the save shows as used is always there.
const MODES = { walk: [6, () => data.walk || keptWalk()], daily: [4, () => Object.keys(data.days).length], build: [9, () => data.made || data.draft] };
const onMenu = mode => solvedAll() >= MODES[mode][0] || !!MODES[mode][1]();
const today = () => askedDay(query.get('day'), utcDay());

// ---- screens ----
let view = null, screen = 'menu', from = 'menu';
let down = null;      // a press on the board that may become a swipe
// The room in 3D, or as a paper picture (flat.js): when the player chose it in Options, when this browser has no WebGL, when ?flat=1 asks for it,
// or when the 3D picture was lost for good. Each picture has a canvas of its own and is made once: one that was tried for WebGL may not give a 2D picture any more.
let paper = false, solid = null, cut = null, can3d = true;      // can3d: false once this browser has failed at it; Options then offers no choice
const newCanvas = () => { const c = document.createElement('canvas'); c.id = 'stage'; c.setAttribute('aria-hidden', 'true'); return c; };
function swapTo(canvas) { const old = $('stage'); if (old !== canvas) { old.parentNode.insertBefore(canvas, old); old.remove(); } }
function flatView() {
  const canvas = cut?.canvas || newCanvas(); swapTo(canvas); paper = true;
  try { cut ||= { canvas, view: cuts.stage(canvas) }; view = cut.view; } catch (error) { console.error(error); view = null; warn('nogl'); }
}
function solidView(canvas) {
  if (solid) canvas = solid.canvas;
  else {
    let made; try { made = scenes.stage(canvas); } catch (error) { console.warn('no WebGL, the room is drawn on paper', error?.message); can3d = false; return flatView(); }
    const mine = solid = { canvas, view: made };
    // A lost picture is not used again unless it comes back: choosing 3D meanwhile makes a new one.
    canvas.addEventListener('webglcontextlost', () => { if (solid === mine) solid = null; if (view === made) waitLost(); });
    canvas.addEventListener('webglcontextrestored', () => { solid ||= mine; if (view === made) clearTimeout(lostTimer); });
  }
  swapTo(canvas); view = solid.view; paper = false;
}
// A phone may take the 3D picture away for a moment. If it has not come back after two seconds in sight, the paper picture takes over where the player is.
let lostTimer = 0;
const waitLost = () => { clearTimeout(lostTimer); lostTimer = setTimeout(() => { if (document.hidden) return document.addEventListener('visibilitychange', waitLost, { once: true }); toPaper(); }, 2000); };
if (query.get('flat') === '1' || set.get('picture') === 'paper') flatView(); else solidView($('stage'));
// The picture in use shows the room, the move and the hat the other one showed.
function carry() {
  art = !!view?.title; if (!view) return;
  if (game) { view.load(game.room, { look: game.look, page: game.page }); view.still = !moving(); view.hat = set.get('hat'); draw(true); }
  picture(screen); view.fit();
}
function toPaper() { if (paper) return; solid = null; can3d = false; flatView(); carry(); if (screen === 'options') drawOptions(); }
function choosePicture(v) { if ((v === 'paper') === paper) return; clearTimeout(lostTimer); if (v === 'paper') flatView(); else solidView(newCanvas()); carry(); }
// One canvas for both pictures: it moves between the menu and the board. No picture on the menu when the view has none.
let art = !!view?.title;
function picture(page) {
  try { if (page === 'menu' && art) { view.still = !moving(); view.place($('art')); view.title({ bond: 2, hat: set.get('hat') }); } else if (page === 'game') view?.place?.($('board')); }
  catch (error) { console.error(error); art = false; }
  $('art').hidden = !art;
}
let shown = false;
const show = screens(['menu', 'rooms', 'game', 'landing', 'end', 'book', 'diary', 'build', 'options'], page => {
  const moved = page !== screen; if (moved) { passing = ''; down = armed = null; if (game?.ask) say(''); }      // a question or a swipe does not outlive its screen
  screen = document.body.dataset.screen = page; window.scrollTo(0, 0); drawWarning();
  // Focus goes to the heading or the board, never to a button: Space and Enter belong to a focused button, and in a room they are moves.
  if (shown && moved) { const el = page === 'game' ? $('board') : $(page).querySelector('h1, h2'); el.tabIndex = -1; el.focus({ preventScroll: true }); }
  shown = true;
  if (page !== 'end') delete document.body.dataset.board;
  if (moving()) delete document.body.dataset.still; else document.body.dataset.still = '1';
  picture(page);
  if (page === 'game' || page === 'menu' && art) requestAnimationFrame(() => view?.fit());
});
for (const b of document.querySelectorAll('.backBtn')) b.onclick = () => (from === 'game' && screen === 'options' ? (show('game'), draw(true), watch()) : screen === 'diary' && diaryFrom === 'end' ? show('end') : screen === 'diary' ? (drawBook(), show('book')) : menu());
// Draw a list of buttons again and keep the keyboard on the one that was pressed.
function keepFocus(ids, redraw) {
  const id = ids.find(x => $(x).contains(document.activeElement)), at = id ? [...$(id).querySelectorAll('button')].indexOf(document.activeElement) : -1;
  redraw();
  if (at >= 0) $(id).querySelectorAll('button')[at]?.focus({ preventScroll: true });
}

// Off, but still focusable: a button that turns off under the player's own press must not drop the keyboard to the page.
const off = (b, no) => b.setAttribute('aria-disabled', String(no)), isOff = b => b.getAttribute('aria-disabled') === 'true';

// A button with a name and a line under it.
function two(id, name, line) { $(id).replaceChildren(Object.assign(document.createElement('b'), { textContent: name })); if (line) $(id).append(' ', Object.assign(document.createElement('small'), { textContent: line })); }
function menu() {
  stopEnd(); pull(); apply(); document.title = t('title');
  langLabel($('language'), lang()); music.draw();
  const [c, i] = nextUp(), fresh = !solvedAll();
  two('play', t(fresh ? 'play' : 'goOn'), fresh ? '' : toHall() ? t('toHall') : `${t('chapter' + c)} · ${t('roomN', { n: i + 1 })}`);
  $('goal').hidden = !fresh;
  // How far through the house: one bar for each chapter, and the stars.
  $('toRooms').hidden = fresh; two('toRooms', t('rooms'), t('total', { a: totalStars(), b: allStars }));
  $('toRooms').append(Object.assign(document.createElement('span'), { className: 'bars' })); $('toRooms').querySelector('.bars').append(...chapters.map((list, n) => {
    const bar = document.createElement('i'); bar.style.setProperty('--full', `${Math.round(solvedIn(n) / list.length * 100)}%`); if (n === c) bar.className = 'now'; return bar;
  }));
  const day = today(), kept = keptWalk();
  two('toDaily', t('daily') + (data.days[day] ? ' ✓' : ''), `${t('dailySay')} · ${t(hardOf(dailyText(day)))}`); $('toDaily').hidden = !onMenu('daily');
  const news = data.days[day] ? [] : unmet(parse(dailyText(day)));
  if (news.length) $('toDaily').append(' ', Object.assign(document.createElement('em'), { className: 'news', textContent: t('newPieceTag', { name: t(pieceOf(news[0])[3]).split(':')[0] }) }));
  two('toWalk', kept ? t('walkGoOn', { n: kept.walk.n + 1 }) : t('walk'), data.walk ? t.count('walkBest', data.walk) : t('walkSay')); $('toWalk').hidden = !onMenu('walk');
  two('toBuild', t('build'), t('buildSay')); $('toBuild').hidden = !onMenu('build');
  two('toBook', t('book'), `${data.stickers.length + data.medals.length}/20`); $('toBook').hidden = fresh;
  from = 'menu'; show('menu');
}
$('language').onclick = () => { setLang(targetOf(lang())); menu(); };
$('play').onclick = () => { const [c, i] = nextUp(); playRoom(c, i); };
$('toRooms').onclick = () => { drawRooms(); show('rooms'); };
$('toDaily').onclick = () => playDaily();
$('toWalk').onclick = () => startWalk();
$('toBuild').onclick = openBuild;
function openBuild() {
  pull(); if (plot && !warned && data.draft && data.draft !== plotText(plot)) { plot = null; good = ''; }      // another tab built on
  drawBuild(); show('build');
}
$('toBook').onclick = () => { drawBook(); show('book'); };
$('toOptions').onclick = () => { from = 'menu'; drawOptions(); show('options'); };

// A room the player went past and never opened gets a dot: after an update that is a room that was added.
function isFresh(c, i) {
  const { id } = chapters[c][i], past = chapters[c].slice(i + 1).some(r => data.rooms[r.id]) || !!chapters[c + 1] && solvedIn(c + 1) > 0;
  return past && !data.rooms[id] && !met.has('room:' + id);
}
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
        const fresh = isFresh(c, i); if (fresh) b.append(Object.assign(document.createElement('em'), { className: 'fresh' }));
        b.setAttribute('aria-label', `${t('chapter' + c)} ${i + 1}${fresh ? ', ' + t('freshRoom') : ''}, ${t.count('stars', got)}${lies ? ', ' + t(have ? 'pageHave' : 'pageMiss') : ''}`);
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
// One idea for a room, told at the move that shows it: room id, when, and the line. Lessons go by id, so they move with their room.
const LESSONS = {
  '1rumhn6': [(was, st) => st.s === game.room.sdoor && was.s !== st.s, 'tipRing'],
  '1f2v8ob': [(was, st) => st.last.act < 4 && st.last.kidMoved !== (st.s !== was.s), 'tipBlock'],
  '1m4dfs1': [(was, st) => st.bond === 1 && was.bond === 2, 'tipLast'],
};
// A piece the player has not met in the house is explained when a daily, a walk or a friend's room has it. The first at once, the others on moves with nothing else to say.
// The mirror comes first: it turns her steps around, so nothing else makes sense before it.
const PIECE_TIPS = [[/m/, 6, 'tipMirror', 's_mirror'], [/[ab]/, 3, 'tipSwitch', 's_lamp'], [/g/, 4, 'tipGate', 'p_gate'], [/[123]/, 5, 'tipBeam', 's_light'], [/v/, 2, 'tipPlan', 's_gem'], [/w/, 1, 'tipWish', 's_moth']];
const newPieces = room => PIECE_TIPS.filter(([has, c]) => !solvedIn(c) && has.test(room.g)).map(p => p[2]), newPiece = room => newPieces(room)[0];
// The first time ever that a piece is explained, its line says so and its squares glow until the next move.
const pieceOf = tip => PIECE_TIPS.find(p => p[2] === tip), unmet = room => newPieces(room).filter(tip => !met.has('piece:' + tip));
function introduce(room, tip) {
  if (!meet('piece:' + tip)) return { line: t(tip), point: null };
  return { line: t('newPiece', { name: t(pieceOf(tip)[3]).split(':')[0], line: t(tip) }), point: [...room.g].flatMap((c, i) => (pieceOf(tip)[0].test(c) ? [i] : [])).slice(0, 2) };
}
const hardOf = textOf => hardness(textOf, !!newPiece(parse(textOf)));
const fails = new Map();      // how often each room was lost since the page opened
// After the second loss, these rooms name the one idea they ask for.
const IDEAS = { '1e2c03q': 'ideaSulk', '12anqo9': 'ideaPay', jwymmh: 'ideaAlone', '1ytduug': 'ideaLead', '1n52wjf': 'ideaLamp', '65rxd1': 'ideaPlate', '1oe9fdd': 'ideaBeam', '1pnca28': 'ideaTrade', c3t5rq: 'tipGem', e0eq3o: 'tipOut', '4gb4mw': 'tipStubborn', yp8ljd: 'ideaBoth', '4nr79p': 'ideaCross' };
const TIPS = { '1rumhn6': 'tip0', '1jkw1v2': 'tip1', '9z5j7b': 'tipWish', jhaodl: 'tipPush', c3t5rq: 'tipGem', e0eq3o: 'tipOut', '4gb4mw': 'tipStubborn', jwymmh: 'tipStairs', emeusf: 'tipFirst', '7phsrk': 'tipSwitch', '1tfle3t': 'tipTurn', pzf7n: 'tipGate', '6rvx0e': 'tipBeam', '1oe9fdd': 'tipWait', ub1srb: 'tipMirror' };

// The end card comes a second after the last move, so the doors can open. Undo, Restart, leaving or a new room calls it off.
let ending = 0;
function stopEnd() { clearTimeout(ending); ending = 0; }
addEventListener('pagehide', () => { if (ending) finish(game, cur()); });      // a win is saved even when the page closes in that second
function begin(g) {
  stopEnd(); game = { trail: [start(g.room)], hinted: false, undos: 0, look: 0, ...g };
  game.more = game.mode === 'rooms' ? [] : newPieces(game.room).slice(1);
  // A paper of her diary, unless it was found before. One room explains it, once ever: the first with no tip of its own, or whose own tip is known. A tap on the paper asks again.
  game.page = game.mode === 'rooms' ? pageIn(game.id, data.pages) : -1;
  if (game.tip === 'tipPage') game.tip = '';
  const none = !Object.keys(data.pages).length && !data.told;
  if (game.page >= 0 && none && (!game.tip || data.rooms[game.id])) { game.tip = 'tipPage'; data.told = 1; persist(); }
  // told: the player knows what the papers are. The end card speaks of a page left behind only then.
  game.told = !none || game.tip === 'tipPage' || chapters.flat().some(r => data.rooms[r.id] && pageIn(r.id) >= 0 && !TIPS[r.id]);
  for (const [n, name] of ['--skyA', '--skyB'].entries()) $('board').style.setProperty(name, LOOKS[game.look].sky[n]);
  cue.unlock();
  view?.load(game.room, { look: game.look, page: game.page }); if (view) { view.still = set.get('motion') === 'still'; view.hat = set.get('hat'); }
  rec?.start({ ...set.snapshot(), drawn: !view ? 'none' : paper ? 'paper' : '3d', ...music.snapshot(), mode: game.mode, room: game.id, label: game.label, bond: game.room.bond, page: game.page >= 0, ...(game.walk ? { n: game.walk.n, candle: game.walk.candle, offered: game.offered, sits: game.walk.sits, resumed: !!game.resumed } : {}),
    ...(game.mode === 'build' || game.mode === 'friend' ? { text: game.room.text } : {}) });
  if (game.mode !== 'rooms' && pieceOf(game.tip)) { const news = introduce(game.room, game.tip); game.intro = news.line; game.point = news.point; }
  from = 'game'; show('game');
  say(game.tip !== 'tipPage' && game.intro || t(game.tip || 'goalRoom'), 'tip');
  move($('board'), [{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], 350);
  draw(true); if (game.walk) watch();
}
function playRoom(c, i) {
  const r = chapters[c][i]; meet('room:' + r.id);
  begin({ mode: 'rooms', room: parse(r.text), id: r.id, c, i, look: c, label: `${t('chapter' + c)} · ${t('roomN', { n: i + 1 })}`, tip: TIPS[r.id] });
}
const roundOf = n => ((n % LOOKS.length) + LOOKS.length) % LOOKS.length;      // the daily and the walk go through all colour sets
function playDaily() {
  const day = today(), textOf = dailyText(day), room = parse(textOf);
  begin({ mode: 'daily', room, id: idOf(textOf), day, look: roundOf(dayIndex(day)), label: `${t('dailyFor', { day: t.day(day) })} · ${t(hardOf(textOf))}`, tip: newPiece(room) });
}
function playMade(textOf, mode) {
  const { room } = ready(textOf, { cap: BUILD_CAP });
  if (!room) return false;
  begin({ mode, room, id: idOf(textOf), label: t(mode === 'friend' ? 'friendRoom' : 'yours'), tip: mode === 'friend' ? newPiece(room) : '' });
  return true;
}
function startWalk() {
  const kept = keptWalk();
  if (kept) return kept.k < 0 ? backToDoors(kept.walk) : playWalk(kept.walk, kept.k, kept.room, { trail: kept.trail, hinted: kept.hinted, undos: kept.undos, hint: kept.hint, resumed: true, intro: walkIntro() });
  const walk = newWalk((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, data.walk);
  walkRoom(walk, offer(walk)[0].k);      // the first door opens by itself, so a new player learns the candle before the choice
}
const walkIntro = () => t('walkIntro');
function walkRoom(walk, k) {
  const offered = walk.doors, { room, add } = enter(walk, k);
  playWalk(walk, k, room, { offered, tip: walk.n ? newPiece(room) : '', intro: walk.n ? (newPiece(room) ? '' : t('walkMore', { n: add, m: walk.rules.moth })) : walkIntro(), point: walk.n ? null : [room.door, room.sdoor] });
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
  text('landState', `${t('candle', { n: walk.candle })} · ${t('trust')} ${hearts(walk.bond)} ${t('bond' + walk.bond)}`);
  $('landPick').hidden = over; $('landEnd').classList.toggle('primary', over && !rest); $('landKeep').hidden = over && !rest;
  $('doorList').replaceChildren(...doors.map(d => {
    const b = document.createElement('button'), part = (tag, words, className = '') => b.append(Object.assign(document.createElement(tag), { textContent: words, className }), ' ');
    part('b', t('doorBest', { n: d.best })); part('b', t('doorAdd', { n: d.add }));
    if (!d.pays) part('small', t('doorShort'), 'short');
    if (rest && d.after) part('small', t('doorSat', { n: d.after }));
    for (const p of d.has) { const line = document.createElement('small'); line.className = 'has'; line.append(icon(SIGN[p]), p === 'lamp' ? t('doorLamp') : p === 'beam' ? t('doorBeam') : named(p)); b.append(line, ' '); }
    if (!d.has.length) part('small', t('doorPlain'));
    if (!d.pays) off(b, true);
    b.onclick = () => { if (d.pays) walkRoom(walk, d.k); }; return b;
  }));
  $('sit').replaceChildren(t('sitTogether'), Object.assign(document.createElement('small'), { textContent: t('sitCost', { n: walk.rules.sit }) }));
  $('sit').hidden = !rest; text('landEnd', t('endWalk')); armed = null;
  $('sit').onclick = () => { if (!sit(walk)) return; landing(walk, t('bondTip' + walk.bond)); $('landTitle').focus({ preventScroll: true }); };
  keepWalk(walk); show('landing');
}
// Ending a walk with rooms still ahead asks once, on the button itself. armed: the button that waits for the second press.
let armed = null;
function sure(b, end) {
  if (armed?.b === b) { if (performance.now() - armed.at >= CALM) { armed = null; end(); } return; }
  armed = { b, at: performance.now() }; b.textContent = t('endSure');
}
$('landEnd').onclick = () => ($('landEnd').classList.contains('primary') ? endWalk() : sure($('landEnd'), endWalk));
// To the menu with the walk kept as it is. From the options a room is still running.
for (const b of document.querySelectorAll('.keepWalk')) b.onclick = () => { stopEnd(); if (screen === 'options') rec?.end('left', { t: cur().t, n: game.walk.n, kept: true }); game = null; menu(); };

// A new line takes the place of a question, and the question goes with it.
function say(line, kind = '') { if (game) game.ask = null; const el = $('say'); el.textContent = line; el.className = kind; }
function pick(key, n) { const v = t(key); return Array.isArray(v) ? v[n % v.length] : v; }
// {want}: the moth or the gem she is going to. A line that opens with it gets a capital.
function wish(line, st) {
  const kind = wants(game.room, st), name = kind && t(kind === 'gem' ? 'wantGem' : 'wantMoth');
  return line.replaceAll('{want}', (m, at) => (/(^|[.!?] )$/.test(line.slice(0, at)) ? name.charAt(0).toLocaleUpperCase(lang()) + name.slice(1) : name));
}
// The rule of a mood, as the room has it: with something to want, low trust and low patience work together.
const moodRule = st => t('bondTip' + st.bond + (st.bond < 2 && st.pat < 4 ? 'want' : ''));
const trustOf = room => '♥'.repeat(room.bond), needs = room => (room.wishes.length ? 'want' : '');
function emote(mark, kind = '') {
  const el = $('emote'); el.className = kind;
  if (!mark || !view) { el.hidden = true; return; }
  const [x, y] = view.spot(cur().s); el.style.left = x + 'px'; el.style.top = y + 'px'; el.textContent = mark; el.hidden = false; if (kind) move(el, [0, -9, 9, -7, 7, 0].map(x => ({ transform: `translate(calc(-50% + ${x}px), -200%)` })), 420);
  clearTimeout(emote.timer); emote.timer = setTimeout(() => { el.hidden = true; }, 1400);
}
const hearts = n => '♥'.repeat(n) + '♡'.repeat(3 - n);
const pips = (n, of) => '●'.repeat(n) + '○'.repeat(of - n);
// Does showing the move cost anything? Not when the star is won already, lost to an earlier hint, or out of reach.
const starAtStake = asked => !game.hinted && !(game.mode === 'rooms' && data.rooms[game.id]?.p) && asked.st.t + asked.best <= game.room.par;
function draw(snap) {
  const st = cur(), room = game.room;
  text('eyebrow', game.label);
  const walking = game.mode === 'walk';
  text('movesLeft', walking ? t('candle', { n: game.walk.candle }) : t.count('left', movesLeft(game, st)));
  text('parNote', walking ? '' : t('par', { n: room.par }));
  $('bond').innerHTML = ''; $('bond').append(t('trust') + ' ', Object.assign(document.createElement('b'), { textContent: hearts(st.bond) }), ' ' + t('bond' + st.bond)); $('bond').className = 'b' + st.bond;
  $('pat').innerHTML = '';
  if (st.pat < 4) $('pat').append(t('pat') + ' ', Object.assign(document.createElement('b'), { textContent: pips(st.pat, 3) }));
  $('pat').hidden = st.pat > 3; $('flip').hidden = !st.mir;
  const held = hasPage(game.trail, game.page), sheet = $('page'); sheet.hidden = game.page < 0; sheet.className = held ? 'held' : '';
  text('page', held ? '📄 ✓' : '📄'); sheet.setAttribute('aria-label', t(held ? 'pageHeld' : 'pageHere'));
  off($('undo'), game.trail.length < 2 || (walking && !canUndo(game.walk)));
  $('restart').classList.toggle('gone', walking);      // the walk has no Restart
  text('restart', t('restart')); text('undoCost', walking ? t('burns', { n: game.walk.rules.undo }) : '');
  // The first press in a position says where, the second shows the button.
  const asked = game.hint?.st === st ? game.hint : null;
  const wayBack = !walking && game.lost?.st === st && game.lost.n;
  text('hintName', t(asked ? 'hintMove' : 'hint')); text('hintCost', walking ? t('burns', { n: game.walk.rules.hint }) : wayBack ? t('backHintSay') : !asked ? t('hintFree') : starAtStake(asked) ? t('hintCost') : game.hinted && !(game.mode === 'rooms' && data.rooms[game.id]?.p) ? t('hintGone') : '');
  view?.mark(asked ? asked.cells : game.point || []);
  $('hint').classList.toggle('offer', (!!game.offer || !!wayBack && often()) && !asked);
  drawLost(st);
  // What she would do for each button, straight from the rules.
  const peek = set.get('peek') === 'on', bright = [];
  for (const b of document.querySelectorAll('#pad [data-act]')) {
    const act = +b.dataset.act, mark = b.querySelector('i'), under = b.querySelector('small'); b.classList.toggle('lit', asked?.shown === act);
    const last = peek && !st.out && (act !== GO || st.pat < 4) ? step(free(), { ...st, last: undefined }, act).last : null, [sign, cls, will] = last ? foresee(last) : ['', '', ''];
    // A move that costs trust looks different before it is pressed, and again when it waits for the second press.
    const price = !!last && costs(room, st, act), swap = !!last && swaps(room, st, act), waits = game.ask?.st === st && game.ask.a === act;
    if (waits && act < 4) bright.push(st.s + [-room.w, st.mir ? -1 : 1, room.w, st.mir ? 1 : -1][act]);
    mark.textContent = price ? '−♥' : swap ? '−♥ +♥' : sign; mark.className = cls; b.classList.toggle('cost', price); b.classList.toggle('swap', swap); b.classList.toggle('asked', waits);
    under.textContent = waits ? t(game.ask.ring ? 'askGo' : 'askMore') : act === GO && will === 'seePlan' ? '' : sign ? t({ seeStay: 'markStay', seePlan: 'markPlan', seeFlee: 'markFlee' }[will]) : '';
    b.setAttribute('aria-label', t(act === WAIT ? 'wait' : act === GO ? 'go' : 'dir' + act) + (price ? ', ' + t('seeCost') : swap ? ', ' + t('seeSwap') : will ? ', ' + t(will) : ''));
    off(b, st.out === 'lost' || act === GO && st.pat > 3);      // nothing left that she wants: her turn would only cost a move
    if (act === GO) { b.classList.toggle('gone', !room.wishes.length); b.classList.toggle('offer', ['tipWish', 'tipTurn'].includes(game.tip) && !st.t); }
  }
  view?.warn?.(bright);
  text('roomText', readRoom(room, st)); text('where', readTurn(room, st));
  // Undo and taking moves back glide to where they lead, without her last answer being acted again.
  view?.show(snap === 'glide' ? { ...st, last: undefined } : st, snap === true, held);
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
    if ((c === 'a' || c === 'b') && !lit(room, i, st.lamps, st.t)) name = t('srOff');
    if (c !== '*' && lit(room, i, st.lamps, st.t)) name = t('srLit', { name });
    if (c === 'g' && st.gate) name = t('srOpen', { name });
    if (i === game.page && !hasPage(game.trail, i)) name += ' + ' + t('pageHere');
    return name + (i === st.k ? ' + ' + named('you') : '') + (i === st.s ? ' + ' + named('shade') : '');
  }).join(', ') }));
  return rows.join(' ');
}
function readTurn(room, st) {
  const at = (key, i, n) => t(key, { r: (i / room.w | 0) + 1, c: i % room.w + 1, n }), hers = herWay(room, st);
  return [st.last && st.last.act < 4 && !st.last.kidMoved ? t('srBump') : '', at('srWhere', st.k, far(room)[0][st.k]), at(hers < 0 ? 'srHerLight' : 'srHer', st.s, hers), game.mode === 'walk' ? t.count('srCandle', game.walk.candle) : $('movesLeft').textContent, ...(game.hint?.st === st ? game.hint.cells.map(i => t('srGlow', { r: (i / room.w | 0) + 1, c: i % room.w + 1 })) : [])].filter(Boolean).join(' ');
}

// The first press of a move that costs trust only asks. The same button again pays, but not within half a second: a double tap is one press.
// The half second counts from the first press; a press before it is over does nothing.
const CALM = auto ? 0 : 500, ARROW = ['▲', '▶', '▼', '◀'];
function asks(a, before, st) {
  const now = performance.now(), again = game.ask?.st === before && game.ask.a === a;
  if (again) return now - game.ask.at < CALM;
  rec?.event('ask', { a, t: before.t, bond: before.bond });
  // On her dark door a no is help: she stays where she has to be, and the child goes on.
  const ring = before.s === game.room.sdoor && st.last.action === 'stay';
  const key = ring ? (before.bond === 1 ? 'askHereLast' : 'askHere') : before.bond === 1 ? 'askLast' : { wish: 'askWish', shade: 'askShade' }[st.last.action] || 'askStay';
  say(wish(t(key, { d: ARROW[a], want: '{want}' }), before), 'her'); game.ask = { st: before, a, at: now, ring }; game.hint = null; game.point = null; draw();
  if (ring) { cue.own(); view?.react?.('wave'); return true; }
  cue.ask(); const [x, y] = a < 4 ? [[0, -1], [1, 0], [0, 1], [-1, 0]][a] : [0, 0]; view?.react?.('refuse', [before.mir ? -x : x, y]);
  wobble(document.querySelector(`#pad [data-act="${a}"]`));
  return true;
}
function act(a) {
  if (!game || screen !== 'game' || cur().out || (a === GO && cur().pat > 3)) return;
  const g = game, before = cur(), st = step(g.mode === 'walk' ? free() : g.room, { ...before, last: undefined }, a);
  if (costs(g.room, before, a) && set.get('ask') === 'on' && asks(a, before, st)) return;
  const gain = g.walk ? burn(g.walk, st) : 0;
  g.hint = g.ask = g.point = null; g.offer = false; g.trail.push(st); st.lost = before.lost;
  const last = st.last, pushed = pushes(g.trail), found = hasPage(g.trail, g.page) && !hasPage(g.trail.slice(0, -1), g.page), key = lineFor(last, before, st, pushed > 0) || (found ? 'gotPage' : null);
  rec?.event('move', { a, t: st.t, did: last.action, verdict: last.verdict, reason: last.reason, bond: st.bond, pat: st.pat });
  // One line for a move. The lesson of the room goes first, then the rule of a trust or a patience that changed for the first time, then what she says.
  // A move with nothing to say explains what is on the screen and was never explained, or clears the old line.
  const lesson = g.mode === 'rooms' && LESSONS[g.id], quiet = !key && !gain;
  let taught = '';
  if (lesson && !g.taught && !data.rooms[g.id] && lesson[0](before, st)) { taught = t(lesson[1]); g.taught = true; }
  else if (st.bond !== before.bond && last.got < 0 && (meet('bond' + st.bond) || !st.bond)) taught = moodRule(st);
  else if (!st.out && st.pat < before.pat && meet('pat')) taught = t('rule4');
  else if (!st.out && quiet && a === WAIT && meet('wait')) taught = t('tipWait');
  else if (!st.out && quiet && g.more.length) { const news = introduce(g.room, g.more.shift()); taught = news.line; g.point = news.point; }
  else if (!st.out && quiet && meet('bond' + st.bond)) taught = moodRule(st);
  else if (!st.out && quiet && st.pat < 4 && meet('pat')) taught = t('rule4');
  // The child on the paper: nothing happens, so say who can take it.
  const mine = st.k === g.page && before.k !== st.k && !hasPage(g.trail, g.page);
  if (mine) g.told = true;
  say([mine ? t('tipPage') : taught || (key ? wish(pick(key, st.t), before) : ''), gain ? t('walkGain', { n: gain }) : ''].filter(Boolean).join(' '), taught || mine ? 'tip' : key ? 'her' : '');
  if (last.got >= 0) { cue.got(); emote(last.pushed && before.bond ? '−♥ +♥' : '♥'); }
  else if (found) { cue.got(); emote('📄'); }
  else if (last.verdict === 'refused' || last.verdict === 'modified') { cue.no(); emote(st.bond < before.bond ? '−♥' : '✕', 'no'); }
  else if (last.verdict === 'deferred') { cue.own(); emote('!'); }
  else if (before.lamps !== st.lamps || before.gate !== st.gate) cue.click();
  else if (a < 4 && !last.kidMoved && st.s === before.s) cue.bump();
  else cue.step();
  const { door, sdoor } = g.room;
  if (!st.out && ((st.k === door && before.k !== door) || (st.s === sdoor && before.s !== sdoor))) cue.door();
  draw();
  if (st.bond !== before.bond) (st.bond > before.bond ? swell : wobble)($('bond'));
  if (st.pat < before.pat) wobble($('pat')); else if (st.pat > before.pat && st.pat < 4) swell($('pat'));
  if (st.out === 'lost' && !g.walk) { rec?.event('out', { t: st.t }); return sayLost(st); }      // no end card: the room stays, and the moves can be taken back
  if (st.out) {
    if (st.out === 'won') { cue.won(); say(waited(g) ? t('wonTurn') : pick('wonSay', st.t), 'her'); swell($('board')); } else { cue.lost(); say(t('lost'), 'tip'); view?.react?.('sulk'); }
    stopEnd(); ending = setTimeout(finish, auto ? 0 : 1000, g, st);
    return;
  }
  watch();
}
// The first way out of a room of the Living room or the Kitchen that nobody leaves in time without "Shade goes".
const waited = g => g.mode === 'rooms' && !data.rooms[g.id] && ['1tfle3t', '1hgiynt', 'sjt3da', 'pzf7n', 'jgrv2m', 'xww60z'].includes(g.id);
// Looks for a way out after the move is drawn. In the walk it counts the candle, and the moths on the way.
const wayWalk = (walk, st, opts) => way(game.room, st, walk, opts);
// In the house the early word waits until two rooms are done: before that a player finds out by playing.
const warns = g => set.get('stuck') === 'on' && (!!g.walk || solvedAll() > 1);
function watch() {
  const g = game, st = cur();
  if (st.lost || st.out === 'lost' && !g.walk) return sayLost(st);
  if (warns(g)) setTimeout(() => {
    if (game !== g || cur() !== st || st.out || screen !== 'game' || !warns(g)) return;      // back from Options it looks again
    const out = g.walk && wayWalk(g.walk, st, { cap: 12000 });
    if (out ? out.path || out.capped : !isLost(g.room, st, movesLeft(g, st))) return;
    rec?.event('stuck', { t: st.t }); sayLost(st);
  }, 0);
}
// A lost room says what went wrong, and a bar over the pad offers to take back exactly the moves that lead to a way out again.
// The pad stays as it is: while moves are left, playing on is allowed.
function sayLost(st) {
  const g = game, news = !g.trail.at(-2)?.lost && !st.told; st.lost = st.told = true;
  let line;
  if (g.walk) { const n = rescue(g.room, g.trail, g.walk); g.lost = { st, n }; line = n ? t.count('walkBack', n) : t('walkLost'); }
  else {
    g.lost = { st, ...takeBack(g) }; const { why } = g.lost, { who, n } = short(g.room, st);
    line = st.out ? t.count('out' + who, n) : t('why' + why, { when: g.lost.n > 1 ? t('movesAgo', { n: g.lost.n }) : t('lastMove') });
  }
  if (news || st.out || !$('say').textContent) say(line, 'her');      // playing on, her own words keep their place
  if (news) { fails.set(g.id, (fails.get(g.id) || 0) + 1); g.lost.since = performance.now(); cue.lost(); }
  draw(); if (news) pop($('lost')); if (st.out) view?.react?.('sulk');
}
const often = () => !game.walk && fails.get(game.id) > 1;      // from the second time on, Hint is offered by name
const helpLine = () => game.mode === 'rooms' && IDEAS[game.id] || 'hintOffer';
function drawLost(st) {
  const lost = game.lost?.st === st ? game.lost : null; $('lost').hidden = !lost;
  if (!lost) return;
  $('takeBack').hidden = !lost.n; two('takeBack', t.count('takeBack', lost.n), game.walk ? t('burns', { n: lost.n * game.walk.rules.undo }) : '');
  text('lostEnd', t(game.walk ? 'endWalk' : 'restart')); armed = null;
}
// The bar comes up while a finger is still busy with moves: a press in its first moment does not count.
const early = () => performance.now() - (game?.lost?.since ?? -1e9) < (auto ? 0 : 350);
function goBack() {
  const g = game, n = g?.lost?.n; if (screen !== 'game' || !n || g.lost.st !== cur() || early()) return false;
  stopEnd(); g.trail.length -= n; g.undos += n; g.hint = g.ask = g.lost = null; if (g.walk) g.walk.candle -= n * g.walk.rules.undo;
  g.offer = often();
  cue.back(n); rec?.event('back', { n, t: cur().t }); say(t(g.offer ? helpLine() : 'takeBackSay'), 'tip'); draw('glide'); if (g.walk) watch();
  return true;
}
$('takeBack').onclick = () => { if (goBack()) $('board').focus({ preventScroll: true }); };
$('lostEnd').onclick = () => { if (early()) return; if (game.walk) return game.lost?.n ? sure($('lostEnd'), endWalk) : endWalk(); restart(); $('board').focus({ preventScroll: true }); };
function undo() {
  if (!game || screen !== 'game' || game.trail.length < 2 || (game.walk && !canUndo(game.walk))) return;
  stopEnd(); game.trail.pop(); game.undos++; game.hint = game.ask = game.lost = null; if (game.walk) game.walk.candle -= game.walk.rules.undo;
  cue.undo(); rec?.event('undo', { t: cur().t }); say(''); draw('glide');
  if (game.walk) watch(); else if (cur().lost) sayLost(cur());      // still no way out: one Undo was not enough
}
const startLine = () => (game.offer ? t(helpLine()) : game.hinted && !(game.mode === 'rooms' && data.rooms[game.id]?.p) ? t('shownStill') : game.tip ? t(game.tip) : '');
function restart() {      // the same try: a hint still costs the moves star. "Try again" is a new one.
  if (!game || screen !== 'game' || game.mode === 'walk') return;
  if (cur().out === 'lost') { endLost(); return again(true); }
  stopEnd(); game.trail.length = 1; game.hint = game.ask = game.lost = null; game.offer = often(); cue.undo(); rec?.event('restart', {}); say(startLine(), 'tip'); draw(true);
}
// Out of moves and leaving it so: the run ends here for the record.
function endLost() { rec?.end('lost', { t: cur().t, stars: 0, pushes: pushes(game.trail), hinted: game.hinted, undos: game.undos, page: false }); }
function endWalk() { if (game?.mode === 'walk') finish(game, cur(), true); }
// Hint in two steps. First press: what comes first and where, free in a room. Second press in the same position: the button, for the moves star.
// In the walk each press burns candle, and one that would leave too little to get out is refused.
function hint() {
  if (!game || screen !== 'game') return;
  if (!game.walk && game.lost?.st === cur() && !goBack()) return;      // in a lost room Hint takes the moves back first
  if (cur().out) return;
  const st = cur(), walk = game.walk, asked = game.hint?.st === st ? game.hint : null;
  if (asked?.shown !== undefined) return;      // it is on the screen already
  let { path, capped, happy: hers } = walk ? wayWalk(walk, st, { trust: 2 }) : hintWay(game.room, st, movesLeft(game, st));
  // The star that is still missing says which way out the hint is for.
  const best = game.mode === 'rooms' && data.rooms[game.id], aim = path && best && !best.h && game.room.hap !== 0 && (best.p || st.t + path.length > game.room.par);
  if (aim) ({ path, happy: hers } = hintWay(game.room, st, movesLeft(game, st), BUILD_CAP, 'happy'));
  if (path && walk) {
    const left = { ...walk, candle: walk.candle - walk.rules.hint };
    path = canHint(walk) && wayWalk(left, st, { trust: 2 }).path;
    if (!path) return say(t('walkPoor', { n: walk.rules.hint }), 'her');
    walk.candle = left.candle;
  }
  const goal = path && nextGoal(game.room, path, st);
  rec?.event('hint', { t: st.t, ok: !!path, step: asked ? 2 : 1, kind: goal?.kind });
  if (!path) return capped ? say(t('hintNone'), 'her') : sayLost(st);
  game.ask = game.point = null; game.offer = false; cue.hint();
  if (asked) { game.hinted = true; asked.shown = path[0]; } else game.hint = { st, cells: goal.cells, best: path.length };
  const line = asked ? t('hintSay', { dir: t('dir' + path[0]) }) : t(goal.kind === 'own' && goal.cells[0] === st.s ? 'goalBack' : GOAL[goal.kind]);
  say(aim ? t(hers ? 'aimHappy' : 'aimOff', { line }) : line, 'her'); draw();
}
for (const b of document.querySelectorAll('#pad [data-act]')) b.onclick = () => act(+b.dataset.act);
$('undo').onclick = undo; $('restart').onclick = restart; $('hint').onclick = hint;
$('bond').onclick = () => { if (cur().out) return; meet('bond' + cur().bond); say(moodRule(cur()), 'tip'); draw(); };
$('page').onclick = () => { if (cur().out) return; game.told = true; if (!data.told) { data.told = 1; persist(); } say(t(hasPage(game.trail, game.page) ? 'pageHeld' : 'tipPage'), 'tip'); draw(); };
$('pat').onclick = () => { if (cur().out) return; meet('pat'); say(t('rule4'), 'tip'); draw(); };
$('leave').onclick = () => { if (cur().out && (cur().out === 'won' || game.walk)) return finish(game, cur()); from = 'game'; drawOptions(); show('options'); };
$('quit').onclick = () => { if (game.mode === 'walk') return sure($('quit'), endWalk); stopEnd(); if (cur().out === 'lost') endLost(); else rec?.end('left', { t: cur().t }); const made = game.mode === 'build'; game = null; if (made) openBuild(); else menu(); };
addEventListener('keydown', e => {
  // On the end card Enter and Space go on, once the card has been seen.
  if (screen === 'end' && !onControl(e) && !e.repeat && (e.key === 'Enter' || e.key === ' ') && performance.now() - endedAt > 700) { e.preventDefault(); return $('forward').click(); }
  if (onControl(e) || screen !== 'game' || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), map = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3, ' ': WAIT, '.': WAIT, g: GO, enter: GO };
  // A held key is one move: repeats would burn the move limit, or the candle.
  if (k in map) { e.preventDefault(); if (!e.repeat) act(map[k]); } else if (e.repeat) return; else if (k === 'z' || k === 'backspace') undo(); else if (k === 'r') restart(); else if (k === 'h') hint();
});
// Swipe on the room, or tap the side of it you want to walk to.
// One finger or button at a time: down keeps whose press it is, and the release of another one is no swipe.
$('board').addEventListener('pointerdown', e => { if (e.isPrimary === false) return; down = [e.clientX, e.clientY, e.pointerId]; try { $('board').setPointerCapture?.(e.pointerId); } catch { /* gone already */ } });
$('board').addEventListener('pointercancel', e => { if (down?.[2] === e.pointerId) down = null; });
$('board').addEventListener('pointerup', e => {
  if (!down || down[2] !== e.pointerId || !game || !view) return;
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
  const room = game.room, won = st.out === 'won' && !ended, walk = game.mode === 'walk' ? game.walk : null, before = totalStars(), had = Object.keys(MODES).filter(onMenu);
  if (walk && won) {
    settle(data, walk, st); const news = prizes(); walk.news.push(...news); persist();
    rec?.end('won', { t: st.t, n: walk.n, candle: walk.candle, hinted: game.hinted, undos: game.undos });
    return landing(walk, [walk.calmed ? t('walkRest') : '', ...news].filter(Boolean).join(' · '));
  }
  let n = stars(room, st) - (won && game.hinted && st.t <= room.par ? 1 : 0), fresh = false;
  const isHappy = won && happy(room, st), pushed = pushes(game.trail), first = game.mode === 'daily' ? data.days[game.day] : null;
  if (won) fails.delete(game.id);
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
  for (const m of Object.keys(MODES)) if (won && !had.includes(m) && onMenu(m)) news.push(t('menuNew', { name: t(m) }));
  // The last won walk room has its own record already.
  if (!(walk && st.out === 'won')) rec?.end(won ? 'won' : ended ? 'left' : 'lost', { t: st.t, stars: n, pushes: pushed, hinted: game.hinted, undos: game.undos, walk: walk?.n, page: held });
  text('outcome', walk ? t.count(ended ? 'walkOver' : 'walkEnd', walk.n) : t('won'));
  const max = room.hap === 0 ? 2 : 3;
  // Each star says what it is for, and a missing one says what was short of it.
  const list = $('starList'), miss = won && missed(room, st), best = game.mode === 'rooms' ? data.rooms[game.id] : null; list.replaceChildren();
  const quick = st.t <= room.par && !game.hinted, said = 'star3' + needs(room), left = won && best ? [!best.p && 'Moves', max > 2 && !best.h && 'Happy', game.page >= 0 && !held && game.told && 'Page'].filter(Boolean) : [];
  if (won) [[true, t('star1'), ''], [best ? best.p : quick, t('star2', { n: room.par }), st.t > room.par ? t('star2Now', { n: st.t }) : game.hinted ? t('noHint') : '', quick], [best ? best.h : isHappy, t(said, { h: trustOf(room) }), miss ? t(miss) : '', isHappy]].slice(0, max).forEach(([ok, label, why, now = true], i) => {
    const li = document.createElement('li'), part = (tag, words) => li.append(Object.assign(document.createElement(tag), { textContent: words }), ' ');
    part('b', ok ? '★' : '☆'); part('span', label); if (!ok && why) part('small', why); if (ok && !now) part('small', t('had')); li.className = ok ? 'yes' + (now ? '' : ' had') : ''; list.append(li);
    pop(li.children[0], 250 + i * 260); if (ok) setTimeout(() => { if (screen === 'end') cue.star(i); }, 250 + i * 260);
  });
  if (max > 2 && (left.includes('Moves') || left.includes('Happy')) && !oneWay(room)) list.append(Object.assign(document.createElement('li'), { textContent: t('twoWays') }));
  if (won && game.page >= 0 && !held && game.told) list.append(Object.assign(document.createElement('li'), { textContent: '📄 ' + t('pageLeft') }));
  $('pageCard').hidden = !held;
  if (held) {
    const all = shelf(chapters, data.pages), { got, all: of } = all[game.c], whole = all.every(s => s.got === s.all);
    text('pageTitle', `📄 ${t('diary')} · ${t('chapter' + game.c)} ${got}/${of} ▸`); text('pageText', t('page' + game.c)[got - 1] + (whole ? ' ' + t('pageLast') : ''));
    $('pageCard').onclick = () => openDiary('end', whole ? chapters.length : game.c);
  }
  text('report', walk ? (walk.n > walk.record && walk.n >= data.walk ? t('walkNew') : t.count('walkBest', data.walk)) : t.count('moves', st.t) + (fresh ? ' · ' + t('newBest') : '')
    + (first ? ' · ' + t('firstWin', { stars: t.count('stars', first.s), moves: t.count('moves', first.m) }) : ''));
  text('prizes', news.join(' · '));
  // One press leads on: the next room of the house, from the daily and a friend's room too. A new part of the house is called by its name.
  const next = !walk && (game.mode === 'rooms' ? following() : game.mode === 'build' ? null : nextUp()), hall = game.mode === 'rooms' && game.c === 0 && toHall(), leads = next && hall ? t('toHall') : next && t(next[0] === game.c ? 'next' : 'nextIn', { name: `${t('chapter' + next[0])} ${next[1] + 1}` });
  text('forward', next ? leads : t(walk ? 'walkAgain' : 'menu')); $('forward').onclick = next ? () => playRoom(...next) : walk ? startWalk : menu;
  const more = hall && (firstLeft(0, game.i) || firstLeft(0)); text('forward2', t('moreBeds')); $('forward2').hidden = !more; $('forward2').onclick = () => playRoom(...more);
  // The replay names the first thing that is left in this room, and the room opens with it.
  const [dare] = left, about = { n: room.par, h: trustOf(room) };
  text('again', dare ? t('dare' + dare, about) : t('playAgain')); $('again').onclick = () => again(false, dare ? t(dare === 'Happy' && needs(room) ? 'dareHappyWant' : `dare${dare}Say`, about) : ''); $('again').hidden = !!walk; $('endMenu').hidden = !next && !walk;
  dayCard.show(won && game.mode === 'daily');
  tomorrow('#tomorrow', { on: game.mode === 'daily', zone: 'utc', day: game.day, lang });
  show('end'); endedAt = performance.now();
  if (won) { document.body.dataset.board = '1'; view?.fit(); }      // the room stays in sight above the card, with both doors open
  move($('end'), [{ transform: 'translateY(40px)', opacity: 0 }, { transform: 'none', opacity: 1 }], 380);
  if (auto) document.body.dataset.done = String((+document.body.dataset.done || 0) + 1);
}
let endedAt = 0;
function following() {
  const { c, i } = game;
  if (c === 0 && toHall()) return [1, 0];
  const on = firstLeft(c, i); if (on) return on;
  if (c + 1 < chapters.length && isOpen(c + 1) && firstLeft(c + 1)) return firstLeft(c + 1);
  const [d, j] = nextUp(); return data.rooms[chapters[d][j].id] ? null : [d, j];      // rooms left behind; none: the house is done
}
// same: Restart after the last move. It is still the same try: a move that was shown still costs the star, and an offered hint stays offered.
function again(same = false, intro = '') { const g = game; begin({ mode: g.mode, room: g.room, id: g.id, c: g.c, i: g.i, day: g.day, look: g.look, label: g.label, tip: g.tip, intro, ...(same ? { hinted: g.hinted } : {}) });
  if (same) { game.offer = often(); say(startLine() || t('goalRoom'), 'tip'); draw(true); } }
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
  const whole = !missing || data.medals.includes('diary');      // new papers may come to the house later: the last page stays open for whoever had it
  off($('spreadBack'), spread === 0); $('spreadBack').setAttribute('aria-label', t('pagePrev')); off($('spreadNext'), end); $('spreadNext').setAttribute('aria-label', t('pageNext'));
  text('spreadName', end ? t('lastPage') : `${t('chapter' + spread)} · ${got}/${of}`);
  text('spreadArt', end ? (whole ? '🌌' : '') : got === of ? ART[spread] : '');
  const lines = end ? (whole ? t('pageEnd') : []) : t('page' + spread).slice(0, got);
  $('spread').replaceChildren(...lines.map(line => Object.assign(document.createElement('p'), { textContent: line })));
  text('spreadSay', end ? (whole ? '' : t.count('pagesToGo', missing)) : !left.length ? '' : isOpen(spread) ? t('pagesIn') : t('pagesShut'));
  $('spreadRooms').replaceChildren(...(end || !isOpen(spread) ? [] : left).map(i => {
    const b = document.createElement('button'), c = spread; b.textContent = t('roomN', { n: i + 1 }); b.onclick = () => playRoom(c, i); return b;
  }));
}

// ---- options ----
// The early word is turned off: what it said is taken away too.
function hush() { game.lost = null; for (const s of game.trail) s.lost = s.told = false; if (!game.ask) say(''); }
function drawOptions() {
  armed = null; apply(); music.draw(); $('quit').hidden = from !== 'game'; text('quit', t(game?.mode === 'walk' ? 'endWalk' : 'leave')); $('keepWalk').hidden = from !== 'game' || game?.mode !== 'walk';
  const box = $('prefs'); box.replaceChildren();
  for (const [id, values] of [['peek', ['on', 'off']], ['ask', ['on', 'off']], ['stuck', ['on', 'off']], ['motion', ['full', 'still']], ['sound', ['on', 'off']], ...(can3d ? [['picture', ['3d', 'paper']]] : [])]) {
    const now = id === 'picture' ? (paper ? 'paper' : '3d') : set.get(id);
    const row = document.createElement('div'), label = document.createElement('span'); label.textContent = t('set_' + id) + ':'; row.append(label);
    for (const v of values) {
      const b = document.createElement('button'); b.textContent = t(id === 'picture' ? 'pic_' + v : v); b.setAttribute('aria-pressed', String(now === v));
      if (now === v) b.classList.add('primary');
      b.onclick = () => { set.set(id, v); if (id === 'picture') choosePicture(v); if (view) view.still = !moving(); if (moving()) delete document.body.dataset.still; else document.body.dataset.still = '1'; keepFocus(['prefs'], drawOptions); if (from === 'game') { if (id === 'stuck' && v === 'off' && !cur().out) hush(); draw(true); } };
      row.append(b);
    }
    box.append(row);
  }
}

// ---- build a room ----
const PIECES = '.#KSDdw*Aagpm123', SIGN = { moth: 'w', gem: 'v', lamp: 'a', gate: 'g', beam: '1', mirror: 'm' };
const pieceName = c => ({ K: 'you', S: 'shade' }[c] || NAME[c]);
// A piece as a small picture in the colours of the board. The pictures are in style.css, one for each letter.
function icon(c) { const el = document.createElement('i'); el.className = 'ic'; el.setAttribute('data-p', c); el.setAttribute('aria-hidden', 'true'); return el; }
const FIRST = 22;
let plot = null, piece = '#', good = '', goodMoves = 0;
function edited(change) { change(); good = ''; data.draft = plotText(plot); persist(true); keepFocus(['palette', 'plot', 'sizes'], drawBuild); }
function drawBuild() {
  apply();
  plot ||= (data.draft && plotFrom(data.draft)) || plotFrom(SAMPLE);
  const pal = $('palette'); pal.replaceChildren();
  for (const c of PIECES) {
    const b = document.createElement('button'); b.append(icon(c)); b.setAttribute('aria-pressed', String(piece === c)); b.setAttribute('aria-label', named(pieceName(c)));
    b.onclick = () => { piece = c; keepFocus(['palette'], drawBuild); }; pal.append(b);
  }
  // The first visit has one thing to do: a wall on this square makes the sample room longer, and Test then says so.
  const first = !data.draft && !data.made;
  text('buildIntro', t(first ? 'buildFirst' : good ? 'buildDone' : data.made ? 'buildIntro' : 'buildThen'));
  $('test').classList.toggle('primary', !good); $('buildPlay').classList.toggle('primary', !!good);
  text('pieceSay', t('p_' + pieceName(piece)));
  const el = $('plot'); el.replaceChildren(); el.style.gridTemplateColumns = `repeat(${plot.w}, 1fr)`;
  cells(plot).forEach((c, i) => {
    const b = document.createElement('button'); b.append(icon(c)); b.className = first && i === FIRST && c === '.' ? 'glow' : ''; b.setAttribute('aria-label', t('srCell', { r: (i / plot.w | 0) + 1, c: i % plot.w + 1, name: named(pieceName(c)) }));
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
  text('buildSay', good ? t.count('buildOk', goodMoves) : '');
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
    if (good) $('buildPlay').scrollIntoView?.({ block: 'end' });
    text('buildSay', [need ? t('buildNeed') : good ? t.count('buildOk', hit.room.best) : hit.capped ? t('buildBig') : `${t('buildNo')} ${t(whyNone(textOf))}`, ...news].join(' · '));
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
  if ((screen === 'menu' && art || screen === 'game' || (screen === 'end' && document.body.dataset.board)) ) view?.frame(dt);
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
addEventListener('resize', () => { view?.fit(); });
// The board gives way to the bar of a lost room and to a second line of marks.
if (globalThis.ResizeObserver) new ResizeObserver(() => { if (screen === 'game') view?.fit(); }).observe($('board'));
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
