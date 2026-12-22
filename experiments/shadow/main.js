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
import { dailyText } from './daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { shareText } from '../kit/share.js';
import { sound, musicSwitch } from '../kit/audio.js';
import { fnv1a, mulberry32, askedDay } from '../kit/seed.js';
import { parse, start, step, solve, stars, happy, ACTS, WAIT, GO } from './sim.js';
import { CHAPTERS, WALK } from './rooms.js';
import { tables, lineFor } from './words.js';
import { stage } from './view.js';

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
const kept = auto ? null : readJson(KEY);
const data = { v: 1, rooms: {}, days: {}, walk: 0, made: 0, stickers: [], medals: [], draft: '', ...(kept?.v === 1 ? kept : {}) };
for (const k of ['rooms', 'days']) if (!data[k] || typeof data[k] !== 'object') data[k] = {};
for (const k of ['stickers', 'medals']) if (!Array.isArray(data[k])) data[k] = [];
let warned = false;
function persist() { if (!auto && !writeJson(KEY, data) && !warned) { warned = true; text('warning', t('storage')); $('warning').hidden = false; } }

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
// A room with no limit of its own (a friend's, a built one, a walk room) gets one from the solver.
function ready(textOf, bond) {
  const room = parse(textOf);
  if (bond !== undefined) room.bond = bond;
  if (!room.limit || !room.par || bond !== undefined) {
    const path = solve(room, start(room), step, 60000).path;
    if (!path) return null;
    room.best = path.length; room.par = path.length + 1; room.limit = path.length + Math.max(3, Math.ceil(path.length * .35));
  }
  return room;
}

// ---- screens ----
let view = null, screen = 'menu', from = 'menu';
try { view = stage($('stage')); } catch (error) { console.error(error); text('warning', t('nogl')); $('warning').hidden = false; }
const show = screens(['menu', 'rooms', 'game', 'end', 'book', 'build', 'options'], page => {
  screen = document.body.dataset.screen = page; window.scrollTo(0, 0);
  if (page === 'game') requestAnimationFrame(() => view?.fit());
});
for (const b of document.querySelectorAll('.backBtn')) b.onclick = () => (from === 'game' && screen === 'options' ? show('game') : menu());

function menu() {
  apply(); document.title = t('title');
  langLabel($('language'), lang()); music.draw();
  const [c, i] = nextUp(), fresh = !Object.keys(data.rooms).length;
  text('play', fresh ? t('play') : `${t('play')} · ${t('chapter' + c)} ${i + 1}`);
  const day = today();
  text('toDaily', t('daily') + (data.days[day] ? ' ✓' : ''));
  text('totals', totalStars() ? t('total', { a: totalStars(), b: allStars }) + (data.walk ? ' · ' + t('walkBest', { n: data.walk }) : '') : '');
  from = 'menu'; show('menu');
}
$('language').onclick = () => { setLang(targetOf(lang())); menu(); };
$('play').onclick = () => { const [c, i] = nextUp(); playRoom(c, i); };
$('toRooms').onclick = () => { drawRooms(); show('rooms'); };
$('toDaily').onclick = () => playDaily();
$('toWalk').onclick = () => startWalk();
$('toBuild').onclick = () => { drawBuild(); show('build'); };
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
        b.setAttribute('aria-label', `${t('chapter' + c)} ${i + 1}, ${t('stars', { n: got })}`);
        b.onclick = () => playRoom(c, i);
        doors.append(b);
      });
      el.append(doors);
    }
    box.append(el);
  });
}

// ---- a room in play ----
let game = null;     // { mode, room, id, trail, label, tip, hinted, c, i, day, walk }
const cur = () => game.trail[game.trail.length - 1];
const free = () => ({ ...game.room, limit: 0 });
const TIPS = { '0/0': 'tip0', '0/1': 'tip1', '1/0': 'tipWish', '1/1': 'tipPush', '3/0': 'tipSwitch', '4/0': 'tipGate', '5/0': 'tipBeam', '6/0': 'tipMirror' };

