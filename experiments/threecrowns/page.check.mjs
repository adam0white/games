// Node only. Exercise the real page handlers with layout, drawing and audio stubbed.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { puzzles } from './puzzles.js';
import { play, replay, start } from './sim.js';

const markup = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const context = new Proxy({ createRadialGradient: () => ({ addColorStop() {} }) }, { get: (o, k) => o[k] ?? (() => {}) });
let width = 342, height = 250;
class Element extends EventTarget {
  dataset = {}; style = { setProperty() {} }; classList = { toggle() {}, add() {}, remove() {} };
  children = []; hidden = false;
  get clientHeight() { return height; }
  get clientWidth() { return width; }
  getBoundingClientRect() { return { left: 9, top: 95, width, height }; }
  getContext(kind) { return kind === '2d' ? context : null; }
  get firstElementChild() { return this.children[0]; }
  get lastElementChild() { return this.children.at(-1); }
  append(...items) { this.children.push(...items); }
  replaceChildren(...items) { this.children = items; }
  set textContent(s) { this.replaceChildren(s); }
  get textContent() { return this.children.map(c => c?.textContent ?? c).join(' '); }
  querySelector(sel) { return this.children.find(c => c.dataset?.who && sel === '[data-who=' + c.dataset.who + ']'); }
  focus() { document.activeElement = this; }
  click() { assert.ok(!this.disabled && !this.hidden, this.id); this.onclick(); }
  setAttribute() {}
}
const ids = {}, $ = id => ids[id] || ids.choices.children.find(c => c.id === id);
const reset = () => {
  for (const [, id] of markup.matchAll(/ id="([^"]+)"/g)) ids[id] = Object.assign(new Element(), { id });
};
const handlers = {}, saves = new Map(), key = 'threecrowns:table';
let now = 0, frames = [];
const frame = () => { now += 2000; const batch = frames; frames = []; batch.forEach(f => f(now)); };
const head = new Element(); head.prepend = () => {};
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: k => saves.get(k), setItem: (k, v) => saves.set(k, v) } });
Object.assign(globalThis, {
  window: globalThis, scrollTo() {}, location: {}, matchMedia: () => ({ matches: true }),
  document: { head, body: new Element(), documentElement: {}, getElementById: $, querySelectorAll: () => [],
    querySelector: s => s.startsWith('#') ? $(s.slice(1)) : new Element(), createElement: () => new Element(), addEventListener() {} },
  addEventListener: (k, f) => { handlers[k] = f; },
  innerWidth: 360, innerHeight: 740,
  requestAnimationFrame: f => { frames.push(f); if (location.search) setImmediate(frame); },
  PointerEvent: class extends Event { constructor(k, opts) { super(k); Object.assign(this, { pointerId: opts.pointerId, clientX: opts.clientX, clientY: opts.clientY }); } },
  fetch() { throw Error('Unexpected request'); },
});
performance.now = () => now;
let loads = 0;
async function load(search = '') {
  reset(); location.search = search; frames = []; document.body.dataset = {};
  await import('./main.js?test=' + ++loads);
  frame();
}
for (let level = 0; level < 6; level++) {
  await load('?auto=1&level=' + level);
  assert.equal(document.body.dataset.auto, 'won', 'level ' + (level + 1));
}
assert.ok(!saves.has(key));
console.log('All six auto runs won through the page controls.');
const { tableMap } = await import('./map.js');
reset(); const map = tableMap($('paper'));
const click = id => { $(id).click(); frame(); };
const aim = who => { $('waiting').querySelector('[data-who=' + who + ']').click(); frame(); };
const press = key => { handlers.keydown({ target: $('valley'), key, preventDefault() {} }); frame(); };
const seed = value => saves.set(key, JSON.stringify({ v: 1, ...value }));
seed({ current: { v: 1, setup: { level: 0, seed: 3, over: { planks: -1 } }, moves: [] }, won: { setup: { level: 0 }, moves: [] } });
await load();
assert.ok($('resume').hidden && $('lastSupper').hidden);
click('play'); press('ArrowUp'); press('ArrowLeft');
assert.match($('who').textContent, /Mildred/);
press('Backspace'); assert.ok($('r-lay')); click('undo');
aim('home7'); click('r-mend');
await load(); click('resume'); assert.match($('title').textContent, /Turn 2/);
click('pause'); click('leave');
click('puzzles');
for (let i = 0; i < 8; i++) click('next');
click('play');
assert.match($('rest').textContent, /A promise breaks.*6 planks tomorrow/);
aim('home1');
assert.match($('why').textContent, /Sunny sits 4 steps away/);
assert.match($('r-stop').textContent, /5\stomorrow.*A promise breaks/);
assert.ok($('r-way').hidden, 'a puzzle does not offer the other way');
click('undo'); drag([28, 27, 20, 19]);
assert.match($('why').textContent, /Sunny is 10 steps away/);
assert.match($('r-seat').textContent, /3.planks.*6.tomorrow.*Promise kept/);
click('r-seat');
const run = JSON.parse(saves.get(key)).puzzleRun;
assert.deepEqual(run.moves.at(-1).line, [27, 20, 19]);
assert.deepEqual(replay(run).last.ev, ['sit', 'kept']);
assert.equal(run.moves.length, puzzles[8].moves.length + 1);
console.log('Damaged setup, keyboard, resume and The Long Way Round passed.');

