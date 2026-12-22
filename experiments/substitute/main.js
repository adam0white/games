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
import { start, save, replay, play, council, swap, advance, orders, step, wanting, points, maxEnergy,
  canScore, theyScore, teams, pieces, traitList, LANES, TOP } from './sim.js';
import { names, squad, HEARTS } from './people.js';
import { usual } from './bots.js';
import { pitch, spot, hair, kits, theirs } from './pitch.js';
import { tables, speech, callName } from './words.js';
import { audio } from './sound.js';

const $ = id => document.getElementById(id);
const text = (id, value) => { $(id).textContent = value; };
const pressed = (b, on) => b.setAttribute('aria-pressed', String(on));
const el = (tag, content, cls) => { const e = document.createElement(tag); e.textContent = content; if (cls) e.className = cls; return e; };
const auto = new URLSearchParams(location.search).get('auto') === '1';
const { t, lang, setLang, apply } = words(tables);
playZoom({ surface:null });
const rec = auto ? null : lab('substitute', { lang, version:'1', notice:'a' });
rec?.notice($('notice'));
rec?.toggle($('record'));
hubLink('#more', { lang });
hubLink('#moreEnd', { lang });

// ----- the club: one save -----
const KEY = 'substitute:club';
const cupList = ['cupSeason','cupClean','cupBench','cupHearts','cupPieces','cupDaily','cupPeace','cupFour'];
const kitAt = { 'sun':0, 'coral':1, 'mint':2, 'violet':4, 'snow':6 };   // trophies needed
const stored = auto ? null : readJson(KEY);
const data = { v:1, unlocked:0, seed:1, best:{}, hearts:[1,1,1,1,1], sore:[-1,0,-1,-1,-1], lineup:[0,1,2], traits:[], cups:[],
  solved:[], efe:0, mends:0, wins:0, days:[], current:null, last:null, ...(stored?.v === 1 ? stored : {}) };
const list = (v, ok, fallback) => Array.isArray(v) && ok(v) ? v : fallback;
data.unlocked = Number.isInteger(data.unlocked) ? Math.min(teams.length, Math.max(0, data.unlocked)) : 0;
if ((data.seed >>> 0) !== data.seed) data.seed = 1;
if (!data.best || typeof data.best !== 'object') data.best = {};
data.hearts = list(data.hearts, v => v.length === 5 && v.every(h => [0,1,2,3].includes(h)), [1,1,1,1,1]);
data.sore = list(data.sore, v => v.length === 5 && v.every((x, i) => x === -1 || (i < 2 && x !== i && x >= 0 && x < 5)), [-1,-1,-1,-1,-1]);
data.lineup = list(data.lineup, v => v.length === 3 && new Set(v).size === 3 && v.every(i => i >= 0 && i < 5), [0,1,2]);
data.traits = list(data.traits, v => v.every(x => traitList.includes(x)), []);
data.cups = list(data.cups, v => v.every(x => cupList.includes(x)), []);
data.solved = list(data.solved, v => v.every(Number.isInteger), []);
data.days = list(data.days, v => v.every(x => typeof x === 'string'), []);
function warning(id) { text('warning', t(id)); $('warning').hidden = false; }
function persist() { if (!auto && !writeJson(KEY, data)) warning('storage'); }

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
let screen, previous, mode = 'season', level = Math.min(teams.length - 1, data.unlocked), piece = 0;
let state, sub, armed, calls, sel, said, base, anim, tipOn = false, before = null, award = [];
const show = screens(['menu','options','game','end','squad'], page => {
  screen = document.body.dataset.screen = page;
  $('language').hidden = page !== 'menu';
  $('pause').hidden = page === 'end' || page === 'squad' || page === 'options';
  text('pause', t(page === 'menu' ? 'options' : 'pause'));
  window.scrollTo(0, 0);
});
const motion = () => !auto && set.get('motion') === 'full' && view;
const teamName = s => t(teams[s.team].id);
const who = (s, l) => names[s.on[l]];
const cupCount = () => data.cups.length;
const nextPiece = () => { const i = pieces.findIndex((_, n) => !data.solved.includes(n)); return i < 0 ? 0 : i; };

