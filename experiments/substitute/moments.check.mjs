// The gate for the collection of moments. Run: node experiments/substitute/moments.check.mjs   (under a minute; LIST=1 prints a line for each)
// The search is its own: every order nobody refuses, every change, in every play, and their true next arrows. It says what works, not whether it is fun.
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import * as G from './v3.js';
import { look } from './v3-bots.js';
import * as M from './moments.js';
const { slots, council, obeys, advance, scheme, swap, orders, row, col, kind } = G, IDS = [0,1,2,3,4];

// ----- the search -----
export const keyOf = s => [s.side, s.k, s.subs, s.pos, s.opp, s.on, s.bench, s.goals, IDS.map(i => [s.en[i], s.hearts[i], s.sore[i], s.ran[i]])].join('|');
// Every play: { sub, calls, t (after the change), n (after the play) }. not leaves plays out: not.sub(sub), not.order(t, k, o), not.play({ sub, calls, t, n }) are true for what is left out.
export function* plays(s, ask = council, not = {}) {
  const subs = [null];
  if (s.subs) for (const k of slots(s)) for (const b of s.bench.keys()) subs.push([k, b]);
  for (const sub of subs) {
    if (sub && not.sub?.(sub)) continue;
    const t = { ...swap(s, sub), limit:99 }, said = ask(t), lists = slots(t).map(k => orders(t, k).filter(o => !said[k][o].cause && !not.order?.(t, k, o)));
    const go = function* (k, calls) {
      if (k === lists.length) { const p = { sub, calls, t, n:advance(t, calls, said) }; if (!not.play?.(p)) yield p; return; }
      for (const o of lists[k]) if (isNaN(o) || !calls.includes(o)) yield* go(k + 1, [...calls, o]);
    };
    yield* go(0, []);
  }
}
const met = (s, aim, last) => s.goals[1] ? false : aim === 'score' ? s.goals[0] > 0 : aim === 'ball' ? s.side === 0 : last;
// open(s, n): can the aim be met from s in at most n plays (keep: for n plays)?
export function searcher(aim, { ask = council, not = {} } = {}) {
  const memo = new Map();
  return function open(s, n) {
    if (n < 1 || (n === 1 && aim === 'score' && s.side === 1)) return false;
    const key = n + '#' + keyOf(s), known = memo.get(key); if (known !== undefined) return known;
    const later = new Map(); let r = false;
    for (const p of plays({ ...s, intent:scheme(s) }, ask, not)) {
      if (p.n.goals[1]) continue;
      if (met(p.n, aim, n === 1)) { r = true; break; }
      if (n === 1 || (n === 2 && aim === 'score' && p.n.side === 1)) continue;
      const k = keyOf(p.n); if (later.has(k)) continue; later.set(k, p.n);
      if (n === 2 && open(p.n, 1)) { r = true; break; }
    }
    if (!r && n > 2) for (const m of later.values()) if (open(m, n - 1)) { r = true; break; }
    memo.set(key, r); return r;
  };
}
// The fewest plays, 0 when it cannot be done within max. For keep: how long it can be kept up, max or 0.
export function least(s, max, how) { const open = searcher(s.aim, how); if (s.aim === 'keep') return open(s, max) ? max : 0; for (let n = 1; n <= max; n++) if (open(s, n)) return n; return 0; }
// The first plays, one for each different position they lead to: { p, ok }.
export function firsts(s, n, open = searcher(s.aim)) {
  const all = new Map();
  for (const p of plays({ ...s, intent:scheme(s) })) { const k = keyOf(p.n); if (!all.has(k)) all.set(k, p); }
  return [...all.values()].map(p => ({ p, ok:!p.n.goals[1] && (met(p.n, s.aim, n === 1) || (n > 1 && open(p.n, n - 1))) }));
}
// How likely somebody is to get there who picks one of the positions at random in every play.
export function luck(s, n, open = searcher(s.aim)) {
  const all = firsts(s, n, open); let v = 0;
  for (const { p, ok } of all) if (ok) v += n === 1 || (s.aim !== 'keep' && met(p.n, s.aim, false)) ? 1 : luck(p.n, n - 1, open);
  return v / all.length;
}
export const effort = (s, n, open) => -Math.log2(luck(s, n, open));
// What can be left out. A moment needs the thing when nothing works without it.
const has = (p, t) => p.n.events.some(e => e.t === t), still = i => ({ sub:([k]) => k === i, order:(t, k, o) => k === i && o !== 'hold' });
export const WITHOUT = { act0:still(0), act1:still(1), act2:still(2), change:{ sub:() => true },
  back:{ order:(t, k, o) => !isNaN(o) && row(+o) < row(t.pos[k]) && kind(t, k, o) !== 'tackle' }, sprint:{ order:(t, k, o) => kind(t, k, o) === 'sprint' }, pass:{ order:(t, k, o) => o.startsWith('pass') },
  tackle:{ order:(t, k, o) => kind(t, k, o) === 'tackle' }, arrow:{ play:p => has(p, 'stop') }, block:{ play:p => has(p, 'held') }, shield:{ play:p => has(p, 'shield') }, mend:{ play:p => has(p, 'mend') },
  backpass:{ play:p => p.n.events.some(e => e.t === 'pass' && row(e.at) < row(e.from)) }, through:{ play:p => p.n.events.some(e => e.t === 'pass' && e.through) } };
