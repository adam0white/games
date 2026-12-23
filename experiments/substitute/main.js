import { lab } from '../kit/lab.js';
import { words } from '../kit/i18n.js';
import { langLabel, targetOf } from '../kit/lang.js';
import { readJson, writeJson } from '../kit/save.js';
import { screens } from '../kit/screens.js';
import { settings } from '../kit/settings.js';
import { onLeave, onControl, isPauseKey } from '../kit/pause.js';
import { playZoom } from '../kit/zoom.js';
import { hubLink } from '../kit/home.js';
import { utcDay } from '../kit/daily.js';
import { tomorrow } from '../kit/tomorrow.js';
import { start, save, replay, play, council, swap, advance, orders, step, wanting, points,
  canScore, theyScore, teams, season, traitList, LANES, TOP, CLOCK } from './sim.js';
import { names, squad, HEARTS } from './people.js';
import { gone as cannotSolve } from './bots.js';
import { load, dropped, canPlay, nextPlace, aimOf, lists, solvedIn, winOpen, canSolve, firstLeft, nextPiece, merge, slotOf, bank, cupList, preset, restFree, keepCalls, heartChanges, flight, lastFlight, past, mayGo, oldDay, tipFor, backTipFor, dropLane,
  nextMatch, placeOf, secondLeg, SIDES, PLACES, talks, giveTalk, dareOf, dareShort } from './club.js';
import { pitch, spot, hair, kits, theirs } from './pitch.js';
import { tables, speech, callName, cardLabel, clockWarn, sceneText } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const Cap = s => s[0].toUpperCase() + s.slice(1);
const heartsOf = n => '♥'.repeat(n) + '♡'.repeat(HEARTS - n);
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); e.textContent = content; if (cls) e.className = cls; return e; };
const auto = new URLSearchParams(location.search).get('auto') === '1';
const { t, lang, setLang, apply } = words(tables);
playZoom({ surface:null });
const rec = auto ? null : lab('substitute', { lang, version:'4', notice:'a' });
rec?.notice($('notice'));
rec?.toggle($('record'));
hubLink('#more', { lang });
hubLink('#moreEnd', { lang });

// ----- the club: one save -----
const KEY = 'substitute:club';
const kitAt = { 'sun':0, 'coral':1, 'mint':2, 'violet':4, 'snow':6 };   // trophies needed
const stored = auto ? null : readJson(KEY);
let data = load(stored), stuck = false;
function warning(id) { text('warning', t(id)); $('warning').hidden = false; }
// Another tab may have moved the club on: read it again before every change, then write the whole.
function sync() { const now = auto ? null : readJson(KEY); if (now?.v === 1) data = merge(data, load(now), stuck); }
function update(change) {
  sync();
  const out = change(data);
  if (!auto) { stuck = !writeJson(KEY, data); if (stuck) warning('storage'); }
  return out;
}
addEventListener('storage', event => {
  if (auto || event.key !== KEY) return;
  sync();
  if (screen === 'menu') menu(); else if (screen === 'squad') room(); else if (screen === 'dressing') { if (data.talk) dressing(); else menu(); }
});

const prefs = { sound:['on','off'], motion:['full','still'], pace:['calm','quick'], arrows:['bold','thin'], kit:Object.keys(kits) };
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'still' : 'full';
const set = settings('substitute', {
  sound:{ values:prefs.sound, def:'on' }, motion:{ values:prefs.motion, def:calm, live:true },
  pace:{ values:prefs.pace, def:'calm' }, arrows:{ values:prefs.arrows, def:'bold' }, kit:{ values:prefs.kit, def:'sun' },
}, { rec });
const { cue, snd, music } = audio(() => !auto && set.get('sound') === 'on', rec, lang);
let view;
try { view = pitch($('pitch')); } catch (error) { console.error(error); }
$('board').classList.toggle('flat', !view);

// ----- screens -----
let screen, previous, mode = 'season', level = nextPlace(data), piece = 0;
let state, sub, armed, calls, kept, sel, said, base, anim, before = null, award = [];
let still = null, dirty = true, goAt = -Infinity, sure = false;      // the picture kept for the end card; the pitch needs drawing; the last play or start; Start new was pressed once
let over = false;                                                      // this puzzle cannot be solved any more, and the page has said so
let teaching = false, seen = [], tip = '', coverLane = -1, lastLine = null;          // the first match's tips; the last play in words, when nothing moved
const stir = () => { dirty = true; };
// Redraws replace the pressed button. This puts the focus on the new one, or on `other` when it is gone.
function keep(draw, other) {
  const id = document.activeElement?.id, was = screen;
  draw();
  if (!id || screen !== was) return;
  const free = x => { const e = $(x); return e && !e.disabled && !e.closest('[hidden]') ? e : null; };
  const to = free(id) || free(other);
  if (to && document.activeElement !== to) to.focus({ preventScroll:true });
}
const headings = { menu:'title', game:'title', options:'optionsTitle', squad:'squadTitle', end:'outcome', dressing:'title', ending:'title' };
const show = screens(['menu','options','game','end','squad','dressing','ending'], page => {
  const moved = screen && screen !== page;
  screen = document.body.dataset.screen = page;
  $('language').hidden = page !== 'menu';
  $('clock').hidden = true;      // a play shows it again
  $('pause').hidden = !['menu', 'game'].includes(page);
  text('pause', t(page === 'menu' ? 'options' : 'pause'));
  stir();
  if (!moved) return;
  window.scrollTo(0, 0);
  $(headings[page]).focus({ preventScroll:true });
});
const motion = () => !auto && set.get('motion') === 'full' && view;
const teamName = s => t(teams[s.team].id);
const rematch = place => place >= SIDES ? t('rematch') + ' ' : '';
const who = (s, l) => names[s.on[l]];
const cupCount = () => data.cups.length;
const starred = place => data.stars.includes(teams[season[place % SIDES]].id);
// The challenge of a rematch: what to do for its star, or the star that is already there.
const starLine = place => starred(place) ? '★ ' + t(dareOf(place)) : t('forStar', { what:t(dareOf(place)) });
const placeIn = n => lists[aimOf(n)].indexOf(n);
const pieceTitle = n => t(aimOf(n) === 'win' ? 'backName' : 'pieceName', { n:placeIn(n) + 1 });