width = 738; height = 784;
seed({ unlocked: 2 });
await load(); click('play');
let s = start({ level: 2, seed: 8 });
for (const [i, reply, line] of [[0, 'promise', [38,37]], [5, '', [24,17,18,19,26]], [3, 'promise', [20]], [7, '', [44,51,58,59]]]) {
  aim('home' + i); click('r-' + (reply || 'seat')); s = play(s, { line, reply });
}
width = 342; height = 250; aim('home6');
assert.equal($('choices').children.length, 4);
{ // another name replaces the question at once, and costs nothing
  const asked = $('who').textContent, turn = $('title').textContent, other = $('waiting').children.find(b => b.dataset.who !== 'home6').dataset.who;
  aim(other); assert.notEqual($('who').textContent, asked); assert.equal($('title').textContent, turn);
  aim('home6'); assert.equal($('who').textContent, asked);
}
for (const reply of ['theirs', 'promise', 'mend', 'stop']) {
  const next = play(s, { line: [23], reply });
  assert.ok($('r-' + reply).textContent.match(/(\d+)\s(planks\s)?tomorrow/)[1] === String(next.planks));
}
for (let c = 0; c < 63; c++) { const { x, y } = map.screenOf(c); assert.equal(map.cellAt(9 + x, 95 + y), c); }
console.log('Four replies and all 63 map targets passed.');

function drag(cells) {
  const point = (type, c) => {
    const { x, y } = map.screenOf(c);
    $('valley').dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x + 9, clientY: y + 95 }));
  };
  point('pointerdown', cells[0]);
  for (const c of cells.slice(1)) point('pointermove', c);
  point('pointerup', cells.at(-1)); frame();
}
seed({ unlocked: 0 }); await load(); click('play');
drag([31, 24, 17, 16, 23]);
assert.match($('who').textContent, /Mildred/);
assert.match($('note').textContent, /1 plank|2 planks|3 planks/, 'a dear line names the cheaper price');
const original = $('r-way').textContent;
for (let n = 0; n < 12; n++) { click('r-way'); if ($('r-way').textContent === original) break; }
click('r-theirs');
assert.deepEqual(JSON.parse(saves.get(key)).current.moves[0].line, [24, 17, 16, 23]);
seed({ current: { v: 1, setup: { level: 0, seed: 3 }, moves: [{ line: [1], reply: '' }] } });
await load(); click('resume');
assert.ok($('resume').hidden && !$('warning').hidden);
click('play'); assert.match($('title').textContent, /Turn 1/);
now += 2000; frame(); click('rest'); assert.match($('title').textContent, /Turn 2/);
console.log('Custom route and recovery from an illegal saved move passed.');

await load(); click('puzzles'); click('play'); // the first puzzle opens on its own words, not on who would get up if the player rested
assert.ok($('note').textContent.startsWith(puzzles[0].info), $('note').textContent);

