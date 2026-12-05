// Lantern round twenty-two, item 9 (the owner: "Towards the visible upper edge of the map, I see embers appear and disappear, fix that.").
// The sim takes out embers ahead of the boat when it lays a row (sim.js cover; Swinging rocks and Boulders after()). The views draw only
// the embers seen.js picks; these tests step the sim with the competent bot and ask seen.js each tick, as the views do each frame.
// LANTERN_SEEN=<path> runs them against another copy of seen.js. Checked so (round twenty-two): SAFE = 0 fails E2 and E3; SAFE = 0.3
// fails E2 (Embers ×4, night 5); the views before this round (every ember not got, at full brightness) fail E1 and E3.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { create, GRACE_PASS, DT } from '../experiments/lantern/sim.js?v=27';
import * as M from '../experiments/lantern/mods/index.js?v=8';
import { competent } from '../experiments/lantern/mods/bot.js?v=2';

const S = await import(process.env.LANTERN_SEEN ? pathToFileURL(process.env.LANTERN_SEEN).href : '../experiments/lantern/seen.js?v=1');

const PICKS = { plain: {}, 'Embers x4': { drought: 'x4' }, 'Embers x0.25': { drought: 'x0.25' }, 'Ember nerve d1.2': { skittish: 'd1.2' },
  'Ember nerve tame': { skittish: 'tame' }, 'Swinging rocks 100': { restless: '100' }, 'Boulders x2': { boulders: 'x2' }, 'Hull h3': { hull: 'h3' } };

// One run: every tick, what seen() returned, checked against the last tick's. Returns the counts the tests assert on.
function watch(seed, night, pick, secs = 40) {
  const s = create(seed, night, false, [], {}); s.gentle = true; s.grace = GRACE_PASS; s.pass = true;
  // a blow costs a heart and the run goes on, so every run lasts its seconds
  s.hearts = 1e6;
  const r = M.startRun(s, pick), mem = new Map(), seen = S.seenTracker();
  // byRow: shown embers taken out on a tick that laid a row within 0.6 of them (cover, Swinging rocks, Boulders on a new rock)
  let prev = new Map(), blinks = [], back = [], ghosts = 0, byRow = [], dimmer = 0, shownAhead = 0;
  const gone = new Set();
  while (!s.over && s.t < secs) {
    const before = new Set(s.rocks);
    M.stepRun(r, competent(r, mem));
    const laid = s.rocks.filter(k => !before.has(k)).map(k => k.y0 ?? k.y);
    if (mem.size > 400) for (const k of mem.keys()) if (k.y < s.y - 0.5) mem.delete(k);
    const out = seen(s, s.t), now = new Map(out.map(o => [o.e, o]));
    for (const o of out) {
      if (gone.has(o.e)) back.push(+(o.e.y - s.y).toFixed(2));
      const p = prev.get(o.e);
      if (o.ghost && !p?.ghost) {
        ghosts++;
        if (laid.some(y => Math.abs(y - o.e.y) < 0.6)) byRow.push(+(o.e.y - s.y).toFixed(2));
      }
      if (!o.ghost && p && o.a < p.a - 1e-12) dimmer++;
      if (!p && o.e.y - s.y > 0) shownAhead++;
    }
    for (const [e, p] of prev) if (!now.has(e)) {
      gone.add(e);
      // gone from the picture: fine if got, passed, or a ghost whose fade was spent
      const spent = p.ghost && p.a <= DT / S.FADE_OUT + 1e-9;
      if (!e.got && e.y > s.y && !spent) blinks.push(+(e.y - s.y).toFixed(2));
    }
    prev = now;
  }
  return { blinks, back, ghosts, byRow, dimmer, shownAhead, secs: s.t };
}

test('E1: no ember drawn ahead of the boat goes out without fading, and none comes back once gone (nights 50 to 55 and 5, eight modifier picks)', () => {
  for (const [name, pick] of Object.entries(PICKS)) {
    let drawn = 0;
    for (const night of [5, 50, 53, 55]) for (const seed of [1, 2, 3]) {
    const w = watch(seed, night, pick);
    drawn += w.shownAhead;
    assert.deepEqual(w.blinks, [], `${name} night ${night} seed ${seed}: drawn embers that blinked out ahead (dy)`);
    assert.deepEqual(w.back, [], `${name} night ${night} seed ${seed}: embers that came back after going (dy)`);
    assert.equal(w.dimmer, 0, `${name} night ${night} seed ${seed}: a shown ember got dimmer while still on the river`);
    }
    assert.ok(drawn > 20, `${name}: ${drawn} embers drawn ahead`);
  }
});

test('E2: the sim never takes out an ember once it is drawn: no ghost at all, except the Boulders case seen.js names (rare)', () => {
  let boulders = 0, bsecs = 0;
  for (const [name, pick] of Object.entries(PICKS)) for (const night of [5, 50, 53]) for (const seed of [1, 2, 3, 4]) {
    const w = watch(seed, night, pick);
    assert.deepEqual(w.byRow, [], `${name} night ${night} seed ${seed}: shown embers a new row took out (dy)`);
    if (pick.boulders) { boulders += w.ghosts; bsecs += w.secs; continue; }
    assert.equal(w.ghosts, 0, `${name} night ${night} seed ${seed}: shown embers the river took out`);
  }
  assert.ok(boulders / bsecs * 60 < 3, `Boulders ×2: ${boulders} ghosts in ${Math.round(bsecs)} s`);
});

// Boulders still takes out a few shown embers near the boat (about 2 a minute at ×2.94 on night 5): its after() checks every rock where
// it is now, so a swinging rock can cover an old ember when a new rock grows (mods/boulders.js; the views fade those out as ghosts).
// Round twenty-two: Knob stretch ×3 adds Boulders ×2.9 (it no longer stretches ×2 to ×2.94).
test('E3: Boulders near its ceiling (×2.9 at Knob stretch ×3) takes out no drawn ember when a row is laid', () => {
  M.setMeta({ reach: 3, fine: false });
  try {
    for (const night of [5, 50]) for (const seed of [1, 2, 3, 4]) {
      const s = create(seed, night, false, [], {}), r = M.startRun(s, { boulders: 'x2.9' });
      assert.ok(r.v.boulders > 2.85, `Boulders near its ceiling: ${r.v.boulders}`);
      const w = watch(seed, night, { boulders: 'x2.9' });
      assert.deepEqual(w.blinks, [], `night ${night} seed ${seed}`);
      assert.deepEqual(w.byRow, [], `night ${night} seed ${seed}: shown embers a new row took out (dy)`);
    }
  } finally { M.setMeta({ reach: 1, fine: false }); }
});

test('E4: the shop scenes (s.next Infinity) and a run with no s.next show every ember at once', () => {
  const seen = S.seenTracker(), s = { y: 0, next: Infinity, embers: [{ x: 0, y: 3, got: false }, { x: 0, y: 0.5, got: true }] };
  assert.deepEqual(seen(s, 0).map(o => o.a), [1]);
  const t = { y: 0, embers: [{ x: 0, y: 9, got: false }] };
  assert.deepEqual(seen(t, 0).map(o => o.a), [1]);
});