function fresh() {
  if (mode === 'daily') return start({ day:utcDay() });
  if (mode === 'pieces') return start({ puzzle:piece });
  return start({ team:level, seed:data.seed, hearts:data.hearts, sore:data.sore, traits:data.traits, on:data.lineup });
}
function menu() {
  show('menu');
  apply();
  document.title = t('title');
  langLabel($('language'), lang());
  music.draw();
  anim = null;
  state = fresh();
  sub = armed = null;
  calls = usual(state);
  said = null;
  sel = -1;
  text('title', t('title'));
  text('eyebrow', t('subtitle'));
  for (const id of ['season','pieces','daily']) pressed($(id), mode === id);
  $('prev').hidden = $('next').hidden = mode === 'daily';
  const locked = mode === 'season' ? level > data.unlocked : mode === 'pieces' && piece > 0 && !data.solved.includes(piece - 1) && !data.solved.includes(piece);
  if (mode === 'season') {
    $('prev').disabled = level === 0;
    $('next').disabled = level === teams.length - 1;
    text('where', (level + 1) + ' / ' + teams.length + ' · ' + teamName(state));
    const b = data.best[teams[level].id];
    text('problem', locked ? t('locked') : t(teams[level].id + 'Info') + (b ? ' ' + t('best', { n:b }) : ''));
  } else if (mode === 'pieces') {
    $('prev').disabled = piece === 0;
    $('next').disabled = piece === pieces.length - 1;
    text('where', t('pieceName', { n:piece + 1 }) + ' / ' + pieces.length);
    text('problem', locked ? t('locked') : t('pieceGoal', { n:state.limit }) + (data.solved.includes(piece) ? ' ✓ ' + t('solved') : ''));
  } else {
    text('where', state.day + ' UTC · ' + teamName(state));
    const b = data.best['day:' + state.day];
    text('problem', t('dailyInfo') + (b ? ' ' + t('best', { n:b }) : ''));
  }
  $('play').disabled = locked;
  $('resume').hidden = !data.current;
  $('tip').hidden = $('toast').hidden = true;
  $('tags').replaceChildren();
  paint();
}
$('language').onclick = () => { setLang(targetOf(lang())); menu(); };
$('prev').onclick = () => { if (mode === 'season') level--; else piece--; menu(); };
$('next').onclick = () => { if (mode === 'season') level++; else piece++; menu(); };
for (const id of ['season','pieces','daily']) $(id).onclick = () => { mode = id; if (id === 'pieces') piece = nextPiece(); menu(); };

// ----- settings -----
function preferences() {
  $('prefs').replaceChildren();
  for (const id of ['sound','motion','pace','arrows']) {
    const row = el('p', '');
    row.append(t(id), document.createElement('br'));
    for (const value of prefs[id]) {
      const b = el('button', t(value));
      pressed(b, set.get(id) === value);
      b.onclick = () => { set.set(id, value); preferences(); };
      row.append(b);
    }
    $('prefs').append(row);
  }
}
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
}
$('pause').onclick = pause;
$('return').onclick = resume;
$('leave').onclick = () => {
  rec?.end('left', { turn:state.turn });
  snd.release();
  menu();
};
onLeave(() => { if (!auto && screen === 'game') pause(); });
addEventListener('keydown', event => {
  if (!onControl(event) && isPauseKey(event)) {
    if (screen === 'game') pause();
    else if (screen === 'options') resume();
  }
});

