import { W, H, NEAR, advance, sq, col, row, dist, slots, gift, inRange, wallOf, canScore, theyScore, orders, why, reply, effect, forecast, next, swap, kind, squad, council, scheme, cannot } from './v3.js';
import { every } from './v3-bots.js';
import { stage } from './v3-stage.js';
import { flatStage } from './v3-flat.js';
import { matchSound } from './v3-sound.js';
import { words } from './touch-words.js';

// The play screen: the pitch, its places, the forecast, the bench and Play. It decides nothing. What is on offer comes from orders(), why a
// place is not from why(), the colour of a word from effect(), a refusal from reply(), and the forecast from forecast() and next().
//
//   const p = playScreen(root, { lang, setting, onState, onEnd, onMenu, onEvent });
//   lang: 'en' | 'tr', or a function that returns one. setting(name): 'sound' -> 'on' | 'off', 'motion' -> 'full' | 'still', 'pace' -> 'calm' | 'quick'.
//   onState(state) as soon as Play is pressed, so that a page closed during a film loses nothing. onEnd(state) after the film of the last play and 1.5 s to read its result, or at the next touch.
//   onEvent(name, data): 'order' { k, order, cause }, 'refused' { order, code } (a place that is not possible), 'read', 'change', 'play', 'skip', 'goal' { side }, 'back', 'hint'.
//   p.open(state, view)   view { kind, title, goal, line, team, guide, canBack, hints }. Texts may be strings or { en, tr }.
//     guide { k, orders:[...], text } limits the first play only. An array holds one for each play (null for none); a function is asked with the state.
//     hints [{ text, k?, order? }] are used by hint(level), level 1 is the first.
//     from: the turn a puzzle begins with, for one taken out of a match; its plays are counted from there.
//     history (of view, else of opts; an array or a function that returns one): the states before each saved play, oldest first. Back one play goes there.
//   An order that is refused stands until the player chooses: what he does instead, or another move. Play waits for that, so nobody is ever made to do what he refuses.
//   In a puzzle Back goes to the last position from which it can still be solved; p.backBy() says how many plays that is.
//   p.state()  p.back()  p.busy()  p.close()  p.dispose()   p.hint(level or { text, k, order, i }, or a list of those; i is a man of theirs, for a text without a player of ours) -> true when it showed something. A list points at its next order when the one before is given.
//   opts.told(key), opts.tell(key): whether a line that explains something once ('legs', 'heart', 'near') has been read, and that it has.
//   p.refresh()   after a change of language or setting
//   p.stop()  p.go()   while the pitch is not shown: nothing is drawn, the graphics card is freed, a film is over at once and onEnd waits for go(). open() and back() start it again.
// Texts have one place each. Above the pitch: the score, then one line with an explanation, an answer or the last result, gone at the next touch. Below: the three orders and the forecast. On the pitch: only names and the words of places.
const A = (a, i) => a.indexOf(i), html = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
const name = id => squad[id].name;
const BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/></svg>';
let several = 0, keeperAt = null, jobsAt = null;      // plays with two orders or more; the state at which the line explained the keeper, once
let spentAt = null;      // the state at which the line said that the bench is the cure for a player without stamina, once
const READ = 1500;      // a line that stood there for so long counts as read
let taught = 0;      // how often the line has said how to give an order; after that it says who the chosen player is
const COLS = 'KLMN', at = q => COLS[col(q)] + (row(q) + 1);      // the name of a square. Not A to D: A and B are their arrows
const passTo = o => o.startsWith('pass') ? +o[4] : -1;

// What happened in a play, as one main thing with its reason. b: the state before it (after a change), n: the state next() gave.
// { key, p, q (person ids), foe (his number, 1 to 4, or 0), row, arrow (1 or 2), why, tone, at, then }: touch-words.js turns it into a sentence, before and after Play alike.
export function story(b, n) {
  const e = t => n.events.find(x => x.t === t), P = k => b.on[k], o = (key, tone, at, why, more = {}) => ({ key, tone, at, why, p:-1, q:-1, foe:0, row:0, arrow:0, ...more });
  const goal = e('goal'), cut = e('cut'), rob = e('robbed'), tackle = e('tackle'), stop = e('stop'), shield = e('shield'), off = e('noline'), pass = e('pass'), their = e('theypass'), run = n.events.find(x => x.t === 'run' && x.ball), end = n.end, two = b.intent.acts.filter(a => a.act !== 'hold').length > 1;
  const nth = (act, at) => b.intent.acts.findIndex(a => a.act === act && a.at === at) + 1;
  let r;
  const arrived = n.events.find(x => x.t === 'theyshoot' && x.quick);
  if (goal?.side && arrived) {      // it is stopped when one of ours stood below in the column when the play began and one of ours stands there after our orders
    const below = q => col(q) === arrived.at && row(q) < row(arrived.from), late = slots(b).find(k => below(end.pos[k])), left = slots(b).find(k => below(b.pos[k]) && !below(end.pos[k]));
    const both = left !== undefined && concedes(b, slots(b).map(k => k === left ? 'hold' : n.acts[k]));      // had he stayed, the ball would have gone the other way, and in
    r = o('quick', 'bad', `ourgoal:${arrived.at}`, both ? 'quickBoth' : left !== undefined ? 'quickLeft' : late !== undefined ? 'quickLate' : 'quickEmpty', { p:left !== undefined ? P(left) : late !== undefined ? P(late) : -1, foe:arrived.i + 1, arrow:nth(their ? 'pass' : 'dribble', arrived.from) });
  } else if (goal?.side) { const from = end.opp[goal.i], late = slots(b).find(k => col(end.pos[k]) === col(from) && row(end.pos[k]) < row(from)); r = o('theirs', 'bad', `ourgoal:${col(from)}`, late === undefined ? 'nobody' : 'late', late === undefined ? {} : { p:P(late) }); }      // late: he came below the ball in the play of the shot
  else if (goal) r = o('goal', 'good', `theirgoal:${col(end.pos[goal.i])}`, 'open', { p:P(goal.i) });
  else if (cut) r = o('cut', 'bad', cut.at, cut.walked ? 'walked' : 'stood', { p:P(cut.k), q:P(cut.x), foe:cut.i + 1 });
  else if (rob) r = o('robbed', 'bad', rob.at, 'arrow', { p:P(rob.k), foe:rob.i + 1 });
  else if (tackle) r = o('tackle', 'good', tackle.at, 'stepped', { p:P(tackle.k) });
  else if (stop) r = o(stop.act === 'pass' ? 'stopPass' : 'stopRun', 'good', end.pos[stop.k], two ? 'both' : stop.act === 'pass' ? 'stoodPass' : 'stoodRun', { p:P(stop.k), both:two });
  else if (shield) r = o('shield', 'good', shield.at, 'shielded', { p:P(shield.k) });
  else if (off) r = o('noline', 'plain', off.from, 'noline', { p:P(off.k), q:P(off.x) });
  else if (pass) r = o('pass', 'plain', pass.at, pass.through ? 'through' : 'clear', { p:P(pass.k), q:P(pass.x) });
  else if (their) { const a = nth('pass', their.at); r = o('theypass', 'plain', their.at, !two ? 'single' : a === 2 ? 'second' : 'first', { arrow:two ? a : 0, foe:their.i + 1 }); }
  else if (run) { const a = nth('dribble', run.at); r = o('therun', 'plain', run.at, !two ? 'single' : a === 2 ? 'second' : 'first', { arrow:two ? a : 0, foe:run.i + 1 }); }
  else if (end.side) r = o('theykeep', 'plain', end.opp[end.k], 'stayed');
  else { const m = n.events.find(x => x.t === 'move' && x.ball); r = o(m ? 'carry' : 'keep', 'plain', end.pos[end.k], 'free', { p:P(end.k), row:m && row(m.at) !== row(b.pos[end.k]) ? row(m.at) + 1 : 0 }); }
  // What it leads to. The state after it is real, so its shot is really on offer (or really coming).
  r.then = n.outcome ? n.puzzle ? goal ? '' : n.outcome === 'won' ? 'solved' : 'failed' : n.outcome : goal ? '' : n.side === 0 ? orders(n, n.k).includes('shoot') && !reply(n, n.k, 'shoot').cause ? 'shoot' : '' : theyScore(n) ? 'danger' : scoresAtOnce(n) ? 'quick' : '';
  // After our goal they kick off. That kick-off is certain, so a shot in the play after it can be told before Play is pressed.
  r.soon = Boolean(goal && !goal.side && !n.outcome && n.side === 1 && (theyScore(n) || scoresAtOnce(n)));
  if (r.then === 'shoot' && r.tone === 'plain') r.tone = 'good';
  if ((r.then === 'danger' || r.then === 'quick' || r.then === 'failed' || r.then === 'lost') && r.tone === 'plain') r.tone = 'bad';
  r.ball = n.side === 0 && !goal ? P(n.k) : -1;
  return r;
}
// Would the next play bring a shot on arrival, and a goal, if everybody stayed? Computed, not guessed from the arrows.
// The event of that shot, or null.
export const scoresAtOnce = n => n.side === 1 && n.intent.acts.some(a => a.then && a.shut < 0) && next(n, slots(n).map(() => 'hold')).events.find(e => e.t === 'theyshoot' && e.quick) || null;
// Do these orders let a goal in, in this play? Asked of a position, so that no kick-off is dealt for the answer.
const still = s => ({ ...s, puzzle:true, aim:'score', turn:0, limit:99 });
export function concedes(s, calls, sub = null) { const t = still(swap(s, sub)); return advance(t, calls, council(t)).goals[1] > s.goals[1]; }
// Does this play bring a goal of theirs whatever we order and whomever we change? null when something keeps it out, else { col, quick }: the column of the shot, -1 when it depends on what we do; quick when it always follows the arrival of the ball.
// Every order and every change is tried, nothing is guessed. A generator: no piece tries more than 16 sets of orders, so that a page can stop for a finger.
export function* doomed(s) {
  if (!s || s.outcome || s.side !== 1 || !concedes(s, slots(s).map(() => 'hold'))) return null;
  let quick = true; const cols = new Set(), subs = [null]; if (s.subs) for (const k of slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  let n = 0;
  for (const sub of subs) {
    yield; const t = still(swap(s, sub)), said = council(t).map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause)));
    for (const [, m] of every(t, said)) { if (m.goals[1] === s.goals[1]) return null; const shot = m.events.find(e => e.t === 'theyshoot'); cols.add(shot.at); quick &&= Boolean(shot.quick); if (++n % 16 === 0) yield; }
  }
  return { col:cols.size === 1 ? [...cols][0] : -1, quick };
}
// The orders of this play lead to such a goal. What else can be ordered now that lets none in, now or in the next play: 'order' (with the change sub as it stands, or without it), 'change' (only with another one) or 'no'.
export function* escape(s, sub = null) {
  const same = x => String(x) === String(sub), subs = [sub, null]; if (s.subs) for (const k of slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  const seen = new Set(); let n = 0;
  for (const [i, u] of subs.entries()) {
    if (i && same(u)) continue; yield; const t = swap(s, u), said = council(t).map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause)));
    for (const [, m] of every(t, said)) {
      if (++n % 16 === 0) yield; if (m.goals[1] > s.goals[1]) continue; if (m.outcome || m.side !== 1) return same(u) || !u ? 'order' : 'change';
      const id = [m.k, m.pos, m.opp, m.on, m.en, m.hearts, m.sore, m.ran, m.goals].join('|'); if (seen.has(id)) continue; seen.add(id);
      if (!(yield* doomed({ ...m, intent:scheme(m) }))) return same(u) || !u ? 'order' : 'change';
    }
  }
  return 'no';
}
// Where the men of theirs without a ball of their own go in this play, as it comes out. s: the position, f: its forecast. Whoever takes the ball on his way ends there, also on the first of two squares.
// { i, to, via (-1: none), rob, cut, shut (he does not get there) }
export const walks = (s, f) => s.intent.to.map((q, i) => ({ q, i })).filter(({ q, i }) => q !== s.opp[i] && !(s.side === 1 && i === s.k)).map(({ q, i }) => {
  // Whoever cuts a pass where he stands still runs, now with the ball; whoever cuts it on his way ends there.
  const e = f.events.find(e => (e.t === 'cut' || e.t === 'robbed') && e.i === i), ran = f.events.find(e => e.t === 'run' && e.i === i), held = f.events.some(e => e.t === 'held' && e.i === i), to = ran?.at ?? (held ? q : e?.at ?? q), via = s.intent.via?.[i] ?? -1;
  return { i, to, via:via === to ? -1 : via, rob:e?.t === 'robbed', cut:e?.t === 'cut', shut:held || to === s.opp[i] || f.goal === 0 || f.events.some(e => e.t === 'theyshoot' && !e.quick || e.t === 'shield' && e.i === i || e.t === 'tackle' && e.i === i) };
});
export function tell(T, r, told = false) {
  const p = r.p < 0 ? '' : name(r.p), q = r.q < 0 ? '' : name(r.q), then = r.then && (r.then === 'shoot' ? T.then.shoot(name(r.ball)) : T.then[r.then](told));
  return T.tell[r.key](p, q, r.row, r.arrow, told, r.foe) + (r.both && !told && !then ? ' ' + T.bothShut() : '') + (then ? ' ' + then : '') + (r.soon && !told ? ' ' + T.soon : '');
}