export const needs = (s, n) => Object.keys(WITHOUT).filter(w => !searcher(s.aim, { not:WITHOUT[w] })(s, n));
// If nobody ever refused, how many plays would it take? Fewer than with refusals: the quick way has to be given up because somebody says no.
export const quick = (s, n) => s.aim === 'keep' ? n : least(s, n, { ask:obeys });
// The plainest way: the fewest orders that are not "stay", a change counts one and a half.
export function solution(s, n, open = searcher(s.aim)) {
  let best = null; const cost = p => p.calls.filter(c => c !== 'hold').length + (p.sub ? 1.5 : 0);
  for (const p of [...plays({ ...s, intent:scheme(s) })].sort((a, b) => cost(a) - cost(b))) {
    if (p.n.goals[1] || (best && cost(p) >= best.cost)) continue;
    const end = met(p.n, s.aim, n === 1); if (!end && (n === 1 || !open(p.n, n - 1))) continue;
    const rest = n === 1 || (end && s.aim !== 'keep') ? { line:[], cost:0 } : solution(p.n, n - 1, open), c = cost(p) + rest.cost;
    if (!best || c < best.cost) best = { cost:c, line:[{ sub:p.sub, calls:p.calls }, ...rest.line] };
  }
  return best;
}
// The position with left and right swapped counts as the same: who stands where, who has the ball, what their jobs are.
export function shape(s) {
  const f = q => s.pos.map((p, k) => [q(p), s.on[k], Number(s.side === 0 && s.k === k)]).sort((a, b) => a[0] - b[0]).join('/') + '#' + s.opp.map((p, i) => [q(p), s.jobs[i], Number(s.side === 1 && s.k === i)]).sort((a, b) => a[0] - b[0]).join('/');
  return [f(q => q), f(q => G.sq(G.W - 1 - col(q), row(q)))].sort()[0];
}

