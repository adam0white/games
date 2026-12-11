import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as g from './sim.js';
import {
  stroke,
  learned,
  alignBill,
  checkpoint,
  plan,
  rigSet,
  dress,
  setCue,
  setRemainingCues,
  passAccuracy
} from './bots.mjs';

const a = (s, type, data = {}) => g.act(s, { type, ...data });
function demonstration(points, seed = 173) {
  const s = g.create(seed);
  a(s, 'start');
  a(s, 'take', { points: stroke(g.scenery(0)) });
  a(s, 'rooftop');
  a(s, 'take', { points });
  assert.ok(s.take, 'rooftop catch');
  a(s, 'teach');
  let steps = [];
  for (let i = 0; i < 3; i++) steps = a(s, 'pin', { p: s.take[g.sourcePin(s, i)] });
  assert.deepEqual(steps, [['teach', { marks: 3 }]]);
  assert.equal(s.phase, 'audition');
  rigSet(s);
  return s;
}
function project(s, type) {
  a(s, type);
  return g.advance(s, g.SHOT);
}
function liveFinal(s) {
  project(s, 'audition');
  if (!s.passed) {
    a(s, 'lift', { y: 0.085 });
    project(s, 'audition');
  }
  assert.ok(s.passed);
  a(s, 'handoff');
  alignBill(s);
  setRemainingCues(s);
  g.advance(s, 12000 * g.HOUSE, true);
  a(s, 'checkpoint');
  assert.equal(s.phase, 'finale');
  return s;
}
test('a held control and a day away cannot operate the bird or promote the company', () => {
  const s = g.create();
  a(s, 'start');
  for (const t of ['teach', 'audition', 'handoff', 'checkpoint', 'premiere', 'book']) a(s, t);
  g.advance(s, 86400000, true);
  assert.equal(s.phase, 'flight');
  assert.equal(g.seats(s), 0);
  assert.equal(s.companyMs, 0);
});
test('capture accepts a continuous take, rejects malformed times and preserves a good take after a failed retake', () => {
  const s = g.create();
  a(s, 'start');
  const p = stroke(g.scenery(0));
  assert.equal(g.record([{ x: 0, y: 0, t: 1 }]), null);
  assert.equal(
    g.record([
      { x: 0, y: 0, t: 0 },
      { x: 0.5, y: 0.5, t: 200 },
      { x: 1, y: 0, t: 100 }
    ]),
    null
  );
  a(s, 'take', { points: p });
  const orig = structuredClone(s.take);
  a(s, 'take', { points: p.map((v) => ({ ...v, y: 0.8 })) });
  assert.deepEqual(s.take, orig);
  assert.equal(s.result, 'gloveMiss');
  const roof = g.scenery(1);
  assert.equal(g.clears([g.point(0.15, 0.7), g.point(0.85, 0.7)], roof), false);
  assert.equal(g.clears([g.point(0.15, 0.2), g.point(0.85, 0.2)], roof), true);
});
test('the three pins must be placed on the actual take in order', () => {
  const s = g.create();
  a(s, 'start');
  for (const level of [0, 1]) {
    a(s, 'take', { points: stroke(g.scenery(level)) });
    a(s, level ? 'teach' : 'rooftop');
  }
  a(s, 'pin', { p: g.point(0.9, 0.7) });
  assert.deepEqual(s.pins, []);
  a(s, 'pin', { p: s.take[0] });
  const alternative = g.sourcePin(s, 1) - 4;
  a(s, 'pin', { p: s.take[alternative] });
  assert.equal(s.pins[1], alternative);
  a(s, 'pin', { p: s.take.at(-1) });
  assert.equal(s.phase, 'audition');
  assert.equal(s.passed, false);
});
test('a local change midway between identical pins survives a moved set without changing the rest of the take', () => {
  const p = stroke(g.scenery(1)),
    q = p.map((v) => ({ ...v }));
  // A shallow feather stroke in one leg that leaves the apex, anchors, approach and timings alone.
  for (let i = 13; i <= 27; i++) q[i].y += 0.055 * Math.sin((Math.PI * (i - 13)) / 14);
  const one = demonstration(p),
    two = demonstration(q);
  const aa = g.flight(one),
    bb = g.flight(two);
  assert.deepEqual(one.pins, two.pins);
  for (const i of one.pins) {
    assert.deepEqual(one.take[i], two.take[i]);
    assert.deepEqual(aa[i], bb[i]);
  }
  const fixed = g.scenery(2, one.seed);
  assert.ok(Math.hypot(aa[0].x - fixed.perch.x, aa[0].y - fixed.perch.y) < 1e-9);
  assert.ok(Math.hypot(aa.at(-1).x - fixed.glove.x, aa.at(-1).y - fixed.glove.y) < 1e-9);
  assert.ok(bb[24].y - aa[24].y > 0.05);
  for (let i = 0; i < aa.length; i++)
    assert.ok(Math.abs(two.take[i].y - one.take[i].y - (bb[i].y - aa[i].y)) < 1e-9);
});
test('same geometry with a dwell before the chimney gives Mina a different crossing and preserves her approach', () => {
  const p = stroke(g.scenery(1)),
    q = p.map((v) => ({ ...v, t: v.t + (v.t >= 1320 ? 1300 : 0) }));
  q.splice(40, 0, { ...q[39], t: q[39].t + 1300 });
  const one = demonstration(p),
    two = demonstration(q);
  const roof = g.scenery(2, one.seed).roof.x;
  assert.ok(g.flight(two).findIndex((v) => v.x >= roof) > g.flight(one).findIndex((v) => v.x >= roof) + 10);
  assert.ok(g.entranceMs(two) > g.entranceMs(one));
  assert.ok(Math.abs(g.meeting(one, 'wing').time - g.meeting(two, 'wing').time) > 0.05);
});
test('a low flight clips the raised roof, keeps the take and can pass by moving the mark or re-demonstrating', () => {
  const s = demonstration(stroke(g.scenery(1), 'low'));
  const take = structuredClone(s.take);
  assert.deepEqual(project(s, 'audition'), [['audition', { pass: false }]]);
  assert.equal(s.result, 'soloMiss');
  assert.equal(s.hired, false);
  const other = structuredClone(s);
  a(s, 'lift', { y: g.flight(s)[s.pins[1]].y - 0.16 });
  assert.deepEqual(s.take, take);
  assert.deepEqual(project(s, 'audition'), [['audition', { pass: true }]]);
  a(other, 'redraw');
  a(other, 'take', { points: stroke(g.scenery(1), 'loft') });
  a(other, 'teach');
  for (let i = 0; i < 3; i++) a(other, 'pin', { p: other.take[g.sourcePin(other, i)] });
  rigSet(other);
  assert.deepEqual(project(other, 'audition'), [['audition', { pass: true }]]);
  assert.notDeepEqual(other.take, take);
});
test('three taught flights each complete twelve rearranged auditions without a hand on the rod', () => {
  const roofs = new Set();
  for (const shape of ['low', 'swift', 'loft'])
    for (let i = 0; i < 12; i++) {
      const seed = Math.imul(i + 1, 2654435761) >>> 0,
        s = demonstration(stroke(g.scenery(1), shape), seed);
      roofs.add(g.scenery(2, seed).roof.y);
      project(s, 'audition');
      if (!s.passed) {
        a(s, 'lift', { y: 0.08 });
        project(s, 'audition');
      }
      assert.ok(s.passed, shape + ' / ' + seed);
      assert.deepEqual(a(s, 'handoff'), [['handoff', { stage: 'bird' }]]);
    }
  assert.equal(roofs.size, 12);
});
test('admissions, ongoing performance and next role agree across foreground, background and a saved reload', () => {
  const s = learned('swift');
  alignBill(s);
  setRemainingCues(s);
  const open = structuredClone(s),
    away = g.restore(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(away.book, open.book);
  assert.deepEqual(away.take, open.take);
  const ms = 124789;
  for (let i = 0; i < ms; i += 173) g.advance(open, Math.min(173, ms - i));
  g.advance(away, ms, true);
  assert.equal(away.houseCredit, open.houseCredit);
  assert.equal(away.companyMs, open.companyMs);
  assert.equal(g.seats(away), g.seats(open));
  assert.equal(away.phase, 'duet');
  assert.ok(g.canOpen(away));
  g.advance(away, 86400000, true);
  assert.equal(away.phase, 'duet');
  assert.ok(g.canOpen(away));
  assert.deepEqual(a(away, 'checkpoint'), [['checkpoint', {}]]);
  assert.deepEqual(away.take, s.take);
});
test('a booking requires all three physical cues, a completed rehearsal and a signature', () => {
  const s = learned('swift');
  const v = g.venue(s);
  a(s, 'paw', { beat: 0, p: v.rack });
  a(s, 'rehearse');
  assert.equal(s.film, null);
  assert.equal(g.duet(s), 'birdMiss');
  while (!g.venue(s).passLit) g.advance(s, 20);
  a(s, 'paw', { beat: 1, p: g.venue(s).target });
  a(s, 'catch', { beat: 2, p: g.venue(s).glove });
  assert.equal(g.duet(s), 'catchMiss');
  while (!g.venue(s).lit) g.advance(s, 50);
  a(s, 'catch', { beat: 2, p: g.venue(s).glove });
  a(s, 'book');
  assert.equal(s.sold, 0);
  project(s, 'rehearse');
  assert.equal(s.signed, true);
  assert.deepEqual(a(s, 'book'), [['handoff', { stage: 'duet' }]]);
  assert.equal(s.book.bill, 0);
  assert.equal(s.film.kind, 'promotion');
  a(s, 'skip');
  assert.equal(g.canOpen(s), false);
  alignBill(s);
  assert.equal(s.sold, 2);
});
test('mask tradeoffs yield different failed cues, recoveries and minimum edit counts on the same seed', () => {
  const one = checkpoint('swift'),
    two = checkpoint('loft');
  assert.equal(one.seed, two.seed);
  assert.ok(Math.abs(g.sample(g.finalFlight(one), 0.5).x - g.sample(g.finalFlight(two), 0.5).x) > 0.28);
  assert.ok(plan(one, 'wing').cost < plan(one, 'sail').cost);
  assert.ok(plan(two, 'wing').cost > plan(two, 'sail').cost);
  dress(two, 'wing');
  project(two, 'premiere');
  assert.equal(two.phase, 'audience');
  a(two, 'backstage');
  assert.equal(two.beat, 2);
  assert.equal(two.result, 'shutterMiss');
  a(two, 'shutter', { p: g.shutterPoint(g.meeting(two).p.y) });
  assert.equal(two.result, 'birdLate');
  dress(two, 'sail');
  project(two, 'premiere');
  a(two, 'backstage');
  assert.equal(two.beat, 3);
  assert.equal(two.result, 'sailLate');
  setCue(two, 3, 8);
  project(two, 'premiere');
  assert.deepEqual(a(two, 'bow'), [['end', { stage: 'producer' }]]);
});
test('holding the glove or racing off the perch cannot put the final sky hook offstage', () => {
  const p = stroke(g.scenery(1), 'swift');
  p.push({ ...p.at(-1), t: p.at(-1).t * 6 });
  const set = g.scenery(1);
  const fast = Array.from({ length: 241 }, (_, i) => {
    const t = i / 240,
      u = t ** 0.22;
    return {
      x: set.perch.x + (set.glove.x - set.perch.x) * u,
      y: set.perch.y + (set.glove.y - set.perch.y) * u - 0.4 * Math.sin(Math.PI * u),
      t: 4500 * t
    };
  });
  for (const input of [p, fast])
    for (const mask of ['wing', 'sail']) {
      const s = liveFinal(demonstration(input));
      const solution = plan(s, mask);
      assert.ok(solution, mask);
      dress(s, mask);
      setCue(s, 2, solution.pickup);
      a(s, 'shutter', { p: g.shutterPoint(solution.shutter) });
      setCue(s, 3, solution.ferry);
      const end = g.returnPose(s, 1);
      assert.ok(end.x >= 0.12 - 1e-9 && end.x <= 0.88 + 1e-9);
      project(s, 'premiere');
      a(s, 'bow');
      assert.equal(s.phase, 'end');
    }
});
test('failed previews leave every established cue intact and reopening the audience returns to the edit', () => {
  const s = checkpoint('swift');
  dress(s, 'wing');
  setCue(s, 2, 0);
  a(s, 'premiere');
  g.advance(s, 1300);
  const reloaded = g.restore(JSON.parse(JSON.stringify(s)));
  assert.equal(reloaded.phase, 'audience');
  assert.equal(reloaded.film.ms, 2600);
  assert.equal(reloaded.pickup, 0);
  assert.equal(reloaded.mask, 'wing');
  assert.deepEqual(reloaded.take, s.take);
  g.advance(s, g.SHOT);
  a(s, 'backstage');
  assert.equal(s.phase, 'finale');
  assert.equal(s.beat, 2);
  setCue(s, 2, 5);
  project(s, 'premiere');
  assert.equal(s.phase, 'audience');
  a(s, 'bow');
  assert.equal(s.phase, 'end');
});
test('unrecognized saves, missing learned geometry and nonpositive time are safe', () => {
  assert.equal(g.restore({ version: 'unknown' }), null);
  const s = learned('swift');
  assert.equal(g.restore({ ...s, pins: [0, 0, 120] }), null);
  assert.equal(g.restore({ ...s, take: [{}] }), null);
  const before = structuredClone(s);
  for (const ms of [-1, NaN, Infinity, 0.5]) g.advance(s, ms);
  assert.deepEqual(s, before);
});

test('the take chosen after comparing two recordings is the one taught and saved', () => {
  const s = g.create();
  a(s, 'start');
  a(s, 'take', { points: stroke(g.scenery(0)) });
  a(s, 'rooftop');
  a(s, 'take', { points: stroke(g.scenery(1), 'swift') });
  const preferred = structuredClone(s.take);
  a(s, 'take', { points: stroke(g.scenery(1), 'loft') });
  assert.notDeepEqual(s.take, preferred);
  a(s, 'switchTake');
  a(s, 'beat', { n: 3 });
  assert.equal(s.beat, 3);
  assert.deepEqual(s.take, preferred);
  const saved = g.restore(JSON.parse(JSON.stringify(s)));
  a(saved, 'teach');
  for (let n = 0; n < 3; n++) a(saved, 'pin', { p: saved.take[g.sourcePin(saved, n)] });
  rigSet(saved);
  project(saved, 'audition');
  assert.ok(saved.passed);
  a(saved, 'handoff');
  assert.deepEqual(saved.take, preferred);
});

test('a completed key mark survives the offer, stale drags and tab selection until Reopen', () => {
  const s = learned('swift');
  a(s, 'skip');
  const key = g.venue(s).rack;
  a(s, 'paw', { beat: 0, p: key });
  assert.ok(s.marks[0]);
  a(s, 'beat', { n: 0 });
  const done = structuredClone(s.marks[0]);
  a(s, 'paw', { beat: 0, p: g.point(0.04, 0.03) });
  assert.deepEqual(s.marks[0], done);
  a(s, 'beat', { n: 1 });
  a(s, 'paw', { beat: 0, p: key });
  assert.equal(s.marks[1], null);
  a(s, 'beat', { n: 0 });
  a(s, 'reopen');
  assert.equal(s.marks[0], null);
});
test('Ferry directly moves its boat with either mask and owns a usable sail fix', () => {
  for (const mask of ['wing', 'sail']) {
    const s = checkpoint('swift');
    a(s, 'beat', { n: 3 });
    a(s, 'sail', { p: g.rodPoint(s) });
    assert.equal(s.mask, 'sail');
    a(s, 'beat', { n: 1 });
    a(s, mask, { p: g.rodPoint(s) });
    a(s, 'beat', { n: 3 });
    const before = structuredClone(s.dock);
    a(s, 'dock', { p: { x: 0.78, y: 0.79 } });
    assert.notDeepEqual(s.dock, before);
  }
});
test('Sky accepts a thumb-width offset and distinguishes the near miss from a distant miss', () => {
  const s = checkpoint('swift');
  dress(s, 'wing');
  const star = g.returnPose(s, 1);
  a(s, 'hook', { p: { x: star.x + 0.1, y: star.y } });
  assert.ok(g.cut(s).sky);
  a(s, 'hook', { p: { x: star.x + 0.17, y: star.y } });
  assert.equal(g.fault(s, 4), 'skyNear');
  a(s, 'hook', { p: g.point(0.94, 0.9) });
  assert.equal(g.fault(s, 4), 'skyMiss');
});
test('an imperfect audience cut holds its final frame until one explicit Backstage tap', () => {
  const s = checkpoint('swift');
  a(s, 'premiere');
  a(s, 'backstage');
  assert.equal(s.phase, 'audience');
  g.advance(s, g.SHOT + 90000);
  assert.equal(s.phase, 'audience');
  assert.equal(s.film.ms, g.SHOT);
  const saved = g.restore(JSON.parse(JSON.stringify(s)));
  assert.equal(saved.phase, 'audience');
  a(saved, 'backstage');
  a(saved, 'backstage');
  assert.equal(saved.phase, 'finale');
  assert.equal(saved.film, null);
});

test('the start notice locates the recording switch and all load paths resolve without a root icon request', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('index.html', import.meta.url), 'utf8');
  const main = await readFile(new URL('main.js', import.meta.url), 'utf8');
  assert.match(html, /rel="icon" href="data:/);
  assert.match(main, /in Settings/);
  const seen = new Set();
  async function visit(url) {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const src = await readFile(url, 'utf8');
    for (const m of src.matchAll(/(?:from\s+|import\s*(?:\(\s*)?)['"](\.\.?\/[^'"]+)['"]/g))
      await visit(new URL(m[1], url));
  }
  for (const m of html.matchAll(/(?:href|src)="(\.[^"]+)"/g)) await visit(new URL(m[1], import.meta.url));
  assert.ok(seen.size >= 10);
});
test('play and reload share one visible privacy notice and a caption outside the stage', async () => {
  const { readFile } = await import('node:fs/promises');
  const html = await readFile(new URL('index.html', import.meta.url), 'utf8');
  const css = await readFile(new URL('style.css', import.meta.url), 'utf8');
  assert.match(html, /<footer>[\s\S]*id="notice"[\s\S]*<\/footer>/);
  assert.match(html, /<header>[\s\S]*id="caption"[\s\S]*<\/header>/);
  const main = await readFile(new URL('main.js', import.meta.url), 'utf8');
  assert.doesNotMatch(main, /el\('notice'\)\.hidden|noticeForResume/);
  assert.doesNotMatch(css, /#notice\.resuming/);
});

test('only completed trained performances fill seats, including partial cycles across signing and reload', () => {
  const s = learned('swift');
  const length = g.soloPeriod(s);
  g.advance(s, length * 6);
  assert.equal(g.seats(s), 0);
  setRemainingCues(s);
  const beforeShow = g.seats(s);
  g.advance(s, length);
  assert.equal(g.seats(s) - beforeShow, 4);
  alignBill(s);
  setRemainingCues(s);
  const open = structuredClone(s),
    closed = g.restore(JSON.parse(JSON.stringify(s)));
  const before = g.seats(s),
    elapsed = 7 * g.SHOT + 193;
  for (let ms = 0; ms < elapsed; ms += 119) g.advance(open, Math.min(119, elapsed - ms));
  g.advance(closed, elapsed, true);
  const solos = Math.floor((s.companyMs + elapsed) / length) - Math.floor(s.companyMs / length);
  assert.equal(g.seats(open) - before, 4 * solos + 7 * 8);
  assert.equal(open.houseCredit, closed.houseCredit);
  assert.equal(open.companyMs, closed.companyMs);
  assert.deepEqual(open.book, closed.book);
  assert.equal(closed.phase, 'duet');
});
test('unfinished bad 0.1 marks are editable; an earned signature and its recorded take survive migration', () => {
  const old = {
    ...learned('loft'),
    version: '0.1.0',
    beat: 3,
    marks: [g.point(0.01, 0.97), null, null, g.point(0.01, 0.97), null]
  };
  const restored = g.restore(old);
  assert.deepEqual(restored.marks, [null, null, null]);
  assert.equal(restored.beat, 0);
  assert.deepEqual(restored.take, old.take);
  const signed = g.restore({ ...old, signed: true });
  a(signed, 'book');
  assert.equal(signed.sold, 1);
});
test('the late sail release has a direct repair at Ferry even when no return tooth can fit', () => {
  const s = checkpoint('loft');
  dress(s, 'sail');
  setCue(s, 2, 8);
  a(s, 'beat', { n: 3 });
  assert.equal(g.fault(s, 3), 'releaseLate');
  assert.ok(g.finaleGrips(s).some(([id]) => id === 'pickup'));
  a(s, 'pickup', { p: g.cuePoint(7) });
  setCue(s, 3, 8);
  assert.equal(g.fault(s, 3), 'ferrySails');
});
test('clearing the cloud anywhere away from the release point uncovers the sky', () => {
  const s = checkpoint('swift');
  dress(s, 'wing');
  a(s, 'cloud', { p: g.point(0.1, 0.85) });
  assert.ok(g.cut(s).sky);
});

test('both promotion tableaux last 2.8 seconds, can be skipped, and leave the old job in the company', () => {
  const s = demonstration(stroke(g.scenery(1), 'swift'));
  project(s, 'audition');
  a(s, 'handoff');
  assert.deepEqual(g.controls(s), ['skip']);
  g.advance(s, 2799);
  assert.equal(s.film.kind, 'promotion');
  g.advance(s, 1);
  assert.equal(s.film, null);
  const take = structuredClone(s.take);
  alignBill(s);
  assert.ok(s.book);
  assert.deepEqual(take, s.take);
  assert.equal(s.film, null);
  assert.equal(g.canOpen(s), false);
  setRemainingCues(s);
  assert.ok(g.canOpen(s));
});
test('the live duet has two moving grips, a swinging prop and an independently timed receiving glove', () => {
  const s = learned('loft');
  a(s, 'paw', { beat: 0, p: g.venue(s).rack });
  a(s, 'beat', { n: 1 });
  const first = g.venue(s);
  g.advance(s, 900);
  const second = g.venue(s);
  for (const k of ['rack', 'grip', 'target']) assert.notDeepEqual(first[k], second[k]);
  assert.deepEqual(second.target, g.sample(g.billFlight(s), second.at));
  while (!g.venue(s).passLit) g.advance(s, 20);
  a(s, 'paw', { beat: 1, p: g.venue(s).ghost });
  a(s, 'beat', { n: 2 });
  while (g.venue(s).lit) g.advance(s, 20);
  a(s, 'catch', { beat: 2, p: second.glove });
  assert.equal(s.marks[2], null);
  while (!g.venue(s).lit) g.advance(s, 50);
  a(s, 'catch', { beat: 2, p: g.venue(s).glove });
  assert.ok(s.marks[2]);
});
test('a successful cut also survives reload and awards the ending exactly once on Bow', () => {
  const s = checkpoint('swift');
  dress(s, 'wing');
  a(s, 'premiere');
  g.advance(s, 400);
  let q = g.restore(s);
  g.advance(q, 86400000, true);
  assert.equal(q.film.ms, 800);
  g.advance(q, g.SHOT);
  q = g.restore(q);
  g.advance(q, 86400000);
  assert.deepEqual(g.controls(q), ['bow']);
  assert.deepEqual(a(q, 'bow'), [['end', { stage: 'producer' }]]);
  assert.deepEqual(a(q, 'bow'), []);
  assert.equal(q.phase, 'end');
});
test('four cloth sizes draw named finale grips above the floor and a marked sky release', async () => {
  const { draw, board } = await import('./art.js');
  let labels = [],
    arcs = [];
  const gradient = { addColorStop() {} };
  const c = new Proxy(
    {
      getTransform: () => ({ a: 1 }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      measureText: (t) => ({ width: t.length * 7 }),
      fillText(t, x, y) {
        labels.push({ t, x, y, font: this.font });
      },
      arc(x, y, r) {
        arcs.push({ x, y, r });
      }
    },
    { get: (o, k) => (k in o ? o[k] : () => {}) }
  );
  const savedDocument = globalThis.document,
    savedPath = globalThis.Path2D;
  globalThis.document = { createElement: () => ({ getContext: () => c }) };
  globalThis.Path2D = class {};
  try {
    for (const [w, h] of [
      [320, 280],
      [390, 475],
      [414, 385],
      [860, 573]
    ]) {
      const s = checkpoint('loft'),
        b = board(w, h),
        ui = { time: 0 };
      const pass = learned('loft');
      a(pass, 'paw', { beat: 0, p: g.venue(pass).rack });
      while (!g.venue(pass).passLit) g.advance(pass, 20);
      const guide = g.venue(pass).ghost;
      const shown = (time, reduced) => {
        arcs = [];
        draw(c, w, h, pass, { time, reduced });
        return arcs.find(
          (p) =>
            Math.abs(p.x - b.x(guide.x)) < 0.001 && Math.abs(p.y - b.y(guide.y)) < 0.001 && p.r >= 18 * b.u
        )?.r;
      };
      assert.ok(shown(Math.PI / 16, false) > shown(0, false), 'the live hit target pulses');
      assert.equal(shown(0, true), shown(Math.PI / 16, true), 'reduced motion holds the lit ring steady');
      dress(s, 'sail');
      for (let beat = 0; beat < 5; beat++) {
        a(s, 'beat', { n: beat });
        labels = [];
        arcs = [];
        draw(c, w, h, s, ui);
        assert.equal(labels.length, g.finaleGrips(s).length);
        for (const { t, x, y, font } of labels) {
          assert.ok(x >= 0 && x <= w && y > 0 && y < h * 0.795, t + ' on the cloth at ' + w);
          assert.ok(Number(font.match(/([\d.]+)px/)[1]) >= 12, t);
        }
        if (beat === 4) {
          const star = g.returnPose(s, 1);
          assert.ok(
            arcs.some(
              (p) =>
                Math.abs(p.x - b.x(star.x)) < 0.001 && Math.abs(p.y - b.y(star.y)) < 0.001 && p.r >= 14 * b.u
            )
          );
        }
        if (beat === 3) {
          const grips = Object.fromEntries(g.finaleGrips(s));
          assert.ok(
            Math.hypot(b.x(grips.dock.x) - b.x(grips.ferry.x), b.y(grips.dock.y) - b.y(grips.ferry.y)) >= 44
          );
        }
      }
    }
  } finally {
    if (savedDocument === undefined) delete globalThis.document;
    else globalThis.document = savedDocument;
    if (savedPath === undefined) delete globalThis.Path2D;
    else globalThis.Path2D = savedPath;
  }
});

test('Pass identifies an early release even on the claw and shows a later release window', () => {
  const s = learned('swift');
  a(s, 'paw', { beat: 0, p: g.venue(s).rack });
  a(s, 'paw', { beat: 1, p: g.venue(s).target });
  assert.equal(s.marks[1], null, 'a release before the pulse is early');
  assert.equal(s.result, 'early');
  for (let ms = 0; !g.venue(s).passLit && ms < g.SHOT; ms += 20) g.advance(s, 20);
  const v = g.venue(s);
  assert.equal(v.passLit, true);
  a(s, 'paw', { beat: 1, p: v.ghost });
  assert.ok(s.marks[1], 'the pulsing ghost is a real release target');
});

test('signing leaves two producer cues to set before the finale can open', () => {
  const s = learned('swift');
  alignBill(s);
  a(s, 'checkpoint');
  assert.equal(s.phase, 'duet', 'signing alone must not open the finale');
  assert.equal(s.marks.filter((p) => !p).length, 2);
  assert.equal(g.canOpen(s), false);
  setRemainingCues(s);
  assert.ok(g.canOpen(s));
  a(s, 'checkpoint');
  assert.equal(s.phase, 'finale');
});

test('a locked Catch tap followed by a glove tap cannot pin or select Catch', () => {
  const s = learned('swift');
  a(s, 'paw', { beat: 0, p: g.venue(s).rack });
  while (!g.venue(s).lit) g.advance(s, 20);
  a(s, 'beat', { n: 2 });
  assert.equal(s.beat, 1);
  a(s, 'catch', { beat: 2, p: g.venue(s).glove });
  assert.deepEqual(s.marks.slice(1), [null, null]);
  a(s, 'beat', { n: 0 });
  const before = structuredClone(s.marks);
  a(s, 'beat', { n: 1 });
  assert.deepEqual(s.marks, before, 'selection is never placement');
});

test('the visible Pass guide accepts noisy releases on each trained flight and both crossings', () => {
  const { hits, tries, worst } = passAccuracy();
  assert.equal(tries, 360);
  assert.ok(hits >= tries / 2 && worst >= 0.5);
});

test('the third Pass miss slows the continuous beat until a hit, with no new save fields', () => {
  const s = learned('round');
  a(s, 'paw', { beat: 0, p: g.venue(s).rack });
  const keys = Object.keys(s);
  g.advance(s, 200);
  const speed = () => (g.venue(s, s.companyMs + 60).at - g.venue(s).at) / 60;
  const normal = speed();
  for (let n = 1; n <= 3; n++) {
    const at = g.venue(s).at;
    a(s, 'paw', { beat: 1, p: g.venue(s).target });
    assert.equal(s.result, 'early');
    assert.equal(g.venue(s).at, at);
    assert.ok(Math.abs(speed() / normal - (n < 3 ? 1 : 2 / 3)) < 1e-9);
  }
  while (!g.venue(s).passLit) g.advance(s, 20);
  for (const [x, reason] of [
    [0.01, 'short'],
    [0.99, 'long']
  ]) {
    a(s, 'paw', { beat: 1, p: g.point(x, g.venue(s).ghost.y) });
    assert.equal(s.result, reason);
  }
  while (g.venue(s).passLit) g.advance(s, 20);
  a(s, 'paw', { beat: 1, p: g.venue(s).target });
  assert.equal(s.result, 'late');
  while (!g.venue(s).passLit) g.advance(s, 20);
  a(s, 'paw', { beat: 1, p: g.venue(s).ghost });
  assert.ok(s.marks[1]);
  assert.ok(Math.abs(Math.abs(speed() / normal) - 1) < 1e-9);
  assert.deepEqual(Object.keys(JSON.parse(JSON.stringify(s))), keys);
});

test('duet and cut project at double speed, and Skip lands on the same result without advancing house time', () => {
  const duet = learned('swift');
  setRemainingCues(duet);
  a(duet, 'rehearse');
  const cut = checkpoint('loft');
  a(cut, 'premiere');
  for (const film of [duet, cut]) {
    const live = g.restore(film);
    assert.deepEqual(live.film, film.film);
    const clock = film.companyMs;
    a(film, 'skip');
    assert.equal(film.companyMs, clock);
    g.advance(live, g.SHOT / 2 - 1);
    assert.equal(live.film.ms, g.SHOT - 2);
    g.advance(live, 1);
    assert.deepEqual(film.film, live.film);
    assert.equal(film.signed, live.signed);
    assert.equal(film.result, live.result);
    assert.deepEqual(g.controls(film), g.controls(live));
  }
  a(cut, 'backstage');
  assert.equal(cut.beat, 0);
  assert.equal(cut.result, 'moonBig');
});

test('old signed desks keep their caller, and an out-of-order saved Catch cannot bypass Pass', () => {
  const s = learned('loft');
  alignBill(s);
  const old = { ...s, version: '0.2.0', marks: [null, null, null], beat: 0 };
  const migrated = g.restore(old);
  assert.deepEqual(migrated.book, old.book);
  assert.deepEqual(migrated.take, old.take);
  assert.equal(migrated.beat, 1);
  assert.equal(g.cuesLeft(migrated), 2);
  const odd = g.restore({ ...old, marks: [old.book.marks[0], null, old.book.marks[2]], beat: 2 });
  assert.equal(odd.beat, 1);
  assert.equal(g.cueUnlocked(odd, 2), false);
  assert.equal(g.canOpen(odd), false);
  assert.deepEqual(odd.marks[2], old.book.marks[2]);
});

test('waiting on a cue never sells tickets in the foreground or on reload', () => {
  for (const s of [learned('swift'), checkpoint('swift')]) {
    const seats = g.seats(s);
    g.advance(s, 120000);
    const resumed = g.restore(s);
    g.advance(resumed, 7200000, true);
    assert.equal(g.seats(s), seats);
    assert.equal(g.seats(resumed), seats);
  }
});