function fresh() {
  sync();
  if (mode === 'daily') return start({ day:utcDay() });
  if (mode === 'pieces') return start({ puzzle:piece });
  return start(nextMatch(data, level));
}
const menu = (note = '') => keep(() => drawMenu(note), document.activeElement?.id === 'next' ? 'prev' : 'next');
function drawMenu(note) {
  show('menu');
  apply();
  document.title = t('title');
  langLabel($('language'), lang());
  music.draw();
  anim = still = null;
  state = base = fresh();
  sub = armed = null;
  said = null;
  sure = false;
  sel = -1;
  text('title', t('title'));
  text('eyebrow', t('subtitle'));
  for (const id of ['season','pieces','daily']) pressed($(id), mode === id);
  $('prev').hidden = $('next').hidden = mode === 'daily';
  const locked = mode === 'season' ? !canPlay(data, level) : mode === 'pieces' && !canSolve(data, piece);
  // The second list shows once it is open, so a new player's menu stays as it is.
  $('lists').hidden = mode !== 'pieces' || !winOpen(data);
  if (mode === 'season') {
    $('prev').disabled = level === 0;
    $('next').disabled = level === (secondLeg(data) ? PLACES : SIDES) - 1;
    text('where', rematch(level) + (level % SIDES + 1) + ' / ' + SIDES + ' · ' + teamName(state));
    const id = teams[state.team].id, again = level >= SIDES, b = data.best[id + (again ? ':2' : '')];
    text('problem', locked ? t('locked') : (again ? t('rematchInfo') + ' ' + (data.stars.includes(id) ? '★ ' : '☆ ') + t(dareOf(level)) : t(id + 'Info')) + (b ? ' ' + t('best', { n:b }) : ''));
  } else if (mode === 'pieces') {
    const aim = aimOf(piece), all = lists[aim];
    text('listScore', t('listScore', { n:solvedIn(data, 'score'), m:lists.score.length }));
    text('listWin', t('listWin', { n:solvedIn(data, 'win'), m:lists.win.length }));
    pressed($('listScore'), aim === 'score');
    pressed($('listWin'), aim === 'win');
    $('prev').disabled = piece === all[0];
    $('next').disabled = piece === all.at(-1);
    text('where', pieceTitle(piece) + ' / ' + all.length);
    text('problem', locked ? t('locked') : t(aim === 'win' ? 'backGoal' : 'pieceGoal', { n:state.limit }) + (data.solved.includes(piece) ? ' ✓ ' + t('solved') : ''));
  } else {
    text('where', state.day + ' UTC · ' + teamName(state));
    const b = data.best['day:' + state.day];
    text('problem', (note === 'newDay' ? t(note) + ' ' : '') + t('dailyInfo') + (b ? ' ' + t('best', { n:b }) : ''));
  }
  if (note === 'changed' || note === 'half') text('problem', t(note));
  $('play').disabled = locked;
  // A match left half-way waits in its own mode. Resume says which one it is.
  const open = data.open[mode];
  $('resume').hidden = !open;
  $('resume').classList.toggle('primary', Boolean(open));
  $('play').classList.toggle('primary', !open);
  if (open) {
    text('play', t('startNew'));
    text('resume', t('resume') + ' · ' + (open.day ? open.day : open.puzzle >= 0 && lists.score.concat(lists.win).includes(open.puzzle) ? pieceTitle(open.puzzle) : (open.leg === 2 ? t('rematch') + ' ' : '') + t(teams[open.team]?.id ?? 'season')));
  }
  $('toast').hidden = true;
  $('tags').replaceChildren();
}
$('language').onclick = () => { setLang(targetOf(lang())); menu(); };
$('prev').onclick = () => { if (mode === 'season') level--; else piece = lists[aimOf(piece)][placeIn(piece) - 1]; menu(); };
$('next').onclick = () => { if (mode === 'season') level++; else piece = lists[aimOf(piece)][placeIn(piece) + 1]; menu(); };
for (const id of ['season','pieces','daily']) $(id).onclick = () => { mode = id; if (id === 'pieces') piece = nextPiece(data); menu(); };
$('listScore').onclick = () => { piece = firstLeft(data, 'score'); menu(); };
$('listWin').onclick = () => { piece = firstLeft(data, 'win'); menu(); };

// ----- settings -----
const preferences = set.panel($('prefs'), { label:id => t(id), name:(id, value) => t(value), only:['sound','motion','pace','arrows'] });
function pause() {
  if (screen !== 'menu' && screen !== 'game') return;
  previous = screen;
  snd.hold();
  show('options');
  preferences();
  $('leave').hidden = previous !== 'game';
  text('return', t(previous === 'game' ? 'resume' : 'close'));
}
function resume() {
  snd.release();
  if (previous === 'menu') menu();
  else { show('game'); render(); }
  $('pause').focus({ preventScroll:true });
}
$('pause').onclick = pause;
$('how').onclick = () => { pause(); $('rulesTitle').scrollIntoView(); $('rulesTitle').focus({ preventScroll:true }); };
$('return').onclick = resume;
$('leave').onclick = () => {
  rec?.end('left', { turn:state.turn });
  snd.release();
  menu();
};
onLeave(() => { if (!auto && screen === 'game') pause(); });
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  stir();
  if (screen === 'menu' && oldDay(mode, state.day, utcDay())) menu('newDay');
});
for (const type of ['resize','pageshow']) addEventListener(type, stir);
$('pitch').addEventListener('webglcontextrestored', stir);
addEventListener('keydown', event => {
  if (!onControl(event) && isPauseKey(event)) {
    if (screen === 'game') pause();
    else if (screen === 'options') resume();
  }
});