// ----- the squad room -----
let swapFrom = -1;
function room() {
  show('squad');
  const order = [...data.lineup, ...squad.map((_, i) => i).filter(i => !data.lineup.includes(i))];
  $('people').replaceChildren();
  for (const [slot, id] of order.entries()) {
    const p = squad[id], b = document.createElement('button');
    b.style.setProperty('--hair', hair[id]);
    pressed(b, swapFrom === slot);
    const trait = traitList[id], have = data.traits.includes(trait);
    b.append(el('span', slot < 3 ? ['L','C','R'][slot] : t('bench'), 'slot'),
      el('b', p.name + '  ' + '♥'.repeat(data.hearts[id]) + '♡'.repeat(HEARTS - data.hearts[id])
        + (data.sore[id] >= 0 ? '  ↯ ' + names[data.sore[id]] : '')),
      el('span', t('gift' + p.gift[0].toUpperCase() + p.gift.slice(1)) + ' · ' + t('quirk' + (p.want ? p.want[0].toUpperCase() + p.want.slice(1) : 'Foul'))),
      el('em', (have ? '★ ' : '☆ ') + t('trait' + trait[0].toUpperCase() + trait.slice(1)) + (have ? '' : ' — ' + t('how' + trait[0].toUpperCase() + trait.slice(1))), have ? 'have' : ''));
    b.onclick = () => {
      if (swapFrom < 0) swapFrom = slot;
      else {
        [order[swapFrom], order[slot]] = [order[slot], order[swapFrom]];
        data.lineup = order.slice(0, 3);
        swapFrom = -1;
        persist();
        cue('select');
      }
      room();
    };
    $('people').append(b);
  }
  $('kits').replaceChildren();
  for (const [id, need] of Object.entries(kitAt)) {
    const b = el('button', t(id) + (cupCount() < need ? ' 🏆' + need : ''));
    b.style.setProperty('--shirt', kits[id]);
    b.disabled = cupCount() < need;
    pressed(b, set.get('kit') === id);
    b.onclick = () => { set.set('kit', id); room(); };
    $('kits').append(b);
  }
  $('cups').replaceChildren(...cupList.map(id => el('span', (data.cups.includes(id) ? '🏆 ' : '○ ') + t(id), data.cups.includes(id) ? 'have' : '')));
}
$('club').onclick = () => { swapFrom = -1; room(); };
$('squadBack').onclick = menu;

// ----- a play -----
function header() {
  const s = state;
  text('eyebrow', (s.day ? s.day + ' · ' : '') + (s.puzzle >= 0 ? t('pieceName', { n:s.puzzle + 1 }) + ' · ' + t('pieceGoal', { n:s.limit }) : t('clock', { n:Math.min(s.limit, s.turn + 1), m:s.limit })));
  text('title', t('us') + ' ' + s.goals[0] + ' – ' + s.goals[1] + ' ' + teamName(s));
}
function nextPlay() {
  sub = armed = null;
  base = state;
  said = council(base);
  calls = usual(base);
  const no = LANES.find(l => said[l][calls[l]].action !== calls[l]);
  sel = no ?? (base.side === 0 ? base.lane : base.lane);
  rec?.event('council', { turn:state.turn, answers:LANES.map(l => [calls[l], said[l][calls[l]].verdict, said[l][calls[l]].reason, said[l][calls[l]].action]) });
  render();
}
function retake() {            // after a change on the bench: keep the calls that are still legal
  base = swap(state, sub);
  said = council(base);
  const plan = usual(base);
  calls = LANES.map(l => orders(base, l).includes(calls[l]) && !(sub && sub[0] === l) ? calls[l] : plan[l]);
}
const mateName = l => who(base, l);
function status(s, id) {
  if (s.sore[id] >= 0 && s.on.includes(s.sore[id])) return '↯ ' + t('sore', { name:names[s.sore[id]] });
  if (s.booked[id]) return '▮ ' + t('booked');
  if (wanting(s, id)) return squad[id].want === 'leisure' ? t('tired') : squad[id].want === 'safety' ? t('wary') : '★ ' + t('wants');
  return s.en[id] === 0 ? t('tired') : '';
}
const vitals = (s, id) => '⚡' + s.en[id] + ' ' + '♥'.repeat(s.hearts[id]) + '♡'.repeat(HEARTS - s.hearts[id])
  + (before && before.hearts[id] !== s.hearts[id] ? (before.hearts[id] < s.hearts[id] ? '▲' : '▼') : '');