// ----- the bars -----
// For keep: some way gets through all plays but the last and is lost then, so the last play counts too.
function lastCounts(s, n) {
  const one = searcher('keep'); let at = [s];
  for (let i = 1; i < n; i++) { const next = new Map(); for (const t of at) for (const p of plays({ ...t, intent:scheme(t) })) if (!p.n.goals[1]) next.set(keyOf(p.n), p.n); at = [...next.values()]; }
  return at.some(t => !one(t, 1));
}
// A player who looks one play ahead and no further, six times: does he always get there? Such a position is the easiest one, whatever the count of squares says.
function plain(s) {
  let a = 7; const pick = n => (a = (a * 48271) % 2147483647) % n;
  for (let i = 0; i < 6; i++) { let u = s; while (!u.outcome) u = G.next(u, look(u, pick).calls); if (u.outcome !== 'won') return false; }
  return true;
}
const SHARE = { score:.1, ball:.12, keep:.2 }, THREE = ['act0','act1','act2'];
// What is wrong with one position, as words; and what is known about it.
export function judge(m, s) {
  const bad = [], n = m.plays, open = searcher(m.aim);
  if (s.outcome || s.turn !== 0 || s.limit !== n || s.aim !== m.aim || s.team !== m.team || s.goals.join() !== '0,0') bad.push('not the position it says');
  const all = [...s.pos, ...s.opp]; if (new Set(all).size !== all.length || all.some(p => !(p >= 0 && p < G.W * G.H))) bad.push('two on one square');
  if (new Set([...s.on, ...s.bench]).size !== s.on.length + s.bench.length || s.on.length !== 3 || s.opp.length !== 4) bad.push('the line-up');
  if (Boolean(s.subs) !== Boolean(s.bench.length)) bad.push('a bench without a change');
  if (!open(s, n)) return { bad:[...bad, 'cannot be solved'] };
  if (m.aim === 'keep' ? !lastCounts(s, n) : n > 1 && open(s, n - 1)) bad.push('one play too many');
  let still = s; while (!still.outcome) still = G.next(still, slots(still).map(() => 'hold')); if (still.outcome === 'won') bad.push('solved by standing still');
  const first = firsts(s, n, open), ok = first.filter(x => x.ok).length; if (ok / first.length > SHARE[m.aim]) bad.push('too many first plays work');
  let t = s; for (const p of m.line) { if (t.outcome) { bad.push('the line goes on after the end'); break; } if (p.calls.some((c, k) => c !== 'hold' && (council(swap(t, p.sub))[k][c] ?? { cause:1 }).cause)) { bad.push('the line has an order that cannot be given'); break; } t = G.next(t, p.calls, p.sub); } if (t.outcome !== 'won') bad.push('the line does not work');
  const need = needs(s, n); if (s.subs && !need.includes('change')) bad.push('the change is not needed');
  return { bad, ok, of:first.length, bits:effort(s, n, open), plain:plain(s), need, no:quick(s, n) < n, three:THREE.every(x => need.includes(x)) };
}
// What is wrong with the collection.
export function faults(moments, open) {
  const out = [], known = moments.map(m => { const s = open(m.id), j = judge(m, s); out.push(...j.bad.map(b => m.id + ': ' + b)); return { m, ...j, shape:shape(s), idea:[m.aim, m.plays, ...(j.need ?? [m.id])].join() }; });
  for (const [i, a] of known.entries()) for (const b of known.slice(0, i)) {
    if (a.shape === b.shape) out.push(`${a.m.id}: the same position as ${b.m.id}`);
    if (a.idea === b.idea) out.push(`${a.m.id}: the same idea as ${b.m.id}`);
    if (a.m.id === b.m.id) out.push(`${a.m.id}: twice`);
    if (a.m.team === b.m.team && (b.plain === a.plain ? b.bits > a.bits : a.plain)) out.push(`${a.m.id}: easier than ${b.m.id} before it`);
  }
  return { out, known };
}