// ----- the squad room -----
let swapFrom = -1;
const room = () => keep(drawRoom, 'squadBack');
function drawRoom() {
  show('squad');
  const order = [...data.lineup, ...squad.map((_, i) => i).filter(i => !data.lineup.includes(i))];
  $('people').replaceChildren();
  for (const [slot, id] of order.entries()) {
    const p = squad[id], b = document.createElement('button');
    b.id = 'person' + slot;
    b.style.setProperty('--hair', hair[id]);
    pressed(b, swapFrom === slot);
    const trait = traitList[id], have = data.traits.includes(trait);
    b.append(el('span', slot < 3 ? t('lane' + slot) : t('bench'), 'slot'),
      el('b', p.name + '  ' + heartsOf(data.hearts[id])
        + (data.sore[id] >= 0 ? '  ↯ ' + names[data.sore[id]] : '')),
      el('span', t('gift' + Cap(p.gift)) + ' · ' + t('quirk' + (p.want ? Cap(p.want) : 'Foul'))),
      el('em', (have ? '★ ' : '☆ ') + t('trait' + Cap(trait)) + (have ? '' : ' — ' + t('how' + Cap(trait))), have ? 'have' : ''));
    b.onclick = () => {
      if (swapFrom < 0) swapFrom = slot;
      else {
        [order[swapFrom], order[slot]] = [order[slot], order[swapFrom]];
        swapFrom = -1;
        update(d => { d.lineup = order.slice(0, 3); });
        cue('select');
      }
      room();
    };
    $('people').append(b);
  }
  $('kits').replaceChildren();
  for (const [id, need] of Object.entries(kitAt)) {
    const b = el('button', t(id) + (cupCount() < need ? ' 🏆' + need : ''));
    b.id = 'kit-' + id;
    b.style.setProperty('--shirt', kits[id]);
    b.disabled = cupCount() < need;
    pressed(b, set.get('kit') === id);
    b.onclick = () => { set.set('kit', id); room(); };
    $('kits').append(b);
  }
  $('cups').replaceChildren(...cupList.map(id => el('span', (data.cups.includes(id) ? '🏆 ' : '○ ') + t(id), data.cups.includes(id) ? 'have' : '')),
    ...(secondLeg(data) ? [el('span', '★ ' + t('starCount', { n:data.stars.length, m:SIDES }), data.stars.length === SIDES ? 'have' : '')] : []));
}
let roomFrom = 'menu';                          // where Close leads
for (const [id, from] of [['club', 'menu'], ['dressingSquad', 'dressing']]) $(id).onclick = () => { swapFrom = -1; roomFrom = from; room(); };
$('squadBack').onclick = () => { sync(); if (roomFrom === 'dressing' && data.talk) dressing(); else menu(); };

// ----- the dressing room -----
// Every season match starts here. After a finished one there is an ending to see, or a talk to give, before the next.
let pick = null, talked = null;
// `sure`: the menu has asked about the match that is half-played.
function toMatch(place, sure = false) {
  mode = 'season';
  level = place;
  pick = null;
  if (!sure && halfPlayed()) return;
  sync();
  if (data.finale) ending();
  else if (data.talk) dressing();
  else begin(fresh());
}
// An end card can be old: another tab may be playing in this mode now. Then the menu shows Resume and asks before anything goes.
function halfPlayed() {
  sync();
  if (!data.open[mode]?.moves.length) return false;
  menu('half');
  return true;
}
const same = (a, b) => Boolean(a && b) && a[0] === b[0] && a[1] === b[1];
const dressing = () => keep(drawDressing, 'kickoff');
function drawDressing() {
  show('dressing');
  const { team } = nextMatch(data, level), on = talks(data);
  if (pick && !on.some(x => same(x, pick))) pick = null;
  text('eyebrow', rematch(level) + (level % SIDES + 1) + ' / ' + SIDES);
  text('title', t('dressing'));
  text('nextUp', t('nextUp', { name:t(teams[team].id) }) + ' ' + (level < SIDES ? t(teams[team].id + 'Info') : t('rematchInfo') + ' ' + starLine(level)));
  text('talkHint', pick ? t('talkReady') : on.some(([kind]) => kind === 'sore') ? t('talkBoth') : on.length ? t('talkHint') : t('talkNone'));
  // The three who start come first, each with the lane.
  $('talkers').replaceChildren(...[...data.lineup, ...squad.map((_, i) => i).filter(i => !data.lineup.includes(i))].map((id, slot) => {
    const p = squad[id], at0 = slot < 3 ? t('lane' + slot) : t('bench');
    const card = document.createElement('div'), words = document.createElement('div'), listen = same(pick, ['heart', id]), settle = same(pick, ['sore', id]);
    card.className = 'talker';
    card.style.setProperty('--hair', hair[id]);
    const line = el('b', p.name + ' · ' + at0 + '  ' + heartsOf(data.hearts[id] + listen) + (listen ? '▲' : '')), sore = data.sore[id] >= 0 && !settle ? t('sore', { name:names[data.sore[id]] }) : '';
    line.setAttribute('aria-hidden', 'true');      // the card says it in words
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', [p.name, at0, t('sayTrust', { n:data.hearts[id] + listen }), sore].filter(Boolean).join(', '));
    words.append(line);
    const [what, n, at] = data.notes?.[id] ?? ['notePlayed', 1];
    words.append(el('span', '“' + t(what, { name:names[at] ?? '' }) + '”' + (n > 1 && what !== 'notePlayed' ? ' ×' + n : '')));
    if (sore) {
      const mark = el('i', '↯ ' + sore);
      mark.setAttribute('aria-hidden', 'true');
      words.append(mark);
    }
    card.append(words);
    for (const [kind, label] of [['heart', 'listen'], ['sore', 'settle']]) if (on.some(x => same(x, [kind, id]))) {
      const b = el('button', t(label));
      b.id = label + id;
      b.setAttribute('aria-label', p.name + ': ' + t(label));
      pressed(b, same(pick, [kind, id]));
      b.onclick = () => { pick = same(pick, [kind, id]) ? null : [kind, id]; cue('select', b); dressing(); };
      card.append(b);
    }
    return card;
  }));
}
$('dressingBack').onclick = () => menu();      // the talk waits
$('kickoff').onclick = () => {
  sync();
  if (!data.talk) return menu();               // another tab has gone on
  update(d => { talked = giveTalk(d, pick) ? pick : null; d.talk = false; });
  pick = null;
  begin(fresh());
};
// The last side of the season, or of the rematches, is beaten.
function ending() {
  const T = data.finale, again = T.leg === 2;
  show('ending');
  cue('won');
  text('eyebrow', t('season'));
  text('title', t(again ? 'endingAgain' : 'ending'));
  $('team').className = set.get('motion') === 'full' ? 'lively' : '';
  $('team').replaceChildren(...squad.map((_, id) => {
    const i = el('i', '');
    i.style.setProperty('--hair', hair[id]);
    i.style.setProperty('--shirt', kits[set.get('kit')] || kits.sun);
    return i;
  }));
  text('endingText', t(again ? 'endingAgainText' : 'endingText'));
  // Counts only when the whole season was counted. Goals for whoever scored most, so the others have something else to say.
  const most = Math.max(...T.goals);
  $('farewell').replaceChildren(...squad.map((p, id) => {
    const line = T.whole && most && T.goals[id] === most ? t('byeGoals', { n:T.goals[id] }) : T.whole && T.mends[id] ? t('byeMends', { n:T.mends[id] }) : t(['byeCold','byeFair','byeWarm'][Math.min(2, data.hearts[id])]);
    const card = el('div', '', 'talker');
    card.style.setProperty('--hair', hair[id]);
    const words = document.createElement('div');
    words.append(el('b', p.name), el('span', '“' + line + '”'));
    card.append(words);
    return card;
  }));
  text('tale', T.whole ? t('tale', { played:T.played, won:T.won, us:T.us, them:T.them }) + (again ? ' ' + t('taleAgain') : '') : '');
  text('rematches', again ? '★ ' + t('starCount', { n:data.stars.length, m:SIDES }) : t('rematches'));
}
$('endingOn').onclick = () => {
  const again = data.finale?.leg === 2;
  update(d => { d.finale = null; });
  if (again) menu(); else toMatch(nextPlace(data));
};