// Can this puzzle still be solved from here? Everything a player can order, changes too, but no order that is refused: those cannot be played.
// A generator, so that the search can be cut into slices. It gives true or false in the end.
export function* solvable(s, seen = new Map()) {
  if (s.outcome) return s.outcome === 'won';
  const left = s.limit - s.turn, id = JSON.stringify([left, s.pos, s.opp, s.side, s.k, s.on, s.bench, s.subs, s.en, s.hearts, s.sore, s.ran, s.assist]); if (seen.has(id)) return seen.get(id);
  const later = new Map(), subs = [null]; if (s.subs) for (const k of slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  let n = 0, found = false;
  for (const sub of subs) {
    const t = swap(s, sub); if (left === 1 && s.aim === 'score' && !(t.side === 0 && canScore(t) && !reply(t, t.k, 'shoot').cause)) continue;      // the last play has to be a shot
    const said = council(t).map(x => Object.fromEntries(Object.entries(x).filter(([, r]) => !r.cause)));
    for (const [, m] of every(t, said)) { if (++n % 40 === 0) yield; if (m.outcome === 'won') { found = true; break; } if (!m.outcome) later.set(JSON.stringify([m.pos, m.opp, m.side, m.k, m.on, m.bench, m.subs, m.en, m.hearts, m.sore, m.ran, m.assist]), m); }
    if (found) break;
  }
  if (!found) for (const m of later.values()) { yield; if (yield* solvable({ ...m, intent:scheme(m) }, seen)) { found = true; break; } }
  seen.set(id, found); return found;
}

export function playScreen(root, opts = {}) {
  const lang = () => (typeof opts.lang === 'function' ? opts.lang() : opts.lang) || 'en', say = x => x == null ? '' : typeof x === 'object' ? x[String(lang()).slice(0, 2)] ?? x.en ?? '' : String(x);
  const setting = n => opts.setting?.(n), quiet = () => ['off', 'false', '0'].includes(String(setting('sound'))), event = (n, d) => { try { opts.onEvent?.(n, d); } catch (e) { console.error(e); } };
  // The setting "Speed of a play", read at every film. Quick runs the film and the wait after the last play 1.7 times as fast; what is written stays as long.
  const pace = () => setting('pace') === 'quick' ? 1.7 : 1;
  const media = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => { const m = setting('motion'); return m === undefined || m === null ? media.matches : m === 'still' || m === false; };
  const snd = matchSound(() => !quiet());
  const box = document.createElement('div'); box.className = 'tch'; box.hidden = true;
  box.innerHTML = `<header><button type="button" class="tch-score"></button><button type="button" class="tch-again" hidden></button><button type="button" class="tch-menu"><i></i><i></i><i></i></button></header>
<div class="tch-line"><p></p></div>
<div class="tch-board"><canvas aria-hidden="true"></canvas><svg class="tch-flat" aria-hidden="true"></svg><div class="tch-rows" aria-hidden="true"></div><div class="tch-grid" role="group"></div><div class="tch-over" aria-hidden="true"></div><div class="tch-big" aria-hidden="true"></div></div>
<div class="tch-orders" role="group"></div>
<button type="button" class="tch-fore"></button>
<div class="tch-dock"><div class="tch-bench" role="group"></div><button type="button" class="tch-back"></button><button type="button" class="tch-go"></button></div>
<div class="tch-sr" role="status" aria-live="polite"></div>`;
  root.append(box);
  const $ = c => box.querySelector('.tch-' + c), board = $('board'), canvas = box.querySelector('canvas'), grid = $('grid'), over = $('over'), go = $('go');
  // One button for every square and one for their goal. A finger is read by the whole board; the buttons serve a keyboard and a screen reader.
  const button = (at, label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.at = at; b.className = 'tch-sq'; b.setAttribute('aria-label', label); return b; };
  const goalB = button('goal', ''), cells = Array.from({ length:W * H }, (_, q) => button(q, ''));
  grid.append(goalB); for (let r = H - 1; r >= 0; r--) for (let c = 0; c < W; c++) grid.append(cells[sq(c, r)]);
  $('rows').innerHTML = Array.from({ length:H }, (_, r) => `<b>${r + 1}</b>`).join('') + [...COLS].map(c => `<i>${c}</i>`).join('');

  let V = null, flat = false, T = words(lang()), s = null, t = null, view = {}, past = [], sub = null, calls = [], F = null, N = null, kept = null;
  const due = { legs:false, heart:false }, told = new Set();      // stamina was used, a heart has changed: what the line still has to explain, and what it has explained. The page may keep the second (opts.told, opts.tell)
  let sel = -1, hover = null, coming = -1, D = null, note = '', toast = null, fork = null, head = null, news = null, later = null, tips = [], look = -1, stopped = false, film = null, first = 0, box2 = [1, 1], places = [], pills = [], was = '', lens = [];

  // ----- the pitch: in 3D, or drawn from above where the browser has no WebGL 2 -----
  const settle = () => { const on = calm(); V?.calm(on); box.classList.toggle('still', on); };
  function ready() {
    if (V) return; try { V = stage(canvas, { still:calm(), cue:cued }); } catch (e) { console.warn('no WebGL, the pitch is drawn', e?.message); }
    if (!V) return drawn();
    canvas.addEventListener('webglcontextlost', () => { lost = true; waitLost(); }); canvas.addEventListener('webglcontextrestored', () => { lost = false; clearTimeout(lostT); if (V && !flat) { was = ''; if (!stopped && !film) draw(); } });
  }
  const drawn = () => { V = flatStage($('flat'), { still:calm(), cue:cued }); flat = true; box.classList.add('flat'); };
  // A phone may take the 3D picture away for a moment. If it is not back after two seconds in sight, the drawn pitch takes over: the same position, the same orders.
  let lostT = 0, lost = false;
  function waitLost() { clearTimeout(lostT); if (V && !flat && lost) lostT = setTimeout(() => { if (document.hidden) return document.addEventListener('visibilitychange', waitLost, { once:true }); toDrawn(); }, 2000); }
  function toDrawn() {
    if (!V || flat) return; const old = V; deaf(); hover = null;
    try { old.finish(); } catch (e) { console.warn(e?.message); }      // a film that runs ends here, and its play counts once
    drawn(); try { old.dispose(); } catch (e) { console.warn(e?.message); }
    lens = []; was = ''; fit(); if (stopped) V.stop();
  }
  function fit() {
    const w = board.clientWidth, h = board.clientHeight; if (!w || !h || !V) return; box2 = [w, h]; V.resize(w, h); lens = [];
    for (let q = 0; q < W * H; q++) {
      const x = (col(q) - 1.5) * 2, z = (2 - row(q)) * 2.35, a = V.project([x - 1, z]), b = V.project([x + 1, z]), up = V.project([x, z - 1.175]), low = V.project([x, z + 1.175]);
      lens[q] = { x:(a[0] + b[0]) / 2, y:a[1], l:a[0], r:b[0], t:up[1], b:low[1] }; put(cells[q], a[0], up[1], b[0] - a[0], low[1] - up[1]);
    }
    const top = lens[sq(0, H - 1)].t, wide = [lens[sq(0, H - 1)].l, lens[sq(W - 1, H - 1)].r]; put(goalB, wide[0], Math.max(0, top - 46), wide[1] - wide[0], 44);
    [...$('rows').children].forEach((b, r) => { if (r < H) { const c = lens[sq(0, r)]; b.style.left = c.l + 4 + 'px'; b.style.top = c.t + 3 + 'px'; } else { const c = lens[r - H]; b.style.left = c.x + 'px'; b.style.top = Math.min(h - 15, c.b + 1) + 'px'; } });
    if (s) { was = ''; draw(); }
  }
  const put = (el, x, y, w, h) => { el.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; };
  const watch = new ResizeObserver(() => { if (!box.hidden) fit(); }); watch.observe(board);

  // ----- what is planned -----
  const P = k => 'p' + t.on[k], who = k => name(t.on[k]), he = k => T.he(squad[t.on[k]].sex === 'female');
  const guide = () => { const g = view.guide; if (!g || !s) return null; return typeof g === 'function' ? g(s) : Array.isArray(g) ? g[s.turn - first] ?? null : s.turn === first ? g : null; };
  const over_all = () => Boolean(s?.outcome);
  // Everything that depends on the plan is worked out again here, and an order that is gone after a change becomes Stay.
  function plan() {
    t = swap(s, sub); if (over_all()) { F = N = kept = null; calls = slots(t).map(() => 'hold'); return; }
    calls = slots(t).map(k => orders(t, k).includes(calls[k]) ? calls[k] : 'hold');
    const c = calls.slice(); if (hover && sel >= 0) c[sel] = hover.order;
    F = forecast(s, c, sub); N = next(s, c, sub); F.calls = c;
    // What a play brings when everybody who refuses does what he says instead. The forecast shows this one: a refused order cannot be played.
    const real = instead(c); kept = real.some((o, k) => o !== c[k]) ? { F:forecast(s, real, sub), N:next(s, real, sub), k:real.findIndex((o, k) => o !== c[k]) } : { F, N, k:-1 };
    if (real.some((o, k) => o !== F.asked[k].does)) { F = { ...kept.F, calls:c, asked:F.asked.map((a, k) => ({ ...a, does:real[k] })) }; N = kept.N; }      // the picture shows the same
  }
  // What each of them does when these orders are given and nobody insists. A pass that somebody would give of his own will, and that the other orders make impossible, is not offered: he stays.
  function instead(c) {
    const real = c.map((o, k) => reply(t, k, o).action); if (real.every((o, k) => o === c[k])) return real; const { events } = next(s, real, sub);
    return real.map((o, k) => o !== c[k] && passTo(o) >= 0 && events.some(e => (e.t === 'noline' || e.t === 'cut') && e.k === k) ? 'hold' : o);
  }
  const did = (type, f = () => true) => Boolean(F?.events.some(e => e.t === type && f(e))), two = () => t.intent.acts.filter(a => a.act !== 'hold').length > 1;
  // The order a lesson still waits for. Play does not start before it is given.
  const need = () => { const g = guide(), k = g?.k ?? 0; return g?.orders && !over_all() && !g.orders.includes(calls[k]) ? k : -1; };
  // The first player whose order is refused and still stands. Play waits until that is decided.
  const standing = () => film || over_all() ? -1 : slots(t).find(k => calls[k] !== 'hold' && reply(t, k, calls[k]).cause) ?? -1;
  // One that names a man of theirs is over once he does not get the ball any more.
  const tip = () => tips.find(x => x.i >= 0 ? F?.events.some(e => e.i === x.i && (e.t === 'cut' || e.t === 'robbed')) : !x.order || calls[x.k] === 'hold') ?? null;
  // The numbers of their arrows that a square lies on.
  // Does one of theirs without a numbered arrow come to this square, as the orders stand now?
  const comes = q => ['run','robbed','shield'].some(x => did(x, e => e.at === q && !(t.side === 1 && e.i === t.k)));
  const onArrow = q => t.side === 1 ? t.intent.acts.map((a, n) => a.act !== 'shoot' && a.path.includes(q) ? n + 1 : 0).filter(Boolean) : [];
  const shootRow = k => { for (let r = 0; r < H; r++) if (inRange({ ...t, pos:t.pos.map((p, i) => i === k ? sq(0, r) : p) }, k)) return r + 1; return H; };
  function placesOf(k) {
    const g = guide(); if (g && g.k !== undefined && g.k !== k) return [];
    const list = orders(t, k).filter(o => !g?.orders || g.orders.includes(o)).map(order => {
      const x = passTo(order), e = effect(s, calls, k, order, sub), what = x >= 0 ? 'pass' : kind(t, k, order), to = x >= 0 ? passes(k, x) : null, q = order === 'hold' ? t.pos[k] : to ? to.at : order === 'shoot' ? -1 : +order, n = what === 'move' || what === 'sprint' ? onArrow(q) : [];
      const dead = to && e.tone !== 'no' ? to.dead : null;
      return { order, x, what, q, n, e, dead, tone:dead ? 'dead' : e.tone, word:what === 'hold' ? T.stay : what === 'shoot' ? T.shoot : what === 'pass' ? dead ? T.dead[dead.i ? 'cut' : 'line'](who(x), dead.i) : T.passTo(who(x)) : what === 'tackle' ? T.take : n.length ? T.block(two() ? n.join('+') : '') : T.move };
    });
    // Orders that lack stamina: pale, and a touch says why and what helps.
    if (!g) for (const order of cannot(t, k)) { const what = kind(t, k, order); list.push({ order, x:-1, what, q:order === 'shoot' ? -1 : +order, n:[], e:{ tone:'spent' }, dead:null, spent:true, tone:'spent', word:what === 'shoot' ? T.shoot : what === 'tackle' ? T.take : T.move }); }
    // The square a team-mate is on the way to takes the pass. A step onto it would only stop one of the two.
    return list.filter(m => m.x >= 0 || !list.some(p => p !== m && (p.x >= 0 && p.q === m.q && p.q !== t.pos[p.x] || m.spent && p.q === m.q)));
  }
  // An open shot counts as good only when the one with the ball would take it: Kaan does not shoot in the play after a run.
  // The carrier k is sent to a square that team-mate x is about to leave. The rules do not allow it: x stands there when the play begins.
  // true only when k could go there with x gone; for every other square the finger on x means a pass and nothing else.
  function wantsPlace(k, x) {
    const o = calls[x]; if (t.side !== 0 || t.k !== k || x === k || guide() || isNaN(o) || F?.events.some(e => e.t === 'stuck' && e.k === x)) return false;
    return orders({ ...t, pos:t.pos.map((p, i) => i === x ? +o : p) }, k).includes(String(t.pos[x]));
  }
  function ask(k, x) {
    const o = 'pass' + x, can = orders(t, k).includes(o), no = can ? refusal(k, o) : null, off = can && !no ? passes(k, x) : null;
    const more = no ? `“${no.say}”` : !can ? reason(k, o).text : off.dead ? noPass(k, x, off) : '';
    return { k, x, text:`${T.leaves(who(k), at(t.pos[x]), who(x))} ${more}`.trim(), pass:!more };
  }
  // A pass from k to x with the orders as they stand. at: where it is given, the square x will stand on, unless one of ours is still there now.
  // dead: null, {} when they will not be in line, { i, walked } when number i of theirs gets it.
  function passes(k, x, run = calls[x]) {
    const c = calls.slice(); c[k] = 'pass' + x; c[x] = run; const ev = next(s, c, sub).events, go = ev.find(e => e.t === 'move' && e.k === x)?.at, off = ev.find(e => (e.t === 'noline' || e.t === 'cut') && e.k === k);
    return { at:go === undefined || t.pos.includes(go) ? t.pos[x] : go, runs:go !== undefined, dead:!off ? null : off.t === 'cut' ? { i:off.i + 1, walked:off.walked } : {} };
  }
  // Why that pass fails now, and which order of the receiver makes it work.
  function noPass(k, x, { runs, dead }) {
    const ways = orders(t, x).filter(o => (o === 'hold' || dist(t.pos[x], +o) === 1) && o !== calls[x] && !reply(t, x, o).cause && !passes(k, x, o).dead).map(o => o === 'hold' ? 'hold' : row(+o) > row(t.pos[x]) ? 'up' : row(+o) < row(t.pos[x]) ? 'down' : col(+o) < col(t.pos[x]) ? 'left' : 'right');
    return `${dead.i ? T.cutBy(who(k), who(x), dead.i, dead.walked) : T.offLine(who(k), who(x), runs)} ${ways.length ? T.passWhen(who(x), ways.slice(0, 2)) : ''}`.trim();
  }
  const args = (k, o) => { const x = passTo(o); return [who(k), x >= 0 ? who(x) : '', isNaN(o) || row(+o) === row(t.pos[k]) ? 0 : row(+o) + 1]; };
  const doing = (k, m) => m.n?.length ? T.does.block(who(k), '', 0, two() ? m.n.join('+') : '') : (T.does[m.what] ?? T.does.move)(...args(k, m.order));
  function refusal(k, o) {
    const r = reply(t, k, o); if (!r.cause) return null;
    const target = isNaN(o) ? t.pos[k] : +o, y0 = passTo(o), far = r.cause !== 'alone' ? null : y0 >= 0 ? { y:y0, q:who(y0), d:dist(t.pos[k], t.pos[y0]) } : slots(t).filter(y => y !== k).map(y => ({ y, q:who(y), d:dist(target, t.pos[y]), a:at(target) })).sort((a, b) => a.d - b.d)[0];
    if (far && !isNaN(calls[far.y])) far.goes = true;
    const late = r.cause !== 'alone' ? undefined : slots(t).find(y => y !== k && (passTo(o) < 0 || passTo(o) === y) && F?.events.some(e => e.t === 'move' && e.k === y && dist(target, e.at) <= NEAR));      // he will be near enough, but only after this play
    const c = r.cause, mate = r.cause === 'snub' ? t.sore[1] : -1, m = mate >= 0 ? name(mate) : '', j = A(t.on, mate), from = r.cause === 'greedy' ? shootRow(k) : mate === 0 && j >= 0 ? shootRow(j) : 3;
    const all = calls.slice(); all[k] = o; const action = instead(all)[k], act = passTo(action) >= 0 ? 'pass' : kind(t, k, action), [way, q = m] = wayOut(k, o, c, { late, from, j }), more = way === 'snub+' ? T.ends.bench : '', end = way === 'snub+' || way === 'snub' ? mate === 0 ? T.ends.snubEfe : T.ends.snub : T.ends[way];
    return { cause:c, action, way, say:T.say[c](m, from, far), ends:end(who(k), he(k), q, from, far) + more, does:T.does[act](...args(k, action)) };
  }
  // What ends a refusal, or what else he can do: only what the orders and the plays that are left allow. [a key of T.ends, a name for it]
  function wayOut(k, o, c, { late, from, j }) {
    const plays = s.limit - s.turn, subs = s.subs - (sub ? 1 : 0), ball = t.side === 0 && t.k === k, free = x => orders(t, k).includes(x) && !reply(t, k, x).cause, shoots = ball && free('shoot') && canScore(t);
    const mate = () => { const x = ball ? slots(t).find(x => x !== k && free('pass' + x) && !passes(k, x).dead) : undefined; return x === undefined ? null : ['passTo', who(x)]; }, other = none => mate() ?? [shoots ? 'shoot' : none];
    if (c === 'greedy') {
      const down = row(t.pos[k]) - from + 2, to = t.pos[k] - W, back = plays > down && t.en[t.on[k]] >= down && free(String(to)) && ends(k, String(to)).side === 0;
      if (shoots || back) return [shoots && back ? 'greedy' : shoots ? 'shoot' : 'backTo'];
      const b = sub || !s.subs ? -1 : s.bench.findIndex((_, b) => { const x = swap(s, [k, b]), all = calls.slice(); all[k] = o; return !reply(x, k, o).cause && all.every((y, i) => orders(x, i).includes(y)) && next(s, all, [k, b]).events.some(e => e.t === 'pass' && e.k === k); });
      return b >= 0 ? ['change', name(s.bench[b])] : ['noWay'];
    }
    // To her and back again takes the ball over a third player: she passes to him, he to the one she is angry with, that one to her.
    if (c === 'snub') { const pass = plays >= 4 && j >= 0 && t.on.length > 2, bench = plays >= 2 && subs >= 2; return pass ? [bench ? 'snub+' : 'snub'] : bench ? ['benchOnly'] : other('never'); }
    if (plays < 2) return ['last'];
    if (c === 'trust') { const all = calls.slice(); all[k] = 'hold'; return forecast(s, instead(all), sub).hearts[t.on[k]] > 0 ? ['trust'] : other('trustLost'); }
    if (c === 'safety') return ball && inRange(t, k) && canScore(t) ? ['safety'] : plays >= (ball ? 3 : 4) ? ['safetyPass'] : ['never'];
    return c === 'alone' && late !== undefined ? ['aloneLate', who(late)] : [c];
  }
  // The position after this play when k does o, the others as they stand.
  const ends = (k, o) => { const all = calls.slice(); all[k] = o; return next(s, instead(all), sub).end; };
  // What the one with the ball can do so that nobody takes it from him in this play.
  function saves() {
    const k = t.k, safe = x => orders(t, k).includes(x) && !reply(t, k, x).cause && ends(k, x).side === 0;
    return [slots(t).some(x => x !== k && orders(t, k).includes('pass' + x) && !reply(t, k, 'pass' + x).cause && orders(t, x).some(o => !reply(t, x, o).cause && !passes(k, x, o).dead)) && 'pass', canScore(t) && orders(t, k).includes('shoot') && !reply(t, k, 'shoot').cause && 'shoot', orders(t, k).some(o => !isNaN(o) && safe(o)) && 'move'].filter(Boolean);
  }
  // The button that takes what he does instead, with what that brings him: a heart up or down, as the forecast has it.
  const letText = (k, no) => T.let(no.does, forecast(s, instead(calls), sub).hearts[t.on[k]]);
  // What an order brings, from the computed play and not from the order: a pass that fails and a step that is not possible are never announced as done.
  const fails = (k, order, n) => {
    const x = passTo(order), pass = x >= 0 ? passes(k, x) : null; if (pass?.dead) return noPass(k, x, pass);
    const e = n.events.find(e => e.t === 'stuck' && e.k === k); if (!e) return ''; const j = n.end.pos.indexOf(e.at); return T.stuck(who(k), at(e.at), j >= 0 ? who(j) : '');
  };
  const sentence = (k, m) => {
    const no = refusal(k, m.order); if (no) return `“${no.say}” ${no.ends}`; const c = calls.slice(); c[k] = m.order; const n = next(s, c, sub), bad = fails(k, m.order, n), r = story(t, n); if (bad && passTo(m.order) >= 0) return bad;
    return `${bad ? bad + ' ' : r.p === t.on[k] && ['pass','carry','goal','keep','tackle'].includes(r.key) ? '' : doing(k, m) + ' '}${tell(T, r)}`;
  };
  // Why player k cannot do that. The words belong to the code that why() gives.
  function reason(k, o) {
    const x = passTo(o), code = orders(t, k).includes(o) ? '' : why(t, k, o), q = isNaN(o) ? -1 : +o, d = q < 0 ? 0 : dist(t.pos[k], q), p = who(k), ball = q >= 0 && t.side === 1 && q === t.opp[t.k], cross = q >= 0 && col(q) !== col(t.pos[k]) && row(q) !== row(t.pos[k]) && d === 2;
    let key = code || 'lesson';
    if (code === 'far') key = ball ? cross ? 'diagonalBall' : 'farBall' : cross ? 'diagonal' : gift(t, k) === 'pace' ? 'far2' : 'far';
    if (code === 'theirs' && t.side === 1 && d === 1) key = 'nothim'; if (code === 'theirs' && ball && d === 2) key = 'twoBall';
    const j = q >= 0 ? t.pos.indexOf(q) : -1; if (code === 'ours' && j >= 0 && !isNaN(calls[j])) key = 'oursYet';
    const wall = code === 'blocked' ? t.opp.indexOf(wallOf(t, k)) : -1, off = wall >= 0 && N?.events.some(e => e.t === 'run' && e.i === wall && col(e.at) !== col(t.pos[k]));
    if (wall >= 0) return { code, text:T.not.blocked(p, wall + 1, off) };
    return { code:code || 'lesson', text:key === 'lesson' ? T.not.lesson(say(guide()?.text)) : T.not[key](p, x >= 0 ? who(x) : j >= 0 ? who(j) : '', shootRow(k), at(Math.max(q, 0))) };
  }

  // ----- the picture -----
  // Whom or what number i of theirs goes after, as scheme() of v3.js has it.
  function follows(i) {
    const job = t.jobs[i]; if (job === 'wait') return null; const others = slots(t).filter(k => k !== t.k); if (t.side === 1) return isKeeper(i) ? 'o' + t.k : null; if (job === 'mark') {
      for (const j of [...t.opp.keys()].filter(j => t.jobs[j] === 'mark').sort((a, b) => dist(t.opp[a], t.pos[t.k]) - dist(t.opp[b], t.pos[t.k]) || a - b)) { const k = others.sort((a, b) => dist(t.pos[a], t.opp[j]) - dist(t.pos[b], t.opp[j]) || a - b).shift(); if (j === i) return k === undefined ? null : P(k); } }
    if (job === 'guard' && others.length) return P(others.sort((a, b) => row(t.pos[b]) - row(t.pos[a]) || Math.abs(col(t.pos[a]) - col(t.opp[i])) - Math.abs(col(t.pos[b]) - col(t.opp[i])) || a - b)[0]);
    return P(t.k);
  }
  const ahead = q => cells.map((_, x) => x).filter(x => col(x) === col(q) && row(x) > row(q)), behind = q => cells.map((_, x) => x).filter(x => col(x) === col(q) && row(x) < row(q));
  // Who stops the shot at the end of arrow a, as the orders stand: one of ours stood in its column when the play began, and this one is there after our orders, the first the ball meets.
  const saverOf = a => F && t.pos.some(q => a.then.includes(q)) ? slots(t).filter(k => a.then.includes(F.end.pos[k])).sort((a, b) => row(F.end.pos[b]) - row(F.end.pos[a]))[0] : undefined;
  function picture() {
    const plan = t, figures = [], arrows = [], ghosts = [], marks = [], numbers = [], rings = [];
    plan.on.forEach((id, k) => figures.push({ id:'p' + id, side:'us', look:id, square:(over_all() && s.end && !resetAfter() ? s.end.pos : plan.pos)[k], hearts:plan.hearts[id], tired:plan.en[id] < 1, ball:plan.side === 0 && plan.k === k, chosen:sel === k }));
    if (benchShown()) plan.bench.forEach((id, b) => figures.push({ id:'p' + id, side:'us', look:id, square:null, bench:b, hearts:plan.hearts[id] }));
    plan.opp.forEach((q, i) => figures.push({ id:'o' + i, side:'them', job:plan.jobs[i], square:q, ball:plan.side === 1 && plan.k === i }));
    if (F) {
      const ev = f => F.events.some(f), won = F.goal === 0, end = F.end, tackled = F.tackles.find(x => x.side === 0);
      // Theirs. An arrow that will not be walked to its end is drawn shut.
      if (plan.side === 1) {
        const acts = plan.intent.acts, shut = acts.map(a => Boolean(tackled) || a.act !== 'shoot' && a.path.some(q => end.pos.includes(q))), on = tackled ? -1 : Math.max(0, shut.indexOf(false));
        acts.forEach((a, n) => {
          if (a.act === 'hold') return; const off = shut[n];
          arrows.push({ from:'o' + plan.k, to:a.act === 'shoot' ? `ourgoal:${col(plan.opp[plan.k])}` : a.at, style:a.act === 'shoot' ? 'theirshot' : n === on ? 'theirs1' : 'theirs2', ...(a.act === 'dribble' && a.path.length > 1 ? { via:a.path[0] } : {}), dash:a.act === 'pass', shut:off });
          // The shot that follows as soon as the ball is there: an arrow of its own, into the goal. It is stopped when one of ours stood in the column as the play began and one of ours is there now: he has a ring.
          if (a.then && !off) {
            const goal = `ourgoal:${col(a.at)}`, saver = saverOf(a), open = n === on ? did('theyshoot', e => e.quick) : saver === undefined;
            if (open) arrows.push({ from:a.at, to:goal, style:n === on ? 'theirshot' : 'theirshot2', shut:false }); else if (n === on && saver !== undefined) { arrows.push({ from:a.at, to:end.pos[saver], style:'theirshot', shut:true }); rings.push({ at:P(saver), color:'#5ff0c0' }); } if (n === on && open) { marks.push({ square:goal, kind:'danger' }); for (const q of a.then) marks.push({ square:q, kind:'theirlane' }); }
          }
          if (two()) numbers.push({ at:a.act === 'shoot' ? `ourgoal:${col(plan.opp[plan.k])}` : a.at, n:n + 1, on:n === on && !off, shut:off });
        });
      }
      walks(plan, F).forEach(({ i, to, via, rob, cut, shut }) => {
        const q = to, ball = rob || plan.side === 0 && q === plan.pos[plan.k];
        if (to !== plan.opp[i]) arrows.push({ from:'o' + i, to, ...(via >= 0 ? { via } : {}), style:rob || cut ? 'theirs1' : 'run', shut });
        if (ball) marks.push({ square:q, kind:won ? 'covered' : rob ? 'danger' : 'safe' }); if (rob) rings.push({ at:'o' + i, color:'#ff2f49' });      // green once the orders keep the ball from him
      });
      // The column of a shot: theirs now or after this play, and ours when it is on offer.
      if (!over_all()) {
        const g = guide(), k = sel >= 0 ? places.some(m => m.order === 'shoot' && m.tone !== 'no' && !m.spent) ? sel : -1 : need() >= 0 && g.orders.includes('shoot') ? need() : F.acts.indexOf('shoot'); if (k >= 0) for (const q of ahead(plan.pos[k])) marks.push({ square:q, kind:'lane' });
        const from = plan.side === 1 && theyScore(plan) ? tackled ? -1 : plan.opp[plan.k] : F.goal < 0 && N.side === 1 && !N.outcome && theyScore(N) ? end.opp[N.k] : -1; if (from >= 0) for (const q of behind(from)) marks.push({ square:q, kind:'theirlane' });
        // A shot at once in the next play: its goal is marked now, while a player can still go into the column.
        const soon = F.goal < 0 && !N.outcome ? scoresAtOnce(N) : null; if (soon) { marks.push({ square:`ourgoal:${soon.at}`, kind:'danger' }); for (const q of behind(soon.from)) if (!marks.some(m => m.square === q && m.kind === 'theirlane')) marks.push({ square:q, kind:'theirlane' }); }
      }
      if (look >= 0) {
        const f = follows(look); if (f) rings.push({ at:f, color:'#ff4b5c' });
        for (const q of plan.side === 1 && look === plan.k ? plan.intent.acts.map(a => a.at) : [plan.intent.to[look]]) if (q >= 0 && q !== plan.opp[look]) marks.push({ square:q, kind:'aim' });
      }
      // The keeper moves after our ball, so the next shot meets him here.
      if (!over_all()) for (const e of F.events) if (e.t === 'run' && isKeeper(e.i)) ghosts.push({ id:'o' + e.i, square:e.at, tone:'them' });
      // Ours: what was asked, and in violet what a player does of his or her own will.
      // A pass goes to where he stands when it comes. Somebody may push him away after that.
      const meets = (k, x) => (F.events.find(e => ['pass','noline'].includes(e.t) && e.k === k && e.x === x) ?? F.events.find(e => ['move','tackle'].includes(e.t) && e.k === x))?.at ?? plan.pos[x];
      slots(plan).forEach(k => {
        const asked = F.calls[k], does = F.acts[k], no = Boolean(F.asked[k].cause), from = P(k), aim = o => o === 'shoot' ? `theirgoal:${col(plan.pos[k])}` : passTo(o) >= 0 ? meets(k, passTo(o)) : +o;
        if (no && asked !== 'hold') arrows.push({ from, to:aim(asked), style:'refused' });
        if (does === 'hold') return;
        const x = passTo(does), lost = x >= 0 && ev(e => (e.t === 'cut' || e.t === 'noline') && e.k === k), stuck = ev(e => e.t === 'stuck' && e.k === k);
        arrows.push({ from:x >= 0 ? plan.pos[k] : from, to:lost && F.cut ? F.cut.at : aim(does), style:no ? 'will' : x >= 0 ? 'pass' : does === 'shoot' ? 'shot' : 'order', shut:stuck || lost && !F.cut });
        if (!isNaN(does) && !stuck) { if (ev(e => e.t === 'tackle' && e.k === k)) marks.push({ square:+does, kind:'take' }); else ghosts.push({ id:from, square:+does, tone:no ? 'will' : 'order' }); }
      });
    }
    // Ela measures two steps: for a pass from where she stands, for a step from the square she would go to. The squares are marked, and who counts has a ring.
    const st = standing(), el = sel >= 0 ? sel : st; if (el >= 0 && plan.on[el] === 4 && plan.on.length > 1 && !guide()) {
      const o = sel >= 0 ? hover?.order : calls[el], from = o && !isNaN(o) ? +o : plan.pos[el];
      for (const q of cells.keys()) if (q !== from && dist(q, from) <= NEAR) marks.push({ square:q, kind:'near' });
      slots(plan).forEach(k => { if (k !== el && dist(plan.pos[k], from) <= NEAR) rings.push({ at:P(k), color:'#5ff0c0' }); });
    }
    if (sel >= 0) {
      for (const m of places) if (m.what !== 'hold') for (const at of m.x >= 0 && m.q !== plan.pos[m.x] ? [m.q, plan.pos[m.x]] : [m.q]) marks.push({ square:m.order === 'shoot' ? `theirgoal:${col(plan.pos[sel])}` : at, kind:m.tone === 'no' || m.dead || m.spent ? 'no' : m.what === 'tackle' ? 'take' : 'place', hot:hover?.order === m.order });
      rings.push({ at:P(sel) });
    }
    if (coming >= 0) slots(plan).forEach(k => rings.push({ at:P(k), color:k === hover?.k ? '#ffffff' : undefined }));
    if (tip()?.k >= 0 && sel < 0) rings.push({ at:P(tip().k), color:'#ffffff' }); else if (tip()?.i >= 0 && sel < 0) rings.push({ at:'o' + tip().i, color:'#ff2f49' });
    return { team:view.team ?? s.team, figures, arrows, ghosts, marks, numbers, rings, restart:resetAfter() && s.turn > first };
  }
  const isKeeper = i => ['keep','mid','guard'].includes(t.jobs[i]);
  const resetAfter = () => !s.puzzle && s.events.some(e => e.t === 'goal');
  const benchShown = () => s.bench.length > 0 && !(s.puzzle && !s.subs && !sub && !s.moves.some(m => m.sub));
  // Stamina: a bar for each step a player can still go. The word stands at the chosen one unless a team-mate's name is right beside it, and 'tired' where no bar is left.
  const bars = (id, word) => t.en[id] < 1 ? `<span class="ti">${T.tired}</span><em class="h${t.hearts[id]}">♥${t.hearts[id]}</em>` : `${word ? `<small>${T.legs}</small>` : ''}<span class="lg">${Array.from({ length:squad[id].max }, (_, i) => `<i${i < t.en[id] ? ' class="f"' : ''}></i>`).join('')}</span><em class="h${t.hearts[id]}">♥${t.hearts[id]}</em>`;
  const clamp = (x, w) => Math.max(w / 2 + 6, Math.min(box2[0] - w / 2 - 6, x));

  // Their number, over the head, where no figure of ours can hide it. Red with the way he goes when he is about to take the ball.
  const badge = (i, q) => {
    const to = t.intent.to[i], hot = !over_all() && t.side === 0 && to === t.pos[t.k] && to !== q && did('robbed', e => e.i === i), [hx, hy] = V.project('o' + i, 'head'), beside = t.pos.includes(q + W) || flat && t.opp.includes(q + W), x = beside ? hx + (col(q) ? -32 : 32) : hx, y = beside ? hy + 36 : hy;      // beside the head when a name behind him is there
    return `<span class="nr${hot ? ' hot' : ''}" style="left:${(x - lens[q].l).toFixed(0)}px;top:${(Math.max(8, y) - lens[q].t).toFixed(0)}px">${i + 1}${hot ? row(to) < row(q) ? '↓' : row(to) > row(q) ? '↑' : col(to) < col(q) ? '←' : '→' : ''}</span>`;
  };

  // Where the names, and the words of their jobs, stand: at the feet, or beside them when that covers somebody. Each takes the place that covers least of the heads, bodies, numbers and labels.
  // tags: the box of every name, which a finger on it means.
  let tags = [];
  function setLabels() {
    // The word on a place stays inside the board.
    for (const { m } of pills) { const el = m.q >= 0 && cells[m.q]?.querySelector('.do'); if (!el) continue; const half = el.offsetWidth / 2 * (hover?.order === m.order ? 1.2 : 1) + 2, x = lens[m.q].x, to = Math.max(half, Math.min(box2[0] - half, x)); if (to !== x) el.style.marginLeft = (to - x).toFixed(0) + 'px'; }
    tags = []; const men = [...slots(t).map(k => [P(k), t.pos[k]]), ...t.opp.map((q, i) => ['o' + i, q])].filter(([, q]) => q >= 0).map(([id, q]) => { const [x, y] = V.project(id, 'head'), foot = V.project(q)[1]; return { id, q, x, y, foot }; });
    const boxOf = (x, y, w, h) => [x - w / 2, y, x + w / 2, y + h], over = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const taken = men.flatMap(m => { const el = cells[m.q].querySelector('.nr'), head = Math.min(30, (m.foot - m.y) * .5); return [[boxOf(m.x, m.y, 30, head), 4, m.id], [boxOf(m.x, m.y + head, 28, m.foot - m.y - head), 1.4, m.id], ...(el ? [[boxOf(parseFloat(el.style.left) + lens[m.q].l, parseFloat(el.style.top) + lens[m.q].t - 11, el.classList.contains('hot') ? 40 : 21, 21), 9, '']] : [])]; });
    for (const m of [...men].sort((a, b) => a.id[0] === b.id[0] ? b.q - a.q : a.id[0] === 'p' ? -1 : 1)) {
      const el = cells[m.q].querySelector('.pl,.mn'); if (!el) continue; const c = lens[m.q], ours = m.id[0] === 'p', id = ours ? +m.id.slice(1) : -1, two = el.classList.contains('tight');
      const w = ours ? two ? 62 : Math.max(el.offsetWidth || 0, 30 + name(id).length * 7) : el.offsetWidth || 50, h = ours ? two ? 33 : 20 : 15, side = w / 2 + 13, low = c.b - h, mid = Math.min(low, m.foot - 9), up = m.y + (m.foot - m.y) * .4;
      let best = null; for (const [n, [x, y]] of [[c.x, low], [c.x, mid], [m.x + side, mid], [m.x - side, mid], [m.x + side, up], [m.x - side, up], [m.x + side, low], [m.x - side, low], [m.x + side, m.y + 2], [m.x - side, m.y + 2]].entries()) {
        const X = Math.max(w / 2 + 2, Math.min(box2[0] - w / 2 - 2, x)), Y = Math.max(2, Math.min(box2[1] - h - 1, y)), b = boxOf(X, Y, w, h), cost = n * 14 + taken.reduce((sum, [r, much, who]) => sum + over(b, r) * (who === m.id ? much * .5 : much), 0); if (!best || cost < best.cost) best = { cost, X, Y, b, over:cost - n * 14 };
      }
      if (!ours && best.over > 250) { el.style.visibility = 'hidden'; continue; }      // no room at all: a touch on him says the word
      Object.assign(el.style, { left:(best.X - c.l).toFixed(0) + 'px', top:(best.Y - c.t).toFixed(0) + 'px', bottom:'auto' }); taken.push([best.b, 9, '']); if (ours) tags.push({ k:A(t.on, id), q:m.q, b:best.b });
    }
  }

  function draw() {
    if (!s || box.hidden) return; plan(); if (!lens.length || stopped) return;      // no size yet: fit() draws when there is one
    if (film) { frame(); return; }
    places = sel >= 0 && !over_all() ? placesOf(sel) : []; pills = [];
    const pic = picture(), key = JSON.stringify(pic); if (key !== was) { was = key; V.show(pic); }
    cells.forEach((b, q) => {
      const k = t.pos.indexOf(q), i = t.opp.indexOf(q), m = places.find(x => x.q === q), n = onArrow(q), L = [], lo = k >= 0 || i >= 0 || m?.x >= 0; let h = '';
      const beside = list => list.some(p => row(p) === row(q) && Math.abs(col(p) - col(q)) === 1);
      if (k >= 0) {
        const id = t.on[k], sore = t.sore[id]; L.push(who(k)); if (t.side === 0 && t.k === k) L.push(T.ball); L.push(T.has(t.en[id], squad[id].max, t.hearts[id])); if (sore >= 0) L.push(T.soreAt(name(sore)).trim());
        if (!m || m.what === 'hold') h += `<span class="pl e${col(q)}${beside(t.pos) && !guide() ? ' tight' : ''}${sel === k ? ' on' : ''}${F?.asked[k].cause ? ' no' : ''}"><b>${who(k)}</b>${guide() ? '' : bars(id, !beside(t.pos) && (sel === k && !places.some(m => m.x >= 0 && row(m.q) === row(q)) || lesson?.key === 'legs' && sel < 0 && k === slots(t).find(x => t.en[t.on[x]] < squad[t.on[x]].max)), k)}${sore >= 0 && t.on.includes(sore) ? '<u>!</u>' : ''}</span>`;
        if (sel === k) L.push(T.chosen); if (calls[k] !== 'hold') L.push(T.order(T.does[passTo(calls[k]) >= 0 ? 'pass' : kind(t, k, calls[k])](...args(k, calls[k]))));
      } else if (i >= 0) { L.push(T.theirMan(i + 1) + ', ' + T.job[t.jobs[i]].toLocaleLowerCase(lang())); if (t.side === 1 && t.k === i) L.push(T.ball); h += badge(i, q); if (!m && sel < 0) h += `<span class="mn${t.side === 1 && t.k === i ? ' b' : ''}">${T.job[t.jobs[i]]}</span>`; }
      else L.push(T.empty);
      if (!over_all()) { for (const x of n) if (t.intent.acts[x - 1].at === q) L.push(T.numbered(x)); if (did('robbed', e => e.at === q && e.k === k)) L.push(T.red); else if (comes(q)) L.push(T.comes); }
      if (m && m.what !== 'hold') {
        h += `<span class="do ${m.tone}${hover?.order === m.order ? ' hot' : ''}${lo ? ' lo' : ''}${m.x >= 0 && beside(places.filter(x => x.what !== 'hold').map(x => x.q)) ? ' two' : ''}">${m.e.tone === 'no' ? '<s>✕</s>' : ''}${m.word}</span>`; pills.push({ m, x:lens[q].x, y:lo ? lens[q].t + (lens[q].b - lens[q].t) * .74 : lens[q].y });
        L.unshift(`${m.x >= 0 ? T.pass + ': ' + who(m.x) : m.word}${m.tone !== 'plain' ? ', ' + T.tone[m.tone] : ''}`);
      }
      if (b.innerHTML !== h) b.innerHTML = h;
      b.setAttribute('aria-label', `${L.map(x => x.replace(/\.$/, '')).join(', ')}. ${T.place(row(q) + 1, COLS[col(q)])}`); b.tabIndex = m || k >= 0 || i >= 0 ? 0 : -1; b.setAttribute('aria-pressed', String(sel >= 0 && k === sel));
    });
    setLabels();
    const sh = places.find(m => m.order === 'shoot'); goalB.innerHTML = sh ? `<span class="do ${sh.e.tone}${hover?.order === 'shoot' ? ' hot' : ''}">${sh.e.tone === 'no' ? '<s>✕</s>' : ''}${sh.word}</span>` : ''; goalB.tabIndex = sh ? 0 : -1;
    goalB.setAttribute('aria-label', (sh ? `${sh.word}${sh.e.tone !== 'plain' ? ', ' + T.tone[sh.e.tone] : ''}. ` : '') + T.goalButton);
    if (sh) { const x = V.project(`theirgoal:${col(t.pos[sel])}`)[0], pill = goalB.firstChild; pill.style.left = x - parseFloat(goalB.style.left) + 'px'; pills.push({ m:sh, x, y:parseFloat(goalB.style.top) + 22 }); }
    [...$('rows').children].slice(0, H).forEach((b, r) => b.classList.toggle('on', sel >= 0 && t.side === 0 && t.k === sel && r + 1 >= shootRow(sel)));
    grid.setAttribute('aria-label', T.pitch); box.classList.toggle('choosing', sel >= 0 || coming >= 0); box.classList.toggle('over', over_all());
    overlay(); frame();
  }
  // The hand of a lesson is all that lies on top.
  function overlay() {
    const g = guide(), p = tip(), k = g && g.k !== undefined ? g.k : p?.order ? p.k : -1, o = p?.order ?? g?.orders?.find(x => x !== 'hold'); let h = '';
    if (k >= 0 && o && k < t.on.length && !head && !fork && standing() < 0 && sel < 0 && calls[k] === 'hold' && !over_all()) {
      const a = lens[t.pos[k]], b = o === 'shoot' ? { x:V.project(`theirgoal:${col(t.pos[k])}`)[0], y:parseFloat(goalB.style.top) + 22 } : lens[passTo(o) >= 0 ? t.pos[passTo(o)] : +o];
      if (b) h = `<div class="hand" style="left:${a.x}px;top:${a.y}px;--dx:${b.x - a.x}px;--dy:${b.y - a.y}px"></div>`;
    }
    if (over.innerHTML !== h) over.innerHTML = h;
  }
  function idle() {
    const g = guide(), last = !s.puzzle && s.turn === s.limit - 1, given = calls.some(c => c !== 'hold');
    if (over_all()) return T.finished; if (g?.text) {
      const shoots = g.orders?.includes('shoot'), ghost = F?.events.some(e => e.t === 'run' && isKeeper(e.i)), done = need() < 0 && calls[g.k ?? 0] !== 'hold';
      return done ? wrong() || (did('shot') ? T.shotFirst + ' ' : '') + T.nowPlay : say(g.text) + (shoots && ghost ? ' ' + T.ghostTip : '');
    } if (tip()?.text) return say(tip().text);
    if (s.turn === first && view.line && !s.moves.length && !given) return say(view.line);
    const text = now(given, last); if (!last || given) return text;
    const lead = s.goals[0] - s.goals[1], they = t.side === 1, can = scorable(), aim = T.lastAim(lead, can, they); return lead < -1 || lead === -1 && !can || !they && lead >= 0 && !(lead === 0 && can) ? aim : `${aim} ${text}`;      // nothing can change the result: nothing else is said
  }
  // Can we score in this play, with a change or without one? Only with the ball at our feet when it begins, by somebody who would shoot.
  const scorable = () => s.side === 0 && [sub, ...!sub && s.subs ? s.bench.map((_, b) => [s.k, b]) : []].some(x => { const y = swap(s, x); return y.side === 0 && canScore(y) && !reply(y, y.k, 'shoot').cause; });
  // Why Play is not the thing to press yet: what goes wrong with the orders as they stand. '' when nothing does.
  function wrong() {
    const r = story(t, N); if (r.tone !== 'bad') return ''; const k = A(t.on, r.p);
    if (r.key === 'robbed') return T.chased(who(k), r.foe, saves()); if (r.key === 'theirs') return T.theyShoot(t.k + 1);
    if (r.key === 'quick') return r.why === 'quickLeft' ? T.quickStay(name(r.p)) : r.why === 'quickLate' && !sure(s) ? T.why.quickLate(name(r.p)) : quickText(r.arrow);
    if (r.key === 'cut') { const x = A(t.on, r.q); return noPass(k, x, passes(k, x)); }
    if (sure(kept.N)) return T.sureLine(ways()); return r.then === 'danger' ? T.shotComes : r.then === 'quick' ? T.quickComes(COLS[scoresAtOnce(N).at]) : T.wrong(tell(T, r));
  }
  // A shot on arrival is coming, along arrow n. What is named as an answer is one: every order was tried with the others as they stand.
  // The arrow is named only when whoever covers it stops the shot. Else the player and the square that do.
  function quickText(n) {
    if (sure(s)) return T.quickNone; const { path } = t.intent.acts[Math.max(0, n - 1)], all = two() ? 2 : 1, ball = t.opp[t.k];
    const one = slots(t).flatMap(k => orders(t, k).filter(o => !isNaN(o) && o !== calls[k] && !calls.some((c, x) => x !== k && c === o) && !reply(t, k, o).cause).map(o => ({ k, q:+o, stops:!concedes(t, calls.map((c, x) => x === k ? o : c)) })));
    const cover = one.filter(x => path.includes(x.q)), take = one.some(x => x.q === ball && x.stops), best = cover.find(x => x.stops) ?? (take ? null : one.find(x => x.stops));
    if (cover.length && cover.every(x => x.stops)) return T.quick(n, all, take); if (best) return T.quickWho(n, all, who(best.k), at(best.q), take);
    return take ? T.quickTake(n, all) : cover.length || two() ? T.quickBoth(n) : T.quickFar();
  }
  // Stamina and hearts are explained once, when they have changed: before an order, or with orders that need nothing else said. It counts when the line stood there long enough to be read.
  let lesson = null, taughtNow = false;
  const known = key => told.has(key) || Boolean(opts.told?.(key));
  function teach(last, key = ['legs', 'heart'].find(k => due[k] && !known(k))) {
    if (last || !key || known(key) || guide()) return ''; if (lesson?.key !== key) lesson = { key, at:performance.now() }; taughtNow = true; return T[{ legs:'legTip', heart:'heartTip', near:'nearTip' }[key]];
  }
  function untaught() { if (lesson && performance.now() - lesson.at >= READ) { told.add(lesson.key); try { opts.tell?.(lesson.key); } catch (e) { console.error(e); } } lesson = null; }
  // What matters most in this play. A danger that the orders have dealt with is not repeated.
  function now(given, last = false) {
    const free = slots(t).filter(k => calls[k] === 'hold'), chaser = t.side === 0 ? t.intent.to.indexOf(t.pos[t.k]) : -1, rob = chaser >= 0 && did('robbed'), shot = t.side === 0 && canScore(t) && !reply(t, t.k, 'shoot').cause;
    if (given) {      // the others may have an order in the same play
      const bad = wrong(); if (bad) return bad; if (story(t, kept.N).soon) return T.goalThenShot;
      if (several < 2 && !guide() && free.length && free.length < calls.length) return T.more(free.map(who));
      return teach(last) || (chaser >= 0 && !did('shot') ? T.solved(chaser + 1) : T.nowPlay);
    }
    if (t.side === 1 && theyScore(t)) return T.theyShoot(t.k + 1);
    if (t.side === 1) { const r = story(t, N); if (r.key === 'quick') return quickText(r.arrow); const a = t.intent.acts[0]; if (a.then && a.shut >= 0 && r.key === (a.act === 'pass' ? 'theypass' : 'therun') && r.arrow < 2) return T.quickStay(who(a.shut)); }
    if (chaser < 0 && !shot && !last) {
      const out = slots(t).find(k => t.en[t.on[k]] < 1); if (out !== undefined && s.subs && !sub && s.bench.some(id => s.en[id] > 0) && (!spentAt || spentAt === s)) { spentAt = s; return T.spentTip(who(out)); }
      const x = teach(last); if (x) return x;
      if (t.side === 0 && row(t.pos[t.k]) > 1 && (!keeperAt || keeperAt === s) && F?.events.some(e => e.t === 'run' && isKeeper(e.i))) { keeperAt = s; return T.keeperTip; }
      if (t.side === 0 && !s.puzzle && s.turn > 0 && (!jobsAt || jobsAt === s)) { jobsAt = s; return T.jobTip; }
    }
    if (t.side === 1) return T.theirs(t.intent.acts.filter(a => a.act !== 'hold').length, t.k + 1);
    if (shot) return T.canShoot(who(t.k)); if (chaser >= 0) return (gift(t, t.k) === 'shield' && t.en[t.on[t.k]] > 0 ? T.chasedHold : T.chased)(who(t.k), chaser + 1, saves());
    return T.ours(who(t.k));
  }
  // The order of player k in a word or two, or that he or she says no and does something else.
  function chip(k) {
    const o = calls[k], x = passTo(o), word = o => { const what = passTo(o) >= 0 ? 'pass' : kind(t, k, o); return T.chip[what](passTo(o) >= 0 ? who(passTo(o)) : isNaN(o) ? '' : at(+o)); }, no = F?.asked[k].cause, dead = did('stuck', e => e.k === k) || x >= 0 && did('noline', e => e.k === k) || x >= 0 && did('cut', e => e.k === k);
    return { cls:coming >= 0 ? 'free' : no ? 'no' : o === 'hold' ? '' : dead ? 'dead' : 'set', text:coming >= 0 ? T.off : sel === k ? o === 'hold' ? T.stay : T.clear : no ? T.saysNo(word(F.asked[k].does)) : word(o) };
  }
  // Everything off the pitch.
  function frame() {
    taughtNow = false; const st = standing(), p = $('line').firstChild, set = (cls, h) => { p.className = cls; if (p.innerHTML !== h) { p.innerHTML = h; fitLine(p); } };
    if (film) set('', html(T.watch)); else if (note || hover?.order && sel >= 0) set('said', html(note || sentence(sel, hover)));
    else if (fork) set('ask', `<span>${html(fork.text)}</span><span class="two">${fork.pass ? `<button type="button" data-b="pass">${html(T.passTo(who(fork.x)))}</button>` : ''}<button type="button" data-b="other">${html(T.other)}</button></span>`);
    else if (toast) set('said', html(toast.text));
    else if (st >= 0 && sel < 0 && coming < 0) { const no = refusal(st, calls[st]); set('ask', `<span><b>${html(who(st))}: “${html(no.say)}”</b> ${html(no.ends)}</span><span class="two"><button type="button" data-b="let">${html(letText(st, no))}</button><button type="button" data-b="other">${html(T.other)}</button></span>`); }
    else if (head && sel < 0 && coming < 0) set(head.tone, `<span><b>${html(head.text)}</b> ${html([head.why, head.more].filter(Boolean).join(' '))}</span>`);
    // News of the whole match, from the page around the pitch: while nothing else has to be said, until the play after it could be read.
    else if (news && !s.outcome && sel < 0 && coming < 0 && !sub && calls.every(c => c === 'hold')) { if (!stopped) news.at ??= performance.now(); set('news', `<span>${html(news.text())}</span>${news.label ? `<button type="button" data-b="news">${html(news.label())}</button>` : ''}`); }
    else set('', html(coming >= 0 ? hover?.k >= 0 ? T.goesOff(name(s.on[hover.k]), name(s.bench[coming])) : T.comeOn(name(s.bench[coming])) : sel >= 0 ? chosen(sel) : sub && !guide() ? T.changed(name(t.on[sub[0]]), name(s.on[sub[0]])) : idle()));
    if (lesson && !taughtNow) untaught();
    const redo = news && news.at !== undefined && p.className !== 'news' ? news : news ? null : later, ag = $('again'); ag.hidden = !redo?.label || over_all(); if (!ag.hidden) ag.textContent = redo.label();
    const last = !s.puzzle && !over_all() && s.turn === s.limit - 1;
    const g = view.goal ? say(view.goal) : '', title = say(view.title), zero = s.puzzle ? view.from ?? 0 : 0, turn = T.turn(Math.min(s.turn + (over_all() ? 0 : 1), s.limit) - zero, s.limit - zero);
    const showGoals = film?.score ?? s.goals; const roomy = !ag.hidden; $('score').innerHTML = s.puzzle ? `<small>${html(title ? title + ' · ' : '')}${turn}</small><b>${html(g || T.explainAim[s.aim])}</b>` : `<small>${turn}${last ? ` · <em>${T.last}</em>` : ''}${title && !roomy ? ' · ' + html(title) : ''}</small><b class="sc"><i></i>${showGoals[0]} – ${showGoals[1]}<i class="t"></i></b>`;
    if (!s.puzzle) $('score').setAttribute('aria-label', `${turn}. ${T.score(...showGoals)}`); else $('score').removeAttribute('aria-label');
    $('menu').setAttribute('aria-label', T.menu);
    const os = $('orders'), had = os.contains(document.activeElement) ? document.activeElement.dataset.k : null, oh = over_all() ? '' : slots(t).map(k => { const c = chip(k); return `<button type="button" data-k="${k}" class="${c.cls}${sel === k ? ' on' : ''}" aria-pressed="${sel === k}" aria-label="${html(`${who(k)}: ${c.text}`)}"><b>${who(k)}</b><span>${html(c.text)}</span></button>`; }).join('');
    os.setAttribute('aria-label', T.orders); os.classList.toggle('seen', Boolean(film)); if (os.innerHTML !== oh && !film) { os.innerHTML = oh; if (had !== null) os.querySelector(`[data-k="${had}"]`)?.focus(); }
    const f = $('fore'), wait = need();
    if (film) f.classList.add('seen');
    else if (!N) { f.className = 'tch-fore'; f.innerHTML = `<small>&nbsp;</small><b>${T.over}</b>`; }
    else if (wait >= 0) { f.className = 'tch-fore'; f.innerHTML = `<small>${T.before}</small><b>${html(T.need(who(wait)))}</b>`; }
    else { const { F:f1, N:n1, k:nay } = kept, r = story(t, n1), next1 = sure(n1), lone = nay >= 0 ? refusal(nay, F.calls[nay]) : null, d = guide() ? '' : f1.hearts.map((x, id) => x ? `<i class="${x > 0 ? 'u' : ''}">${name(id)} ♥${x > 0 ? '+' : '−'}${Math.abs(x)}</i>` : '').join(''); f.className = 'tch-fore ' + (next1 ? 'bad' : r.tone); f.innerHTML = `<small>${lone ? html(T.ifLet(lone.does.replace(/\.$/, ''))) : F.calls.some(c => c !== 'hold') ? T.ifPlay : T.ifStay}${d}</small><b>${html(tell(T, next1 ? { ...r, then:'', soon:false } : r))}</b>${next1 ? `<b class="next">${html(nextText(next1))}</b>` : ''}`; f.classList.toggle('three', Boolean(next1)); shrink(f.lastChild); }
    const bs = $('bench'), show = benchShown(); bs.hidden = !show; bs.classList.toggle('cure', show && s.subs > 0 && !sub && !film && (spentAt === s || Boolean(toast?.cure))); bs.setAttribute('aria-label', T.bench);
    if (show) { const [word, left] = T.benchLeft(s.subs - (sub ? 1 : 0)), h = `<span><b>${word}</b>${left}</span>` + t.bench.map((id, b) => { const undo = sub && sub[1] === b; return `<button type="button" data-n="${b}" class="${coming === b ? 'on' : ''}${undo ? ' un' : ''}${!s.subs && !sub ? ' off' : ''}" aria-pressed="${coming === b}" aria-label="${undo ? T.undo + ', ' : ''}${T.benchButton(name(id), t.en[id], squad[id].max, t.hearts[id])}"><b>${name(id)}</b>${undo ? `<small>${T.undo}</small>` : bars(id)}</button>`; }).join(''); if (bs.innerHTML !== h) { const had = bs.contains(document.activeElement) ? document.activeElement.dataset.n : null; bs.innerHTML = h; if (had !== null) bs.querySelector(`[data-n="${had}"]`)?.focus(); } }
    const bk = $('back'); bk.hidden = !view.canBack || !past.length || over_all(); $('dock').classList.toggle('keep', Boolean(view.canBack)); { const w = backN > 1 ? T.backBy(backN) : T.back; if (bk.textContent !== w) bk.innerHTML = `${BACK}<span>${w}</span>`; } bk.disabled = Boolean(film);
    go.textContent = film ? T.skip : over_all() ? T.over : T.play; go.classList.toggle('ready', !film && !over_all() && calls.some(c => c !== 'hold') && wait < 0 && st < 0); go.classList.toggle('skip', Boolean(film)); go.setAttribute('aria-disabled', String(over_all() || st >= 0)); go.classList.toggle('wait', !film && !over_all() && (st >= 0 || wait >= 0));
    warn(film || over_all() || st >= 0 || wait >= 0); fitOrders(); crowd();
  }
  // The line has the height of two lines of text. A longer one gets smaller letters, and a still longer one grows downwards over the crowd: never over the score, the menu or a player.
  const fitLine = p => { const most = p.className === 'ask' ? 84 : $('line').clientHeight + 1, room = Math.max(most, $('line').clientHeight + 4 + Math.min(40, ...t.opp.map((_, i) => V.project('o' + i, 'head')[1] - 14))); p.style.fontSize = p.style.padding = p.style.lineHeight = ''; for (let z = 14; z >= 13 && p.scrollHeight > most; z -= .5) p.style.fontSize = z + 'px'; if (p.className !== 'ask' && p.scrollHeight > room) Object.assign(p.style, { fontSize:'12px', padding:'0 12px', lineHeight:'1.15' }); };
  // The forecast wraps, and its letters get smaller until every line of it fits. Nothing in it is ever cut.
  const shrink = () => { const f = $('fore'); f.style.fontSize = ''; for (let z = 15; z >= 11 && f.scrollHeight > f.clientHeight + 1; z -= .5) f.style.fontSize = z + 'px'; };
  // An order of two lines gets smaller letters.
  const fitOrders = () => { for (const x of $('orders').querySelectorAll('span')) { x.className = ''; if (x.scrollHeight > 20 || x.scrollWidth > x.clientWidth + 1) x.className = 'long'; } };
  // A goal of theirs, or a shot that comes in the next play, stands on Play itself: nobody presses it without reading that.
  function warn(off) {
    const r = off || !kept ? null : story(t, kept.N), what = !r ? '' : r.key === 'theirs' || r.key === 'quick' ? 'now' : r.then === 'danger' || r.then === 'quick' || r.soon ? 'then' : t.side === 0 && N.side === 1 && (r.key === 'robbed' || r.key === 'cut') && (s.puzzle || !kept.N.outcome) ? 'lost' : '';
    go.classList.toggle('lost', what === 'lost'); go.classList.toggle('danger', what === 'now'); go.classList.toggle('risk', what === 'then'); if (what) go.innerHTML = `${T.play}<small>${T.warn[what]}</small>`; if (what) go.setAttribute('aria-label', `${T.play}: ${T.warn[what]}`); else go.removeAttribute('aria-label');
  }
  function crowd() { if (over_all() || !s) return; const r = t.side === 0 ? row(t.pos[t.k]) / 4 : 1 - row(t.opp[t.k]) / 4, hot = t.side === 0 ? canScore(t) : theyScore(t); if (!film) snd.crowd(hot ? .85 : Math.max(s.turn === s.limit - 1 && !s.puzzle ? .5 : 0, r * .55)); }
  let heard = '';
  const hear = x => { if (x === heard) x += '\u00a0'; heard = x; $('sr').textContent = x; };

  // ----- answers -----
  const clear = () => { note = ''; toast = null; head = null; fork = null; look = -1; };
  function answer(text, cue = 'ask') { toast = { text }; snd.cue(cue); hear(text); }
  // Who the chosen player is and what he or she can and cannot do. A refusal is told when it is tried, not before.
  const chosen = k => t.on[k] === 4 && t.on.length > 1 && !hover && teach(false, 'near') || told4(k);
  const told4 = k => guide() || taught <= 3 ? T.choose(who(k)) : `${who(k)}: ${T.about[t.on[k]](t.met.includes(squad[t.on[k]].gift))}${t.sore[t.on[k]] >= 0 ? T.soreAt(name(t.sore[t.on[k]])) : ''}`;
  function choose(k) { sel = k; taught++; coming = -1; hover = null; snd.cue('press'); hear(T.choose(who(k))); }
  function give(m) {
    const k = sel; calls[k] = m.order; sel = -1; hover = null; if (tips.length < 2) tips = []; const no = refusal(k, m.order); event('order', { k, id:t.on[k], order:m.order, cause:no?.cause ?? '' });
    if (no) { snd.cue('no'); hear(`${who(k)}: “${no.say}” ${no.ends} ${letText(k, no)}?`); draw(); shakes(k); return; }
    snd.cue(m.order === 'hold' ? 'press' : 'order'); draw(); const bad = fails(k, m.order, N); if (bad && !tip()) { answer(bad); frame(); } else hear(tell(T, story(t, N)));      // it can still work: another order in the same play may put it right
  }
  const shakes = k => { if (calm()) return; was = ''; V.play([{ do:'shake', id:P(k) }]).then(() => { was = ''; if (!film && !box.hidden) draw(); }); };
  const asks = f => { fork = f; sel = -1; hover = null; note = ''; snd.cue('ask'); hear(`${f.text} ${f.pass ? T.passTo(who(f.x)) + '?' : ''}`); event('refused', { k:f.k, order:String(t.pos[f.x]), code:'leaves' }); };
  function refuse(k, o) { const r = reason(k, o); answer(r.text); if (r.code === 'spent') toast.cure = true; event('refused', { k, order:o, code:r.code }); }
  // The place under a finger for the player who is chosen: { m } when it can be asked for, { o } when it cannot, or null for something else.
  const orderFor = h => h.goal === 'theirgoal' ? 'shoot' : h.k < 0 && h.i < 0 && places.some(m => m.x >= 0 && m.q === h.q) ? places.find(m => m.x >= 0 && m.q === h.q).order : h.k >= 0 ? h.k === sel ? 'hold' : t.side === 0 && t.k === sel ? 'pass' + h.k : String(h.q) : h.q === null ? null : String(h.q);
  const target = h => { if (h.m) return h.m.spent ? { o:h.m.order } : { m:h.m }; if (h.k >= 0 && wantsPlace(sel, h.k)) return { fork:ask(sel, h.k) }; const o = orderFor(h); if (o === null) return null; const m = places.find(x => x.order === o); return m && !m.spent ? { m } : { o }; };
  function under(x, y) {
    let m = null, best = 1; if (sel >= 0) for (const p of pills) { const d = Math.max(Math.abs(p.x - x) / 38, Math.abs(p.y - y) / 19); if (d < best) { best = d; m = p.m; } }
    if (y < 0 || x < 0 || x > box2[0] || y > box2[1]) return { m:null, k:-1, i:-1, q:null, goal:null, out:true, x, y };
    const p = V.pick(x, y); let id = p.person; const owner = q => t.pos.includes(q) ? P(t.pos.indexOf(q)) : t.opp.includes(q) ? 'o' + t.opp.indexOf(q) : null;
    // A name belongs to its player, and a head or a body that is drawn under the finger (p.sure) to its own, also at the edge of a name that lies on it: there only the letters mean the name. So do the feet of the player further up, where they show above the hair of whoever stands a row nearer.
    // While somebody is chosen, a free square under a name is that square. The middle of a figure is always that figure, also where the name of a neighbour reaches it.
    const free = q => q !== null && !t.pos.includes(q) && !t.opp.includes(q), whose = p.ground === null ? null : owner(p.ground), middle = whose && Math.abs(V.project(whose, 'head')[0] - x) < 13 ? p.ground : -1, rim = p.sure ? 4 : -2, tag = tags.find(({ b, q }) => x > b[0] - 3 && x < b[2] + 3 && y > b[1] + (q === p.square ? -2 : rim) && y < b[3] - (q === p.square ? -2 : rim) && (middle < 0 || middle === q) && !(sel >= 0 && q !== p.ground && free(p.ground))), named = tag ? tag.k : -1, up = p.ground === null ? null : owner(p.ground);
    if (named >= 0) id = P(named); else if (!p.sure && id && up && up !== id && y < V.project(id, 'head')[1] + 4) id = up;
    // The one who is dragged stands in front of the square ahead. There the finger means the square.
    if (D?.drag && D.mine >= 0 && D.mine === sel && id === P(sel) && p.ground !== null && p.ground !== t.pos[sel] && Math.hypot(x - D.x, y - D.y) > 24) id = owner(p.ground);
    // A ghost is that player where he will stand: with the ball chosen it takes the pass, with nobody chosen it chooses him.
    const late = p.ghost && named < 0 ? A(t.on, +p.ghost.slice(1)) : -1; if (!m && late >= 0 && (sel < 0 || late !== sel && t.side === 0 && t.k === sel)) return { m:places.find(x => x.x === late) ?? null, k:sel < 0 ? late : -1, i:-1, q:sel < 0 ? t.pos[late] : p.ground, goal:null, bench:-1, x, y };
    const k = id ? id[0] === 'p' ? A(t.on, +id.slice(1)) : -1 : p.ground === null ? -1 : t.pos.indexOf(p.ground), i = id ? id[0] === 'o' ? +id.slice(1) : -1 : p.ground === null ? -1 : t.opp.indexOf(p.ground);
    if (!m && i >= 0 && y < lens[sq(0, H - 1)].t && places.some(x => x.order === 'shoot')) return { m:null, k:-1, i:-1, q:null, goal:'theirgoal', bench:-1, x, y };      // the keeper's head is in front of the goal
    return { m, k, i, q:k >= 0 ? t.pos[k] : i >= 0 ? t.opp[i] : p.ground, goal:k < 0 && i < 0 ? p.goal ?? (p.ground === null && y < lens[sq(0, H - 1)].t ? 'theirgoal' : null) : null, bench:id?.[0] === 'p' && k < 0 ? A(t.bench, +id.slice(1)) : -1, x, y };
  }
  // The keeper who follows a player goes to the ball instead while both without it are on row 1 and outside his column (ahead() in v3.js).
  const nobodyUp = i => t.pos.every((q, k) => k === t.k || row(q) === 0 && col(q) !== col(t.opp[i]));
  // One of theirs, a square or a goal, touched or held with nobody chosen.
  function about(h) {
    look = h.i;
    const job = h.i >= 0 && T.job[t.jobs[h.i]];      // the word that stands on him, then what it means
    if (h.i >= 0) return `${T.num(h.i + 1)}${t.side === 0 ? `, ${job}: ` : '. '}` + (t.side === 1 && t.k === h.i ? T.heCarries(theyScore(t) ? -1 : t.intent.acts.filter(a => a.act !== 'hold').length) : t.side === 1 ? `${isKeeper(h.i) ? T.keeperOff : T.jobOff} ${T.jobRests(job)}` : (t.jobs[h.i] === 'guard' && nobodyUp(h.i) ? T.guardBall : T.hisJob[t.jobs[h.i]]) + (isKeeper(h.i) && t.side === 0 && F?.events.some(e => e.t === 'run' && e.i === h.i) ? ' ' + T.keeperTip : ''));
    if (h.k >= 0) { const id = t.on[h.k]; return `${T.has(t.en[id], squad[id].max, t.hearts[id])} ${T.about[id](t.met.includes(squad[id].gift))}${t.sore[id] >= 0 ? T.soreAt(name(t.sore[id])) : ''}`; }
    if (h.goal === 'theirgoal') return T.goalUp; if (h.goal) return T.goalDown; if (h.q === null) return T.not.off();
    const [n, also] = onArrow(h.q); if (also) return T.arrowBoth; if (n) { const a = t.intent.acts[n - 1], k = a.then ? saverOf(a) : undefined; return T.arrowOn(n, a.act === 'pass', two() ? 2 : 1) + (a.then ? T.arrowQuick(k === undefined ? '' : who(k), k === undefined || F.end.pos[k] === t.pos[k] ? '' : at(F.end.pos[k]), calls.some(c => c !== 'hold')) : ''); } if (comes(h.q)) return T.arrowTo;
    return T.grass(at(h.q));
  }
  function act(h) {      // a tap, or Enter on a square
    if (coming >= 0) { if (h.k >= 0) return change(h.k, coming); coming = -1; return answer(about(h)); }
    if (sel >= 0) {
      const g = target(h); if (g?.fork) return asks(g.fork);
      if (g?.m) { if (g.m.order === 'hold') { const p = who(sel); give(g.m); return answer(T.stays(p), 'press'); } return give(g.m); }
      if (h.k >= 0) { const from = sel, mine = t.side === 0 && t.k === from; choose(h.k); if (mine && g?.o) refuse(from, g.o); return; }
      if (g?.o) { refuse(sel, g.o); if (h.i >= 0 && t.side === 0) toast.text += ' ' + about(h); return; }      // whoever taps one of theirs also reads who that is
      if (h.goal === 'ourgoal') return answer(T.not.ownGoal);
      sel = -1; return answer(about(h));
    }
    if (h.k >= 0) { const g = guide(); choose(h.k); if (g && g.k !== undefined && g.k !== h.k) { sel = -1; answer(T.not.lesson(say(g.text))); } return; }
    if (h.bench >= 0) return pickBench(h.bench);
    answer(about(h));
  }

  // The orders below the pitch: a touch chooses that player, and a second one takes the order back.
  function chipped(k) {
    clear(); hover = null; if (over_all()) return answer(T.finished); if (coming >= 0) return change(k, coming);
    const g = guide(); if (g && g.k !== undefined && g.k !== k) return answer(T.not.lesson(say(g.text)));
    if (sel !== k) return choose(k); const p = who(k); give({ order:'hold' }); answer(T.stays(p), 'press');
  }

  // ----- the bench -----
  function pickBench(b) {
    clear(); sel = -1; hover = null; if (over_all()) return answer(T.finished);
    if (sub && sub[1] === b) return undo();
    if (guide()) return answer(T.not.lesson(say(guide().text)));
    if (sub) return answer(T.oneSub); if (!s.subs) return answer(T.noSubs);
    coming = coming === b ? -1 : b; snd.cue('press'); if (coming >= 0) hear(T.comeOn(name(t.bench[b])));
  }
  const swapFilm = (off, on) => { snd.cue('change'); was = ''; draw(); if (calm()) return; const v = picture(), a = v.figures.find(f => f.id === 'p' + on), b = v.figures.find(f => f.id === 'p' + off); if (!a || !b) return; [a.square, b.square, a.bench, b.bench, a.ball, b.ball] = [null, a.square, b.bench, undefined, false, a.ball]; V.show(v); was = ''; V.play([{ do:'change', off:'p' + off, on:'p' + on }], pace()).then(() => { was = ''; if (!film && !box.hidden) draw(); }); };
  function change(k, b) { const off = s.on[k], on = s.bench[b]; coming = -1; hover = null; sub = [k, b]; calls[k] = 'hold'; event('change', { off, on }); hear(T.changed(name(on), name(off))); swapFilm(off, on); }
  function undo() { const [k, b] = sub, on = s.on[k], off = s.bench[b]; sub = null; calls[k] = 'hold'; event('change', { off, on, undo:true }); swapFilm(off, on); }

  // ----- a play -----
  // Events to film, one to one and in their order.
  function acted(b, n) {
    const L = [], O = i => 'o' + i, U = k => 'p' + b.on[k];
    const on = sub ? sub[0] : -1;
    // The square between, when he ran two.
    const between = e => { const a = b.side === 1 && e.i === b.k ? b.intent.acts.find(a => a.act === 'dribble' && a.at === e.at && a.path.length > 1)?.path[0] : b.intent.via?.[e.i] >= 0 && e.at === b.intent.to[e.i] ? b.intent.via[e.i] : undefined; return a === undefined ? {} : { via:a }; };
    for (const e of n.events) {
      if (e.t === 'shot' && e.k === on) L.push({ do:'fresh', id:U(e.k) });
      if (e.t === 'tackle') L.push({ do:'tackle', id:U(e.k), on:O(e.i), back:e.back });
      else if (e.t === 'move') L.push({ do:'move', id:U(e.k), to:e.at }); else if (e.t === 'stuck') L.push({ do:'stuck', id:U(e.k), to:e.at });
      else if (e.t === 'shot') L.push({ do:'shot', id:U(e.k) }); else if (e.t === 'theyshoot') L.push({ do:'shot', id:O(e.i), ...(e.quick ? { quick:true } : {}) });
      else if (e.t === 'pass') L.push({ do:'pass', id:U(e.k), to:U(e.x), over:e.through }); else if (e.t === 'theypass') L.push({ do:'pass', id:O(e.i), to:O(e.j) });
      else if (e.t === 'cut') L.push({ do:'cut', id:U(e.k), to:U(e.x), by:O(e.i), at:e.at });
      else if (e.t === 'stop') L.push(e.act === 'pass' ? { do:'cut', id:O(e.i), by:U(e.k) } : { do:'stolen', id:U(e.k), on:O(e.i), stay:true });
      else if (e.t === 'run') L.push({ do:'move', id:O(e.i), to:e.at, ...between(e) }); else if (e.t === 'held') L.push({ do:'stuck', id:O(e.i), to:e.at });
      else if (e.t === 'shield') L.push({ do:'shield', id:U(e.k), from:O(e.i) }); else if (e.t === 'robbed') L.push({ do:'stolen', id:O(e.i), on:U(e.k) });
      else if (e.t === 'goal') L.push({ do:'goal', id:e.side ? O(e.i) : U(e.i) });
    }
    if (n.outcome === 'won' && !n.events.some(e => e.t === 'goal' && !e.side)) L.push({ do:'cheer', side:'us' });
    return L;
  }
  function cued(what, side) {
    if (what === 'net') return net(side); if (what === 'no') return film ? snd.cue('no') : undefined;
    snd.cue(what); if (side === 'us' && ['tackle','cut','shield'].includes(what)) { snd.cue('cheer'); snd.cue('won1'); snd.crowd(.95, .08); }
    if (what === 'fresh') snd.crowd(.2, .06);      // the stand falls silent for the shot
    if (what === 'shot') { snd.crowd(1, .12); film && (film.shot = true); }
  }
  function net(side) {                    // the moment it crosses the line: once, also when a press ended the film before it
    if (!film || film.net) return; film.net = true; film.score = film.n.goals; const us = side === 'us', big = $('big');
    snd.cue(us ? 'net' : 'groan'); if (us && film.fresh) snd.cue('freshgoal'); snd.crowd(us ? 1 : .15, .1); if (us && !quiet()) try { navigator.vibrate?.([60, 40, 160]); } catch {}
    big.innerHTML = us ? [...T.goal].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</i>`).join('') + (s.puzzle ? '' : `<em>${film.n.goals.join(' – ')}</em>`) : `<span>${T.theirGoal}</span>${s.puzzle ? '' : `<em>${film.n.goals.join(' – ')}</em>`}`;
    big.className = 'tch-big on ' + (us ? film.fresh ? 'us fresh' : 'us' : 'them'); event('goal', { side:us ? 0 : 1 }); frame(); $('score').classList.remove('hit'); void box.offsetWidth; $('score').classList.add('hit');
  }
  function play() {
    if (!s || film) return; if (stopped) wakeUp(); if (over_all()) { clear(); answer(T.finished); draw(); return; }
    const g = guide(); hover = null;
    if (need() >= 0) { clear(); answer(`${T.given} ${say(g.text)}`); draw(); return; }
    { plan(); const k = standing(); if (k >= 0) { sel = coming = -1; clear(); snd.cue('no'); event('refused', { k, order:calls[k], code:'play' }); hear(T.noPlay(who(k))); draw(); shakes(k); const p = $('line').firstChild; p.classList.remove('again'); void box.offsetWidth; p.classList.add('again'); return; } }
    sel = -1; coming = -1; plan(); const taughtPlay = Boolean(g), b = t, n = next(s, calls, sub), list = acted(b, n), r = story(b, n), goal = n.events.find(e => e.t === 'goal'), before = s.hearts, f = film = { n, at:performance.now(), score:s.goals, fresh:list.some(x => x.do === 'fresh') };
    if (!s.turn && !s.puzzle) snd.cue('whistle');
    clear(); if (lesson) untaught(); if (performance.now() - news?.at > 1000) { later = news.label ? news : null; news = null; } tips = []; settle(); grid.classList.add('off'); over.innerHTML = ''; event('play', { sub, calls:calls.slice() }); if (calls.filter(c => c !== 'hold').length > 1) several++; try { opts.onState?.(n); } catch (e) { console.error(e); } if (film !== f) return; frame();
    V.play(list, pace()).then(() => {
      if (film !== f) return; if (goal) net(goal.side ? 'them' : 'us');
      const more = [];
      n.hearts.forEach((x, id) => { if (x !== before[id] && !taughtPlay) due.heart = true, more.push(`${name(id)} ♥${x > before[id] ? '+' : '−'}${Math.abs(x - before[id])}.`); });
      for (const e of n.events) if (e.t === 'snub') more.push(T.sore(name(b.on[e.k]), name(b.on[e.x]))); else if (e.t === 'mend') more.push(T.mend(name(b.on[e.k]), name(b.on[e.x])));
      if (goal && !n.puzzle && !n.outcome) more.push(T.kickoff(n.side === 0));
      if (!n.outcome && !guide() && slots(b).some(k => n.en[b.on[k]] < b.en[b.on[k]])) due.legs = true;
      past.push(s); s = n; seek(); sub = null; calls = []; film = null; was = ''; grid.classList.remove('off'); hush(goal ? calm() ? 900 : 500 : 0);
      head = { tone:r.tone, text:tell(T, r, true), why:f.fresh && r.key === 'goal' ? T.why.fresh(name(r.p)) : T.why[r.why](r.p < 0 ? '' : name(r.p)), more:more.join(' '), story:r };
      draw(); hear(`${head.text} ${head.why} ${head.more}`); clearTimeout(gone); gone = setTimeout(() => { if (head) { head = null; frame(); } }, 4500);
      if (n.outcome) { snd.cue(n.puzzle ? n.outcome === 'won' ? 'won' : 'ask' : 'fulltime'); snd.crowd(n.outcome === 'won' ? .8 : .1, 1); ending = { n, t:stopped ? 0 : setTimeout(endNow, 1500 / pace()) }; } else if (goal) setTimeout(() => { if (s === n && !film && !box.hidden) snd.cue('whistle'); }, calm() ? 0 : 1000);      // they walk back first
    });
  }
  // The page hears of the end when the last result has been on the pitch long enough to read, or at the next touch.
  let gone = 0, hushT = 0, ending = null, ended = -1e9;
  function endNow() { if (!ending) return false; const { n, t:id } = ending; clearTimeout(id); ending = null; try { opts.onEnd?.(n); } catch (e) { console.error(e); } return true; }
  const hush = ms => { clearTimeout(hushT); const b = $('big'); if (!ms) { b.className = 'tch-big'; b.innerHTML = ''; } else hushT = setTimeout(() => hush(0), ms); };
  // A press ends the film. The second half of a double tap on Play does not.
  function skip() { if (!film || performance.now() - film.at < 250) return; event('skip'); V.finish(); }

  // ----- fingers -----
  const local = e => { const b = board.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  let lifted = -1e9, inBubble = false;
  const letGo = () => { clearTimeout(D?.timer); D = null; };      // with its timer: it may not read a position that is gone
  const deaf = () => { if (!D) return; clearTimeout(D.timer); D = { id:D.id, dead:true }; hover = null; };      // a key or a second finger did something: the finger that is still down gives no order any more
  function down(e) {
    if (!s || e.button > 0 || !e.isPrimary) return; letGo();      // a first finger while one is held means that its end was lost
    snd.unlock(); if (ending) { D = { id:e.pointerId, dead:true }; ended = performance.now(); endNow(); return; }
    if (e.target.closest('.tch-menu,.tch-again')) return; if (film) { D = { id:e.pointerId, dead:true }; if (!e.target.closest('.tch-go')) skip(); return; }
    inBubble = Boolean(e.target.closest('.ask,.news')); if (inBubble) return;
    const n = e.target.closest('[data-n]'), [x, y] = local(e);
    if (n) { clear(); draw(); D = { id:e.pointerId, x, y, bench:+n.dataset.n }; return; }
    if (!e.target.closest('.tch-board')) { clear(); draw(); return; } e.preventDefault();
    clear(); if (over_all()) { D = { id:e.pointerId, dead:true }; answer(T.finished); draw(); return; }
    const h = under(x, y), g = sel >= 0 ? target(h) : null; D = { id:e.pointerId, x, y, h, was:sel, mine:h.m?.x >= 0 ? h.m.x : h.k >= 0 && !h.m ? h.k : -1, g };      // a drag from a team-mate moves him, also while a pass to him stands on offer
    if (D.mine >= 0 && sel < 0 && coming < 0) { const gd = guide(); if (!gd || gd.k === undefined || gd.k === D.mine) { sel = D.mine; taught++; D.fresh = true; snd.cue('press'); } }
    try { board.setPointerCapture?.(e.pointerId); } catch {}
    D.timer = setTimeout(() => { if (!D || D.drag || D.dead) return; D.held = true; look = -1; const m = D.g?.m; note = m && m.order !== 'hold' ? sentence(sel, m) : D.g?.fork ? D.g.fork.text : D.g?.o && D.h.k < 0 ? reason(sel, D.g.o).text : about(D.h); if (D.h.k >= 0 && !(m && m.order !== 'hold')) note = `${who(D.h.k)}. ${note}`; if (m && m.order !== 'hold') hover = m; event('read'); hear(note); draw(); }, 450);
    draw();
  }
  function move(e) {
    if (!D || e.pointerId !== D.id || D.dead) return; const [x, y] = local(e), far = Math.hypot(x - D.x, y - D.y) > 10;
    if (!D.drag && far) {
      clearTimeout(D.timer); D.drag = true; if (D.held) { note = ''; hover = null; }
      if (D.bench !== undefined) { if (s.subs && !sub && !guide()) { coming = D.bench; sel = -1; clear(); snd.cue('press'); draw(); } else D.idle = true; }
      else if (D.mine >= 0) { const g = guide(); if (g && g.k !== undefined && g.k !== D.mine) D.idle = true; else { sel = D.mine; coming = -1; hover = null; draw(); } } else D.idle = true;
    }
    if (!D.drag || D.idle) return; const h = under(x, y);
    if (D.bench !== undefined) { const k = h.k; if (hover?.k !== k) { hover = k >= 0 ? { k } : null; draw(); } D.h2 = h; return; }
    const g = h.k === sel && !h.m ? null : target(h), m = g?.m?.order === 'hold' ? null : g?.m ?? null; D.g2 = g; D.h2 = h; const text = g?.fork ? g.fork.text : g?.o ? reason(sel, g.o).text : '';
    if (hover?.order !== m?.order || note !== text) { if (m && hover?.order !== m.order) snd.cue('press'); hover = m; note = text; draw(); }
  }
  function lift(e) {
    if (!D || e.pointerId !== D.id) return; if (!film) move(e);      // the place where the finger leaves the screen counts, not the last one that was reported
    const d = D; D = null; owed = true; lifted = performance.now(); clearTimeout(d.timer); if (d.dead || film) return;
    if (d.bench !== undefined) {
      if (!d.drag) { pickBench(d.bench); draw(); return; } hover = null; const k = d.h2?.k ?? -1;
      if (d.idle) { pickBench(d.bench); draw(); return; } if (k >= 0) change(k, d.bench); else { answer(T.comeOn(name(s.bench[d.bench]))); } draw(); return;
    }
    if (d.held && !d.drag) { hover = null; if (d.fresh) sel = -1; draw(); return; }        // reading gives no order; the sentence stays until the next touch
    if (d.drag) {
      note = ''; if (d.idle) { hover = null; const g = guide(); answer(d.mine >= 0 && g ? T.not.lesson(say(g.text)) : T.dragFrom); draw(); return; }
      if (hover) { const k = sel, same = calls[k] === hover.order; give(hover); if (same && standing() < 0) answer(T.sameOrder(who(k))); draw(); return; } const g = d.g2; if (d.h2?.k === sel && !d.h2.m) { answer(T.not.outside); draw(); return; } hover = null;
      if (g?.fork) { asks(g.fork); draw(); return; } if (g?.m) { answer(T.not.outside); draw(); return; } if (g?.o) refuse(sel, g.o); else answer(d.h2?.goal === 'ourgoal' ? T.not.ownGoal : T.not.outside); draw(); return;
    }
    if (d.fresh) { hear(T.choose(who(sel))); draw(); return; }
    act(d.h); draw();
  }
  function drop(e) { if (!D || e.pointerId !== D.id) return; const dead = D.dead; letGo(); if (dead) return; hover = null; coming = -1; note = ''; draw(); }
  box.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', drop);
  board.addEventListener('contextmenu', e => e.preventDefault());

  // Every tap on the pitch is answered when the finger leaves it, and the browser sends its click after that: one, soon, and with a count (detail).
  // A keyboard, a screen reader or a script sends 0. So an order from there is never taken for the click of a finger.
  let owed = false;
  const ofFinger = e => { const mine = owed && e.detail !== 0 && performance.now() - lifted < 600; owed = false; return mine; };
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !s || performance.now() - ended < 500 || endNow()) return; deaf();
    const byHand = ofFinger(e);
    if (b === $('menu')) { opts.onMenu?.(); return; } if (b === go) { film ? skip() : play(); return; } if (b === $('back')) { back(); return; }
    if (film) return skip(); if (b === $('again')) { (news ?? later)?.on(); return; }
    if (b.dataset.b && byHand && !inBubble) return;      // the finger that gave the order: its click lands on the bubble that has just opened under it
    if (b.dataset.b === 'news') { news?.on(); return; }
    if (b.dataset.b && fork) { const f = fork; clear(); sel = f.k; if (b.dataset.b === 'pass') give({ order:'pass' + f.x }); else snd.cue('press'); draw(); if (e.detail === 0) cells[t.pos[f.k]].focus(); return; }
    if (b.dataset.b) { const k = standing(), no = k < 0 ? null : refusal(k, calls[k]); if (!no) return; clear(); if (b.dataset.b === 'let') { calls[k] = no.action; event('order', { k, id:t.on[k], order:no.action, cause:'', let:true }); snd.cue('order'); } else { calls[k] = 'hold'; sel = k; snd.cue('press'); } draw(); if (b.dataset.b === 'let') hear(tell(T, story(t, N))); if (e.detail === 0) cells[t.pos[k]].focus(); return; }
    if (b === $('score')) { clear(); note = s.puzzle ? T.explainAim[s.aim] : T.explainScore(...s.goals, Math.max(0, s.limit - s.turn)); hear(note); draw(); return; }
    if (b === $('fore')) { clear(); note = over_all() ? T.finished : T.explainForecast; hear(note); draw(); return; }
    if (b.dataset.k !== undefined) { chipped(+b.dataset.k); draw(); return; }
    if (byHand) return; clear();
    if (b.dataset.n !== undefined) { pickBench(+b.dataset.n); draw(); return; }
    if (b.dataset.at === undefined) return; if (over_all()) { answer(T.finished); draw(); return; }
    const q = b.dataset.at === 'goal' ? null : +b.dataset.at;
    act({ m:null, k:q === null ? -1 : t.pos.indexOf(q), i:q === null ? -1 : t.opp.indexOf(q), q, goal:q === null ? 'theirgoal' : null, bench:-1 }); draw(); if ((fork || standing() >= 0) && e.detail === 0) box.querySelector('.ask button')?.focus();
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (sel >= 0 || coming >= 0 || fork || toast || note)) { deaf(); clear(); sel = coming = -1; hover = null; draw(); e.stopPropagation(); return; }
    const at = e.target.dataset?.at, d = { ArrowUp:[0,1], ArrowDown:[0,-1], ArrowLeft:[-1,0], ArrowRight:[1,0] }[e.key]; if (at === undefined || !d) return; e.preventDefault();
    if (at === 'goal') { if (d[1] < 0) cells[sq(t.side === 0 ? col(t.pos[t.k]) : 1, H - 1)].focus(); return; }
    const c = col(+at) + d[0], r = row(+at) + d[1]; if (r === H) goalB.focus(); else if (c >= 0 && c < W && r >= 0) cells[sq(c, r)].focus();
  });

  // ----- outside -----
  const stopFilm = () => { if (ending) { clearTimeout(ending.t); ending = null; } if (film) { film = null; V.finish(); grid.classList.remove('off'); } clearTimeout(gone); hush(0); };
  const wakeUp = () => { if (!stopped) return; stopped = false; V?.go(); was = ''; };
  function go_() { if (!stopped) return; wakeUp(); fit(); draw(); if (ending) ending.t = setTimeout(endNow, 1500 / pace()); }
  function stop() { if (stopped || !V) return; if (film) V.finish(); if (ending) clearTimeout(ending.t); letGo(); stopped = true; V.stop(); snd.rest(); }
  // The states before the saved plays, when they lead to this one.
  const before = (state, v) => { const h = v.history ?? opts.history, list = typeof h === 'function' ? h(state) : h; return Array.isArray(list) && list.length && list.at(-1)?.turn === state.turn - 1 ? list.slice() : []; };
  // Where Back goes. In a puzzle: the last position from which it can still be solved, so that nobody plays on in one that is lost. Worked out in slices after each play.
  let backN = 1, search = null, searchT = 0;
  const look4 = function* (list) { for (let i = list.length - 1; i > 0; i--) if (yield* solvable(list[i])) return list.length - i; return list.length; };
  function seek() { clearTimeout(searchT); search = null; backN = 1; if (!view.canBack || !s.puzzle || past.length < 2) return; search = look4(past.slice()); searchT = setTimeout(slice, 0); }
  function slice(all = false) { if (!search) return; const till = performance.now() + 6; for (;;) { const r = search.next(); if (r.done) { search = null; backN = r.value; if (!all && !film && !box.hidden && !D) frame(); return; } if (!all && performance.now() > till) { searchT = setTimeout(slice, 8); return; } } }
  // What doomed() found, for a position of this match: { col }, or null while it is not known or when there is an answer. Searched in slices, the last one asked for first, never during a touch.
  const knownSure = new Map(); let sureAsks = [], sureT = 0;
  const nextText = c => `${T.nextShot(c.col < 0 ? '' : COLS[c.col], c.quick)} ${T.nextHow(ways())}`;
  // What still helps in this play when the next one is lost with the orders as they stand: escape(), worked out in the same slices. '' while it is not known.
  function ways() {
    const id = ['way', s.team, s.turn, s.k, s.pos, s.opp, s.on, s.bench, s.subs, s.en, s.hearts, s.sore, s.ran, s.met, sub].join('|'); if (knownSure.has(id)) return knownSure.get(id);
    ask4(id, () => escape(s, sub)); return '';
  }
  const ask4 = (id, make) => { if (sureAsks.some(a => a.id === id)) return; sureAsks = [{ id, g:make() }, ...sureAsks].slice(0, 2); if (!sureT) sureT = setTimeout(seekSure, 0); };
  function sure(x) {
    if (!x || x.puzzle || x.outcome || x.side !== 1) return null;
    const id = [x.team, x.turn, x.k, x.pos, x.opp, x.on, x.bench, x.subs, x.en, x.hearts, x.sore, x.ran, x.met].join('|'); if (knownSure.has(id)) return knownSure.get(id);
    ask4(id, () => doomed(x));
    return null;
  }
  function seekSure(all = false) {
    clearTimeout(sureT); sureT = 0; const till = performance.now() + 5; let found = false;
    while (sureAsks.length && (all || !D && performance.now() < till)) { const a = sureAsks[0], r = a.g.next(); if (r.done) { sureAsks.shift(); if (knownSure.size > 400) knownSure.clear(); knownSure.set(a.id, r.value); found ||= Boolean(r.value); } }
    if (sureAsks.length && !all) sureT = setTimeout(seekSure, D ? 60 : 8);
    if (found && !film && !box.hidden && s) { frame(); const c = kept && sure(kept.N); if (c && ways()) hear(nextText(c)); }
  }
  const backBy = () => { clearTimeout(searchT); slice(true); return past.length ? backN : 0; };
  function open(state, v = {}) {
    box.hidden = false; T = words(lang()); ready(); stopFilm(); wakeUp(); ended = -1e9; letGo(); clear(); news = later = null; view = v; s = state; past = before(s, v); first = past[0]?.turn ?? s.turn - (s.puzzle ? s.moves.length : 0); sub = null; calls = []; sel = coming = -1; hover = null; tips = []; was = ''; seek();
    for (const id of ['go','back']) $(id).disabled = false; settle(); plan(); fit(); draw(); $('score').classList.remove('hit');
  }
  function back() { if (film || ending || !past.length) return false; wakeUp(); deaf(); clear(); for (let n = backBy(); n > 0; n--) s = past.pop(); seek(); sub = null; calls = []; sel = coming = -1; hover = null; tips = []; was = ''; hush(0); snd.cue('press'); draw(); event('back'); hear(idle()); return s; }
  function hint(x) {
    const list = Array.isArray(x) ? x : typeof x === 'object' ? [x] : s && s.turn === first ? [view.hints?.[x - 1]] : []; if (!list.length || !list[0] || !s || film || over_all()) return false;
    deaf(); clear(); sel = coming = -1; hover = null; tips = list.map(h => { const k = h.k ?? -1; return { k, i:h.i ?? -1, order:h.order !== undefined && k >= 0 ? String(h.order) : null, text:h.text || (k >= 0 ? T.choose(who(k)) : '') }; }); draw(); hear(say(tip()?.text)); event('hint'); return true;
  }
  return {
    // A sentence about the whole match, with a small button when label is given: two functions, for the language may change. It goes with the next play, once it stood there for a second. Its button stays, small, at the top.
    news(text, label = null, on = () => {}) { if (!s) return; news = { text, label, on }; if (!film && !box.hidden) { frame(); hear(text()); } },
    open, back, backBy, hint, stop, go:go_, state:() => s, busy:() => Boolean(film || ending), refresh() { if (!s) return; T = words(lang()); settle(); deaf(); clear(); hover = null; was = ''; draw(); },
    close() { stopFilm(); stop(); letGo(); box.hidden = true; },
    dispose() { clearTimeout(searchT); clearTimeout(sureT); sureAsks = []; clearTimeout(lostT); search = null; stopFilm(); letGo(); snd.rest(); watch.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', drop); V?.dispose(); V = null; box.remove(); },
    // For checks: what is planned and shown now.
    peek:() => ({ calls:calls.slice(), sub, sel, coming, bubble:standing(), fork:fork ? [fork.k, fork.x] : null, backBy:backN, places:places.filter(m => !m.spent).map(m => m.order), pale:places.filter(m => m.spent).map(m => m.order), film:Boolean(film), head, toast:toast?.text ?? '', note, stopped, tip:tip(), stats:V?.stats?.() ?? null, drawn:was ? JSON.parse(was) : null, where:V?.where?.(), seen:V?.seen?.() ?? null, spots:lens }),
  };
}