function begin(g) {
  game = { trail: [start(g.room)], hinted: false, pushes: 0, ...g };
  snd.unlock();
  view?.load(game.room); if (view) { view.still = set.get('motion') === 'still'; view.hat = set.get('hat'); }
  rec?.start({ ...set.snapshot(), ...music.snapshot(), mode: game.mode, room: game.id, label: game.label });
  from = 'game'; show('game');
  say(game.tip ? t(game.tip) : t('goal'), 'tip');
  draw(true);
}
function playRoom(c, i) {
  const r = chapters[c][i];
  begin({ mode: 'rooms', room: parse(r.text), id: r.id, c, i, label: `${t('chapter' + c)} · ${t('roomN', { n: i + 1 })}`, tip: TIPS[`${c}/${i}`] });
}
function playDaily() {
  const day = today(), textOf = dailyText(day);
  begin({ mode: 'daily', room: parse(textOf), id: idOf(textOf), day, label: t('dailyFor', { day: t.day(day) }) });
}
function playMade(textOf, mode) {
  const room = ready(textOf);
  if (!room) return false;
  begin({ mode, room, id: idOf(textOf), label: t(mode === 'friend' ? 'friendRoom' : 'yours') });
  return true;
}
function startWalk() {
  const rand = mulberry32((Date.now() ^ (Math.random() * 2 ** 31)) >>> 0);
  walkRoom({ n: 0, candle: 12, bond: 2, rand, used: new Set() });
}
function walkRoom(walk) {
  // Harder rooms come later. Her trust carries, so each room is checked for the trust she has now.
  for (let tries = 0; tries < 40; tries++) {
    const span = Math.min(WALK.length, 12 + walk.n * 6), k = Math.max(0, span - 18) + (walk.rand() * Math.min(18, span) | 0);
    if (walk.used.has(k) && tries < 30) continue;
    const room = ready(WALK[k], walk.bond);
    if (!room) continue;
    walk.used.add(k); room.limit = 0; walk.candle += room.best;
    begin({ mode: 'walk', room, id: idOf(WALK[k]), walk, label: t('walkRoom', { n: walk.n + 1 }), tip: walk.n ? null : 'walkIntro' });
    return;
  }
  menu();
}

function say(line, kind = '') { const el = $('say'); el.textContent = line; el.className = kind; }
function pick(key, n) { const v = t(key); return Array.isArray(v) ? v[n % v.length] : v; }
function emote(mark) {
  const el = $('emote');
  if (!mark || !view) { el.hidden = true; return; }
  const [x, y] = view.spot(cur().s); el.style.left = x + 'px'; el.style.top = y + 'px'; el.textContent = mark; el.hidden = false;
  clearTimeout(emote.timer); emote.timer = setTimeout(() => { el.hidden = true; }, 1400);
}
const pips = (n, of) => '●'.repeat(n) + '○'.repeat(of - n);
function draw(snap) {
  const st = cur(), room = game.room;
  text('eyebrow', game.label);
  const leftN = game.mode === 'walk' ? game.walk.candle - st.t : room.limit - st.t;
  text('movesLeft', game.mode === 'walk' ? t('candle', { n: leftN }) : t('left', { n: leftN }));
  text('parNote', game.mode === 'walk' ? '' : t('par', { n: room.par }));
  $('bond').innerHTML = ''; $('bond').append('♥ ', Object.assign(document.createElement('b'), { textContent: pips(st.bond, 3) }), ' ' + t('bond' + st.bond));
  $('bond').title = t('bondTip' + st.bond);
  $('pat').innerHTML = '';
  if (st.pat < 4) $('pat').append(t('pat') + ' ', Object.assign(document.createElement('b'), { textContent: pips(st.pat, 3) }));
  $('pat').hidden = st.pat > 3; $('flip').hidden = !st.mir;
  $('undo').disabled = game.trail.length < 2 || game.mode === 'walk';
  // What she would do for each button, straight from the rules.
  const peek = set.get('peek') === 'on';
  for (const b of document.querySelectorAll('#pad [data-act]')) {
    const act = +b.dataset.act, mark = b.querySelector('i'); b.classList.remove('lit');
    let sign = '', cls = '';
    if (peek && !st.out) {
      const last = step(free(), { ...st, last: undefined }, act).last;
      if (last.action === 'shade') { sign = '!'; cls = 'no'; }
      else if (last.action === 'wish') { sign = '➜'; cls = 'own'; }
      else if (act < 4 && last.action === 'stay' && last.asked === 'copy') { sign = '✕'; cls = 'no'; }
      else if (act === GO && last.action !== 'wish') { sign = '✕'; cls = 'no'; }
    }
    mark.textContent = sign; mark.className = cls;
  }
  view?.show(st, snap);
}