// ----- a play -----
function header() {
  const s = state;
  text('eyebrow', (s.day ? s.day + ' · ' : '') + (s.puzzle >= 0 ? pieceTitle(s.puzzle) + ' · ' + (s.aim === 'win' ? t('clock', { n:Math.min(s.limit, s.turn + 1), m:s.limit }) : t('pieceGoal', { n:s.limit })) : t('clock', { n:Math.min(s.limit, s.turn + 1), m:s.limit }) + (s.leg === 2 ? ' · ' + (starred(placeOf(s)) ? '★ ' : '☆ ') + t(dareShort[dareOf(placeOf(s))]) : '')));
  // The score of a puzzle is always 0 – 0 while it runs, so the line says what to do.
  const left = s.limit - s.turn;
  text('title', s.aim === 'win' && !s.outcome ? left > 1 ? t('backIn', { n:left }) : t('backNow') : t('us') + ' ' + s.goals[0] + ' – ' + s.goals[1] + ' ' + teamName(s));
}
function nextPlay() {
  sub = armed = null;
  base = state;
  said = council(base);
  calls = preset(base, said, teaching && base.turn === 0);
  sel = LANES.find(l => said[l][calls[l]].action !== calls[l]) ?? base.lane;
  // Someone who knew the game before the shot clock is told about it once.
  over = base.turn > 0 && cannotSolve(base);
  coverLane = dropLane(base);          // kept for the tip: a change of players does not change what he does
  tip = over ? '' : base.aim === 'win' ? backTipFor(data, base) : base.leg === 2 && !base.turn ? 'forStar' : base.turn && !data.coverTold && coverLane >= 0 ? 'tipCover' : teaching ? tipFor(base, seen) : base.puzzle < 0 && base.poss >= 2 && !data.clockTold ? 'tipClock' : '';
  if (tip === 'tipCover') update(d => { d.coverTold = true; });
  if (tip === 'tipClock') update(d => { d.clockTold = true; });
  if (tip) seen.push(tip);
  rec?.event('council', { turn:state.turn, answers:LANES.map(l => [calls[l], said[l][calls[l]].verdict, said[l][calls[l]].reason, said[l][calls[l]].action]) });
  if (over) rec?.event('gone', { turn:base.turn });
  render();
  if (over) $('goneText').focus({ preventScroll:true });
}
function change(to) {          // a change on the bench keeps the calls that are still legal; undoing it (null) brings back the ones from before it
  sub = to;
  base = swap(state, sub);
  said = council(base);
  if (sub) { kept = calls; calls = keepCalls(base, calls, preset(base, said), sub[0]); }
  else calls = kept;
}
const mateName = l => who(base, l);
function status(s, id) {
  if (s.sore[id] >= 0 && s.on.includes(s.sore[id])) return '↯ ' + t('sore', { name:names[s.sore[id]] });
  if (s.booked[id]) return '▮ ' + t('booked');
  if (wanting(s, id)) return squad[id].want === 'leisure' ? t('tired') : squad[id].want === 'safety' ? t('wary') : '★ ' + t('wants' + Cap(squad[id].want));
  return s.en[id] === 0 ? t('tired') : '';
}
const vitals = (s, id) => '⚡' + s.en[id] + ' ' + heartsOf(s.hearts[id])
  + (before && before.hearts[id] !== s.hearts[id] ? (before.hearts[id] < s.hearts[id] ? '▲' : '▼') : '');