function foresee(next) {
  const lines = [], gain = {}, name = l => who(base, l);
  let bad = false;
  for (const [kind, a, b, c] of next.events) {
    if (kind === 'goal') { lines.unshift(t(b ? 'seeConcede' : 'seeGoal')); bad ||= Boolean(b); }
    if (kind === 'block') { lines.push(b ? t('seeSave') : t('seeBlock', { name:name(a) })); bad ||= !b; }
    if (kind === 'cut') { lines.push(c ? t('seeSteal') : t('seeCut', { name:name(b) })); bad ||= !c; }
    if (kind === 'tackle') { lines.push(t(b ? 'seeWin' : 'seeTackled', { name:name(a) })); bad ||= !b; }
    if (kind === 'foul') lines.push(t('seeFoul', { name:name(a) }));
    if (kind === 'pass' && !c) lines.push(t('seePass', { from:name(a), name:name(b) }));
    if (kind === 'shield') lines.push(t('seeShield', { name:name(a) }));
    if (kind === 'half') lines.push(t('seeHalf'));
    if (kind === 'won' || kind === 'read' || kind === 'heard') gain[a] = (gain[a] || 0) + 1;
    if (kind === 'doubt') lines.push(t('seeDoubt', { name:name(a) }));
    if (kind === 'mend') lines.push(t('seeMend', { name:name(a), from:name(b) }));
    if (kind === 'snub') lines.push(t('seeSnub', { name:name(a), from:name(b) }));
    if (kind === 'unheard') { lines.push(t('seeUnheard', { name:name(a) })); bad = true; }
  }
  for (const l of LANES) if (gain[l]) lines.push(t('seeTrust', { name:name(l), n:gain[l] }));
  if (!lines.length) lines.push(t(next.side ? 'seeThey' : 'seeKeep'));
  if (!next.outcome && !next.events.some(e => e[0] === 'goal')) {
    const L = next.lane;
    if (next.side === 0 && canScore(next, L)) lines.push(t('nextShot', { name:names[next.on[L]] }));
    if (next.side === 1 && theyScore(next, L)) { lines.push(t('nextDanger')); bad = true; }
  }
  return { line:lines.join(' '), bad };
}
function render() {
  header();
  const s = base, busy = Boolean(anim);
  const next = busy ? null : advance(s, calls, said);
  // Player cards.
  $('cards').replaceChildren();
  for (const l of LANES) {
    const id = s.on[l], reply = said[l][calls[l]], no = reply.action !== calls[l];
    const b = document.createElement('button');
    b.id = 'card' + l;
    b.style.setProperty('--hair', hair[id]);
    b.className = (no ? 'no' : '') + (s.side === 0 && s.lane === l ? ' ball' : '');
    b.disabled = busy;
    pressed(b, sel === l);
    b.append(el('b', names[id]), el('span', vitals(s, id)), el('i', status(s, id)),
      el('em', (no ? '✕ ' : '') + callName(t, reply.action, mateName)));
    b.setAttribute('aria-label', names[id] + ' ' + speech(t, '', calls[l], reply, mateName));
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
    b.disabled = busy;
    pressed(b, calls[sel] === order);
    b.append(el('b', callName(t, order, mateName)));
    if (no) b.append(el('small', '→ ' + callName(t, reply.action, mateName) + (s.hearts[s.on[sel]] ? ' · ' + t('costs') : '')));
    if (order === 'rest') b.append(el('small', t('heard')));
    b.onclick = () => { calls[sel] = order; cue(no ? 'no' : 'select', b); render(); };
    $('calls').append(b);
  }
  // Bench.
  $('bench').replaceChildren();
  for (const [i, id] of s.bench.entries()) {
    const b = el('button', names[id] + ' ⚡' + s.en[id] + ' ' + ('♥'.repeat(s.hearts[id]) || '♡'));
    b.id = 'bench' + i;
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
    $('voice').className = reply && reply.action !== calls[sel] && armed === null ? 'no' : '';
    const { line, bad } = foresee(next);
    text('effect', line);
    $('effect').className = bad ? 'bad' : '';
  }
  $('go').disabled = busy;
  $('tip').hidden = !tipOn || busy;
  text('tip', t('tip'));
  tags();
}
function tapCard(l) {
  if (anim) return;
  if (armed !== null) {
    sub = [l, armed];
    armed = null;
    retake();
    cue('sub');
  } else cue('select', $('card' + l));
  sel = l;
  render();
}
$('undo').onclick = () => { sub = null; retake(); render(); };

