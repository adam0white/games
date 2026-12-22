// Deterministic rule checks. Run with Node; no dependencies.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
// --mutate runs the daily-flower claims against a copy of sim.js whose flowers ignore the date cutoff and change
// by visit, not by date. Those claims must then fail (exit 1).
const here = dirname(fileURLToPath(import.meta.url)), mutate = process.argv.includes('--mutate'), scratch = mkdtempSync(join(tmpdir(), 'thankful-bots-'));
let simUrl = './sim.js';
if (mutate) { const src = readFileSync(join(here, 'sim.js'), 'utf8').replace("day < CUTOFF) return 0", "false) return 0").replace("return (dayNumber(day) + i) % 3;", "return (dayNumber(day) + i + Math.floor(Math.random() * 3)) % 3;"); assert.notEqual(src, readFileSync(join(here, 'sim.js'), 'utf8'), 'the mutation applies'); writeFileSync(join(scratch, 'sim.js'), src); simUrl = pathToFileURL(join(scratch, 'sim.js')).href; }
const { KINDS, load, localDay, validDay, count, canAdd, addStar, counts, celebration, place, member, ROWS, demo, TRAY, VARIETIES, CUTOFF, variety, species } = await import(simUrl);
const today = '2026-11-23';
assert.equal(validDay('2026-02-30'), false);
assert.equal(validDay('2024-02-29'), true);
for (const raw of [null, {}, [], {v:2}, {v:1, days:[]}, {v:1, days:{bad:[{k:'bread'}]}}]) assert.deepEqual(load(raw).days, {});
const repaired = load({v:1,look:'bad',sound:'yes',days:{[today]:[{k:'bad'},null,...Array(5).fill({k:'bread'})]}});
assert.equal(repaired.look,'garden'); assert.equal(repaired.sound,true); assert.equal(count(repaired,today),3);
const s=load(null);
for(let i=0;i<3;i++) assert.equal(addStar(s,today,KINDS[i]),true);
const before=JSON.stringify(s);
assert.equal(canAdd(s,today),false); assert.equal(addStar(s,today,'light'),false); assert.equal(JSON.stringify(s),before);
assert.deepEqual(load(JSON.parse(JSON.stringify(s))),s,'save round trip');
assert.equal(addStar(s,'bad','bread'),false); assert.equal(addStar(s,'2026-11-24','unknown'),false);
const custom=load(null); addStar(custom,today,'spark',' 🌟'.repeat(40)); assert.equal(Array.from(custom.days[today][0].t).length,24);
// A second press must not fill a second place, even after reopening the diary.
const next='2026-11-24', diary=load(s);
assert.equal(addStar(diary,next,'rain'),true);
const reopened=load(diary);
assert.equal(addStar(reopened,next,'rain'),false,'rain already picked today');
assert.equal(addStar(reopened,next,'rest'),true);
assert.deepEqual(counts(reopened),{days:2,lights:5,complete:1});
assert.equal(addStar(reopened,next,'moon'),false,'legacy name for rest');
assert.equal(addStar(reopened,next,'bread'),true,'yesterday’s bread is available today');
assert.deepEqual(counts(reopened),{days:2,lights:6,complete:2});
assert.equal(addStar(custom,today,'spark',' 🌟'.repeat(40)),false,'same saved words');
assert.equal(addStar(load(custom),today,'spark',' 🌟'.repeat(40)),false,'truncation at a space survives reload');
assert.equal(addStar(custom,today,'spark','tea'),true,'different words');
assert.equal(addStar(custom,today,'spark',' tea '),false,'trimmed words');
assert.equal(addStar(custom,today,'spark'),true,'optional words');
assert.deepEqual(load(repaired),repaired,'keep previously saved repeats');
const history=load(null), centres=[];
for(let day=0;day<400;day++) {
  const d=new Date('2025-01-01T12:00:00'); d.setDate(d.getDate()+day); const date=localDay(d);
  const ms=[0,1,2].map(i=>member(date,i));
  assert.deepEqual(ms,[0,1,2].map(i=>member(date,i)),'deterministic lights'); assert.deepEqual(place(day),place(day),'deterministic places');
  for(const m of ms) assert.ok(Math.hypot(m.dx,m.dy)<=1.0001,'a light stays inside its day');
  for(let i=0;i<3;i++) for(let j=i+1;j<3;j++) assert.ok(Math.hypot(ms[i].dx-ms[j].dx,ms[i].dy-ms[j].dy)>.55,'lights of one day stay apart');
  const q=place(day); assert.ok(q.y>0&&q.y<1&&q.row<ROWS,'inside the band'); centres.push(q);
  for(let i=0;i<3;i++) assert.ok(addStar(history,date,TRAY[(day+i)%TRAY.length]));
  assert.equal(celebration(history),(day+1)%7===0,'every seventh completed day');
}
// On the smallest phone the band is about 244 px tall and a column is 66 px wide; a day's lights reach 14 px from its place.
for(let i=0;i<centres.length;i++)for(let j=i+1;j<Math.min(centres.length,i+3*ROWS);j++){const a=centres[i],c=centres[j];assert.ok(Math.hypot((a.x-c.x)*66,(a.y-c.y)*244)>30,`days ${i} and ${j} do not stack`);}
assert.equal(new Set(centres.map(q=>q.col+':'+q.row)).size,400,'every day has its own place');
assert.deepEqual(counts(history),{days:400,lights:1200,complete:400});
// Demo is pure data generation. Any storage access here is an error.
globalThis.localStorage={getItem(){throw Error('demo read storage');},setItem(){throw Error('demo wrote storage');}};
assert.deepEqual(counts(demo(today,40)),{days:40,lights:120,complete:40});
assert.equal(JSON.stringify(s),before,'demo leaves the real save untouched');