{ // A tester's last turn: the cheapest way to the third crown loses, the other way wins. The name opens on the way that wins.
  const moves = [{ line: [32], reply: 'theirs' }, { line: [32, 33, 26, 19, 12, 5], reply: '' }, { line: [38, 39], reply: 'promise' }, { line: [46, 53, 54], reply: 'mend' }, { line: [30, 29, 22, 15], reply: '' }, { line: [61, 62], reply: 'promise' },
    { line: [52, 51, 58, 57], reply: '' }, { line: [8, 1], reply: '' }, { line: [13], reply: '' }, { line: [], reply: '' }, { line: [], reply: '' }];
  const last = { current: { v: 1, setup: { level: 2, seed: 3 }, moves }, unlocked: 2 };
  seed(last); await load(); click('resume'); assert.match($('title').textContent, /Last turn|12/);
  aim('hall2'); assert.match($('r-seat').textContent, /Supper is served/); assert.match($('note').textContent, /does not win now/);
  now += 2000; press('1'); // the first answer by its number
  assert.equal(replay(JSON.parse(saves.get(key)).won).out, 'won');
  seed(last); await load(); click('resume');
  drag([61, 60]); // the same door by hand, the way that loses: it is the player's line, and a tap on the name leaves it
  assert.match($('then').textContent, /No answer here keeps a win/); assert.ok($('r-back') && !/lost/.test($('r-stop').textContent), 'said once, not on the button');
  aim('hall2'); assert.ok(!$('r-seat') && $('r-stop'), 'a hand-drawn line was replaced'); assert.match($('r-way').textContent, /can win now/);
  click('r-way'); assert.match($('r-seat').textContent, /Supper is served/);
  console.log('The last turn opens on the way that wins.');
}