function tags() {
  const host = $('tags');
  host.replaceChildren();
  if (!view || screen !== 'game' || anim) return;
  for (const l of LANES) {
    const [x, z] = spot(l, base.row[l], 0), [px, py] = view.at(x, 1.3, z);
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
}

// What the canvas shows: where everyone stands, the ball, and the arrows.
const ballAt = (s, rows, opps) => {
  const [x, z] = spot(s.lane, s.side ? opps[s.lane] : rows[s.lane], s.side);
  return [x + (s.side ? -.3 : .3), 0, z + (s.side ? .22 : -.22)];
};
const goalMouth = side => [0, side ? 2 * 1.75 + .1 : -2 * 1.75 - .1];
function paint(time = 0) {
  if (!view) return;
  const s = anim ? anim.from : (base || state), kit = kits[set.get('kit')] || kits.sun;
  const spec = { kit, team:theirs[s.team], on:s.on, time, rings:[], arrows:[], hop:[0,0,0,0,0,0] };
  if (anim) {
    const u = anim.u < .5 ? 2 * anim.u * anim.u : 1 - 2 * (1 - anim.u) * (1 - anim.u), to = anim.to;
    const mix = (a, b) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    spec.mine = LANES.map(l => mix(spot(l, s.row[l], 0), spot(l, anim.rows[l], 0)));
    spec.opp = LANES.map(l => mix(spot(l, s.opp[l], 1), spot(l, anim.opps[l], 1)));
    const a = ballAt(s, s.row, s.opp), b = anim.goal >= 0 ? [goalMouth(anim.goal)[0], 0, goalMouth(anim.goal)[1]] : ballAt(to, anim.rows, anim.opps);
    const far = Math.hypot(b[0] - a[0], b[2] - a[2]);
    spec.ball = [a[0] + (b[0] - a[0]) * u, Math.sin(Math.PI * u) * Math.min(1.1, far * .22), a[2] + (b[2] - a[2]) * u];
    spec.hop = LANES.flatMap(() => [1]).concat([1,1,1]);
  } else {
    spec.mine = LANES.map(l => spot(l, s.row[l], 0));
    spec.opp = LANES.map(l => spot(l, s.opp[l], 1));
    spec.ball = ballAt(s, s.row, s.opp);
    if (screen === 'game' && said) {
      const thin = set.get('arrows') === 'thin', I = s.intent;
      const ends = LANES.map(l => Math.min(TOP, Math.max(0, s.opp[l] + I.moves[l])));
      for (const l of LANES) if (I.moves[l]) spec.arrows.push({ from:spot(l, s.opp[l], 1), to:spot(l, ends[l], 1), color:'#ff4d5e', thin });
      // Their carrier's ready moves, first choice drawn boldest. He takes the first one you leave open.
      for (const [i, o] of (I.opts || []).entries()) {
        const here = spot(s.lane, s.opp[s.lane], 1);
        if (o.act === 'pass') spec.arrows.push({ from:here, to:spot(o.to, ends[o.to], 1), color:'#ff9aa5', thin:thin || i > 0 });
        if (o.act === 'dribble') spec.arrows.push({ from:here, to:spot(s.lane, Math.max(0, s.opp[s.lane] + o.step), 1), color:'#ff4d5e', thin:thin || i > 0 });
      }
      if (I.act === 'shoot') spec.arrows.push({ from:spot(s.lane, s.opp[s.lane], 1), to:goalMouth(1), color:'#ff4d5e', thin });
      const acts = LANES.map(l => said[l][calls[l]].action);
      const rows = LANES.map(l => Math.min(TOP, Math.max(0, s.row[l] + step(s, acts[l]))));
      for (const l of LANES) {
        const a = acts[l];
        if (rows[l] !== s.row[l]) spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(l, rows[l], 0), color:'#ffe45c' });
        if (a.startsWith('pass')) spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(Number(a[4]), rows[Number(a[4])], 0), color:'#ffffff', thin:true });
        if (a === 'shoot') spec.arrows.push({ from:spot(l, s.row[l], 0), to:goalMouth(0), color:'#ffffff' });
        if (a === 'foul') spec.arrows.push({ from:spot(l, s.row[l], 0), to:spot(l, s.opp[l], 1), color:'#ff8a2a' });
      }
      if (sel >= 0) spec.rings.push({ x:spec.mine[sel][0], z:spec.mine[sel][1], color:'#ffffff' });
      for (const l of LANES) if (s.row[l] === s.opp[l]) spec.rings.push({ x:(spec.mine[l][0] + spec.opp[l][0]) / 2, z:spec.mine[l][1], color:'#ff4d5e', size:.82 });
    }
  }
  view.draw(spec);
}