// The play in words. `past`: it has happened; else it is what will happen if you press Play it.
function foresee(next, past = false) {
  const lines = [], name = l => who(base, l), say = (key, vars) => past ? t('did' + key, vars) : t('see' + key, vars);
  let bad = false;
  for (const [kind, a, b, c] of next.events) {
    if (kind === 'goal') { lines.unshift(say(b ? 'Concede' : 'Goal')); bad ||= Boolean(b); }
    if (kind === 'block') { lines.push(b ? say('Save') : say('Block', { name:name(a) })); bad ||= !b; }
    if (kind === 'cut') { lines.push(c ? say('Steal') : say('Cut', { name:name(b) })); bad ||= !c; }
    if (kind === 'tackle') { lines.push(say(b ? 'Win' : 'Tackled', { name:name(a) })); bad ||= !b; }
    if (kind === 'foul') lines.push(say('Foul', { name:name(a) }));
    if (kind === 'pass' && !c) lines.push(say('Pass', { from:name(a), name:name(b) }));
    if (kind === 'shield') lines.push(say('Shield', { name:name(a) }));
    if (kind === 'late') { lines.push(say(b ? 'Held' : 'Late')); bad ||= !b; }
    if (kind === 'half') lines.push(t('seeHalf'));
    if (kind === 'mend') lines.push(say('Mend', { name:name(a), from:name(b) }));
    if (kind === 'snub') lines.push(say('Snub', { name:name(a), from:name(b) }));
    if (kind === 'unheard') bad = true;
  }
  for (const { id, n, why } of heartChanges(state, base, next)) {
    lines.push(t(why === 'gain' ? 'seeTrust' : why === 'unheard' ? 'seeUnheard' : why === 'fresh' ? 'seeFresh' : 'seeDoubt', { name:names[id], n }));
  }
  if (!lines.length) lines.push(say(next.side ? 'They' : 'Keep'));
  if (next.puzzle >= 0 && next.outcome === 'lost') bad = true;
  if (!next.outcome && !next.events.some(e => e[0] === 'goal')) {
    const L = next.lane;
    if (next.side === 0 && canScore(next, L)) lines.push(t('nextShot', { name:names[next.on[L]] }));
    if (next.side === 1 && theyScore(next, L)) { lines.push(t('nextDanger')); bad = true; }
  }
  return { line:lines.join(' '), bad };
}
// The shot clock, along the top of the pitch: whose ball, a dot for each play they have kept it, and a warning at the last one.
function clock(s) {
  $('clock').hidden = s.puzzle >= 0;
  const warn = clockWarn(s);
  $('clock').className = (s.side ? 'them' : 'us') + (warn ? ' last' : '');
  text('clockWho', t(s.side ? 'them' : 'us'));
  $('clockDots').replaceChildren(...Array.from({ length:CLOCK }, (_, i) => el('i', '', i < s.poss ? 'full' : '')));
  text('clockLast', warn ? t(warn) : '');
}
const render = () => keep(draw, 'card' + Math.max(0, sel));
function draw() {
  stir();
  header();
  const s = base, busy = Boolean(anim);
  const next = busy ? null : advance(s, calls, said);
  // No order can save this puzzle: the two ways on take the place of the orders.
  $('gone').hidden = !over;
  for (const id of ['cards','calls','benchrow','effect','go','voice']) $(id).hidden = over;
  $('say').hidden = over && !lastLine;
  clock(s);
  // Player cards.
  $('cards').replaceChildren();
  for (const l of LANES) {
    const id = s.on[l], reply = said[l][calls[l]], no = reply.action !== calls[l];
    const risk = armed !== null && s.en[id] >= 2 && s.hearts[id] > 0;      // taking a fresh player off costs a heart
    const b = document.createElement('button');
    b.id = 'card' + l;
    b.style.setProperty('--hair', hair[id]);
    b.className = (no ? 'no' : '') + (s.side === 0 && s.lane === l ? ' ball' : '');
    b.disabled = busy;
    pressed(b, sel === l);
    b.append(el('b', names[id]), el('span', vitals(s, id)), risk ? el('i', t('freshCost'), 'risk') : el('i', status(s, id)),
      el('em', (no ? '✕ ' : '') + callName(t, reply.action, mateName)));
    b.setAttribute('aria-label', cardLabel(t, { name:names[id], lane:l, row:s.row[l], en:s.en[id], hearts:s.hearts[id], ball:s.side === 0 && s.lane === l,
      marked:s.row[l] === s.opp[l], status:risk ? t('freshCost') : status(s, id), line:speech(t, '', calls[l], reply, mateName).replace(/^ — /, '') }));
    b.onclick = () => tapCard(l);
    $('cards').append(b);
  }
  // Orders for the chosen player, each showing the answer it would get.
  $('calls').replaceChildren();
  if (sel >= 0) for (const order of orders(s, sel)) {
    const reply = said[sel][order], no = reply.action !== order;
    const b = document.createElement('button');
    b.id = 'call-' + order;
    b.className = no ? 'no' : '';
    b.disabled = busy || (order === 'rest' && !restFree(s, calls, sel));
    pressed(b, calls[sel] === order);
    b.append(el('b', callName(t, order, mateName)));
    if (no) b.append(el('small', '→ ' + callName(t, reply.action, mateName) + (s.hearts[s.on[sel]] ? ' · ' + t('costs') : '')));
    if (reply.action === 'rest') b.append(el('small', t('heard')));
    b.onclick = () => { calls[sel] = order; cue(no ? 'no' : 'select', b); render(); };
    $('calls').append(b);
  }
  // Bench.
  $('bench').replaceChildren();
  for (const [i, id] of s.bench.entries()) {
    const b = el('button', names[id] + ' ⚡' + s.en[id] + ' ♥' + s.hearts[id]);
    b.id = 'bench' + i;
    b.setAttribute('aria-label', [names[id], t('sayLegs', { n:s.en[id] }), t('sayTrust', { n:s.hearts[id] })].join(', '));
    b.style.setProperty('--hair', hair[id]);
    b.disabled = busy || Boolean(sub) || !state.subs;
    pressed(b, armed === i);
    b.onclick = () => { armed = armed === i ? null : i; cue('select', b); render(); };
    $('bench').append(b);
  }
  text('subs', t('subsLeft', { n:s.subs }));
  $('undo').hidden = !sub || busy;
  // Voice and forecast.
  if (!busy) {
    const reply = sel >= 0 ? said[sel][calls[sel]] : null;
    text('voice', armed !== null ? t('tipSub') : reply ? speech(t, who(s, sel), calls[sel], reply, mateName) : '');
    $('voice').className = $('say').className = reply && reply.action !== calls[sel] && armed === null ? 'no' : '';
    const { line, bad } = foresee(next);
    text('effect', line);
    $('effect').className = bad ? 'bad' : '';
  }
  $('go').setAttribute('aria-disabled', String(busy));       // not `disabled`: that would drop the focus on every play
  text('last', lastLine ? t('last', { what:lastLine.line }) : '');
  $('last').hidden = !lastLine;
  $('last').className = lastLine?.bad ? 'bad' : '';
  $('tip').hidden = !tip;
  document.body.classList.toggle('tipping', Boolean(tip));
  text('tip', !tip ? '' : tip === 'forStar' ? t('rematchInfo') + ' ' + starLine(placeOf(state)) : t(tip, { name:tip === 'tipCover' ? names[s.on[coverLane]] : '' }));
  text('scene', busy ? '' : sceneText(t, s));
  tags();
}
function tapCard(l) {
  if (anim || over) return;
  if (armed !== null) {
    change([l, armed]);
    armed = null;
    cue('sub');
  } else cue('select', $('card' + l));
  sel = l;
  render();
}
$('tryAgain').onclick = () => { rec?.end('gone', { turn:state.turn }); begin(start({ puzzle:state.puzzle })); };
$('playOn').onclick = () => { over = false; render(); $('go').focus({ preventScroll:true }); };
$('undo').onclick = () => { change(null); render(); };