function act(a) {
  if (!game || screen !== 'game' || cur().out) return;
  const before = cur(), st = step(game.mode === 'walk' ? free() : game.room, { ...before, last: undefined }, a);
  if (game.mode === 'walk' && !st.out && game.walk.candle - st.t <= 0) st.out = 'lost';
  game.trail.push(st);
  const last = st.last, key = lineFor(last, before, st);
  if (last.pushed) game.pushes++;
  rec?.event('move', { a, t: st.t, did: last.action, verdict: last.verdict, reason: last.reason, bond: st.bond, pat: st.pat });
  if (key) say(pick(key, st.t), 'her'); else if (game.trail.length === 2) say('');
  if (last.got >= 0) { cue.got(); emote('♥'); }
  else if (last.verdict === 'refused' || last.verdict === 'modified') { cue.no(); emote('✕'); }
  else if (last.verdict === 'deferred') { cue.own(); emote('!'); }
  else if (before.lamps !== st.lamps || before.gate !== st.gate) cue.click();
  else cue.step();
  draw();
  if (st.out) return setTimeout(finish, auto ? 0 : 650);
  if (set.get('stuck') === 'on' && game.mode !== 'walk') setTimeout(() => {
    if (cur() !== st) return;
    const out = solve(game.room, { ...st, last: undefined }, step, 8000);
    if (out.capped) return;                    // too big to be sure: say nothing
    if (!out.path || out.path.length > game.room.limit - st.t) { say(t('stuckSay'), 'her'); rec?.event('stuck', { t: st.t }); }
  }, 0);
}
function undo() {
  if (game.trail.length < 2 || game.mode === 'walk') return;
  game.trail.pop(); cue.undo(); rec?.event('undo', { t: cur().t }); say(''); draw(true);
}
function restart() {
  if (game.mode === 'walk') return;
  game.trail.length = 1; game.pushes = 0; game.hinted = false; rec?.event('restart', {}); say(game.tip ? t(game.tip) : '', 'tip'); draw(true);
}
function hint() {
  const st = cur(), out = solve(game.room, { ...st, last: undefined }, step, 60000), path = out.path;
  game.hinted = true; rec?.event('hint', { t: st.t, ok: !!path });
  if (!path && out.capped) return say(t('hintNone'), 'her');
  if (!path || (game.mode !== 'walk' && path.length > game.room.limit - st.t)) return say(t('stuckSay'), 'her');
  say(t('hintSay', { dir: t('dir' + path[0]) }), 'her');
  document.querySelector(`#pad [data-act="${path[0]}"]`).classList.add('lit');
}
for (const b of document.querySelectorAll('#pad [data-act]')) b.onclick = () => act(+b.dataset.act);
$('undo').onclick = undo; $('restart').onclick = restart; $('hint').onclick = hint;
$('leave').onclick = () => { from = 'game'; drawOptions(); show('options'); };
$('quit').onclick = () => { rec?.end('left', { t: cur().t }); game = null; menu(); };
addEventListener('keydown', e => {
  if (onControl(e) || screen !== 'game' || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase(), map = { arrowup: 0, w: 0, arrowright: 1, d: 1, arrowdown: 2, s: 2, arrowleft: 3, a: 3, ' ': WAIT, '.': WAIT, g: GO, enter: GO };
  if (k in map) { e.preventDefault(); act(map[k]); } else if (k === 'z' || k === 'backspace') undo(); else if (k === 'r') restart(); else if (k === 'h') hint();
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
const STICKER = ['star', 'moth', 'moth', 'lamp', 'gate', 'light', 'mirror', 'attic'];
const ICON = { moth: '🦋', star: '⭐', lamp: '💡', gate: '🗝️', light: '🗼', mirror: '🪞', attic: '🏠', daily: '☀️', walk: '🕯️', build: '🧱',
  first: '🌙', kind: '🤝', sharp: '🎯', floor: '🚪', house: '🏡', walk5: '👣', daily3: '📅', maker: '🛠️', none: '🚫', cap: '🧢', bow: '🎀', crown: '👑' };
function award(list, name, kind, out) { if (!list.includes(name)) { list.push(name); out.push(t(kind, { name: t((kind === 'sticker' ? 's_' : 'm_') + name) })); } }
function prizes() {
  const out = [], rooms = Object.values(data.rooms);
  if (rooms.length) award(data.medals, 'first', 'medal', out);
  if (rooms.filter(r => r.k).length >= 5) award(data.medals, 'kind', 'medal', out);
  if (rooms.filter(r => r.s >= 2 && r.p).length >= 10) award(data.medals, 'sharp', 'medal', out);
  chapters.forEach((list, c) => { if (list.some(r => data.rooms[r.id]?.h)) award(data.stickers, STICKER[c], 'sticker', out); });
  if (chapters.some((list, c) => solvedIn(c) === list.length)) award(data.medals, 'floor', 'medal', out);
  if (chapters.every((list, c) => solvedIn(c) === list.length)) award(data.medals, 'house', 'medal', out);
  const days = Object.keys(data.days).length;
  if (days) award(data.stickers, 'daily', 'sticker', out);
  if (days >= 3) award(data.medals, 'daily3', 'medal', out);
  if (data.walk >= 3) award(data.stickers, 'walk', 'sticker', out);
  if (data.walk >= 5) award(data.medals, 'walk5', 'medal', out);
  if (data.made) { award(data.stickers, 'build', 'sticker', out); award(data.medals, 'maker', 'medal', out); }
  return out;
}
function finish() {
  const st = cur(), room = game.room, won = st.out === 'won';
  if (game.mode === 'walk') {
    if (won) { game.walk.n++; game.walk.candle -= st.t; game.walk.bond = st.bond; cue.won(); rec?.end('won', { t: st.t, n: game.walk.n }); return walkRoom(game.walk); }
    data.walk = Math.max(data.walk, game.walk.n);
  }
  let n = stars(room, st) - (st.out === 'won' && game.hinted && st.t <= room.par ? 1 : 0), fresh = false;
  const isHappy = won && happy(room, st);
  if (won && game.mode === 'rooms') {
    const old = data.rooms[game.id];
    fresh = !!old && st.t < old.m;
    const rec0 = { m: Math.min(st.t, old?.m || 999), p: old?.p || (st.t <= room.par && !game.hinted), h: old?.h || isHappy, k: old?.k || !game.pushes };
    data.rooms[game.id] = { s: 1 + (rec0.p ? 1 : 0) + (rec0.h && room.hap !== 0 ? 1 : 0), ...rec0 };   // stars add up over tries
  }
  if (won && game.mode === 'daily' && !data.days[game.day]) data.days[game.day] = { s: n, m: st.t };
  if (won && game.mode === 'rooms') n = data.rooms[game.id].s;
  const news = prizes(); persist();
  rec?.end(won ? 'won' : 'lost', { t: st.t, stars: n, pushes: game.pushes, hinted: game.hinted, undos: 0, walk: game.walk?.n });
  (won ? cue.won : cue.lost)();
  text('outcome', game.mode === 'walk' ? t('walkEnd', { n: game.walk.n }) : t(won ? 'won' : 'lost'));
  const max = room.hap === 0 ? 2 : 3;
  text('starRow', game.mode === 'walk' ? '🕯️' : '★'.repeat(won ? n : 0) + '☆'.repeat(max - (won ? n : 0)));
  const list = $('starList'); list.replaceChildren();
  if (won && game.mode !== 'walk') [[true, t('star1')], [game.mode === 'rooms' ? data.rooms[game.id].p : st.t <= room.par && !game.hinted, t('star2', { n: room.par }) + (game.hinted ? ' · ' + t('noHint') : '')], [game.mode === 'rooms' ? data.rooms[game.id].h : isHappy, t('star3')]].slice(0, max).forEach(([ok, label]) => {
    const li = document.createElement('li'); li.textContent = (ok ? '★ ' : '☆ ') + label; li.className = ok ? 'yes' : ''; list.append(li);
  });
  text('report', game.mode === 'walk' ? t('walkBest', { n: data.walk }) : won ? t('moves', { n: st.t }) + (fresh ? ' · ' + t('newBest') : '') : t('lostWhy'));
  text('prizes', news.join(' · '));
  const more = game.mode === 'rooms' && won && following();
  text('forward', more ? t('next') : won || game.mode === 'walk' ? t('menu') : t('again'));
  $('forward').onclick = more ? () => playRoom(...more) : won || game.mode === 'walk' ? menu : again;
  $('again').hidden = game.mode === 'walk' || !won; $('endMenu').hidden = won && !more || game.mode === 'walk';
  $('shareDay').hidden = !(won && game.mode === 'daily');
  tomorrow('#tomorrow', { on: game.mode === 'daily', zone: 'utc', day: game.day, lang });
  show('end');
  if (auto) document.body.dataset.done = String((+document.body.dataset.done || 0) + 1);
}
function following() {
  const { c, i } = game;
  if (i + 1 < chapters[c].length) return [c, i + 1];
  return c + 1 < chapters.length && isOpen(c + 1) ? [c + 1, 0] : null;
}
function again() { const g = game; begin({ mode: g.mode, room: g.room, id: g.id, c: g.c, i: g.i, day: g.day, label: g.label, tip: g.tip }); }
$('again').onclick = again; $('endMenu').onclick = menu;
$('shareDay').onclick = async () => {
  const d = data.days[game.day]; if (!d) return;
  const out = await shareText(`${t('title')} · ${t.day(game.day)}\n${'★'.repeat(d.s)}${'☆'.repeat(3 - d.s)} · ${t('moves', { n: d.m })}\n${location.origin}/shadow/`);
  if (out === 'copied') text('shareDay', t('copied'));
};

// ---- scrapbook ----
function tile(icon, label, have, tag = 'div') {
  const el = document.createElement(tag); el.className = have ? 'have' : 'not';
  el.append(Object.assign(document.createElement('b'), { textContent: icon }), label); return el;
}
function drawBook() {
  text('bookTotal', t('total', { a: totalStars(), b: allStars }));
  $('stickers').replaceChildren(...['moth', 'star', 'lamp', 'gate', 'light', 'mirror', 'attic', 'daily', 'walk', 'build'].map(s => tile(ICON[s], t('s_' + s), data.stickers.includes(s))));
  $('medals').replaceChildren(...['first', 'kind', 'sharp', 'floor', 'house', 'walk5', 'daily3', 'maker'].map(m => tile(ICON[m], t('m_' + m), data.medals.includes(m))));
  $('hats').replaceChildren(...HATS.map(([h, need]) => {
    const have = totalStars() >= need, b = tile(ICON[h], have ? t('hat_' + h) : t('hatNeed', { n: need }), have, 'button');
    b.disabled = !have; b.setAttribute('aria-pressed', String(set.get('hat') === h));
    b.onclick = () => { set.set('hat', h); if (view) view.hat = h; drawBook(); };
    return b;
  }));
}

// ---- options ----
function drawOptions() {
  apply(); music.draw(); $('quit').hidden = from !== 'game';
  const box = $('prefs'); box.replaceChildren();
  for (const [id, values] of [['peek', ['on', 'off']], ['stuck', ['on', 'off']], ['motion', ['full', 'still']], ['sound', ['on', 'off']]]) {
    const row = document.createElement('div'), label = document.createElement('span'); label.textContent = t('set_' + id) + ':'; row.append(label);
    for (const v of values) {
      const b = document.createElement('button'); b.textContent = t(v); b.setAttribute('aria-pressed', String(set.get(id) === v));
      if (set.get(id) === v) b.classList.add('primary');
      b.onclick = () => { set.set(id, v); if (view) view.still = set.get('motion') === 'still'; drawOptions(); if (game) draw(true); };
      row.append(b);
    }
    box.append(row);
  }
}

// ---- build a room ----
const PIECES = [['.', '·'], ['#', '■'], ['K', '🧒'], ['S', '👤'], ['D', '🚪'], ['d', '🌑'], ['w', '🦋'], ['*', '☀️'], ['A', '🔴'], ['a', '💡'], ['g', '🚧'], ['p', '🔵'], ['m', '🪞'], ['1', '1'], ['2', '2'], ['3', '3']];
const ONE = 'KSDdwAp';
const plot = { w: 5, h: 5, cells: [], piece: '#', good: '' };
function plotText() { const rows = []; for (let y = 0; y < plot.h; y++) rows.push(plot.cells.slice(y * plot.w, (y + 1) * plot.w).join('')); return rows.join('/') + ';b2'; }
function plotFrom(textOf) {
  try { const r = parse(textOf); if (r.w > 7 || r.h > 8) return false; plot.w = r.w; plot.h = r.h; plot.cells = [...r.g]; return true; } catch { return false; }
}
function resize(w, h) {
  const old = plot.cells, ow = plot.w; plot.cells = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) plot.cells.push(x < ow && y * ow + x < old.length && y < old.length / ow ? old[y * ow + x] : '.');
  plot.w = w; plot.h = h;
}
function drawBuild() {
  apply();
  if (!plot.cells.length && !(data.draft && plotFrom(data.draft))) plotFrom('K..../.#.*./..w../.*.#./S..dD;b2');
  const pal = $('palette'); pal.replaceChildren();
  for (const [c, icon] of PIECES) {
    const b = document.createElement('button'); b.textContent = icon; b.setAttribute('aria-pressed', String(plot.piece === c)); b.setAttribute('aria-label', c);
    b.onclick = () => { plot.piece = c; drawBuild(); }; pal.append(b);
  }
  const el = $('plot'); el.replaceChildren(); el.style.gridTemplateColumns = `repeat(${plot.w}, 1fr)`;
  plot.cells.forEach((c, i) => {
    const b = document.createElement('button'); b.textContent = c === '.' || c === '#' ? '' : PIECES.find(p => p[0] === c)[1];
    b.className = c === '#' ? 'wall' : '*a123'.includes(c) ? 'light' : ''; b.setAttribute('aria-label', `${i % plot.w + 1},${(i / plot.w | 0) + 1} ${c}`);
    b.onclick = () => {
      if (ONE.includes(plot.piece)) plot.cells = plot.cells.map(x => (x === plot.piece ? '.' : x));
      plot.cells[i] = plot.cells[i] === plot.piece ? '.' : plot.piece;
      plot.good = ''; data.draft = plotText(); persist(); drawBuild();
    };
    el.append(b);
  });
  text('sizeW', `${t('buildSize')} ↔ ${plot.w}`); text('sizeH', `${t('buildSize')} ↕ ${plot.h}`);
  $('buildPlay').disabled = $('buildShare').disabled = !plot.good;
  if (!plot.good) text('buildSay', '');
}
$('sizeW').onclick = () => { resize(plot.w >= 7 ? 3 : plot.w + 1, plot.h); plot.good = ''; drawBuild(); };
$('sizeH').onclick = () => { resize(plot.w, plot.h >= 8 ? 3 : plot.h + 1); plot.good = ''; drawBuild(); };
$('test').onclick = () => {
  const textOf = plotText(); let room = null, need = false;
  try { room = ready(textOf); } catch { need = true; }
  plot.good = room ? textOf : '';
  if (room && !data.made) { data.made = 1; prizes(); persist(); }
  rec?.event('build', { ok: !!room, n: room?.best || 0, size: plot.w * plot.h });
  drawBuild();
  text('buildSay', need ? t('buildNeed') : room ? t('buildOk', { n: room.best }) : t('buildNo'));
};
$('buildPlay').onclick = () => { if (plot.good) playMade(plot.good, 'build'); };
$('buildShare').onclick = async () => {
  const out = await shareText(`${location.origin}/shadow/?room=${encodeURIComponent(plot.good)}`);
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
if (friend && friend.length <= 140 && /^[#.KSDdwv*aAbBgpm123/]+(;[bplr\d]+)?$/.test(friend)) {
  let ok = false; try { const r = parse(friend); const opts = (friend.split(';')[1] || '').match(/[bp][0-3]/g) || []; ok = r.w <= 7 && r.h <= 8 && playMade(friend.split(';')[0] + ';' + (opts.join('') || 'b2'), 'friend'); } catch { ok = false; }
  if (!ok) { text('warning', t('buildNo')); $('warning').hidden = false; }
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
      const path = solve(game.room, { ...cur(), last: undefined }, step, 60000).path;
      document.querySelector(`#pad [data-act="${path[0]}"]`).click();
    }
    setTimeout(tick, 40);
  };
  setTimeout(tick, 100);
}