function begin(s, resumed = false) {
  state = s;
  mode = s.day ? 'daily' : s.puzzle >= 0 ? 'pieces' : 'season';
  if (mode === 'season') level = s.team;
  if (mode === 'pieces') piece = s.puzzle;
  anim = null;
  before = null;
  award = [];
  tipOn = !auto && !data.wins && !data.solved.length && s.turn === 0 && mode === 'season';
  snd.unlock();
  cue('whistle');
  if (!resumed) rec?.start({ ...set.snapshot(), ...music.snapshot(), mode, ...save(s) });
  show('game');
  data.current = save(s);
  persist();
  nextPlay();
}
function toast(words, bad) {
  text('toast', words);
  $('toast').className = bad ? 'bad' : '';
  $('toast').hidden = false;
}
function commit() {
  if (anim || screen !== 'game') return;
  const from = base, move = { sub, calls:calls.slice() };
  const next = play(state, move);
  const goal = next.events.find(e => e[0] === 'goal');
  rec?.event('play', { turn:state.turn, sub, calls:move.calls, acts:next.acts, why:LANES.map(l => said[l][calls[l]].reason),
    events:next.events.map(e => e[0]), goals:next.goals });
  data.current = save(next);
  persist();
  tipOn = false;
  // Ends of the moves, before any kick-off puts everyone back.
  const acts = next.acts, reset = goal || next.events.some(e => e[0] === 'half');
  const rows = reset ? from.row : LANES.map(l => Math.min(TOP, Math.max(0, from.row[l] + step(from, acts[l]))));
  const opps = reset ? from.opp : next.opp;
  const { line, bad } = foresee(next);
  anim = { from, to:next, rows, opps, goal:goal ? goal[2] : -1, u:0, line, bad };
  cue(goal ? (goal[2] ? 'groan' : 'goal') : next.events.some(e => e[0] === 'tackle' || e[0] === 'cut' || e[0] === 'block' || e[0] === 'foul') ? 'thud' : 'kick');
  if (goal || bad || next.events.some(e => ['tackle','cut','block','foul'].includes(e[0]))) toast(line, bad);
  if (!motion()) settle();
  else render();
}
function settle() {
  before = { hearts:anim.from.hearts };
  state = anim.to;
  anim = null;
  $('toast').hidden = true;
  if (state.outcome) finish();
  else nextPlay();
}
$('go').onclick = commit;
$('play').onclick = () => begin(fresh());
$('resume').onclick = () => {
  try {
    const s = replay(data.current);
    if (s.outcome) { state = s; finish(true); } else begin(s, true);
  } catch (error) { console.error(error); data.current = null; warning('invalid'); menu(); }
};
$('retry').onclick = () => { if (state.day || state.puzzle >= 0) begin(start(state.day ? { day:state.day } : { puzzle:state.puzzle })); else { mode = 'season'; begin(fresh()); } };
$('forward').onclick = () => {
  if (state.puzzle >= 0) { mode = 'pieces'; piece = state.puzzle + 1; } else { mode = 'season'; level = Math.min(teams.length - 1, state.team + 1); }
  begin(fresh());
};
$('home').onclick = menu;