// ----- the page's own pitch -----
// Each position is opened from the list of the page and solved with fingers on the pitch of the real touch.js, with the marks and forecasts it draws on the way.
// Node, on the stand-in browser; how it looks is not checked. The parts the stand-in lacks are the same as in joined-check.mjs.
async function byTouch() {
  globalThis.realPitch = true; const { coach, KEY } = await import('./coach-stub.mjs'), path = await import('./path.js'), pitch = await import('./touch.js'), W = 360, H = 460, tick = () => new Promise(r => setImmediate(r));
  globalThis.cancelAnimationFrame = () => {}; globalThis.ResizeObserver = class { observe() {} disconnect() {} };
  let win = (await coach()).win; const proto = Object.getPrototypeOf(document.createElement('i')), none = ['path','circle','i/'];
  Object.defineProperties(proto, {
    innerHTML:{ get() { return this.kids.length || this.words ? this.html ?? '' : ''; }, set(v) {
      this.replaceChildren(); this.html = String(v); const stack = [this];
      for (const [, end, tag, attrs, words] of this.html.matchAll(/<(\/?)([a-z0-9]+)([^>]*)>|([^<]+)/gi)) {
        if (words) { stack.at(-1).append(words.replace(/&nbsp;/g, '\u00a0')); continue; } if (end) { stack.pop(); continue; }
        const n = document.createElement(tag); for (const [, k, a = ''] of attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)) { n.attrs[k] = a; if (k.startsWith('data-')) n.dataset[k.slice(5)] = a; }
        stack.at(-1).append(n); if (!attrs.endsWith('/') && !none.includes(tag)) stack.push(n);
      }
    } },
    clientWidth:{ get() { return W; } }, clientHeight:{ configurable:true, get() { return H; } }, offsetWidth:{ get() { return 100; } }, offsetHeight:{ get() { return 60; } }, scrollWidth:{ get() { return 0; } },
    firstChild:{ get() { return this.kids[0] ?? null; } }, lastChild:{ get() { return this.kids.at(-1) ?? null; } }, firstElementChild:{ get() { return this.kids[0] ?? null; } },
  });
  proto.getBoundingClientRect = () => ({ left:0, top:0, width:W, height:H }); proto.contains = function (n) { for (; n; n = n.parent) if (n === this) return true; return false; };
  const out = [], quiet = console.error; let said = [], solved = 0, looked = 0; console.error = (...x) => said.push(x.map(String).join(' '));
  try {
    for (const m of M.MOMENTS) {
      said = [];
      try {
        const p = await coach({ storage:new Map([[KEY, JSON.stringify({ v:1, p:{ ...path.fresh(), done:path.STEPS.map(s => s.id) }, open:{} })]]) });
        win = p.win; const box = () => p.$('pitch').querySelector('.tch'), one = c => box().querySelector('.tch-' + c), cell = at => box().querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(at));
        const finger = async (target, x, y) => { const e = { pointerId:1, isPrimary:true, button:0, detail:1, clientX:x, clientY:y, target }; p.clock.now += 700; box().dispatch('pointerdown', e); p.clock.now += 60; p.win.dispatch('pointerup', e); box().dispatch('click', e); await tick(); };
        const press = b => finger(b, -50, -50), tap = at => { const c = Object.fromEntries(cell(at).style.cssText.split(';').filter(Boolean).map(x => x.split(':')).map(([k, v]) => [k, parseFloat(v)])); return finger(cell(at), c.left + c.width / 2, c.top + c.height / 2); };
        // The square of a team-mate who is about to leave it can mean the pass or the square: the pitch asks, and the pass is one of its buttons.
        const ask = async () => { const b = box().querySelector('.ask')?.querySelectorAll('button').find(b => /^Pass to /.test(b.textContent)); if (b) await press(b); };
        p.click('momentsGo'); p.click('findTeam-' + path.CHAPTERS.find(c => c.team === m.team).id); p.click('find-' + m.id);
        assert.equal(p.screen(), 'play'); let s = M.openMoment(m.id);
        for (const { sub, calls } of m.line) {
          if (sub) { await press(one('bench').querySelectorAll('button')[sub[1]]); await tap(s.pos[sub[0]]); }
          for (const [k, o] of [...calls.entries()].sort((a, b) => a[1].startsWith('pass') - b[1].startsWith('pass'))) if (o !== 'hold') { await tap(s.pos[k]); await tap(o === 'shoot' ? 'goal' : o.startsWith('pass') ? s.pos[+o[4]] : o); if (o.startsWith('pass')) await ask(); }
          await press(one('go')); if (one('go').classList.contains('skip')) await press(one('go')); await tick(); s = G.next(s, calls, sub);
        }
        assert.ok(p.save().found.includes(m.id), 'played by touch, it is not among the solved ones'); assert.deepEqual(said, []); solved++;
        said = []; looked += await inside(pitch, win, m); assert.deepEqual(said, []);
      } catch (e) { out.push(m.id + ': ' + String(e.message).split('\n')[0] + (said.length ? ' | ' + said[0].slice(0, 200) : '')); }
    }
  } finally { console.error = quiet; }
  // A state the pitch cannot forecast has to be noticed here, and so has a search of the pitch that says the opposite of ours.
  const broken = structuredClone(M.openMoment('sunday-a')); broken.intent = { to:[], acts:null }; await assert.rejects(inside(pitch, win, { ...M.MOMENTS[0], state:broken }), TypeError, 'a broken state: not noticed');
  await assert.rejects(inside(pitch, win, { ...M.MOMENTS[0], line:[{ sub:null, calls:['hold','hold','hold'] }, ...M.MOMENTS[0].line.slice(1)] }), /the pitch takes it for lost/);
  return { out, solved, looked };
}
// The pitch alone, in the first play: a finger goes from each of the three over all 20 squares and over their goal, so the forecast of every order is drawn. Both hints are shown. Then its own search,
// the one that decides how far Back goes, has to agree with ours: solvable after each play of the line, lost after a first play that ours calls lost. The eight tried are spread over all of them, so those with a change are among them.
async function inside({ playScreen, solvable }, win, m) {
  const s = m.state ?? M.openMoment(m.id), n = 1e9, root = document.createElement('div'), p = playScreen(root, { lang:() => 'en', setting:k => k === 'sound' ? 'off' : 'still' }); let looked = 0;
  try {
    p.open(s, { hints:M.hints(m.id), canBack:true }); const box = root.querySelector('.tch'), cell = at => box.querySelectorAll('.tch-sq').find(b => String(b.dataset.at) === String(at));
    const mid = at => { const c = Object.fromEntries(cell(at).style.cssText.split(';').filter(Boolean).map(x => x.split(':')).map(([k, v]) => [k, parseFloat(v)])); return { clientX:c.left + c.width / 2, clientY:c.top + c.height / 2 }; };
    for (const k of slots(s)) {
      const e = { pointerId:1, isPrimary:true, button:0, detail:1, target:cell(s.pos[k]), preventDefault() {} }, can = Object.values(council(s)[k]).filter(r => !r.cause).length - 1, seen = new Set();
      box.dispatch('pointerdown', { ...e, ...mid(s.pos[k]) });
      for (const at of [...Array(G.W * G.H).keys(), 'goal']) { if (at === s.pos[k]) continue; win.dispatch('pointermove', { ...e, ...mid(at) }); const w = p.peek(); assert.equal(w.sel, k); if (w.drawn) seen.add(JSON.stringify(w.drawn)); looked++; }
      win.dispatch('pointercancel', e); assert.ok(!can || seen.size > 1, 'the forecast does not change with the finger');
    }
    assert.ok(p.hint(1) && p.peek().tip.text && p.hint(2) && p.peek().tip, 'a hint is not shown');
  } finally { win.dispatch('pointercancel', { pointerId:1 }); p.dispose(); }
  const says = t => { const g = solvable(t); for (let i = 0; i < n; i++) { const r = g.next(); if (r.done) return r.value; } }, open = searcher(m.aim);
  let t = s; assert.ok(says(t), 'the pitch takes it for lost'); for (const x of m.line) { t = G.next(t, x.calls, x.sub); assert.ok(says(t), 'the pitch takes it for lost on the way'); }
  const wrong = firsts(s, m.plays, open).filter(x => !x.ok).map(x => G.next(s, x.p.calls, x.p.sub)).filter(u => !u.outcome); for (let i = 0; i < 8; i++) { const u = wrong[Math.floor(i * wrong.length / 8)]; if (u) assert.equal(says(u), false, 'the pitch takes a lost one for solvable'); }
  return looked;
}