function tags() {
  const host = $('tags');
  host.replaceChildren();
  if (!view || screen !== 'game' || anim) return;
  for (const l of LANES) {
    const [x, z] = spot(l, base.row[l], 0), [px, py] = view.at(x, 0, z + .5);      // under the feet: above the head it hid the arrowheads
    const b = document.createElement('button');
    const no = said[l][calls[l]].action !== calls[l];
    b.className = no ? 'no' : '';
    b.tabIndex = -1;
    b.style.left = px * 100 + '%';
    b.style.top = py * 100 + '%';
    pressed(b, sel === l);
    b.append(el('span', (no ? '✕ ' : '') + who(base, l)));
    b.setAttribute('aria-hidden', 'true');
    b.onclick = () => tapCard(l);
    host.append(b);
  }
  // Their carrier's ready moves, numbered in the order he tries them.
  for (const [i, { from, to }] of ready(base).entries()) {
    const [px, py] = view.at((from[0] + to[0]) / 2, 0, (from[1] + to[1]) / 2), n = el('i', String(i + 1));
    n.style.left = px * 100 + '%';
    n.style.top = py * 100 + '%';
    n.setAttribute('aria-hidden', 'true');
    host.append(n);
  }
}

const rivalEnds = s => LANES.map(l => Math.min(TOP, Math.max(0, s.opp[l] + s.intent.moves[l])));
// Where each of their carrier's ready moves is drawn.
function ready(s) {
  const from = spot(s.lane, s.opp[s.lane], 1), ends = rivalEnds(s);
  return (s.side === 1 && s.intent.opts || []).filter(o => o.act !== 'hold').map(o => ({ act:o.act, from,
    to:o.act === 'pass' ? spot(o.to, ends[o.to], 1) : spot(s.lane, Math.max(0, s.opp[s.lane] + o.step), 1) }));
}
// What the canvas shows: where everyone stands, the ball, and the arrows.
const ballAt = (s, rows, opps) => {
  const [x, z] = spot(s.lane, s.side ? opps[s.lane] : rows[s.lane], s.side);
  return [x + (s.side ? -.3 : .3), 0, z + (s.side ? .22 : -.22)];
};
const goalMouth = side => [0, side ? 2 * 1.75 + .1 : -2 * 1.75 - .1];
function paint(time = 0) {
  if (!view) return;
  const shot = anim || still, s = shot ? shot.from : base, kit = kits[set.get('kit')] || kits.sun;
  const spec = { kit, team:theirs[s.team], on:s.on, time, rings:[], arrows:[], hop:[0,0,0,0,0,0] };
  if (shot) {
    const at = anim ? anim.u : 1, u = at < .5 ? 2 * at * at : 1 - 2 * (1 - at) * (1 - at), to = shot.to;
    const mix = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    spec.mine = LANES.map(l => mix(spot(l, s.row[l], 0), spot(l, shot.rows[l], 0)));
    spec.opp = LANES.map(l => mix(spot(l, s.opp[l], 1), spot(l, shot.opps[l], 1)));
    const a = ballAt(s, s.row, s.opp), b = shot.goal >= 0 ? [goalMouth(shot.goal)[0], 0, goalMouth(shot.goal)[1]] : ballAt(to, shot.rows, shot.opps);
    const far = Math.hypot(b[0] - a[0], b[2] - a[2]);
    spec.ball = [a[0] + (b[0] - a[0]) * u, Math.sin(Math.PI * u) * Math.min(1.1, far * .22), a[2] + (b[2] - a[2]) * u];
    if (at < 1) spec.hop = [1,1,1,1,1,1];
  } else {
    spec.mine = LANES.map(l => spot(l, s.row[l], 0));
    spec.opp = LANES.map(l => spot(l, s.opp[l], 1));
    spec.ball = ballAt(s, s.row, s.opp);
    if (screen === 'game' && said) {
      const thin = set.get('arrows') === 'thin', I = s.intent;
      const ends = rivalEnds(s);
      for (const l of LANES) if (I.moves[l]) spec.arrows.push({ from:spot(l, s.opp[l], 1), to:spot(l, ends[l], 1), color:'#ff4d5e', thin });
      // Their carrier's ready moves, first choice drawn boldest. He takes the first one you leave open.
      for (const [i, o] of ready(s).entries()) spec.arrows.push({ from:o.from, to:o.to, color:o.act === 'pass' ? '#ff9aa5' : '#ff4d5e', thin:thin || i > 0 });
      if (I.act === 'shoot') spec.arrows.push({ from:spot(s.lane, s.opp[s.lane], 1), to:goalMouth(1), color:'#ff4d5e', thin });
      const acts = LANES.map(l => over ? 'hold' : said[l][calls[l]].action);
      const rows = LANES.map(l => Math.min(TOP, Math.max(0, s.row[l] + step(s, acts[l]))));
      for (const l of LANES) {
        const a = acts[l];
        if (rows[l] !== s.row[l]) spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(l, rows[l], 0), color:'#ffe45c' });
        if (a.startsWith('pass')) spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(Number(a[4]), rows[Number(a[4])], 0), color:'#ffffff', thin:true });
        if (a === 'shoot') spec.arrows.push({ from:spot(l, s.row[l], 0), to:goalMouth(0), color:'#ffffff' });
        if (a === 'foul') spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(l, s.opp[l], 1), color:'#ff8a2a' });
      }
      if (sel >= 0 && !over) spec.rings.push({ x:spec.mine[sel][0], z:spec.mine[sel][1], color:'#ffffff' });
      for (const l of LANES) if (s.row[l] === s.opp[l]) spec.rings.push({ x:(spec.mine[l][0] + spec.opp[l][0]) / 2, z:spec.mine[l][1], color:'#ff4d5e', size:.82 });
    }
  }
  view.draw(spec);
}