// Compare the same accepted entries to 1264f14. The old game also accepted duplicate taps.
const BASE = '1264f1499273de29da52d0d7f2ca5f635d7707f5';
let parity = 'skipped (no git history)';
try {
  const old = execFileSync('git', ['show', `${BASE}:experiments/lab/thankful/sim.js`], { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  writeFileSync(join(scratch, 'old-sim.js'), old); const O = await import(pathToFileURL(join(scratch, 'old-sim.js')).href);
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const a = O.load(null), b = load(null); let ops = 0;
  const kind = k => ({heart:'health', moon:'rest', hands:'work', sun:'light'})[k] || k;
  for (let i = 0; i < 5000; i++) {
    const d = new Date('2025-06-01T12:00:00'); d.setDate(d.getDate() + Math.floor(rnd() * 700));
    const day = localDay(d), k = [...KINDS, 'bad'][Math.floor(rnd() * (KINDS.length + 1))], w = rnd() < 0.3 ? 'hi ' + i : '';
    const duplicate = a.days[day]?.some(item => kind(item.k) === kind(k) && (k !== 'spark' || (item.t || '') === w));
    assert.equal(addStar(b, day, k, w), !duplicate && O.addStar(a, day, k, w)); ops++;
  }
  assert.deepEqual(b, a, 'same saves after 5000 random thanks'); assert.deepEqual(load(JSON.parse(JSON.stringify(a))), O.load(JSON.parse(JSON.stringify(a))), 'same load');
  for (let i = 0; i < 600; i++) { assert.deepEqual(place(i), O.place(i)); const day = Object.keys(a.days)[i % Object.keys(a.days).length]; for (let n = 0; n < 3; n++) assert.deepEqual(member(day, n), O.member(day, n)); }
  assert.deepEqual(counts(b), O.counts(a)); assert.deepEqual(demo('2026-11-23', 60), O.demo('2026-11-23', 60), 'same demo garden');
  // The flower a kind grew before the change is the first of its three, with the same drawing numbers.
  const oldGarden = execFileSync('git', ['show', `${BASE}:experiments/lab/thankful/garden.js`], { cwd: here, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
  const oldSpecies = Function(`return ${oldGarden.match(/const SPECIES = (\{[\s\S]*?\});/)[1]}`)();
  const { SPECIES } = await import('./garden.js');
  for (const k of TRAY) assert.deepEqual(SPECIES[VARIETIES[k][0]], oldSpecies[k], `${k} keeps its old flower`);
  parity = `${ops} attempts with duplicate taps filtered, 600 places, demo and old flowers match main`;
} catch (e) { if (e instanceof assert.AssertionError) throw e; parity += ` (${e.message.split("\n")[0]})`; }

// Daily flowers: three for each kind, 36 in all, each with a drawing and a name in both languages.
const { SPECIES } = await import('./garden.js');
const tables = readFileSync(join(here, 'words.js'), 'utf8'), en = tables.slice(tables.indexOf('en: {'), tables.indexOf('tr: {')), tr = tables.slice(tables.indexOf('tr: {'));
const names = TRAY.flatMap(k => VARIETIES[k]);
assert.equal(new Set(names).size, 36, '36 different flowers'); assert.equal(names.length, 3 * TRAY.length, 'three times the twelve flowers there were');
for (const n of [...names, ...TRAY]) { assert.ok(SPECIES[n] || TRAY.includes(n), `${n} has a drawing`); assert.match(en, new RegExp(`\\b${n}: '`), `${n} in English`); assert.match(tr, new RegExp(`\\b${n}: '`), `${n} in Turkish`); }
const enKeys = [...en.matchAll(/(\w+): '/g)].map(m => m[1]).sort(), trKeys = [...tr.matchAll(/(\w+): '/g)].map(m => m[1]).sort();
assert.deepEqual(trKeys, enKeys, 'English and Turkish have the same words');
for (const k of ['heart', 'moon', 'hands', 'sun']) assert.ok(SPECIES[species('2026-12-01', k)], `old kind ${k} grows a flower`);
// Before the cutoff every day grows the first flower, so an old garden looks as it did.
for (let i = 1; i <= 800; i++) { const d = new Date(`${CUTOFF}T12:00:00`); d.setDate(d.getDate() - i); const day = localDay(d); for (const k of KINDS) assert.equal(variety(day, k), 0, `${day} ${k} is drawn as before`); }
// From the cutoff the flower depends only on the date (the same for everyone), every kind shows all three in any
// three days in a row, and each day's tray is a mix.
const seen = new Map();
for (let i = 0; i < 1000; i++) {
  const d = new Date(`${CUTOFF}T12:00:00`); d.setDate(d.getDate() + i); const day = localDay(d);
  const tray = TRAY.map(k => species(day, k)); assert.deepEqual(TRAY.map(k => species(day, k)), tray, `${day}: the same flowers on every look`);
  assert.ok(new Set(TRAY.map(k => variety(day, k))).size >= 2, `${day}: a mix`); seen.set(day, tray);
  if (i >= 2) for (const [j, k] of TRAY.entries()) { const three = [0, 1, 2].map(b => { const e = new Date(d); e.setDate(e.getDate() - b); return seen.get(localDay(e))[j]; }); assert.equal(new Set(three).size, 3, `${k}: three days, three flowers`); }
}
for (const day of seen.keys()) assert.deepEqual(TRAY.map(k => species(day, k)), seen.get(day), 'a second visit sees the same flowers');

// Looking back and the long garden (2026-12-22), back.js. Run with --break=cull, --break=memory or --break=months to
// see each claim fail against a broken copy.
const brk = (process.argv.find(a => a.startsWith('--break=')) || '').slice(8);
let backUrl = './back.js';
if (brk) { const from = { cull: "Math.ceil(lo) * ROWS", memory: "d < today && days[d]?.length", months: ".sort().reverse()", trees: "* span + shift) % span", note: "if (Math.abs(p.x - left) >= lw / 2 + 8 - 1e-6) return", signs: "last && last.col === col", sun: "(hour - 5.5) / 14" }[brk], to = { cull: "(Math.ceil(lo) + 1) * ROWS", memory: "days[d]?.length", months: ".sort()", trees: "* span - shift) % span", note: "if (true) return", signs: "false", sun: "(hour - 6) / 12 * 1.16 - 0.08" }[brk];
  const src = readFileSync(join(here, 'back.js'), 'utf8'); assert.ok(from && src.includes(from), 'the break applies'); writeFileSync(join(scratch, 'back.js'), src.replace(from, to).replace("'./sim.js'", JSON.stringify(pathToFileURL(join(here, 'sim.js')).href))); backUrl = pathToFileURL(join(scratch, 'back.js')).href; }
const B = await import(backUrl);
{ // The cull never drops a day the page would draw, for any garden, pan, zoom and screen, and keeps at most two spare columns each side.
  let r = 99; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff; let drawn = 0;
  for (let n = 0; n < 4000; n++) {
    const count = 1 + Math.floor(rnd() * 800), w = [320, 390, 768, 1280][n % 4], z = 1 + rnd() * 1.1, lc = Math.floor((count - 1) / ROWS), col = 66 * z, anchor = Math.min(w - 46, w / 2 + lc * col / 2), offset = rnd() * Math.max(0, lc * col - w + 92);
    const [a, b] = B.visible(count, lc, anchor, col, offset, w);
    for (let i = 0; i < count; i++) { const cx = anchor + (place(i).x - lc - 0.5) * col + offset, on = cx >= -60 && cx <= w + 60; if (on) { drawn++; assert.ok(i >= a && i < b, `day ${i} of ${count} is on the screen at ${cx.toFixed(0)} and outside [${a}, ${b})`); } }
    assert.ok(b - a <= (Math.ceil((w + 120) / col) + 3) * ROWS, 'the range is about a screen wide');
  }
  assert.ok(drawn > 50000);
}
{ // Months: newest first, only days with thanks, every thanks counted once; what a month was made of.
  const days = { '2026-01-31': [{ k: 'rain' }], '2026-02-01': [{ k: 'rain' }, { k: 'moon' }, { k: 'rest' }], '2025-12-25': [{ k: 'spark', t: 'x' }], '2026-02-14': [{ k: 'bread' }, { k: 'rest' }], 'bad': [{ k: 'rain' }], '2026-03-01': [] };
  const m = B.months(days); assert.deepEqual(m.map(x => x.ym), ['2026-02', '2026-01', '2025-12']); assert.deepEqual(m[0].days, ['2026-02-14', '2026-02-01']); assert.deepEqual(m.map(x => x.thanks), [5, 1, 1]);
  assert.deepEqual(B.made(days, m[0].days), [{ k: 'rest', count: 3 }, { k: 'bread', count: 1 }, { k: 'rain', count: 1 }], 'an older name counts as its kind; ties in tray order');
  const year = demo('2026-12-22', 365); assert.equal(B.months(year.days).reduce((n, x) => n + x.thanks, 0), counts(year).lights); assert.equal(B.months(year.days).length, 13);
}
{ // The day to remember is always an earlier day with thanks, the same all day, and prefers a year, a month, a week, yesterday.
  const d = {}; for (const day of ['2025-12-22', '2026-11-22', '2026-12-15', '2026-12-21', '2026-12-22', '2026-12-25', '2026-10-03']) d[day] = [{ k: 'rain' }];
  assert.deepEqual(B.memory(d, '2026-12-22'), { day: '2025-12-22', why: 'year' }); delete d['2025-12-22'];
  assert.deepEqual(B.memory(d, '2026-12-22'), { day: '2026-11-22', why: 'month' }); delete d['2026-11-22'];
  assert.deepEqual(B.memory(d, '2026-12-22'), { day: '2026-12-15', why: 'week' }); delete d['2026-12-15'];
  assert.deepEqual(B.memory(d, '2026-12-22'), { day: '2026-12-21', why: 'yesterday' }); delete d['2026-12-21'];
  assert.deepEqual(B.memory(d, '2026-12-22'), { day: '2026-10-03', why: 'earlier' }, 'never today, never a later day');
  assert.equal(B.memory({ '2026-12-22': [{ k: 'rain' }] }, '2026-12-22'), null, 'a first day has nothing to remember'); assert.equal(B.memory({}, '2026-12-22'), null);
  assert.equal(B.memory({ '2026-02-28': [{ k: 'rain' }], '2026-03-03': [{ k: 'rain' }] }, '2026-03-31').why, 'earlier', 'no 31 February');
  const year = demo('2026-12-22', 200); for (let i = 0; i < 60; i++) { const day = B.shift('2026-12-22', i), m = B.memory(year.days, day); assert.ok(m.day < day && year.days[m.day].length); assert.deepEqual(B.memory(year.days, day), m); }
}
// Trees, the moon and the hour.
assert.deepEqual([0, 29, 30, 59, 100, 365, 5000].map(B.grove), [0, 0, 1, 1, 3, 12, 12]);
assert.ok(Math.abs(B.moon('2026-12-24') - 0.5) < 0.03, 'full on 2026-12-24'); assert.ok(Math.min(B.moon('2026-12-09'), 1 - B.moon('2026-12-09')) < 0.03, 'new on 2026-12-09');
// A tree moves with its hill: panning by d moves it by d (until it comes round), the same way as the hill under it.
for (const w of [320, 390, 1280]) for (let i = 0; i < 12; i++) for (const [a, d] of [[0, 7], [100, 20], [900.5, 3], [4000, 11]]) { const x0 = B.treeX(i, w, a), x1 = B.treeX(i, w, a + d), span = w * 1.5; assert.ok(Math.abs(x1 - x0 - d) < 1e-6 || Math.abs(x1 - x0 - d + span) < 1e-6, `tree ${i} moves with the hill (${(x1 - x0).toFixed(1)} for a pan of ${d})`); assert.ok(x0 >= -w * 0.25 && x0 < w * 1.25); }
{ // A flower's note never covers the flower, whatever its width: beside it when it fits half the screen, else above or below.
  let r = 5; const rnd = () => (r = (r * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let n = 0; n < 20000; n++) { const W = [320, 390, 768, 1280][n % 4], lw = 160 + rnd() * Math.min(140, W * 0.85 - 160), lh = 150 + rnd() * 90, p = { x: rnd() * W, y: 130 + rnd() * 320 }, at = B.notePlace(p, W, lw, lh, 300 + rnd() * 300);
    const inside = p.x > at.left - lw / 2 && p.x < at.left + lw / 2 && p.y > at.top && p.y < at.top + lh; assert.ok(!inside, `a note ${lw.toFixed(0)} wide on a ${W} screen covers its flower at ${p.x.toFixed(0)}, ${p.y.toFixed(0)}`);
    assert.ok(at.left - lw / 2 >= 7.999 && at.left + lw / 2 <= W - 7.999 && at.top >= 8, 'the note stays on the screen');
    // Narrowed to its room, as the page does, the note always stands beside its flower, in the garden, 8 px clear.
    const fit = Math.min(lw, B.noteRoom(p, W)), line = 300 + rnd() * 300, b = B.notePlace(p, W, fit, lh, line); assert.ok(Math.abs(p.x - b.left) >= fit / 2 + 7.99 && b.left - fit / 2 >= 7.999 && b.left + fit / 2 <= W - 7.999 && b.top >= 60 && (b.top + lh <= line - 7.999 || b.top === 60), `a note narrowed to ${fit.toFixed(0)} stands beside its flower at ${p.x.toFixed(0)} on a ${W} screen`); }
}
{ // Month signs: one for a column, every month that begins there named, the year wherever it changes.
  const sparse = ['2026-01-26', '2026-01-27', '2026-01-28', '2026-01-29', '2026-01-30', '2026-01-31', '2026-02-10', '2026-03-02', '2026-03-03'];
  assert.deepEqual(B.signs(sparse), [{ col: 1, parts: [{ ym: '2026-02', year: false }, { ym: '2026-03', year: false }] }], 'February and March begin in one column: one sign');
  assert.deepEqual(B.signs(['2025-11-30', '2025-12-01', '2025-12-02', '2025-12-03', '2025-12-04', '2025-12-05', '2026-02-01']).map(s => s.parts), [[{ ym: '2025-12', year: false }], [{ ym: '2026-02', year: true }]], 'a diary with no January still names the new year');
  const year = Object.keys(demo('2026-12-22', 400).days).sort(), s = B.signs(year); assert.equal(new Set(s.map(x => x.col)).size, s.length); assert.equal(s.flatMap(x => x.parts).filter(p => p.year).length, 1, 'one new year in 400 days');
}
// The sun is up exactly while the sky has day in it: never on a full night sky, never gone before dusk has closed.
for (let m = 0; m <= 24 * 60; m += 3) { const h = m / 60; if (m === 330 || m === 1170) continue; const l = B.light(h), up = l.sun >= 0 && l.sun <= 1; assert.equal(up, l.day > 0, `${h.toFixed(2)} h: sun ${up ? 'up' : 'down'}, day ${l.day.toFixed(2)}, glow ${l.glow.toFixed(2)}`); }
assert.deepEqual([B.light(0).day, B.light(12).day, B.light(23.5).day], [0, 1, 0]); assert.ok(B.light(6.25).glow === 1 && B.light(12).glow === 0 && B.light(18.75).glow === 1);
for (let h = 0; h <= 24; h += 0.25) { const l = B.light(h); assert.ok(l.day >= 0 && l.day <= 1 && l.glow >= 0 && l.glow <= 1); }
for (const n of [1, 3, 24, 25, 60, 61, 93]) { const w = B.wreath(n); assert.equal(w.length, n); for (const p of w) assert.ok(Math.hypot(p.x, p.y) <= 1.0001 && p.size > 0.1 && p.size <= 0.3); assert.equal(new Set(w.map(p => p.x.toFixed(4) + p.y.toFixed(4))).size, n, 'no two heads on one spot'); }
console.log(`ok thankful: deterministic layout, 400 days, daily cap, save repair, demo isolation, weekly celebration; daily flowers: 36 flowers, en/tr, same for everyone, old gardens unchanged; looking back: cull over 4000 gardens, months, the day to remember, trees, moon, hour, wreath; parity: ${parity}`);