// ----- the run -----
// The ids in use, and those that were taken away with rules 6 (2026-12-24). A new one gets a letter nobody had; none is ever given to another position.
const IDS_GIVEN = { sunday:'abcdeg', bus:'acdfgh', hounds:'bcdegh', foxes:'cdfghi', mirrors:'abdefg', crown:'acdefg' }, GONE = { sunday:'f', bus:'be', hounds:'af', foxes:'abe', mirrors:'c', crown:'b' }, ids = o => Object.entries(o).flatMap(([t, l]) => [...l].map(x => t + '-' + x));
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const began = process.hrtime.bigint(), all = M.MOMENTS;
  assert.deepEqual(all.map(m => m.id).sort(), ids(IDS_GIVEN).sort(), 'an id is gone, new or changed'); assert.ok(ids(GONE).every(id => !M.openMoment(id)), 'an id is given again'); for (let t = 0; t < 6; t++) assert.equal(all.filter(m => m.team === t).length, 6, 'six for opponent ' + t);
  for (const m of all) {
    const a = M.openMoment(m.id), b = M.openMoment(m.id); assert.ok(a !== b && a.pos !== b.pos, 'a new state each time'); a.pos[0] = 0; a.hearts[0] = 0; assert.deepEqual(M.openMoment(m.id), b, 'what the page does to one does not reach the next'); assert.deepEqual(JSON.parse(JSON.stringify(b)), b, 'it can be saved');
    assert.ok(m.plays >= 1 && m.plays <= 3 && ['score','ball','keep'].includes(m.aim) && m.was.play > 0);
    const [one, two] = M.hints(m.id); assert.ok(one.text && slots(b).includes(one.k)); assert.ok(two.text || (two.order !== 'hold' && !council(b)[two.k][two.order].cause), m.id + ': the hint is an order nobody refuses');
    for (const x of [m.title, m.hint.text, m.win, ...(two.text ? [two.text] : [])]) for (const l of ['en','tr']) { const w = x[l]; assert.ok(w && w === w.trim() && !/[\u2013\u2014]|\blegs?\b|\b[A-J]\d|\b[K-N][06-9]/.test(w), `${m.id}: ${w}`); }
    for (const x of [m.title, m.hint.text, m.win]) assert.ok(!/(Efe|Nil|Umut|Kaan|Ela)['\u2019]/.test(x.tr), `${m.id}: a suffix on a name: ${x.tr}`);
  }
  for (const l of ['en','tr']) assert.equal(new Set(all.map(m => m.title[l])).size, all.length, 'every title is its own');
  assert.equal(M.openMoment('nobody'), null); assert.deepEqual(M.hints('nobody'), []);

  const { out, known } = faults(all, M.openMoment);
  if (process.env.LIST) for (const x of known) console.log(`${x.m.id.padEnd(10)} ${x.m.aim} ${x.m.plays}  first plays ${x.ok} of ${x.of}  ${x.bits?.toFixed(1)} bits${x.plain ? '  plain' : ''}${x.no ? '  refusal' : ''}  ${x.need?.join(' ')}`);
  assert.deepEqual(out, []);
  const count = f => known.filter(f).length, has = w => count(x => x.need.includes(w));
  assert.ok(count(x => x.three) >= all.length / 2, 'half of them need all three'); assert.ok(count(x => x.no) >= 4, 'several refusals'); assert.ok(has('change') >= 4 && has('back') >= 4, 'changes and steps backwards');

  // The gate itself: each of these has to be turned away.
  const at = id => M.openMoment(id), of = id => all.find(m => m.id === id), says = (m, s, word) => assert.ok(judge(m, s).bad.includes(word), `${word}: not noticed`), flip = p => G.sq(G.W - 1 - col(p), row(p));
  says({ ...of('sunday-a'), plays:3 }, { ...at('sunday-a'), limit:3 }, 'one play too many');
  says({ ...of('sunday-d'), plays:2 }, { ...at('sunday-d'), limit:2 }, 'cannot be solved');
  says(of('bus-d'), { ...at('bus-d'), subs:0, bench:[] }, 'cannot be solved');
  says({ ...of('sunday-a') }, { ...at('sunday-a'), subs:1, bench:[1] }, 'the change is not needed');
  says({ ...of('hounds-c'), line:of('hounds-e').line }, at('hounds-c'), 'the line has an order that cannot be given');
  says({ ...of('hounds-c'), line:[{ sub:null, calls:['hold','hold','hold'] }] }, at('hounds-c'), 'the line does not work');
  const mirror = s => { const t = { ...s, pos:s.pos.map(flip), opp:s.opp.map(flip) }; return { ...t, intent:scheme(t) }; };
  const pair = faults([of('mirrors-a'), { ...of('mirrors-a'), id:'copy' }], id => id === 'copy' ? mirror(at('mirrors-a')) : at(id)).out; assert.ok(pair.includes('copy: the same position as mirrors-a'), 'a mirrored copy: not noticed');
  assert.ok(faults([of('sunday-g'), of('sunday-c')], at).out.includes('sunday-c: easier than sunday-g before it'), 'the wrong order: not noticed');

  const touch = await byTouch(); assert.deepEqual(touch.out, []); assert.equal(touch.solved, all.length);
  const share = known.map(x => x.ok / x.of).sort((a, b) => a - b), pc = x => (100 * x).toFixed(1) + '%';
  console.log(`moments: ${all.length} positions, all solvable, none in fewer plays, no two alike. First plays that work: ${pc(share[0])} to ${pc(share.at(-1))}, middle ${pc(share[all.length / 2])}. ` +
    `All three needed ${count(x => x.three)}, a refusal in the way ${count(x => x.no)}, a change ${has('change')}, a step back ${has('back')}. ${touch.solved} solved by touch, ${touch.looked} places looked at. ${(Number(process.hrtime.bigint() - began) / 1e9).toFixed(1)} s`);
}
