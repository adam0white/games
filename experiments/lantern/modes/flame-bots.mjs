// node experiments/lantern/modes/flame-bots.mjs  (or: node experiments/lantern/bots.mjs flame)
// Pass the Flame without a browser: the link and the leg. This is both lab pages' check.mjs brought to the merged rules.
//   1. the old readers here are the lab pages' own: every sample and every hostile link reads the same as in the archive
//   2. an old link of either page continues: old read, a leg added, written in format 3, read back
//   3. format 3: round trip, limits, any edit refused, hostile text refused
//   4. brisk plays as flame-a did, state by state; flame-a's frozen numbers hold
//   5. each pace and difficulty: an idle boat drops, an ember-steering one hands on, the opening is sheltered
//   6. each choice changes an outcome (pace, difficulty)
// Add --mutate to prove the checks can fail: a river walled with rocks, a leg that never drains and a reader that lets a
// tag through must each fail the check that guards them; the run exits 1 if any of them passes.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import * as link from './flame-link.js';
import { createRun, step, newChain, followEmbers, PACES, DIFFICULTIES, LEG_SECONDS, START_FLAME } from './flame-sim.js';

const mutate = process.argv.includes('--mutate');
let failed = 0;
const check = (name, fn) => { try { const note = fn(); console.log('ok  ', name + (note ? `: ${note}` : '')); } catch (e) { failed++; console.log('FAIL', name, '\n     ', String(e.message).split('\n')[0]); } };
const archive = p => new URL(`../../../archive/lab/${p}`, import.meta.url);
const haveArchive = existsSync(archive('flame-a/sim.js')) && existsSync(archive('flame-b/link.js'));
const oldA = haveArchive ? await import(archive('flame-a/sim.js')) : null, oldB = haveArchive ? await import(archive('flame-b/link.js')) : null;
if (!haveArchive) console.log('note  archive/lab/flame-a and flame-b are not in this checkout: the comparisons with the lab pages are skipped');