{ // Somebody out of reach: the first part can be laid, and Other way offers another start.
  const S = await import('./sim.js'), { partWays } = await import('./ways.js'), s = start({ level: 1, seed: 1 });
  const far = [...s.hs.map((h, i) => ['home' + i, h]), ...s.halls.map((h, i) => ['hall' + i, h])].find(([, h]) => S.price(s, S.route(s, h.c)) > s.planks && partWays(s, h.c).length > 1);
  seed({ current: { v: 1, setup: s.setup, moves: [] }, unlocked: 1 }); await load(); click('resume');
  aim(far[0]); assert.ok(!$('r-way').hidden, 'no other way for a line that can only be started'); assert.match($('r-way').textContent, /1 of/);
  const note = $('voice').textContent; click('r-way'); assert.match($('r-way').textContent, /2 of/); assert.match(note, /planks away/); assert.match($('voice').textContent, /This way to .* costs/);
  click('r-lay'); assert.deepEqual(JSON.parse(saves.get(key)).current.moves[0].line, partWays(s, far[1].c)[1].part);
  console.log('Somebody out of reach: another start can be laid.');
}
{ // What the page says, set against the rules: states met on the way through real suppers, some of them played badly.
  const S = await import('./sim.js'), W = await import('./ways.js'), bots = await import('./bots.js'), boards = JSON.parse(readFileSync(new URL('main.js', import.meta.url), 'utf8').match(/const BOARDS = (\[\[[\s\S]*?\]\]);/)[1]);
  const states = [];
  for (const level of [2, 3, 4]) for (const n of boards[level].slice(0, 6)) for (const lazy of [99, 5]) { // lazy: from this turn on the player takes the cheapest yes, whoever it is
    let s = S.start({ level, seed: n }); const plan = W.findWin(s, bots).moves;
    while (!s.out) { states.push(s); let m = plan[s.turn - 1];
      if (s.turn >= lazy || !m) { const w = s.hs.filter(h => !h.seat && !h.left).map(h => W.opening(s, h.c)).filter(l => l && S.legal(s, l) && S.ask(s, l).verdict === 'assented').sort((a, b) => S.price(s, a) - S.price(s, b))[0]; m = w ? { line: w, reply: '' } : { line: [], reply: '' }; }
      s = S.play(s, m); }
  }
  const at = async s => { seed({ current: S.save(s), unlocked: 5 }); await load(); click('resume'); };
  // A ribbon is only spoken of where one could be tied tomorrow.
  const chair = { yes: 0, no: 0 };
  for (const s of states) { if (chair.yes > 3 && chair.no > 3) break;
    for (const [i, h] of s.hs.entries()) { if (h.want !== 'chair' || h.seat || h.left) continue;
      const way = S.route(s, h.c), rich = { ...s, planks: 99 }; if (!way || S.price(s, way) <= s.planks) continue;
      const now = S.ask(rich, way); if (now.verdict !== 'deferred' || now.w?.i !== i || now.w.kind !== 'home') continue;
      const can = S.ask({ ...rich, turn: s.turn + 1 }, way).replies.includes('promise'), side = can ? 'yes' : 'no'; if (chair[side] > 3) continue;
      await at(s); aim('home' + i); const said = [...'voice note then hint'.split(' ')].map(id => $(id)?.textContent || '').join(' ');
      if (can) { if (/empty chair/.test(said)) chair.yes++; } else { assert.doesNotMatch(said, /empty chair/, 'a ribbon that cannot be tied: ' + JSON.stringify([S.save(s).setup, s.turn, i])); chair.no++; }
    } }
  assert.ok(chair.yes && chair.no, JSON.stringify(chair)); console.log('A ribbon is promised only where one can be tied:', JSON.stringify(chair));
  // Near the end the bar and the answers agree on whether a win was found, and the way back opens on the second press.
  const late = states.filter(s => s.L.turns - s.turn <= 3 && s.turn > 5 && !W.doomed(s)), dead = late.filter(s => !W.winKnown(s, bots)), live = late.filter(s => W.winKnown(s, bots));
  assert.ok(dead.length && live.length, dead.length + ' ' + live.length); let back = 0;
  for (const s of dead.slice(0, 6)) { await at(s); assert.match($('note').textContent, /No win was found/); assert.doesNotMatch($('note').textContent, /A win takes/); }
  for (const s of dead) { if (back > 2) break;
    for (const [id, h] of [...s.hs.map((h, i) => ['home' + i, h]), ...s.halls.map((h, i) => ['hall' + i, h])]) { if (h.seat || h.left) continue; const way = W.opening(s, h.c); if (!way || !S.legal(s, way)) continue;
      const a = S.ask(s, way); if (!a.w || !W.noneKeeps(s, way, a.replies)) continue;
      await at(s); aim(id); assert.match($('r-turns').textContent, /Back some turns/); $('r-turns').click(); const said = $('r-turns').textContent;
      if (/No win was found/.test(said)) assert.ok($('r-turns').disabled); else { assert.match(said, /Press again: back/); $('r-turns').click(); frame(); assert.ok(JSON.parse(saves.get(key)).current.moves.length <= s.moves.length - 3); back++; }
      break; } }
  for (const s of live.slice(0, 6)) { await at(s); assert.doesNotMatch($('note').textContent, /No win was found/); }
  assert.ok(back, 'the way back was never offered'); console.log('The bar and the answers agree on', dead.length, 'positions without a known win and', live.length, 'with one.');
  // A house right beside the table opens on the same way from the board as from its name.
  let doors = 0;
  for (const s of states) { if (doors > 3) break; const j = S.joined(s);
    for (const [i, h] of s.hs.entries()) { if (h.seat || h.left || j[h.c] >= 0 || !S.near[h.c].some(n => j[n] >= 0) || !S.legal(s, [h.c])) continue;
      const best = W.opening(s, h.c); if (!best || best.length === 1) continue;
      await at(s); aim('home' + i); const name = $('who').textContent + $('r-way').textContent; await at(s);
      drag([h.c]);
      assert.equal($('who').textContent + $('r-way').textContent, name, 'the board and the name open different ways'); doors++; } }
  assert.ok(doors, 'no such door'); console.log('A tap on a door beside the table opens the way its name opens:', doors);
  const s = states[3]; await at(s); click('pause'); click('anew'); assert.match($('anew').textContent, /Press again/); click('anew'); assert.equal(JSON.parse(saves.get(key)).current.moves.length, 0); console.log('Start again wants a second press.');
}