function place(s) {            // the menu and Play again follow the match in hand
  mode = slotOf(s);
  if (mode === 'season') level = placeOf(s);
  if (mode === 'pieces') piece = s.puzzle;
}
function begin(s, resumed = false) {
  state = s;
  place(s);
  anim = still = before = lastLine = null;
  teaching = mode === 'season' && !data.wins && !solvedIn(data, 'score');
  seen = s.turn ? ['tip'] : [];
  goAt = performance.now();
  snd.unlock();
  cue('whistle');
  open(s, resumed);
  show('game');
  update(d => { d.open[mode] = save(s); if (mode === 'season') d.talk = false; });
  nextPlay();
}
// The record of a run. A match taken up again is a run of its own, marked, so its result is kept too.
function open(s, resumed) { rec?.start({ ...set.snapshot(), ...music.snapshot(), mode, ...(resumed ? { resumed:true, turn:s.turn } : {}), ...(talked ? { talk:talked } : {}), ...save(s) }); talked = null; }
function toast(words, bad) {
  text('toast', words);
  $('toast').className = bad ? 'bad' : '';
  $('toast').hidden = false;
}
const loud = events => events.some(e => ['tackle','cut','block','foul','late'].includes(e[0]));
const noise = events => events.some(e => e[0] === 'late') ? 'whistle' : loud(events) ? 'thud' : 'kick';
function commit() {
  if (anim || over || screen !== 'game' || !mayGo(performance.now(), goAt, auto)) return;
  const from = base, move = { sub, calls:calls.slice() };
  const next = play(state, move);
  rec?.event('play', { turn:state.turn, sub, calls:move.calls, acts:next.acts, why:LANES.map(l => said[l][calls[l]].reason),
    events:next.events.map(e => e[0]), goals:next.goals });
  update(d => { if (!past(d, next)) d.open[mode] = save(next); });
  tip = '';
  anim = { ...flight(from, next), ...foresee(next, true), u:0, hold:0 };
  const goal = anim.goal >= 0;
  if (motion()) {
    lastLine = null;
    // A goal is told when the ball is in, not before.
    if (goal) anim.hold = set.get('pace') === 'quick' ? .5 : .9;
    else if (anim.bad || loud(next.events)) toast(anim.line, anim.bad);
    cue(goal ? 'kick' : noise(next.events));
    render();
  } else {
    // Nothing moves, so the result stays in words until the next play.
    lastLine = { line:anim.line, bad:anim.bad };
    cue(goal ? (anim.goal ? 'groan' : 'goal') : noise(next.events));
    goAt = performance.now();
    settle();
  }
}
function landed() {
  anim.told = true;
  toast(anim.line, anim.bad);
  cue(anim.goal ? 'groan' : 'goal');
}
function settle() {
  before = { hearts:anim.from.hearts };
  state = anim.to;
  still = state.outcome ? anim : null;
  anim = null;
  $('toast').hidden = true;
  if (state.outcome) finish();
  else nextPlay();
}
$('go').onclick = commit;
// A held Enter presses the button again and again; only the first press counts.
$('go').addEventListener('keydown', event => { if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault(); });
$('play').onclick = () => {
  if (oldDay(mode, state.day, utcDay())) return menu('newDay');      // the menu was opened on another day: show today's match first
  sync();
  let over = '';
  try { over = data.open[mode] && replay(data.open[mode]).outcome; } catch { /* unreadable: asked about like any other */ }
  if (over) return $('resume').onclick();      // nothing to delete: the match is over, so it is credited and shown first
  if (data.open[mode]?.moves.length && !sure) {
    sure = true;
    text('play', t('sure'));
    text('problem', t('replace'));
    return;
  }
  if (mode === 'season') toMatch(level, true); else begin(fresh());
};
$('resume').onclick = () => {
  sync();
  const record = data.open[mode];
  if (!record) return menu();
  let s, shot;
  try { s = replay(record); if (s.outcome) shot = lastFlight(record); }
  catch (error) { console.error(error); update(d => { d.open[mode] = null; }); warning('invalid'); return menu(); }
  if (!s.outcome) return begin(s, true);
  // The page was closed during the last play: the match is over but not yet credited.
  state = s;
  place(s);
  still = shot;
  open(s, true);
  finish();
};
$('retry').onclick = () => {
  if (slotOf(state) === 'season') return toMatch(placeOf(state));
  place(state);
  if (!halfPlayed()) begin(start(state.day ? { day:state.day } : { puzzle:state.puzzle }));
};
$('forward').onclick = () => {
  if (state.puzzle < 0) return toMatch(after(state));
  mode = 'pieces';
  piece = lists[aimOf(state.puzzle)][placeIn(state.puzzle) + 1];
  if (!halfPlayed()) begin(fresh());
};
// From the end of a season match to the first "Win it back" puzzle that is left. The talk waits meanwhile.
$('practise').onclick = () => {
  mode = 'pieces';
  piece = firstLeft(data, 'win');
  if (!halfPlayed()) begin(fresh());
};
// The place after a won one, or the first side that is still to be beaten.
const after = s => { const n = placeOf(s) + 1; return n < PLACES && canPlay(data, n) ? n : nextPlace(data); };
$('home').onclick = () => menu();