function earn(cup) { if (!data.cups.includes(cup)) { data.cups.push(cup); award.push(t(cup)); } }
function learn(trait) { if (!data.traits.includes(trait)) { data.traits.push(trait); award.push(t('trait' + trait[0].toUpperCase() + trait.slice(1))); } }
function finish(seen = false) {
  const s = state, won = s.outcome === 'won', score = points(s);
  if (!seen) {
    rec?.end(s.outcome, { turn:s.turn, goals:s.goals, points:score, hearts:s.hearts, subs:s.subs });
    data.current = null;
    data.last = save(s);
    // Count what the whole match held by replaying it once.
    let walk = start(data.last), mends = 0, efe = 0;
    for (const move of s.moves) {
      const lane = walk.lane, mine = walk.side === 0, shooter = swap(walk, move.sub).on[lane];
      walk = play(walk, move);
      mends += walk.events.filter(e => e[0] === 'mend').length;
      if (mine && shooter === 0 && walk.events.some(e => e[0] === 'goal' && e[2] === 0)) efe++;
    }
    if (mends) earn('cupPeace');
    if (s.puzzle >= 0) {
      if (won && !data.solved.includes(s.puzzle)) data.solved.push(s.puzzle);
      if (pieces.every((_, n) => data.solved.includes(n))) earn('cupPieces');
    } else {
      const key = s.day ? 'day:' + s.day : teams[s.team].id;
      if (won && score > (data.best[key] || 0)) data.best[key] = score;
      if (won && s.goals[1] === 0) earn('cupClean');
      if (won && s.subs === 3) earn('cupBench');
      if (won && s.on.every(id => s.hearts[id] === HEARTS)) earn('cupHearts');
      if (s.goals[0] >= 4) earn('cupFour');
      if (s.day) {
        if (won && !data.days.includes(s.day)) data.days.push(s.day);
        if (data.days.length >= 3) earn('cupDaily');
      } else {
        data.seed = (data.seed + 1) >>> 0;
        data.efe += efe;
        data.mends += mends;
        data.hearts = s.hearts.map(h => Math.min(2, Math.max(1, h)));   // a night's sleep: neither lost nor devoted
        data.sore = s.sore.slice();
        if (won) {
          data.wins++;
          if (data.unlocked === s.team) data.unlocked++;
          if (data.unlocked >= teams.length) earn('cupSeason');
          if (s.team >= 2) learn('heart');
          if (s.goals[1] === 0) learn('brave');
          if (data.wins >= 3) learn('wind');
        }
        if (data.efe >= 5) learn('cool');
        if (data.mends >= 3) learn('mend');
      }
    }
    persist();
    cue(won ? 'won' : 'lost');
  }
  show('end');
  header();
  paint();
  $('tags').replaceChildren();
  text('outcome', s.puzzle >= 0 ? t(won ? 'pieceWon' : 'pieceLost') : t(won ? 'win' : s.outcome === 'lost' ? 'loss' : 'draw'));
  text('report', s.puzzle >= 0 ? t('pieceGoal', { n:s.limit }) : t('result', { us:s.goals[0], them:s.goals[1], points:score }));
  text('trustline', t('trust') + ' · ' + [...s.on, ...s.bench].map(id => names[id] + ' ' + '♥'.repeat(s.hearts[id]) + '♡'.repeat(HEARTS - s.hearts[id])).join('  '));
  text('award', award.length ? t('earned', { what:award.join(' · ') }) : '');
  $('forward').hidden = !won || Boolean(s.day) || (s.puzzle >= 0 ? s.puzzle === pieces.length - 1 : s.team === teams.length - 1);
  tomorrow('#tomorrow', { on:Boolean(s.day), zone:'utc', day:s.day, lang });
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000);
  last = now;
  if (anim && screen === 'game') {
    anim.u += dt / (set.get('pace') === 'quick' ? .55 : .95) / (anim.goal >= 0 ? 1.5 : 1);
    if (anim.u >= 1) settle();
  }
  if (screen !== 'options' && screen !== 'squad') paint(now / 1000);
  requestAnimationFrame(frame);
}
menu();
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
    else { $('retry').click(); await wait(); }
  }
  if (document.body.dataset.auto !== 'won') document.body.dataset.auto = state.outcome;
}