// ------------------------------------------------------------ samples
const samA = '#f=2~d66770cc~1~47~1840~23~1840:Sam', legacyA = '#f=1~1~47~1840~23~1840:Sam', fierceA = '#f=2~1a2e2e0f~1~47~1840~23~1840-fierce:Sam';
const eightRows = Array(8).fill('100:A').join('~');
const goodA = [samA, legacyA, fierceA, '#f=1~2~18~3851~131~1840:Sam~2011:', '#f=1~2~18~3851~131~1840:Sam~2011', '#f=1~4294967295~18~832~1~' + eightRows, legacyA.replace('~1~47', '~999999~47')];
const bodyB = '1.23.64.41200.93ci.Ana*1700*Bo*1720*Cem*1740*Dee*1760*Eli*1780*Fay*1800*Gus*1820*Sam*1840', samB = bodyB + '~pw2m1ui0';
const eightB = Array.from({ length: 8 }, (_, i) => `n${i}*1800`).join('*');
const goodB = [samB, '1.3.50.5400.rr.A*1800*B*1800*C*1800', '1.99999.50.3600.rr.A*1800*B*1800', `1.99999.50.${8 * 1800 + 5 * 1700}.rr.${eightB}`];
const hostileA = src => [
  '', 'https://site/#f=1', src + ':tail', src + '~0:extra', src + '\n', src + '%', src + 'a'.repeat(2049),
  src.replace('Sam', '%3Csvg%3E'), src.replace('Sam', 'A%00B'), src.replace('Sam', '%E0%A4'), src.replace('Sam', 'ABCDEFGHIJKLMNOPQ'), src.replace('Sam', '%53am'),
  src.replace('~1~47', '~0~47'), src.replace('~47~', '~101~'), src.replace('~47~', '~0~'), src.replace('~47~', '~4.7~'), src.replace('~23~', '~4294967296~'), src.replace('~23~', '~NaN~'),
  src.replace('~1840~', '~1839~'), src.replace('~1840~', '~1841~'), src.replace('~23~', '~023~'), src.replace('1840:', '-1:'), src.replaceAll('1840', '2041'), src.replaceAll('1840', '15'),
  src.replace('Sam', '%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E'), src.replace('Sam', 'a%22b'), src.replace('Sam', "a'b"), src.replace('Sam', 'a%E2%80%AEb'),
];
const hostileB = [
  '', 'x', samB.replace(/^1\./, '2.'), samB + '*', samB + '*x*5',
  '1.0.50.5400.rr.A*1800', '1.3.0.5400.rr.A*1800', '1.3.101.5400.rr.A*1800', '1.3.50.-1.rr.A*1800', '1.3.50.100.rr.A*1800', '1.1.50.5400.rr.A*1800*B*1800',
  '1.3.50.5400.RR.A*1800', '1.3.50.5400.zzzzzzzz.A*1800', '1.3.50.5400.0.A*1800', '1.3.50.5400.0rr.A*1800',
  '1.3.50.5400.rr.<img src=x onerror=alert(1)>*1800', '1.3.50.5400.rr.A"B*1800', "1.3.50.5400.rr.A'B*1800", '1.3.50.5400.rr.<script>*1',
  '1.3.50.5400.rr.Averyveryverylongname*1800', '1.3.50.5400.rr. A*1800', '1.3.50.5400.rr.A *1800', '1.3.50.5400.rr.A\u0000*1800',
  '1.3.50.5400.rr.A‮B*1800', '1.3.50.5400.rr.A*18000', '1.3.50.5400.rr.A*01800', '1.3.50.5400.rr.A*1e3', '1.3.50.5400.rr.A*1800.5',
  '1.03.50.5400.rr.A*1800', '1.3.050.5400.rr.A*1800', '1.3.50.5400.rr.A',
  '1.12.50.99999.rr.' + Array.from({ length: 9 }, (_, i) => `n${i}*100`).join('*'), '1.3.50.5400.rr.' + 'A'.repeat(400) + '*1', ' ' + samB, samB + '\n',
  '1.2.50.3600.rr.A*0*B*3600', '1.2.50.3800.rr.A*1800*B*2000', '1.2.50.9000.rr.A*1800*B*1800', `1.9.50.99999999.rr.${eightB}`,
  bodyB.replace('.64.', '.100.') + '~pw2m1ui0', bodyB.replace('Sam', 'Max') + '~pw2m1ui0', bodyB + '~', bodyB + '~PW2M1UI0', bodyB + '~~pw2m1ui0',
];
const asB = c => c && { chain: c.count, flame: c.flame, total: c.total, seed: c.seed, carriers: c.carriers.map(x => ({ name: x.name, dist: x.distance })) };
const readB = text => link.read({ search: '?mode=flame&flame=' + encodeURIComponent(text) });

// ------------------------------------------------------------ 1. the old readers are the lab pages' own
if (haveArchive) check('old links read as the lab pages read them', () => {
  let n = 0;
  for (const h of [...goodA, ...hostileA(samA), ...hostileA(legacyA), samA.replace('d66770cc', 'd66770cd'), samA.replace('Sam', 'Pam'), fierceA.replace('-fierce', '-gentle'), '#f=2~63144223~1~47~1840~23~1840-easy:Sam']) {
    assert.deepEqual(link.decodeA(h), oldA.decodeLink(h), h.slice(0, 60)); n++;
    assert.deepEqual(link.decodeHash(h), oldA.decodeLink(h), 'through the page reader: ' + h.slice(0, 60));
  }
  for (const b of [...goodB, ...hostileB]) { assert.deepEqual(link.decodeB(b), oldB.decode(b), b.slice(0, 60)); n++; }
  // a few thousand made links of each page, and each with one character changed
  let k = 7; const rnd = () => (k = (k * 1103515245 + 12345) >>> 0) / 2 ** 32;
  const names = ['Sam', '', 'Çığ Şule.2', 'li_li-2', 'Ζωή', '山田', 'J R', 'a'.repeat(16)];
  for (let i = 0; i < 1500; i++) {
    let a = oldA.newChain(i), b = null;
    for (let j = 0, legs = 1 + Math.floor(rnd() * 11); j < legs; j++) {
      const name = names[Math.floor(rnd() * names.length)], dist = 1700 + Math.floor(rnd() * 260), flame = 1 + Math.floor(rnd() * 100), seed = Math.floor(rnd() * 2 ** 31);
      a = oldA.addCarrier(a, name, dist, flame, seed, rnd() < 0.5 ? undefined : DIFFICULTIES[j % 3]);
      b = oldB.passOn(b, { name, dist, flame: flame / 100, seed });
    }
    const ha = oldA.encodeLink(a), tb = oldB.encode(b);
    assert.deepEqual(link.decodeA(ha), a); assert.deepEqual(link.decodeB(tb), b); assert.deepEqual(asB(readB(tb).chain), b);
    const at = 5 + Math.floor(rnd() * (ha.length - 5)), ea = ha.slice(0, at) + (ha[at] === '7' ? '8' : '7') + ha.slice(at + 1);
    assert.deepEqual(link.decodeA(ea), oldA.decodeLink(ea), ea);
    const bt = Math.floor(rnd() * tb.length), eb = tb.slice(0, bt) + (tb[bt] === '7' ? '8' : '7') + tb.slice(bt + 1);
    assert.deepEqual(link.decodeB(eb), oldB.decode(eb), eb);
    n += 4;
  }
  return `${n} links`;
});