function finish() {
  const s = state, won = s.outcome === 'won', score = points(s);
  rec?.end(s.outcome, { turn:s.turn, goals:s.goals, points:score, hearts:s.hearts, subs:s.subs });
  const got = update(d => bank(d, s));
  award = [...(got.star ? ['★ ' + t(dareOf(placeOf(s)))] : won && s.leg === 2 && !starred(placeOf(s)) ? [t('noStar', { what:t(dareOf(placeOf(s))) })] : []), ...got.cups.map(cup => t('wonCup', { what:t(cup) })), ...got.traits.map(trait => t('wonTrait', { name:names[traitList.indexOf(trait)], what:t('trait' + Cap(trait)) }))];
  base = s;
  tip = '';
  cue(won ? 'won' : 'lost');
  show('end');
  header();
  $('tags').replaceChildren();
  text('outcome', s.puzzle >= 0 ? (s.aim === 'win' ? t(won ? 'backWon' : s.goals[1] ? 'backScored' : 'backLost') : t(won ? 'pieceWon' : 'pieceLost')) : t(won ? 'win' : s.outcome === 'lost' ? 'loss' : 'draw'));
  text('report', s.puzzle >= 0 ? t(s.aim === 'win' ? 'backGoal' : 'pieceGoal', { n:s.limit }) : t('result', { us:s.goals[0], them:s.goals[1], points:Math.max(0, score) }));
  text('trustline', t('trust') + ' · ' + [...s.on, ...s.bench].map(id => names[id] + ' ' + heartsOf(s.hearts[id])).join('  '));
  text('award', award.join(' · '));
  // Not `hidden`: the other buttons must stay where they are from one result to the next.
  const last = !won || Boolean(s.day) || (s.puzzle >= 0 ? s.puzzle === lists[aimOf(s.puzzle)].at(-1) : placeOf(s) === PLACES - 1 && !data.finale);
  $('forward').disabled = last;
  $('forward').classList.toggle('gone', last);
  // Offered until the first one is solved, and after any season match that was not won.
  const done = solvedIn(data, 'win');
  const no = slotOf(s) !== 'season' || Boolean(data.finale) || done === lists.win.length || (won && done > 0);
  $('practise').disabled = no;
  $('practise').classList.toggle('gone', no);
  $('retry').classList.toggle('primary', last && !won);
  tomorrow('#tomorrow', { on:Boolean(s.day), zone:'utc', day:s.day, lang });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  if (anim && screen === 'game') {
    anim.u = Math.min(1, anim.u + dt / (set.get('pace') === 'quick' ? .55 : .95));
    if (anim.u === 1) {
      if (anim.goal >= 0 && !anim.told) landed();
      anim.hold -= dt;
      if (anim.hold <= 0) settle();
    }
  }
  // The pitch is drawn when something moves or has changed, not on every frame.
  if ((anim || dirty) && !['options','squad','dressing','ending'].includes(screen)) { dirty = false; paint(now / 1000); }
  requestAnimationFrame(frame);
}
// A half-played match from before the shot clock is gone; say so once.
const gone = dropped(stored);
if (gone) update(() => {});
menu(gone ? 'changed' : '');
requestAnimationFrame(frame);

if (auto) {
  const { choose } = await import('./bots.js');
  const wait = () => new Promise(resolve => requestAnimationFrame(resolve));
  $('play').click();
  await wait();
  // The first play of the first match must show a "no" with its reason.
  if (!$('voice').classList.contains('no') || !$('voice').textContent.includes('“')) throw Error('Missing opening refusal');
  for (let tries = 0; tries < 12 && document.body.dataset.auto !== 'won'; tries++) {
    while (screen === 'game') {
      const turn = state.turn, move = choose(state);
      if (move.sub) { $('bench' + move.sub[1]).click(); $('card' + move.sub[0]).click(); }
      for (const l of LANES) { $('card' + l).click(); $('call-' + move.calls[l]).click(); }
      $('go').click();
      await wait();
      if (state.turn !== turn + 1) throw Error('Play did not resolve');
    }
    if (points(replay(data.last)) !== points(state)) throw Error('Replay mismatch');
    if (state.outcome === 'won') document.body.dataset.auto = 'won';
    else { $('retry').click(); if (screen === 'dressing') $('kickoff').click(); await wait(); }
  }
  if (document.body.dataset.auto !== 'won') document.body.dataset.auto = state.outcome;
}
