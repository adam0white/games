import { W, H, NEAR, sq, col, row, dist, slots, gift, inRange, wallOf, canScore, theyScore, orders, why, reply, effect, forecast, next, swap, kind, squad } from './v3.js';
import { stage } from './v3-stage.js';
import { matchSound } from './v3-sound.js';
import { words } from './touch-words.js';

// The play screen: the pitch, its places, the forecast, the bench and Play. It decides nothing. What is on offer comes from orders(), why a
// place is not from why(), the colour of a word from effect(), a refusal from reply(), and the forecast from forecast() and next().
//
//   const p = playScreen(root, { lang, setting, onState, onEnd, onMenu, onEvent });
//   lang: 'en' | 'tr', or a function that returns one. setting(name): 'sound' -> 'on' | 'off', 'motion' -> 'full' | 'still'.
//   onState(state) as soon as Play is pressed, so that a page closed during a film loses nothing. onEnd(state) after the film of the last play and 1.5 s to read its result, or at the next touch.
//   onEvent(name, data): 'order' { k, order, cause }, 'refused' { order, code } (a place that is not possible), 'read', 'change', 'play', 'skip', 'goal' { side }, 'back', 'hint'.
//   p.open(state, view)   view { kind, title, goal, line, team, guide, canBack, hints }. Texts may be strings or { en, tr }.
//     guide { k, orders:[...], text } limits the first play only. An array holds one for each play (null for none); a function is asked with the state.
//     hints [{ text, k?, order? }] are used by hint(level), level 1 is the first.
//   p.state()  p.back()  p.busy()  p.close()  p.dispose()   p.hint(level or { text, k, order }) -> true when it showed something
//   p.refresh()   after a change of language or setting
const A = (a, i) => a.indexOf(i), html = s => String(s).replace(/[&<>"]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' })[c]);
const name = id => squad[id].name;
const BACK = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 5L4 10l5 5M4 10h10a5 5 0 0 1 0 10h-3"/></svg>';
let several = 0, legsAt = null, keeperAt = null;      // plays with two orders or more; the states at which the line explained legs and the keeper, once each
let taught = 0;      // how often the line has said how to give an order; after that it says who the chosen player is
const passTo = o => o.startsWith('pass') ? +o[4] : -1;

// What happened in a play, as one main thing with its reason. b: the state before it (after a change), n: the state next() gave.
// { key, p, q (person ids), foe (his number, 1 to 4, or 0), row, arrow (1 or 2), why, tone, at, then }: touch-words.js turns it into a sentence, before and after Play alike.
export function story(b, n) {
  const e = t => n.events.find(x => x.t === t), P = k => b.on[k], o = (key, tone, at, why, more = {}) => ({ key, tone, at, why, p:-1, q:-1, foe:0, row:0, arrow:0, ...more });
  const goal = e('goal'), cut = e('cut'), rob = e('robbed'), tackle = e('tackle'), stop = e('stop'), shield = e('shield'), off = e('noline'), pass = e('pass'), their = e('theypass'), run = n.events.find(x => x.t === 'run' && x.ball), end = n.end, two = b.intent.acts.filter(a => a.act !== 'hold').length > 1;
  const nth = (act, at) => b.intent.acts.findIndex(a => a.act === act && a.at === at) + 1;
  let r;
  if (goal) r = goal.side ? o('theirs', 'bad', `ourgoal:${col(end.opp[goal.i])}`, 'nobody') : o('goal', 'good', `theirgoal:${col(end.pos[goal.i])}`, 'open', { p:P(goal.i) });
  else if (cut) r = o('cut', 'bad', cut.at, cut.walked ? 'walked' : 'stood', { p:P(cut.k), q:P(cut.x), foe:cut.i + 1 });
  else if (rob) r = o('robbed', 'bad', rob.at, 'arrow', { p:P(rob.k), foe:rob.i + 1 });
  else if (tackle) r = o('tackle', 'good', tackle.at, 'stepped', { p:P(tackle.k) });
  else if (stop) r = o(stop.act === 'pass' ? 'stopPass' : 'stopRun', 'good', end.pos[stop.k], two ? 'both' : stop.act === 'pass' ? 'stoodPass' : 'stoodRun', { p:P(stop.k), both:two });
  else if (shield) r = o('shield', 'good', shield.at, 'shielded', { p:P(shield.k) });
  else if (off) r = o('noline', 'plain', off.from, 'noline', { p:P(off.k), q:P(off.x) });
  else if (pass) r = o('pass', 'plain', pass.at, pass.through ? 'through' : 'clear', { p:P(pass.k), q:P(pass.x) });
  else if (their) { const a = nth('pass', their.at); r = o('theypass', 'plain', their.at, a === 2 ? 'second' : 'first', { arrow:a, foe:their.i + 1 }); }
  else if (run) { const a = nth('dribble', run.at); r = o('therun', 'plain', run.at, a === 2 ? 'second' : 'first', { arrow:a, foe:run.i + 1 }); }
  else if (end.side) r = o('theykeep', 'plain', end.opp[end.k], 'stayed');
  else { const m = n.events.find(x => x.t === 'move' && x.ball); r = o(m ? 'carry' : 'keep', 'plain', end.pos[end.k], 'free', { p:P(end.k), row:m && row(m.at) !== row(b.pos[end.k]) ? row(m.at) + 1 : 0 }); }
  // What it leads to. The state after it is real, so its shot is really on offer (or really coming).
  r.then = n.outcome ? n.puzzle ? goal ? '' : n.outcome === 'won' ? 'solved' : 'failed' : n.outcome : goal ? '' : n.side === 0 ? orders(n, n.k).includes('shoot') && !reply(n, n.k, 'shoot').cause ? 'shoot' : '' : theyScore(n) ? 'danger' : '';
  if (r.then === 'shoot' && r.tone === 'plain') r.tone = 'good';
  if ((r.then === 'danger' || r.then === 'failed' || r.then === 'lost') && r.tone === 'plain') r.tone = 'bad';
  r.ball = n.side === 0 && !goal ? P(n.k) : -1;
  return r;
}
export function tell(T, r, told = false) {
  const p = r.p < 0 ? '' : name(r.p), q = r.q < 0 ? '' : name(r.q), then = r.then && (r.then === 'shoot' ? T.then.shoot(name(r.ball)) : T.then[r.then](told));
  return T.tell[r.key](p, q, r.row, r.arrow, told, r.foe) + (r.both && !told ? ' ' + T.bothShut() : '') + (then ? ' ' + then : '');
}

export function playScreen(root, opts = {}) {
  const lang = () => (typeof opts.lang === 'function' ? opts.lang() : opts.lang) || 'en', say = x => x == null ? '' : typeof x === 'object' ? x[String(lang()).slice(0, 2)] ?? x.en ?? '' : String(x);
  const setting = n => opts.setting?.(n), quiet = () => ['off', 'false', '0'].includes(String(setting('sound'))), event = (n, d) => { try { opts.onEvent?.(n, d); } catch (e) { console.error(e); } };
  const media = matchMedia('(prefers-reduced-motion:reduce)'), calm = () => { const m = setting('motion'); return m === undefined || m === null ? media.matches : m === 'still' || m === false; };
  const snd = matchSound(() => !quiet());
  const box = document.createElement('div'); box.className = 'tch'; box.hidden = true;
  box.innerHTML = `<header><button type="button" class="tch-score"></button><button type="button" class="tch-menu"><i></i><i></i><i></i></button></header>
<div class="tch-line"><p></p></div>
<div class="tch-board"><canvas aria-hidden="true"></canvas><svg class="tch-flat" aria-hidden="true"></svg><div class="tch-rows" aria-hidden="true"></div><div class="tch-grid" role="group"></div><div class="tch-over"></div><div class="tch-last" hidden></div><div class="tch-big" aria-hidden="true"></div></div>
<button type="button" class="tch-fore"></button>
<div class="tch-dock"><div class="tch-bench" role="group"></div><button type="button" class="tch-back"></button><button type="button" class="tch-go"></button></div>
<div class="tch-sr" role="status" aria-live="polite"></div>`;
  root.append(box);
  const $ = c => box.querySelector('.tch-' + c), board = $('board'), canvas = box.querySelector('canvas'), grid = $('grid'), over = $('over'), go = $('go');
  // One button for every square and one for their goal. A finger is read by the whole board; the buttons serve a keyboard and a screen reader.
  const button = (at, label) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.at = at; b.className = 'tch-sq'; b.setAttribute('aria-label', label); return b; };
  const goalB = button('goal', ''), cells = Array.from({ length:W * H }, (_, q) => button(q, ''));
  grid.append(goalB); for (let r = H - 1; r >= 0; r--) for (let c = 0; c < W; c++) grid.append(cells[sq(c, r)]);
  $('rows').innerHTML = Array.from({ length:H }, (_, r) => `<b>${r + 1}</b>`).join('');

  let V = null, flat = false, T = words(lang()), s = null, t = null, view = {}, past = [], sub = null, calls = [], F = null, N = null;
  let sel = -1, hover = null, coming = -1, D = null, note = '', toast = null, bubble = null, head = null, tip = null, film = null, over_ = false, first = 0, box2 = [1, 1], places = [], pills = [], was = '', lens = [];

  // ----- the pitch, or a plain one where 3D is missing -----
  const plain = { resize() {}, show() {}, play:() => Promise.resolve(), finish() {}, calm() {}, dispose() {}, project(what, up = 0) {
    const [w, h] = box2, cw = (w - 16) / W, ch = (h - 60) / H, at = (c, r) => [8 + (c + .5) * cw, 44 + (H - r - .5) * ch];
    if (Array.isArray(what)) return at(what[0] / 2 + 1.5, 2 - what[1] / 2.35);
    if (typeof what === 'string' && what.includes('goal')) return [at(+what.split(':')[1], 0)[0], what[0] === 't' ? 24 : h - 8];
    const q = typeof what === 'number' ? what : what[0] === 'p' ? t.pos[A(t.on, +what[1])] : t.opp[+what[1]], [x, y] = at(col(q), row(q)); return [x, y - (up === 'head' ? ch * .4 : 0)]; },
  pick(x, y) { const [w, h] = box2, c = Math.floor((x - 8) / ((w - 16) / W)), r = H - 1 - Math.floor((y - 44) / ((h - 60) / H)), q = c >= 0 && c < W && r >= 0 && r < H ? sq(c, r) : null, k = q === null ? -1 : t.pos.indexOf(q), i = q === null ? -1 : t.opp.indexOf(q);
    return { square:q, ground:q, person:k >= 0 ? 'p' + t.on[k] : i >= 0 ? 'o' + i : null, goal:q !== null ? null : y < 44 ? 'theirgoal' : y > h - 16 ? 'ourgoal' : null }; } };
  const settle = () => { const on = calm(); V?.calm(on); box.classList.toggle('still', on); };
  function ready() { if (V) return; V = stage(canvas, { still:calm(), cue:cued }); if (!V) { V = plain; flat = true; box.classList.add('flat'); } }
  function fit() {
    const w = board.clientWidth, h = board.clientHeight; if (!w || !h || !V) return; box2 = [w, h]; V.resize(w, h); lens = [];
    for (let q = 0; q < W * H; q++) {
      const x = (col(q) - 1.5) * 2, z = (2 - row(q)) * 2.35, a = V.project([x - 1, z]), b = V.project([x + 1, z]), up = V.project([x, z - 1.175]), low = V.project([x, z + 1.175]);
      lens[q] = { x:(a[0] + b[0]) / 2, y:a[1], l:a[0], r:b[0], t:up[1], b:low[1] }; put(cells[q], a[0], up[1], b[0] - a[0], low[1] - up[1]);
    }
    const top = lens[sq(0, H - 1)].t, wide = [lens[sq(0, H - 1)].l, lens[sq(W - 1, H - 1)].r]; put(goalB, wide[0], Math.max(0, top - 46), wide[1] - wide[0], 44);
    [...$('rows').children].forEach((b, r) => { const c = lens[sq(0, r)]; b.style.left = c.l + 4 + 'px'; b.style.top = c.t + 3 + 'px'; });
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
    t = swap(s, sub); if (over_all()) { F = N = null; calls = slots(t).map(() => 'hold'); return; }
    calls = slots(t).map(k => orders(t, k).includes(calls[k]) ? calls[k] : 'hold');
    const c = calls.slice(); if (hover && sel >= 0) c[sel] = hover.order;
    F = forecast(s, c, sub); N = next(s, c, sub); F.calls = c;
  }
  // The numbers of their arrows that a square lies on.
  const onArrow = q => t.side === 1 ? t.intent.acts.map((a, n) => a.act !== 'shoot' && a.path.includes(q) ? n + 1 : 0).filter(Boolean) : [];
  const shootRow = k => { for (let r = 0; r < H; r++) if (inRange({ ...t, pos:t.pos.map((p, i) => i === k ? sq(0, r) : p) }, k)) return r + 1; return H; };
  function placesOf(k) {
    const g = guide(); if (g && g.k !== undefined && g.k !== k) return [];
    const list = orders(t, k).filter(o => !g?.orders || g.orders.includes(o)).map(order => {
      const x = passTo(order), e = effect(s, calls, k, order, sub), what = x >= 0 ? 'pass' : kind(t, k, order), to = x >= 0 ? passes(k, x) : null, q = order === 'hold' ? t.pos[k] : to ? to.at : order === 'shoot' ? -1 : +order, n = what === 'move' || what === 'sprint' ? onArrow(q) : [];
      const dead = to && e.tone !== 'no' ? to.dead : null;
      return { order, x, what, q, n, e, dead, tone:dead ? 'dead' : e.tone, word:what === 'hold' ? T.stay : what === 'shoot' ? T.shoot : what === 'pass' ? dead ? T.dead[dead.i ? 'cut' : 'line'] : T.pass : what === 'tackle' ? T.take : n.length ? T.block(n.join('+')) : T.move };
    });
    // The square a team-mate is on the way to takes the pass. A step onto it would only stop one of the two.
    return list.filter(m => m.x >= 0 || !list.some(p => p.x >= 0 && p.q === m.q && p.q !== t.pos[p.x]));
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
  const doing = (k, m) => m.n?.length ? T.does.block(who(k), '', 0, m.n.join('+')) : (T.does[m.what] ?? T.does.move)(...args(k, m.order));
  function refusal(k, o) {
    const r = reply(t, k, o); if (!r.cause) return null;
    const target = isNaN(o) ? t.pos[k] : +o, late = r.cause !== 'alone' ? undefined : slots(t).find(y => y !== k && (passTo(o) < 0 || passTo(o) === y) && F?.events.some(e => e.t === 'move' && e.k === y && dist(target, e.at) <= NEAR));      // he will be near enough, but only after this play
    const c = r.cause === 'spent' && t.en[t.on[k]] > 0 ? 'half' : r.cause, mate = r.cause === 'snub' ? t.sore[1] : -1, m = mate >= 0 ? name(mate) : '', j = A(t.on, mate), from = r.cause === 'greedy' ? shootRow(k) : mate === 0 && j >= 0 ? shootRow(j) : 3;
    const end = late !== undefined ? T.ends.aloneLate : c === 'snub' && mate === 0 && j >= 0 ? T.ends.snubEfe : T.ends[c], act = passTo(r.action) >= 0 ? 'pass' : kind(t, k, r.action);
    return { cause:r.cause, action:r.action, say:T.say[c](m, from), ends:end(who(k), he(k), late !== undefined ? who(late) : m, from) + (c === 'snub' && s.subs - (sub ? 1 : 0) > 0 ? T.ends.bench : ''), instead:T.instead[act](...args(k, r.action)), let:T.let(he(k), act) };
  }
  const sentence = (k, m) => { const no = refusal(k, m.order); if (no) return `“${no.say}” ${no.ends}`; const c = calls.slice(); c[k] = m.order; const r = story(t, next(s, c, sub)), same = r.p === t.on[k] && ['pass','carry','goal','keep','tackle'].includes(r.key); return `${same ? '' : doing(k, m) + ' '}${tell(T, r)}`; };
  // Why player k cannot do that. The words belong to the code that why() gives.
  function reason(k, o) {
    const x = passTo(o), pass = x >= 0 && orders(t, k).includes(o) ? passes(k, x) : null; if (pass?.dead) return { code:pass.dead.i ? 'cutNow' : 'lineNow', text:noPass(k, x, pass) };
    const code = orders(t, k).includes(o) ? '' : why(t, k, o), q = isNaN(o) ? -1 : +o, d = q < 0 ? 0 : dist(t.pos[k], q), p = who(k), ball = q >= 0 && t.side === 1 && q === t.opp[t.k], cross = q >= 0 && col(q) !== col(t.pos[k]) && row(q) !== row(t.pos[k]) && d === 2;
    let key = code || 'lesson';
    if (code === 'far') key = ball ? cross ? 'diagonalBall' : 'farBall' : cross ? 'diagonal' : gift(t, k) === 'pace' ? 'far2' : 'far';
    if (code === 'theirs' && t.side === 1 && d === 1) key = 'nothim';
    const j = q >= 0 ? t.pos.indexOf(q) : -1, wall = code === 'blocked' ? t.opp.indexOf(wallOf(t, k)) : -1, off = wall >= 0 && N?.events.some(e => e.t === 'run' && e.i === wall && col(e.at) !== col(t.pos[k]));
    if (wall >= 0) return { code, text:T.not.blocked(p, wall + 1, off) };
    return { code:code || 'lesson', text:key === 'lesson' ? T.not.lesson(say(guide()?.text)) : T.not[key](p, x >= 0 ? who(x) : j >= 0 ? who(j) : '', shootRow(k)) };
  }

  // ----- the picture -----
  function picture() {
    const plan = t, figures = [], arrows = [], ghosts = [], marks = [], numbers = [], rings = [], keepWords = sel < 0 && !over_all();
    plan.on.forEach((id, k) => figures.push({ id:'p' + id, side:'us', look:id, square:(over_all() && s.end && !resetAfter() ? s.end.pos : plan.pos)[k], hearts:plan.hearts[id], tired:plan.en[id] < 1, ball:plan.side === 0 && plan.k === k, chosen:sel === k }));
    if (benchShown()) plan.bench.forEach((id, b) => figures.push({ id:'p' + id, side:'us', look:id, square:null, bench:b, hearts:plan.hearts[id] }));
    plan.opp.forEach((q, i) => figures.push({ id:'o' + i, side:'them', job:plan.jobs[i], square:q, word:keepWords ? T.job[plan.jobs[i]] : '', ball:plan.side === 1 && plan.k === i }));
    if (F) {
      const ev = f => F.events.some(f), won = F.goal === 0, end = F.end, tackled = F.tackles.find(x => x.side === 0);
      // Theirs. An arrow that will not be walked to its end is drawn shut.
      if (plan.side === 1) {
        const acts = plan.intent.acts, shut = acts.map(a => Boolean(tackled) || a.act !== 'shoot' && a.path.some(q => end.pos.includes(q))), on = tackled ? -1 : Math.max(0, shut.indexOf(false));
        acts.forEach((a, n) => {
          if (a.act === 'hold') return; const off = shut[n];
          arrows.push({ from:'o' + plan.k, to:a.act === 'shoot' ? `ourgoal:${col(plan.opp[plan.k])}` : a.at, style:n === on ? 'theirs1' : 'theirs2', dash:a.act === 'pass', shut:off });
          numbers.push({ at:a.act === 'shoot' ? `ourgoal:${col(plan.opp[plan.k])}` : a.at, n:n + 1, on:n === on && !off, shut:off });
        });
      }
      plan.intent.to.forEach((q, i) => {
        if (q === plan.opp[i] || plan.side === 1 && i === plan.k) return; const ball = plan.side === 0 && q === plan.pos[plan.k];
        arrows.push({ from:'o' + i, to:q, style:ball ? 'theirs1' : 'run', shut:won || ev(e => e.t === 'held' && e.i === i) || tackled?.i === i });
        if (ball) marks.push({ square:q, kind:won ? 'covered' : 'danger' });
      });
      // The keeper moves after our ball, so the next shot meets him here.
      if (!over_all()) for (const e of F.events) if (e.t === 'run' && isKeeper(e.i)) ghosts.push({ id:'o' + e.i, square:e.at, tone:'them' });
      // Ours: what was asked, and in violet what a player does of his or her own will.
      slots(plan).forEach(k => {
        const asked = F.calls[k], does = F.acts[k], no = Boolean(F.asked[k].cause), from = P(k), aim = o => o === 'shoot' ? `theirgoal:${col(plan.pos[k])}` : passTo(o) >= 0 ? end.pos[passTo(o)] : +o;
        if (no && asked !== 'hold') arrows.push({ from, to:aim(asked), style:'refused' });
        if (does === 'hold') return;
        const x = passTo(does), lost = x >= 0 && ev(e => (e.t === 'cut' || e.t === 'noline') && e.k === k), stuck = ev(e => e.t === 'stuck' && e.k === k);
        arrows.push({ from:x >= 0 ? plan.pos[k] : from, to:lost && F.cut ? F.cut.at : aim(does), style:no ? 'will' : x >= 0 ? 'pass' : does === 'shoot' ? 'shot' : 'order', shut:stuck || lost && !F.cut });
        if (!isNaN(does) && !stuck) { if (ev(e => e.t === 'tackle' && e.k === k)) marks.push({ square:+does, kind:'take' }); else ghosts.push({ id:from, square:+does, tone:no ? 'will' : 'order' }); }
      });
    }
    if (sel >= 0) {
      for (const m of places) if (m.what !== 'hold') for (const at of m.x >= 0 && m.q !== plan.pos[m.x] ? [m.q, plan.pos[m.x]] : [m.q]) marks.push({ square:m.order === 'shoot' ? `theirgoal:${col(plan.pos[sel])}` : at, kind:m.tone === 'no' || m.dead ? 'no' : m.what === 'tackle' ? 'take' : 'place', hot:hover?.order === m.order });
      rings.push({ at:P(sel) });
    }
    if (coming >= 0) slots(plan).forEach(k => rings.push({ at:P(k), color:k === hover?.k ? '#ffffff' : undefined }));
    if (tip?.k >= 0 && sel < 0) rings.push({ at:P(tip.k), color:'#ffffff' });
    return { team:view.team ?? s.team, figures, arrows, ghosts, marks, numbers, rings, restart:resetAfter() && s.turn > first };
  }
  const isKeeper = i => ['keep','mid','guard'].includes(t.jobs[i]);
  const resetAfter = () => !s.puzzle && s.events.some(e => e.t === 'goal');
  const benchShown = () => s.bench.length > 0 && !(s.puzzle && !s.subs && !sub && !s.moves.some(m => m.sub));
  // Legs: a bar for each step a player can still go. The word stands at the chosen one, and 'tired' where no bar is left.
  const bars = (id, word) => t.en[id] < 1 ? `<span class="ti">${T.tired}</span><em class="h${t.hearts[id]}">♥${t.hearts[id]}</em>` : `${word ? `<small>${T.legs}</small>` : ''}<span class="lg">${Array.from({ length:squad[id].max }, (_, i) => `<i${i < t.en[id] ? ' class="f"' : ''}></i>`).join('')}</span><em class="h${t.hearts[id]}">♥${t.hearts[id]}</em>`;
  const clamp = (x, w) => Math.max(w / 2 + 6, Math.min(box2[0] - w / 2 - 6, x));

  // Their number, over the head, where no figure of ours can hide it. Red with the way he goes when he is about to take the ball.
  const badge = (i, q) => {
    const to = t.intent.to[i], hot = !over_all() && t.side === 0 && to === t.pos[t.k] && to !== q, [hx, hy] = V.project('o' + i, 'head'), beside = t.pos.includes(q + W), x = beside ? hx + (col(q) ? -32 : 32) : hx, y = beside ? hy + 36 : hy;      // beside the head when the name of ours behind him is there
    return `<span class="nr${hot ? ' hot' : ''}" style="left:${(x - lens[q].l).toFixed(0)}px;top:${(Math.max(8, y) - lens[q].t).toFixed(0)}px">${i + 1}${hot ? row(to) < row(q) ? '↓' : row(to) > row(q) ? '↑' : col(to) < col(q) ? '←' : '→' : ''}</span>`;
  };

  function draw() {
    if (!s || box.hidden) return; plan(); if (!lens.length) return;      // no size yet: fit() draws when there is one
    if (film) { frame(); return; }
    places = sel >= 0 && !over_all() ? placesOf(sel) : []; pills = [];
    const pic = picture(), key = JSON.stringify(pic); if (key !== was) { was = key; V.show(pic); if (flat) paint(pic); }
    const danger = t.side === 0 ? t.intent.to.filter((q, i) => q !== t.opp[i]) : t.intent.to.filter((q, i) => q !== t.opp[i] && i !== t.k);
    cells.forEach((b, q) => {
      const k = t.pos.indexOf(q), i = t.opp.indexOf(q), m = places.find(x => x.q === q), n = onArrow(q), L = [], lo = k >= 0 || i >= 0 || m?.x >= 0; let h = '';
      if (k >= 0) {
        const id = t.on[k], sore = t.sore[id]; L.push(who(k)); if (t.side === 0 && t.k === k) L.push(T.ball); L.push(T.has(t.en[id], squad[id].max, t.hearts[id])); if (sore >= 0) L.push(T.soreAt(name(sore)).trim());
        if (!m || m.what === 'hold') h += `<span class="pl${sel === k ? ' on' : ''}${F?.asked[k].cause ? ' no' : ''}"><b>${who(k)}</b>${guide() ? '' : bars(id, sel === k || legsAt === s && sel < 0 && k === slots(t).find(x => t.en[t.on[x]] < squad[t.on[x]].max))}${sore >= 0 && t.on.includes(sore) ? '<u>!</u>' : ''}</span>`;
        if (sel === k) L.push(T.chosen); if (calls[k] !== 'hold') L.push(T.order(T.does[passTo(calls[k]) >= 0 ? 'pass' : kind(t, k, calls[k])](...args(k, calls[k]))));
      } else if (i >= 0) { L.push(T.theirMan(i + 1) + ', ' + T.job[t.jobs[i]].toLocaleLowerCase(lang())); if (t.side === 1 && t.k === i) L.push(T.ball); h += badge(i, q); if (flat) h += `<span class="mn${t.side === 1 && t.k === i ? ' b' : ''}">${T.job[t.jobs[i]]}</span>`; }
      else L.push(T.empty);
      if (!over_all()) { for (const x of n) if (t.intent.acts[x - 1].at === q) L.push(T.numbered(x)); if (danger.includes(q)) L.push(k >= 0 && t.side === 0 && t.k === k ? T.red : T.comes); }
      if (m && m.what !== 'hold') {
        h += `<span class="do ${m.tone}${hover?.order === m.order ? ' hot' : ''}${lo ? ' lo' : ''}">${m.e.tone === 'no' ? '<s>✕</s>' : ''}${m.word}</span>`; pills.push({ m, x:lens[q].x, y:lo ? lens[q].t + (lens[q].b - lens[q].t) * .74 : lens[q].y });
        L.unshift(`${m.x >= 0 ? T.pass + ': ' + who(m.x) : m.word}${m.tone !== 'plain' ? ', ' + T.tone[m.tone] : ''}`);
      }
      if (b.innerHTML !== h) b.innerHTML = h;
      b.setAttribute('aria-label', `${L.join(', ')}. ${T.place(row(q) + 1, col(q) + 1)}`); b.tabIndex = m || k >= 0 || i >= 0 ? 0 : -1; b.setAttribute('aria-pressed', String(sel >= 0 && k === sel));
    });
    const sh = places.find(m => m.order === 'shoot'); goalB.innerHTML = sh ? `<span class="do ${sh.e.tone}${hover?.order === 'shoot' ? ' hot' : ''}">${sh.e.tone === 'no' ? '<s>✕</s>' : ''}${sh.word}</span>` : ''; goalB.tabIndex = sh ? 0 : -1;
    goalB.setAttribute('aria-label', (sh ? `${sh.word}${sh.e.tone !== 'plain' ? ', ' + T.tone[sh.e.tone] : ''}. ` : '') + T.goalButton);
    if (sh) { const x = V.project(`theirgoal:${col(t.pos[sel])}`)[0], pill = goalB.firstChild; pill.style.left = x - parseFloat(goalB.style.left) + 'px'; pills.push({ m:sh, x, y:parseFloat(goalB.style.top) + 22 }); }
    [...$('rows').children].forEach((b, r) => b.classList.toggle('on', sel >= 0 && t.side === 0 && t.k === sel && r + 1 >= shootRow(sel)));
    grid.setAttribute('aria-label', T.pitch); box.classList.toggle('choosing', sel >= 0 || coming >= 0); box.classList.toggle('over', over_all());
    overlay(); frame();
  }
  // What lies on top: an answer to a touch, a refusal, the hand of a lesson. The result of a play is in the line above the pitch, where it covers nobody.
  function overlay() {
    const h = [];
    if (toast) { h.push(`<div class="ts" style="left:${toast.x}px;top:${toast.y}px;max-width:${Math.min(270, box2[0] - 16)}px">${html(toast.text)}</div>`); }
    if (bubble && F) {
      const { k, no } = bubble, c = lens[t.pos[k]], w = Math.min(300, box2[0] - 12), x = clamp(c.x, w);
      h.push(`<div class="bb" role="group" style="left:${x}px;width:${w}px;--tail:${(c.x - x + w / 2).toFixed(0)}px"><b>“${html(no.say)}”</b><p>${html(no.instead)}</p><p class="fx">${html(no.ends)}</p><p class="ct">${html(t.hearts[t.on[k]] ? T.cost(who(k)) : '')}</p><div><button type="button" data-b="let">${html(no.let)}</button><button type="button" data-b="other">${T.other}</button></div></div>`);
    }
    const g = guide(), k = g && g.k !== undefined ? g.k : tip?.order ? tip.k : -1, o = tip?.order ?? g?.orders?.find(x => x !== 'hold');
    if (k >= 0 && o && k < t.on.length && !head && !bubble && !toast && sel < 0 && calls[k] !== o && !over_all()) {
      const a = lens[t.pos[k]], b = o === 'shoot' ? { x:V.project(`theirgoal:${col(t.pos[k])}`)[0], y:parseFloat(goalB.style.top) + 22 } : lens[passTo(o) >= 0 ? t.pos[passTo(o)] : +o];
      if (b) h.push(`<div class="hand" style="left:${a.x}px;top:${a.y}px;--dx:${b.x - a.x}px;--dy:${b.y - a.y}px"></div>`);
    }
    over.innerHTML = h.join('');
    // Placed after they are measured: above the finger or the player where there is room, else below, and never cut off.
    const el = over.firstElementChild; if (!el || el.className === 'hand') return; const eh = el.offsetHeight, ew = el.offsetWidth, room = box2[1] - eh - 4;
    if (el.classList.contains('bb')) { const c = lens[t.pos[bubble.k]], up = V.project(P(bubble.k), 'head')[1] - 12 - eh, low = up < 4; el.classList.toggle('low', low); el.style.top = Math.max(4, Math.min(room, low ? c.b + 12 : up)) + 'px'; return; }
    const y = toast.y - 30 - eh < 4 ? toast.y + 30 : toast.y - 30 - eh;
    el.style.left = clamp(toast.x, ew) + 'px'; el.style.top = Math.max(4, Math.min(room, y)) + 'px';
  }
  function idle() {
    const g = guide();
    if (over_all()) return T.finished; if (g?.text) return g.orders && calls[g.k ?? 0] !== 'hold' && g.orders.includes(calls[g.k ?? 0]) ? T.nowPlay : say(g.text); if (tip?.text) return say(tip.text);
    if (s.turn === first && view.line && !s.moves.length) return say(view.line);
    // While orders are being given: the others may have one in the same play.
    const free = slots(t).filter(k => calls[k] === 'hold'); if (several < 2 && !g && free.length && free.length < calls.length) return T.more(free.map(who));
    if (t.side === 1 && theyScore(t)) return T.theyShoot(t.k + 1); const chaser = t.side === 0 ? t.intent.to.indexOf(t.pos[t.k]) : -1, shot = t.side === 0 && canScore(t) && !reply(t, t.k, 'shoot').cause;
    if (chaser < 0 && !shot) {
      if (legsAt === s) return T.legTip;
      if (t.side === 0 && row(t.pos[t.k]) > 1 && (!keeperAt || keeperAt === s) && F?.events.some(e => e.t === 'run' && isKeeper(e.i))) { keeperAt = s; return T.keeperTip; }
    }
    if (t.side === 1) return T.theirs(t.intent.acts.filter(a => a.act !== 'hold').length, t.k + 1);
    if (shot) return T.canShoot(who(t.k)); if (chaser >= 0) return (gift(t, t.k) === 'shield' && t.en[t.on[t.k]] > 0 ? T.chasedHold : T.chased)(who(t.k), chaser + 1);
    return T.ours(who(t.k));
  }
  // Everything off the pitch.
  function frame() {
    const line = note || (hover?.order && sel >= 0 ? sentence(sel, hover) : bubble ? T.noPlay(who(bubble.k)) : coming >= 0 ? T.comeOn(name(s.bench[coming])) : sel >= 0 ? chosen(sel) : sub && !guide() ? T.changed(name(t.on[sub[0]]), name(s.on[sub[0]])) : idle());
    const p = $('line').firstChild, told = head && !film && sel < 0 && coming < 0 && !note, text = film ? T.watch : line; p.className = told ? head.tone : '';
    if (told) { const h = `<span><b>${html(head.text)}</b> ${html([head.why, head.more].filter(Boolean).join(' '))}</span>`; if (p.innerHTML !== h) p.innerHTML = h; } else if (p.textContent !== text || p.firstElementChild) p.textContent = text;
    const last = $('last'); last.hidden = s.puzzle || over_all() || s.turn !== s.limit - 1; if (last.textContent !== T.last) last.textContent = T.last;
    const g = view.goal ? say(view.goal) : '', title = say(view.title), turn = T.turn(Math.min(s.turn + (over_all() ? 0 : 1), s.limit), s.limit);
    const showGoals = film?.score ?? s.goals; $('score').innerHTML = s.puzzle ? `<small>${html(title ? title + ' · ' : '')}${turn}</small><b>${html(g || T.explainAim[s.aim])}</b>` : `<small>${turn}${title ? ' · ' + html(title) : ''}</small><b class="sc"><i></i>${showGoals[0]} – ${showGoals[1]}<i class="t"></i></b>`;
    if (!s.puzzle) $('score').setAttribute('aria-label', `${turn}. ${T.score(...showGoals)}`); else $('score').removeAttribute('aria-label');
    $('menu').setAttribute('aria-label', T.menu);
    const f = $('fore');
    if (film) f.classList.add('seen');
    else if (!N) { f.className = 'tch-fore'; f.innerHTML = `<small>&nbsp;</small><b>${T.over}</b>`; }
    else { const r = story(t, N), d = F.hearts.map((x, id) => x ? `<i class="${x > 0 ? 'u' : ''}">${name(id)} ♥${x > 0 ? '+' : '−'}${Math.abs(x)}</i>` : '').join(''); f.className = 'tch-fore ' + r.tone; f.innerHTML = `<small>${T.ifPlay}${d}</small><b>${html(tell(T, r))}</b>`; shrink(f.lastChild); }
    const bs = $('bench'), show = benchShown(); bs.hidden = !show; bs.setAttribute('aria-label', T.bench);
    if (show) { const h = t.bench.map((id, b) => { const undo = sub && sub[1] === b; return `<button type="button" data-n="${b}" class="${coming === b ? 'on' : ''}${undo ? ' un' : ''}${!s.subs && !sub ? ' off' : ''}" aria-pressed="${coming === b}" aria-label="${undo ? T.undo + ', ' : ''}${T.benchButton(name(id), t.en[id], squad[id].max, t.hearts[id])}"><b>${name(id)}</b>${undo ? `<small>${T.undo}</small>` : bars(id)}</button>`; }).join(''); if (bs.innerHTML !== h) { const had = bs.contains(document.activeElement) ? document.activeElement.dataset.n : null; bs.innerHTML = h; if (had !== null) bs.querySelector(`[data-n="${had}"]`)?.focus(); } }
    const bk = $('back'); bk.hidden = !view.canBack || !past.length; if (bk.textContent !== T.back) bk.innerHTML = `${BACK}<span>${T.back}</span>`; bk.disabled = Boolean(film);
    go.textContent = film ? T.skip : over_all() ? T.over : T.play; go.classList.toggle('ready', !film && !over_all() && calls.some(c => c !== 'hold')); go.classList.toggle('skip', Boolean(film)); go.setAttribute('aria-disabled', String(over_all()));
    crowd();
  }
  const shrink = el => { el.style.fontSize = ''; for (let z = 15; z > 11.5 && el.scrollWidth > el.clientWidth + 1; z -= .5) el.style.fontSize = z + 'px'; };
  function crowd() { if (over_all() || !s) return; const r = t.side === 0 ? row(t.pos[t.k]) / 4 : 1 - row(t.opp[t.k]) / 4, hot = t.side === 0 ? canScore(t) : theyScore(t); if (!film) snd.crowd(hot ? .85 : Math.max(s.turn === s.limit - 1 && !s.puzzle ? .5 : 0, r * .55)); }
  let heard = '';
  const hear = x => { if (x === heard) x += '\u00a0'; heard = x; $('sr').textContent = x; };

  // ----- answers -----
  const clear = () => { note = ''; toast = null; head = null; bubble = null; };
  function answer(text, x, y, cue = 'ask') { toast = { text, x, y }; snd.cue(cue); hear(text); }
  const atSquare = q => [lens[q].x, lens[q].t + 10];
  // Who the chosen player is: a refusal that already stands on a place, in the player's own words, else what he or she can and cannot do.
  function chosen(k) {
    if (guide() || taught <= 3) return T.choose(who(k)); const no = places.find(m => m.e.tone === 'no'), r = no && refusal(k, no.order);
    return r ? `${who(k)}: “${r.say}” ${r.ends}` : `${who(k)}: ${T.about[t.on[k]](t.met.includes(squad[t.on[k]].gift))}${t.sore[t.on[k]] >= 0 ? T.soreAt(name(t.sore[t.on[k]])) : ''}`;
  }
  function choose(k) { sel = k; taught++; coming = -1; hover = null; snd.cue('press'); hear(T.choose(who(k))); }
  function give(m) {
    const k = sel; calls[k] = m.order; sel = -1; hover = null; tip = null; const no = refusal(k, m.order); event('order', { k, id:t.on[k], order:m.order, cause:no?.cause ?? '' });
    if (no) { bubble = { k, no }; snd.cue('no'); hear(`${who(k)}: “${no.say}” ${no.instead} ${no.ends}`); draw(); if (!calm() && !flat) { const id = P(k); was = ''; V.play([{ do:'shake', id }]).then(() => { was = ''; if (!film && !box.hidden) draw(); }); } return; }
    snd.cue(m.order === 'hold' ? 'press' : 'order'); draw(); hear(tell(T, story(t, N)));
  }
  function refuse(k, o, x, y) { const r = reason(k, o); answer(r.text, x, y, 'ask'); event('refused', { k, order:o, code:r.code }); }
  // The place under a finger for the player who is chosen: { m } when it can be asked for, { o } when it cannot, or null for something else.
  const orderFor = h => h.goal === 'theirgoal' ? 'shoot' : h.k < 0 && h.i < 0 && places.some(m => m.x >= 0 && m.q === h.q) ? places.find(m => m.x >= 0 && m.q === h.q).order : h.k >= 0 ? h.k === sel ? 'hold' : t.side === 0 && t.k === sel ? 'pass' + h.k : String(h.q) : h.q === null ? null : String(h.q);
  const target = h => { if (h.m) return h.m.dead ? { o:h.m.order } : { m:h.m }; const o = orderFor(h); if (o === null) return null; const m = places.find(x => x.order === o); return m && !m.dead ? { m } : { o }; };
  function under(x, y) {
    let m = null, best = 1; if (sel >= 0) for (const p of pills) { const d = Math.max(Math.abs(p.x - x) / 38, Math.abs(p.y - y) / 19); if (d < best) { best = d; m = p.m; } }
    if (y < 0 || x < 0 || x > box2[0] || y > box2[1]) return { m:null, k:-1, i:-1, q:null, goal:null, out:true, x, y };
    const p = V.pick(x, y); let id = p.person; const owner = q => t.pos.includes(q) ? P(t.pos.indexOf(q)) : t.opp.includes(q) ? 'o' + t.opp.indexOf(q) : null;
    // A name lies over the head of whoever stands a row nearer, and so do the feet: both belong to the player further up.
    const named = t.pos.findIndex(q => Math.abs(lens[q].x - x) < 40 && y > lens[q].b - 23 && y < lens[q].b + 2), up = p.ground === null ? null : owner(p.ground);
    if (named >= 0) id = P(named); else if (id && up && up !== id && y < V.project(id, 'head')[1] + 14) id = up;
    // A ghost is that player where he will stand: with the ball chosen it takes the pass, with nobody chosen it chooses him.
    const late = p.ghost && named < 0 ? A(t.on, +p.ghost.slice(1)) : -1; if (!m && late >= 0 && (sel < 0 || late !== sel && t.side === 0 && t.k === sel)) return { m:places.find(x => x.x === late) ?? null, k:sel < 0 ? late : -1, i:-1, q:sel < 0 ? t.pos[late] : p.ground, goal:null, bench:-1, x, y };
    const k = id ? id[0] === 'p' ? A(t.on, +id.slice(1)) : -1 : p.ground === null ? -1 : t.pos.indexOf(p.ground), i = id ? id[0] === 'o' ? +id.slice(1) : -1 : p.ground === null ? -1 : t.opp.indexOf(p.ground);
    if (!m && i >= 0 && y < lens[sq(0, H - 1)].t && places.some(x => x.order === 'shoot')) return { m:null, k:-1, i:-1, q:null, goal:'theirgoal', bench:-1, x, y };      // the keeper's head is in front of the goal
    return { m, k, i, q:k >= 0 ? t.pos[k] : i >= 0 ? t.opp[i] : p.ground, goal:k < 0 && i < 0 ? p.goal ?? (p.ground === null && y < lens[sq(0, H - 1)].t ? 'theirgoal' : null) : null, bench:id?.[0] === 'p' && k < 0 ? A(t.bench, +id.slice(1)) : -1, x, y };
  }
  // One of theirs, a square or a goal, touched or held with nobody chosen.
  function about(h, held) {
    if (h.i >= 0) return `${T.num(h.i + 1)}. ` + (t.side === 1 && t.k === h.i ? T.heCarries(theyScore(t) ? -1 : t.intent.acts.filter(a => a.act !== 'hold').length) : t.side === 1 && !['keep','mid','guard'].includes(t.jobs[h.i]) ? T.jobOff : T.hisJob[t.jobs[h.i]] + (isKeeper(h.i) && F?.events.some(e => e.t === 'run' && e.i === h.i) ? ' ' + T.keeperTip : ''));
    if (h.k >= 0) { const id = t.on[h.k]; return `${T.has(t.en[id], squad[id].max, t.hearts[id])} ${T.about[id](t.met.includes(squad[id].gift))}${t.sore[id] >= 0 ? T.soreAt(name(t.sore[id])) : ''}`; }
    if (h.goal === 'theirgoal') return T.goalUp; if (h.goal) return T.goalDown; if (h.q === null) return T.not.off();
    const n = onArrow(h.q)[0]; if (n) return T.arrowOn(n, t.intent.acts[n - 1].act === 'pass', t.intent.acts.filter(a => a.act !== 'hold').length); if (t.intent.to.some((q, i) => q === h.q && t.opp[i] !== q)) return T.arrowTo;
    return T.grass(row(h.q) + 1);
  }
  function act(h, x = h.x, y = h.y) {      // a tap, or Enter on a square
    if (coming >= 0) { if (h.k >= 0) return change(h.k, coming); coming = -1; return answer(about(h), x, y); }
    if (sel >= 0) {
      const g = target(h);
      if (g?.m) { if (g.m.order === 'hold') { const p = who(sel); give(g.m); return answer(T.stays(p), x, y, 'press'); } return give(g.m); }
      if (h.k >= 0) { const from = sel, mine = t.side === 0 && t.k === from; choose(h.k); if (mine && g?.o) refuse(from, g.o, x, y); return; }
      if (g?.o) return refuse(sel, g.o, x, y);
      if (h.goal === 'ourgoal') return answer(T.not.ownGoal, x, y);
      sel = -1; return answer(about(h), x, y);
    }
    if (h.k >= 0) { const g = guide(); choose(h.k); if (g && g.k !== undefined && g.k !== h.k) { sel = -1; answer(T.not.lesson(say(g.text)), x, y); } return; }
    if (h.bench >= 0) return pickBench(h.bench, x, y);
    answer(about(h), x, y);
  }

  // ----- the bench -----
  function pickBench(b, x = box2[0] / 2, y = box2[1] - 20) {
    clear(); sel = -1; hover = null; if (over_all()) return answer(T.finished, x, y);
    if (sub && sub[1] === b) return undo();
    if (guide()) return answer(T.not.lesson(say(guide().text)), x, y);
    if (sub) return answer(T.oneSub, x, y); if (!s.subs) return answer(T.noSubs, x, y);
    coming = coming === b ? -1 : b; snd.cue('press'); if (coming >= 0) hear(T.comeOn(name(t.bench[b])));
  }
  const swapFilm = (off, on) => { snd.cue('change'); was = ''; draw(); if (calm() || flat) return; const v = picture(), a = v.figures.find(f => f.id === 'p' + on), b = v.figures.find(f => f.id === 'p' + off); if (!a || !b) return; [a.square, b.square, a.bench, b.bench, a.ball, b.ball] = [null, a.square, b.bench, undefined, false, a.ball]; V.show(v); was = ''; V.play([{ do:'change', off:'p' + off, on:'p' + on }]).then(() => { was = ''; if (!film && !box.hidden) draw(); }); };
  function change(k, b) { const off = s.on[k], on = s.bench[b]; coming = -1; hover = null; sub = [k, b]; calls[k] = 'hold'; event('change', { off, on }); hear(T.changed(name(on), name(off))); swapFilm(off, on); }
  function undo() { const [k, b] = sub, on = s.on[k], off = s.bench[b]; sub = null; calls[k] = 'hold'; event('change', { off, on, undo:true }); swapFilm(off, on); }

  // ----- a play -----
  // Events to film, one to one and in their order.
  function acted(b, n) {
    const L = [], O = i => 'o' + i, U = k => 'p' + b.on[k];
    b.on.forEach((id, k) => { if (n.events.some(e => e.t === 'heart' && e.why === 'unheard' && e.k === k)) L.push({ do:'shake', id:U(k) }); });
    for (const e of n.events) {
      if (e.t === 'tackle') L.push({ do:'tackle', id:U(e.k), on:O(e.i), back:e.back });
      else if (e.t === 'move') L.push({ do:'move', id:U(e.k), to:e.at }); else if (e.t === 'stuck') L.push({ do:'stuck', id:U(e.k), to:e.at });
      else if (e.t === 'shot') L.push({ do:'shot', id:U(e.k) }); else if (e.t === 'theyshoot') L.push({ do:'shot', id:O(e.i) });
      else if (e.t === 'pass') L.push({ do:'pass', id:U(e.k), to:U(e.x), over:e.through }); else if (e.t === 'theypass') L.push({ do:'pass', id:O(e.i), to:O(e.j) });
      else if (e.t === 'cut') L.push({ do:'cut', id:U(e.k), to:U(e.x), by:O(e.i), at:e.at });
      else if (e.t === 'stop') L.push(e.act === 'pass' ? { do:'cut', id:O(e.i), by:U(e.k) } : { do:'stolen', id:U(e.k), on:O(e.i), stay:true });
      else if (e.t === 'run') L.push({ do:'move', id:O(e.i), to:e.at }); else if (e.t === 'held') L.push({ do:'stuck', id:O(e.i), to:e.at });
      else if (e.t === 'shield') L.push({ do:'shield', id:U(e.k), from:O(e.i) }); else if (e.t === 'robbed') L.push({ do:'stolen', id:O(e.i), on:U(e.k) });
      else if (e.t === 'goal') L.push({ do:'goal', id:e.side ? O(e.i) : U(e.i) });
    }
    if (n.outcome === 'won' && !n.events.some(e => e.t === 'goal' && !e.side)) L.push({ do:'cheer', side:'us' });
    return L;
  }
  function cued(what, side) {
    if (what === 'net') return net(side); if (what === 'no') return film ? snd.cue('no') : undefined;
    snd.cue(what); if (side === 'us' && ['tackle','cut','shield'].includes(what)) { snd.cue('cheer'); snd.crowd(.95, .08); }
    if (what === 'shot') { snd.crowd(1, .12); film && (film.shot = true); }
  }
  function net(side) {                    // the moment it crosses the line: once, also when a press ended the film before it
    if (!film || film.net) return; film.net = true; film.score = film.n.goals; const us = side === 'us', big = $('big');
    snd.cue(us ? 'net' : 'groan'); snd.crowd(us ? 1 : .15, .1); if (us && !quiet()) try { navigator.vibrate?.([60, 40, 160]); } catch {}
    big.innerHTML = us ? [...T.goal].map((c, i) => `<i style="--i:${i}">${c === ' ' ? '&nbsp;' : c}</i>`).join('') + (s.puzzle ? '' : `<em>${film.n.goals.join(' – ')}</em>`) : `<span>${T.theirGoal}</span>${s.puzzle ? '' : `<em>${film.n.goals.join(' – ')}</em>`}`;
    big.className = 'tch-big on ' + (us ? 'us' : 'them'); event('goal', { side:us ? 0 : 1 }); frame(); $('score').classList.remove('hit'); void box.offsetWidth; $('score').classList.add('hit');
  }
  function play() {
    if (!s || film) return; if (over_all()) { clear(); answer(T.finished, box2[0] / 2, box2[1] - 40); draw(); return; }
    const g = guide(); hover = null;
    if (g?.orders && !g.orders.includes(calls[g.k ?? 0])) { clear(); answer(`${T.given} ${say(g.text)}`, box2[0] / 2, box2[1] - 40); draw(); return; }
    sel = -1; coming = -1; plan(); const b = t, n = next(s, calls, sub), list = acted(b, n), r = story(b, n), goal = n.events.find(e => e.t === 'goal'), before = s.hearts, f = film = { n, at:performance.now(), score:s.goals };
    if (!s.turn && !s.puzzle) snd.cue('whistle');
    clear(); tip = null; settle(); grid.classList.add('off'); over.innerHTML = ''; event('play', { sub, calls:calls.slice() }); if (calls.filter(c => c !== 'hold').length > 1) several++; try { opts.onState?.(n); } catch (e) { console.error(e); } if (film !== f) return; frame();
    V.play(list).then(() => {
      if (film !== f) return; if (goal) net(goal.side ? 'them' : 'us');
      const no = slots(b).find(k => F && n.events.some(e => e.t === 'heart' && e.why === 'unheard' && e.k === k)), refused = no ?? slots(b).find(k => calls[k] !== 'hold' && n.acts[k] !== calls[k]);
      const more = [];
      n.hearts.forEach((x, id) => { if (x !== before[id]) more.push(`${name(id)} ♥${x > before[id] ? '+' : '−'}${Math.abs(x - before[id])}.`); });
      for (const e of n.events) if (e.t === 'snub') more.push(T.sore(name(b.on[e.k]), name(b.on[e.x]))); else if (e.t === 'mend') more.push(T.mend(name(b.on[e.k]), name(b.on[e.x])));
      if (goal && !n.puzzle && !n.outcome) more.push(T.kickoff(n.side === 0));
      if (!legsAt && !n.outcome && !guide() && slots(b).some(k => n.en[b.on[k]] < b.en[b.on[k]])) legsAt = n;
      past.push(s); s = n; sub = null; calls = []; film = null; was = ''; grid.classList.remove('off'); hush(goal ? calm() ? 900 : 500 : 0);
      head = { tone:r.tone, text:tell(T, r, true), why:refused !== undefined && r.key !== 'goal' ? T.why.no(name(b.on[refused])) : T.why[r.why](r.p < 0 ? '' : name(r.p)), more:more.join(' '), story:r };
      draw(); hear(`${head.text} ${head.why} ${head.more}`); clearTimeout(gone); gone = setTimeout(() => { if (head) { head = null; frame(); } }, 4500);
      if (n.outcome) { snd.cue(n.puzzle ? n.outcome === 'won' ? 'won' : 'ask' : 'fulltime'); snd.crowd(n.outcome === 'won' ? .8 : .1, 1); ending = { n, t:setTimeout(endNow, 1500) }; } else if (goal) setTimeout(() => { if (s === n && !film && !box.hidden) snd.cue('whistle'); }, calm() ? 0 : 1000);      // they walk back first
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
  function down(e) {
    if (!s || e.button > 0 || !e.isPrimary) return; if (D) { clearTimeout(D.timer); D = null; }      // a first finger while one is held means that its end was lost
    snd.unlock(); if (ending) { D = { id:e.pointerId, dead:true }; ended = performance.now(); endNow(); return; }
    if (e.target.closest('.tch-menu')) return; if (film) { D = { id:e.pointerId, dead:true }; if (!e.target.closest('.tch-go')) skip(); return; }
    const bb = e.target.closest('.bb'); inBubble = Boolean(bb); if (bb) { if (!e.target.closest('button')) { bb.classList.remove('nudge'); void bb.offsetWidth; bb.classList.add('nudge'); snd.cue('ask'); } return; }
    if (head) { head = null; frame(); }
    const n = e.target.closest('[data-n]'), [x, y] = local(e);
    if (n) { D = { id:e.pointerId, x, y, bench:+n.dataset.n }; return; }
    if (!e.target.closest('.tch-board')) return; e.preventDefault();
    clear(); if (over_all()) { D = { id:e.pointerId, dead:true }; answer(T.finished, x, y); draw(); return; }
    const h = under(x, y), g = sel >= 0 ? target(h) : null; D = { id:e.pointerId, x, y, h, was:sel, mine:h.k >= 0 && !h.m ? h.k : -1, g };
    if (D.mine >= 0 && sel < 0 && coming < 0) { const gd = guide(); if (!gd || gd.k === undefined || gd.k === D.mine) { sel = D.mine; taught++; D.fresh = true; snd.cue('press'); } }
    try { board.setPointerCapture?.(e.pointerId); } catch {}
    D.timer = setTimeout(() => { if (!D || D.drag) return; D.held = true; const m = D.g?.m; note = m && m.order !== 'hold' ? sentence(sel, m) : D.g?.o && D.h.k < 0 ? reason(sel, D.g.o).text : about(D.h, true); if (D.h.k >= 0 && !(m && m.order !== 'hold')) note = `${who(D.h.k)}. ${note}`; if (m && m.order !== 'hold') hover = m; event('read'); hear(note); draw(); }, 450);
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
    const g = h.k === sel ? null : target(h), m = g?.m?.order === 'hold' ? null : g?.m ?? null; D.g2 = g; D.h2 = h; const text = g?.o ? reason(sel, g.o).text : '';
    if (hover?.order !== m?.order || note !== text) { if (m && hover?.order !== m.order) snd.cue('press'); hover = m; note = text; draw(); }
  }
  function lift(e) {
    if (!D || e.pointerId !== D.id) return; const d = D, [x, y] = local(e); D = null; lifted = performance.now(); clearTimeout(d.timer); if (d.dead || film) return;
    if (d.bench !== undefined) {
      if (!d.drag) { pickBench(d.bench); draw(); return; } hover = null; const k = d.h2?.k ?? -1;
      if (d.idle) { pickBench(d.bench); draw(); return; } if (k >= 0) change(k, coming); else { answer(T.comeOn(name(s.bench[coming])), box2[0] / 2, box2[1] - 40); } draw(); return;
    }
    if (d.held && !d.drag) { hover = null; if (d.fresh) sel = -1; draw(); return; }        // reading gives no order; the sentence stays until the next touch
    if (d.drag) {
      note = ''; if (d.idle) { hover = null; const g = guide(); answer(d.mine >= 0 && g ? T.not.lesson(say(g.text)) : T.dragFrom, x, y); draw(); return; }
      if (hover) { give(hover); draw(); return; } const g = d.g2; if (d.h2?.k === sel) { answer(T.not.outside, x, y); draw(); return; } hover = null;
      if (g?.m) { draw(); return; } if (g?.o) refuse(sel, g.o, x, y); else answer(d.h2?.goal === 'ourgoal' ? T.not.ownGoal : T.not.outside, Math.max(0, Math.min(box2[0], x)), Math.max(30, Math.min(box2[1] - 10, y))); draw(); return;
    }
    if (d.fresh) { hear(T.choose(who(sel))); draw(); return; }
    act(d.h); draw();
  }
  function drop(e) { if (!D || e.pointerId !== D.id) return; clearTimeout(D.timer); D = null; hover = null; coming = -1; note = ''; draw(); }
  box.addEventListener('pointerdown', down); addEventListener('pointermove', move); addEventListener('pointerup', lift); addEventListener('pointercancel', drop);
  board.addEventListener('contextmenu', e => e.preventDefault());

  // A click without a finger just before it comes from a keyboard, a screen reader or a script.
  const byHand = () => performance.now() - lifted < 600;
  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !s || performance.now() - ended < 500 || endNow()) return;
    if (b === $('menu')) { opts.onMenu?.(); return; } if (b === go) { film ? skip() : play(); return; } if (b === $('back')) { back(); return; }
    if (film) return skip();
    if (b.dataset.b && byHand() && !inBubble) return;      // the finger that gave the order: its click lands on the bubble that has just opened under it
    if (b.dataset.b) { const { k, no } = bubble ?? {}; if (k === undefined) return; clear(); if (b.dataset.b === 'let') { calls[k] = no.action; event('order', { k, id:t.on[k], order:no.action, cause:'', let:true }); snd.cue('order'); } else { calls[k] = 'hold'; sel = k; snd.cue('press'); } draw(); if (b.dataset.b === 'let') hear(tell(T, story(t, N))); if (!byHand()) cells[t.pos[k]].focus(); return; }
    if (b === $('score')) { clear(); note = s.puzzle ? T.explainAim[s.aim] : T.explainScore(...s.goals, Math.max(0, s.limit - s.turn)); hear(note); draw(); return; }
    if (b === $('fore')) { clear(); note = over_all() ? T.finished : T.explainForecast; hear(note); draw(); return; }
    if (byHand()) return; clear();
    if (b.dataset.n !== undefined) { pickBench(+b.dataset.n); draw(); return; }
    if (b.dataset.at === undefined) return; if (over_all()) { answer(T.finished, box2[0] / 2, 60); draw(); return; }
    const q = b.dataset.at === 'goal' ? null : +b.dataset.at, x = q === null ? box2[0] / 2 : lens[q].x, y = q === null ? 30 : atSquare(q)[1];
    act({ m:null, k:q === null ? -1 : t.pos.indexOf(q), i:q === null ? -1 : t.opp.indexOf(q), q, goal:q === null ? 'theirgoal' : null, bench:-1, x, y }); draw();
  });
  box.addEventListener('keydown', e => {
    if (e.key === 'Escape' && (sel >= 0 || coming >= 0 || bubble || toast || note)) { clear(); sel = coming = -1; hover = null; draw(); e.stopPropagation(); return; }
    const at = e.target.dataset?.at, d = { ArrowUp:[0,1], ArrowDown:[0,-1], ArrowLeft:[-1,0], ArrowRight:[1,0] }[e.key]; if (at === undefined || !d) return; e.preventDefault();
    if (at === 'goal') { if (d[1] < 0) cells[sq(t.side === 0 ? col(t.pos[t.k]) : 1, H - 1)].focus(); return; }
    const c = col(+at) + d[0], r = row(+at) + d[1]; if (r === H) goalB.focus(); else if (c >= 0 && c < W && r >= 0) cells[sq(c, r)].focus();
  });

  // ----- outside -----
  const stopFilm = () => { if (ending) { clearTimeout(ending.t); ending = null; } if (film) { film = null; V.finish(); grid.classList.remove('off'); } clearTimeout(gone); hush(0); };
  function open(state, v = {}) {
    box.hidden = false; T = words(lang()); ready(); stopFilm(); ended = -1e9; D = null; clear(); view = v; s = state; first = s.turn; past = []; sub = null; calls = []; sel = coming = -1; hover = tip = null; was = '';
    for (const id of ['go','back']) $(id).disabled = false; settle(); plan(); fit(); draw(); $('score').classList.remove('hit');
  }
  function back() { if (film || ending || !past.length) return false; clear(); s = past.pop(); sub = null; calls = []; sel = coming = -1; hover = tip = null; was = ''; hush(0); snd.cue('press'); draw(); event('back'); hear(idle()); return s; }
  function hint(x) {
    const h = typeof x === 'object' ? x : s && s.turn === first ? view.hints?.[x - 1] : null; if (!h || !s || film || over_all()) return false;
    clear(); sel = coming = -1; hover = null; tip = { k:h.k ?? -1, order:h.order !== undefined && h.k !== undefined ? String(h.order) : null, text:h.text }; if (!h.text && tip.k >= 0) tip.text = T.choose(who(tip.k)); draw(); hear(say(tip.text)); event('hint'); return true;
  }
  return {
    open, back, hint, state:() => s, busy:() => Boolean(film || ending), refresh() { if (!s) return; T = words(lang()); settle(); clear(); hover = null; was = ''; draw(); },
    close() { stopFilm(); snd.rest(); D = null; box.hidden = true; },
    dispose() { stopFilm(); snd.rest(); watch.disconnect(); removeEventListener('pointermove', move); removeEventListener('pointerup', lift); removeEventListener('pointercancel', drop); V?.dispose(); V = null; box.remove(); },
    // For checks: what is planned and shown now.
    peek:() => ({ calls:calls.slice(), sub, sel, coming, bubble:bubble?.k ?? -1, places:places.map(m => m.order), film:Boolean(film), head, toast:toast?.text ?? '', note, drawn:was ? JSON.parse(was) : null, where:V?.where?.(), seen:V?.seen?.() ?? null, spots:lens }),
  };
  // Without 3D: arrows as plain lines over the squares.
  function paint(pic) {
    const g = $('flat'), pt = a => { const p = V.project(typeof a === 'string' && !a.includes('goal') ? a : a); return p; }; g.setAttribute('viewBox', `0 0 ${box2[0]} ${box2[1]}`);
    const ball = pic.figures.find(f => f.ball), b = ball && lens[ball.square];
    g.innerHTML = (b ? `<circle cx="${b.x - 26}" cy="${b.y}" r="7" fill="#fff" stroke="#14203f" stroke-width="2"/>` : '') + pic.arrows.map(a => { const [x, y] = pt(a.from), [z, w] = pt(a.to), c = a.shut || a.style === 'refused' ? '#c5cede' : a.style.startsWith('theirs') || a.style === 'run' ? '#ff4356' : a.style === 'will' ? '#b58cff' : a.style === 'order' ? '#ffd23f' : '#fff', d = Math.atan2(w - y, z - x), e = i => `${(z - 12 * Math.cos(d + i)).toFixed(1)},${(w - 12 * Math.sin(d + i)).toFixed(1)}`; return `<path d="M${x},${y}L${z},${w}M${e(.5)}L${z},${w}L${e(-.5)}" fill="none" stroke="${c}" stroke-width="4"${a.dash || a.style === 'pass' ? ' stroke-dasharray="8 6"' : ''}/>`; }).join('') + pic.numbers.map(n => { const [x, y] = pt(n.at); return `<text x="${x + 24}" y="${y - 16}" fill="#fff" font-size="20" font-weight="800"${n.shut ? ' text-decoration="line-through"' : ''}>${'AB'[n.n - 1]}</text>`; }).join('');
  }
}