// ------------------------------------------------------------ 2. an old link continues
check('an old link of either page takes a leg and comes back as format 3', () => {
  const first = { count: 1, flame: 47, total: 1840, seed: 23, carriers: [{ name: 'Sam', distance: 1840 }] };
  assert.deepEqual(link.read({ hash: samA }), { chain: first, from: 'a' });
  assert.deepEqual(link.read({ hash: legacyA, search: '?mode=flame' }), { chain: first, from: 'a' });
  assert.deepEqual(link.read({ hash: fierceA }).chain.carriers[0], { name: 'Sam', distance: 1840, difficulty: 'fierce' });
  const b = readB(samB);
  assert.equal(b.from, 'b'); assert.equal(b.chain.count, 23); assert.equal(b.chain.flame, 64); assert.equal(b.chain.total, 41200); assert.equal(b.chain.seed, 424242);
  assert.deepEqual(b.chain.carriers.at(-1), { name: 'Sam', distance: 1840 });
  // the Worker's redirect puts the old query after ?mode=flame; other parameters do not matter
  assert.deepEqual(link.read({ search: `?mode=flame&flame=${encodeURIComponent(samB)}&lang=tr` }), b);
  assert.deepEqual(link.read({ search: `?flame=${encodeURIComponent(samB)}` }), b);
  assert.equal(readB('1.99999.50.3600.rr.A*1800*B*1800').chain.count, 2, 'an unsigned flame-b chain count is clamped as before');
  for (const old of [...goodA.map(hash => link.read({ hash })), ...goodB.map(readB)]) {
    assert.ok(old.chain, 'the old link is read');
    const next = link.addCarrier(old.chain, 'Çığ', 1812, 55, 99, 'steady');
    assert.equal(next.count, old.chain.count + 1); assert.equal(next.total, old.chain.total + 1812);
    assert.deepEqual(next.carriers.at(-1), { name: 'Çığ', distance: 1812, difficulty: 'steady' });
    assert.deepEqual(next.carriers.slice(0, -1), old.chain.carriers.slice(-7), 'the names before stay, the oldest leaves past eight');
    const hash = link.encodeLink(next);
    assert.match(hash, /^#f=3~[0-9a-f]{8}~/);
    assert.deepEqual(link.read({ hash, search: '?mode=flame' }), { chain: next, from: '3' });
  }
  // the limits of both old formats still take a leg
  const capA = link.decodeA(oldA ? oldA.encodeLink({ count: 0xffffffff, total: 0xffffffff * 2040, seed: 0, flame: 1, carriers: Array.from({ length: 8 }, () => ({ name: '', distance: 2040 })) }) : '#f=1~4294967295~18~832~1~' + eightRows);
  for (const cap of [capA, readB('1.99999.1.99999999.1.*0~' + (oldB ? oldB.checksum('1.99999.1.99999999.1.*0') : '')).chain ?? capA, readB(`1.99999.100.99999999.zik0zj.${Array(8).fill('Ⅻ٣*9999').join('*')}~${oldB ? oldB.checksum(`1.99999.100.99999999.zik0zj.${Array(8).fill('Ⅻ٣*9999').join('*')}`) : ''}`).chain ?? capA]) {
    const next = link.addCarrier(cap, 'Sam', 1234, 5, 1);
    assert.deepEqual(link.decodeHash(link.encodeLink(next)), next);
  }
  return 'flame-a formats 1 and 2, flame-b signed and unsigned';
});

// ------------------------------------------------------------ 3. format 3
check('format 3: round trip, limits, any edit refused', () => {
  let chain = null;
  for (let i = 0; i < 12; i++) chain = link.addCarrier(chain, i === 11 ? 'Çığ Şule.2' : i % 3 ? `p${i}` : '', 1800 + i, 40 + i, i * 7919, i % 2 ? DIFFICULTIES[i % 3] : undefined);
  assert.equal(chain.count, 12); assert.equal(chain.carriers.length, 8); assert.equal(chain.carriers[0].name, 'p4'); assert.equal(chain.flame, 51);
  const hash = link.encodeLink(chain);
  assert.deepEqual(link.decodeHash(hash), chain);
  const anonymous = link.addCarrier(chain, '', 0, 1, 0xffffffff);
  assert.deepEqual(link.decodeHash(link.encodeLink(anonymous).slice(0, -1)), anonymous, 'a trimmed final colon is put back');
  for (const top of [{ count: 0xffffffff, flame: 100, total: 0xffffffff * 9999, seed: 0xffffffff, carriers: Array.from({ length: 8 }, () => ({ name: 'a'.repeat(16), distance: 9999, difficulty: 'fierce' })) },
    { count: 1, flame: 1, total: 0, seed: 0, carriers: [{ name: '', distance: 0 }] }]) {
    assert.deepEqual(link.decodeHash(link.encodeLink(top)), top);
    assert.deepEqual(link.decodeHash(link.encodeLink(link.addCarrier(top, 'x', 9999, 100, 5))), link.addCarrier(top, 'x', 9999, 100, 5));
  }
  const sig = hash.slice(5, 13);
  for (const edit of [hash.replace('~12~', '~13~'), hash.replace('~51~', '~100~'), hash.replace(`~${chain.total}~`, `~${chain.total + 1}~`), hash.replace('p4', 'p5'), hash.replace('1811-', '1812-'),
    hash.replace(sig, sig.replace(/.$/, c => c === '0' ? '1' : '0')), hash.replace(sig + '~', ''), hash + '~0:', hash.replace('-fierce', '-gentle'), hash.replace('#f=3', '#f=2'), hash.replace('#f=3', '#f=4'), hash + ' ', hash + '%']) {
    assert.notEqual(edit, hash); assert.equal(link.decodeHash(edit), null, edit.slice(0, 50));
  }
  // a forger who recomputes the checksum gets through: it only deters casual editing. What is read is still held to the ranges.
  const bad = [{ ...chain, flame: 101 }, { ...chain, flame: 0 }, { ...chain, count: 3 }, { ...chain, total: 5 }, { ...chain, seed: 2 ** 32 }, { ...chain, carriers: [] },
    { ...chain, carriers: [{ name: '<b>', distance: 5 }] }, { ...chain, carriers: [{ name: 'a'.repeat(17), distance: 5 }] }, { ...chain, carriers: [{ name: ' a', distance: 5 }] },
    { ...chain, carriers: [{ name: 'a', distance: 10000 }] }, { ...chain, carriers: [{ name: 'a', distance: 5, difficulty: 'easy' }] }, { ...chain, carriers: [{ name: 'a‮b', distance: 5 }] }];
  for (const c of bad) { assert.equal(link.validChain(c), false); assert.throws(() => link.encodeLink(c), RangeError); }
  for (const name of ['A_B-C.9', '', 'Ömer', 'a'.repeat(16), '山田', '٣']) assert.ok(link.validName(name), name);
  for (const name of ['x '.repeat(9), 'a/b', 'A\n', 'x<script>', 'x​y', 'a"b', "a'b", 'a&b', ' a', 'a ']) assert.ok(!link.validName(name), JSON.stringify(name));
  assert.equal(link.cleanName('  <b>Sam</b>  ').trim(), 'bSamb');
  assert.ok(link.validName(link.cleanName('x<img src=x onerror=1>  y' + 'z'.repeat(30)).trim()));
  const url = link.linkFor(chain, 'http://localhost:8931/lantern/?mode=flame&lang=tr&labRunSource=agent&flame=1.2#f=1~x');
  assert.equal(url, 'http://localhost:8931/lantern/?mode=flame' + hash, 'only origin, path and the mode travel');
  const u = new URL(url); assert.deepEqual(link.read({ hash: u.hash, search: u.search }).chain, chain);
});
const hostile = () => {
  for (const src of [samA, legacyA, link.encodeLink(link.addCarrier(null, 'Sam', 1840, 47, 23))]) for (const h of hostileA(src)) {
    if (h === '' || !h.startsWith('#f=')) { assert.equal(link.read({ hash: h }).chain, null); continue; }
    assert.deepEqual(link.read({ hash: h }), { chain: null, from: src.startsWith('#f=3') ? '3' : 'a', refused: true }, h.slice(0, 60));
  }
  for (const b of hostileB) assert.deepEqual(readB(b), { chain: null, from: 'b', refused: true }, JSON.stringify(b).slice(0, 60));
  assert.deepEqual(link.read({ hash: '', search: '?mode=flame' }), { chain: null, from: null }, 'no link is not a refused link');
  assert.deepEqual(link.read({}), { chain: null, from: null });
  // whatever is read, every name is plain letters, digits, spaces, _ . - and at most 16 long
  for (const got of [...goodA.map(hash => link.read({ hash })), ...goodB.map(readB)]) for (const c of got.chain.carriers) assert.match(c.name, /^[\p{L}\p{N} _.\-]{0,16}$/u);
};
check('hostile links are refused whole, in all three formats', hostile);

// ------------------------------------------------------------ the leg
function play(chain, steer, { dt = 1 / 60, difficulty = 'steady', pace = 'brisk', stepFn = step, wall = false } = {}) {
  const run = createRun(chain, difficulty, pace);
  if (wall) { for (let at = 9; at < run.legSeconds - 1; at += 0.25) for (let x = -1; x <= 1; x += 0.2) run.items.push({ at, x, kind: 'rock', used: false }); run.items.sort((a, b) => a.at - b.at); }
  while (!run.outcome && run.elapsed < run.legSeconds + 1) stepFn(run, dt, steer(run));
  assert.ok(run.outcome);
  return run;
}
const SEEDS = 200;

// 4. brisk is flame-a
if (haveArchive) check('brisk plays as flame-a did, state by state', () => {
  let ticks = 0;
  for (const difficulty of DIFFICULTIES) for (let seed = 0; seed < 60; seed++) for (const flame of [76, 18]) {
    const a = oldA.createRun({ ...oldA.newChain(seed), flame }, difficulty), b = createRun({ ...newChain(seed), flame }, difficulty, 'brisk');
    assert.deepEqual(b.items, a.items); assert.equal(b.speed, a.speed);
    while (!a.outcome) {
      const aim = seed % 3 === 0 ? 0 : followEmbers(a), ea = oldA.step(a, 1 / 60, aim), eb = step(b, 1 / 60, aim); ticks++;
      assert.deepEqual(eb, ea);
      if (a.x !== b.x || a.flame !== b.flame || a.elapsed !== b.elapsed || a.distance !== b.distance || a.outcome !== b.outcome) assert.fail(`${difficulty} seed ${seed} differs at ${a.elapsed}`);
    }
  }
  return `${ticks} ticks, 0 differ`;
});

// 5. each pace and difficulty. The bands were fixed before the first run of calm and short: an idle boat must drop, and
// not in the first 12 s of a 60 s leg (8 s of a 40 s one); a boat that steers for embers must hand on at least as often as
// flame-a's did on that difficulty (gentle 95%, steady 80%, fierce 35%).
const idleFloor = { brisk: { gentle: 35, steady: 20, fierce: 12 }, short: { gentle: 23, steady: 13, fierce: 8 }, calm: { gentle: 20, steady: 20, fierce: 20 } };
const finishFloor = { gentle: 0.95, steady: 0.8, fierce: 0.35 };
const numbers = {};
function bands(stepFn = step, only = null) {
  for (const pace of PACES) for (const difficulty of DIFFICULTIES) {
    if (only && only !== `${pace}/${difficulty}`) continue;
    let finished = 0, flameSum = 0, idleMin = Infinity, idleMax = 0, hits = 0, embers = 0;
    for (let seed = 0; seed < SEEDS; seed++) {
      const chain = newChain(seed, pace);
      const played = play(chain, r => followEmbers(r, { rocks: pace === 'calm' }), { difficulty, pace, stepFn });
      if (played.outcome === 'handoff') { finished++; flameSum += played.flame; }
      hits += played.items.filter(i => i.kind === 'rock' && i.used).length; embers += played.items.filter(i => i.kind === 'ember' && i.used).length;
      for (const flame of pace === 'calm' ? [25, 100] : [1, 18, chain.flame, 100]) {
        const idle = play({ ...chain, flame }, () => 0, { difficulty, pace, stepFn });
        const label = `${pace} ${difficulty} idle seed ${seed}, light ${flame}: ${idle.elapsed.toFixed(2)} s`;
        assert.equal(idle.outcome, 'drop', label);
        if (flame > 1 && !(pace === 'calm' && flame < 100)) assert.ok(idle.elapsed >= idleFloor[pace][difficulty] * (flame === 18 ? 0.5 : 1), label);
        if (flame === chain.flame) { idleMin = Math.min(idleMin, idle.elapsed); idleMax = Math.max(idleMax, idle.elapsed); }
      }
      const k = LEG_SECONDS[pace] / 60, [firstEmber, ...later] = played.items;
      assert.ok(firstEmber.kind === 'ember' && firstEmber.at < 3 * k && firstEmber.x === 0, 'the first ember is straight ahead');
      assert.ok(later.filter(i => i.kind === 'rock').every(i => i.at >= 8 * k), 'no rock in the sheltered opening');
      assert.ok(later.filter(i => i.kind === 'ember').every(i => Math.abs(i.x) > 0.17), 'later embers need steering');
      const idle45 = createRun(chain, difficulty, pace); while (idle45.elapsed < 4.5 * k) step(idle45, 1 / 60, 0);
      assert.equal(idle45.items[0].used, true, 'a boat left alone takes the first ember');
    }
    numbers[`${pace}/${difficulty}`] = { finished, flame: Math.round(flameSum / Math.max(1, finished)), idle: [idleMin, idleMax], hits: hits / SEEDS, embers: embers / SEEDS };
    assert.ok(finished >= finishFloor[difficulty] * SEEDS, `${pace} ${difficulty}: ${finished}/${SEEDS} fresh flames handed on`);
  }
}
check('every pace and difficulty: idle drops, steering hands on, the opening is sheltered', () => {
  bands();
  for (const [k, v] of Object.entries(numbers)) console.log(`      ${k.padEnd(13)} steering hands on ${v.finished}/${SEEDS} (mean flame ${v.flame}%, ${v.embers.toFixed(1)} embers, ${v.hits.toFixed(1)} rock hits a leg); idle drops at ${v.idle[0].toFixed(1)} to ${v.idle[1].toFixed(1)} s`);
});
check("flame-a's frozen numbers hold on brisk", () => {
  let finished = 0, weak = 0;
  for (let seed = 0; seed < SEEDS; seed++) {
    if (play(newChain(seed), followEmbers).outcome === 'handoff') finished++;
    if (play({ ...newChain(seed), flame: 18 }, followEmbers).outcome === 'handoff') weak++;
    assert.deepEqual(createRun(newChain(seed)), createRun(newChain(seed), 'steady', 'brisk'));
  }
  assert.equal(finished, 200); assert.equal(weak, 121);
  let fierce = 0; for (let seed = 0; seed < SEEDS; seed++) if (play(newChain(seed), followEmbers, { difficulty: 'fierce' }).outcome === 'handoff') fierce++;
  assert.equal(fierce, 136);
  const stranded = play(newChain(45), () => 1);
  assert.equal(stranded.outcome, 'drop'); assert.equal(stranded.flame, 0); assert.ok(stranded.progress < 1);
  const finish = play(newChain(4), followEmbers, { dt: 1 / 30 });
  assert.equal(finish.progress, 1);
  const next = link.addCarrier(link.addCarrier(null, 'Sam', 1840, 47, 23), 'Ali', finish.distance, finish.flame, 22);
  assert.equal(createRun(link.decodeHash(link.encodeLink(next))).flame, Math.round(finish.flame), 'the next leg starts at the light handed on');
  return 'steady 200/200, from 18% 121/200, fierce 136/200';
});

// 6. each choice changes an outcome
check('the faintest flame a link can bring still reaches the first ember', () => {
  for (const pace of PACES) for (const difficulty of DIFFICULTIES) for (let seed = 1; seed <= 20; seed++) {
    const run = createRun({ ...newChain(seed, pace), flame: 1 }, difficulty, pace);
    let took = false;
    while (!run.outcome && run.elapsed < 3) took = step(run, 1 / 60, 0).some(e => e.type === 'ember') || took;
    assert.ok(took && !run.outcome, `${pace} ${difficulty} seed ${seed}: a 1% flame takes the first ember`);
  }
});

check('pace and difficulty each change the leg', () => {
  const n = k => numbers[k];
  assert.ok(n('brisk/gentle').finished >= n('brisk/steady').finished && n('brisk/steady').finished > n('brisk/fierce').finished, 'harder hands on less often');
  assert.ok(n('brisk/gentle').idle[0] > n('brisk/steady').idle[1] * 0.9 && n('brisk/steady').idle[0] > n('brisk/fierce').idle[0], 'an idle boat lasts longer on an easier river');
  assert.ok(n('calm/steady').embers > n('brisk/steady').embers * 1.6, 'calm lays more, smaller embers');
  assert.ok(n('calm/steady').flame > n('brisk/steady').flame, 'calm hands on a stronger flame');
  for (const d of DIFFICULTIES) {
    const brisk = play(newChain(3), followEmbers, { difficulty: d }), short = play(newChain(3), followEmbers, { difficulty: d, pace: 'short' });
    if (brisk.outcome === 'handoff') assert.equal(brisk.elapsed, 60);
    if (short.outcome === 'handoff') { assert.equal(short.elapsed, 40); assert.ok(short.distance < 34 * 40 + 1); }
  }
  assert.equal(START_FLAME.calm, 100); assert.equal(newChain(1, 'calm').flame, 100); assert.equal(newChain(1).flame, 76);
  const a = play(newChain(9), followEmbers), b = play(newChain(9), followEmbers);
  assert.deepEqual(a, b, 'deterministic');
});

if (mutate) {
  // Each known-bad case must fail the check that guards it.
  const must = (name, fn) => { let threw = false; try { fn(); } catch { threw = true; } console.log(threw ? 'ok   mutation caught:' : 'FAIL mutation passed:', name); if (!threw) failed++; };
  must('a river walled with rocks is still handed on', () => { for (const pace of PACES) assert.equal(play(newChain(5, pace), r => followEmbers(r, { rocks: true }), { pace, wall: true }).outcome, 'handoff'); });
  must('a leg that never drains (idle boats hand on)', () => bands((run, dt, x) => { const before = run.flame, ev = step(run, dt, x); if (!ev.length && run.flame < before) { run.flame = before; if (run.outcome === 'drop') run.outcome = null; } return ev; }, 'brisk/steady'));
  must('a boat that cannot steer hands on as often', () => bands((run, dt) => step(run, dt, 0), 'brisk/steady'));
  must('a reader that lets a tag through', () => { const real = link.read; const loose = a => { const r = real(a); return r.refused && /%3C|</.test(a.hash + a.search) ? { chain: { carriers: [{ name: '<svg>' }] }, from: r.from } : r; };
    for (const h of hostileA(samA)) if (h.startsWith('#f=')) assert.equal(loose({ hash: h, search: '' }).chain, null); });
  must('an edited format 3 link is read', () => { const h = link.encodeLink(link.addCarrier(null, 'Sam', 1840, 47, 23)); assert.ok(link.decodeHash(h.replace('~47~', '~100~'))); });
}
console.log(failed ? `\n${failed} check(s) failed` : '\nall checks passed');
process.exit(failed ? 1 : 0);
