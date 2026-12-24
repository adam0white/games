import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ABILITIES, centre, create, DT, half, step, whole, cleanStats, STATS } from './sim.js?v=27';
import { LESSON_CAP, againKey, createTutor, startTutor, steerProgress, stepTutor, tutorCanSkip, WHY, whyKey } from './tutorial.js?v=15';
import { policies } from './policies.mjs';

function practice(seed = 2026) {
  const s = create(seed, 1, false, []), tutor = createTutor();
  startTutor(s, tutor);
  return { s, tutor, start: s.x };
}

function steer(run) {
  const { s, tutor, start } = run;
  if (tutor.at === 0) return start + 0.19;
  if (!tutor.item) return s.x;
  const { x, y } = tutor.item;
  if (tutor.at !== 4) return x;
  const c = centre(s, y);
  return c + (x > c ? -1 : 1) * half(s, y) * 0.51;
}

function takeStep(run, aim) {
  const { s, tutor } = run, wanted = aim(run);
  if (Math.abs(wanted - s.x) > 0.014) tutor.steering = true;
  return stepTutor(s, tutor, wanted);
}

function until(run, condition, aim = steer, seconds = 35) {
  for (let i = 0; i < seconds / DT; i++) {
    if (condition(run)) return;
    takeStep(run, aim);
  }
  assert.ok(condition(run), `stalled in lesson ${run.tutor.at} at ${run.s.t}s, repeats ${run.tutor.repeats}`);
}

const stopped = ({ s }) => s.x;

test('six lessons require deliberate actions, using the river simulation', () => {
  for (const seed of [1, 3, 99, 2026, 0x7fffffff]) {
    const run = practice(seed), { s, tutor } = run;
    until(run, () => tutor.at === 4);
    assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 0, 0]);
    assert.equal(s.taken, 3);
    assert.equal(s.hearts, 3);
    until(run, () => tutor.at === 6);
    assert.ok(s.events.includes('push'));
    assert.equal(tutor.item.on, false, 'the practice rock breaks when the field makes contact');
    assert.equal(s.over, null);
    assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 0, 0]);
  }
});

test('waiting never teaches steering, retries slow the water, and Skip is also available after three repeats', () => {
  const run = practice(), { s, tutor } = run, speeds = [s.calm];
  for (let n = 1; n <= 4; n++) {
    until(run, () => tutor.repeats[0] === n, stopped);
    assert.equal(tutor.at, 0);
    assert.equal(s.over, null);
    speeds.push(s.calm);
  }
  assert.ok(speeds[0] > speeds[1] && speeds[1] > speeds[2] && speeds[2] > speeds[3]);
  assert.equal(speeds[3], speeds[4]);
  assert.equal(tutorCanSkip(s, tutor), true);
});

test('getting an ember without steering to it fails after two chances, and a low flame repeats in place', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 2 && tutor.item);
  for (let i = 0; i < 2; i++) {
    const ember = tutor.item;
    ember.x = s.x;
    ember.y = s.y + 0.025;
    takeStep(run, stopped);
    assert.equal(ember.got, true, 'the river collected it');
    assert.equal(tutor.at, 2, 'the lesson still requires steering');
    until(run, () => tutor.item && tutor.item !== ember, stopped);
  }
  assert.equal(tutor.repeats[2], 1);
  s.light = 0.11;
  const y = s.y;
  assert.equal(takeStep(run, stopped), 'retry');
  assert.equal(tutor.at, 2);
  assert.ok(s.y > y);
  assert.equal(tutor.repeats[2], 2);
  assert.equal(s.over, null);
  until(run, () => tutor.repeats[2] === 3, stopped);
  assert.equal(tutorCanSkip(s, tutor), true);
});

test('rock impact retries the same lesson without moving the boat back, then three clean dodges advance', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const rock = tutor.item, at = s.t;
  const collide = ({ s }) => tutor.item?.x ?? s.x;
  until(run, () => tutor.repeats[4] === 1, collide);
  assert.ok(s.events.includes('hurt'));
  assert.equal(s.impact.cause, 'rock');
  assert.equal(tutor.at, 4);
  assert.ok(Math.abs(s.x - rock.x) < 0.002);
  assert.ok(s.t > at && s.y > rock.y - 0.075);
  assert.equal(s.over, null);
  until(run, () => tutor.at === 5);
  assert.deepEqual(tutor.repeats, [0, 0, 0, 0, 1, 0]);
});

test('a second rock hit shows the lost heart before the next rock arrives', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const collide = ({ s }) => tutor.item?.x ?? s.x;
  until(run, () => tutor.repeats[4] === 1, collide);
  assert.equal(s.hearts, 2);
  until(run, () => tutor.repeats[4] === 2, collide);
  assert.equal(s.hearts, 1);
  until(run, () => tutor.item, stopped);
  assert.equal(s.hearts, 2);
});

test('a rock passed without steering and an expired field both require another attempt', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 4 && tutor.item);
  const rock = tutor.item;
  rock.x = rock.x0 = s.x + 0.18;
  rock.y = rock.y0 = s.y + 0.07;
  until(run, () => s.y - rock.y > 0.1, stopped);
  assert.equal(tutor.repeats[4], 1, 'passing this rock while idle repeats the lesson');
  assert.ok(!s.events.includes('hurt'));
  assert.equal(tutor.at, 4);
  until(run, () => tutor.at === 5 && tutor.field);
  s.field = DT;
  assert.equal(takeStep(run, stopped), 'retry');
  assert.ok(s.events.includes('fieldEnd'));
  assert.equal(tutor.at, 5);
  until(run, () => tutor.at === 6);
  assert.ok(s.events.includes('push'));
});

test('the field rock gives at least two seconds to read, and passes head on at every assist level', () => {
  for (const assist of [0, 3]) {
    const run = practice(), { s, tutor } = run;
    until(run, () => tutor.at === 5 && tutor.item);
    tutor.repeats[5] = assist;
    tutor.assist = assist;
    s.calm = 0.75 - 0.075 * assist;
    until(run, () => tutor.field);
    const laid = s.t, rock = tutor.item;
    assert.ok(rock.y > s.y, 'the rock is ahead');
    until(run, () => tutor.at === 6, ({ s }) => s.x, 8);
    assert.ok(s.t - laid >= 2, `assist ${assist}: the rock met the field ${(s.t - laid).toFixed(2)} s after the pickup`);
    assert.ok(s.field > 0, 'the field was still on at contact');
    assert.equal(tutor.repeats[5], assist, 'holding course passes the lesson');
  }
});

test('steering away from the field rock repeats the lesson, even when the field grazes it', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 5 && tutor.field);
  const lane = tutor.item.x, c = centre(s, s.y);
  // Steer away late, so the field still brushes the rock's side.
  const away = ({ s }) => (tutor.item && tutor.item.y - s.y < 0.16 ? lane + (lane > c ? -0.07 : 0.07) : lane);
  let result = null;
  for (let i = 0; i < 8 / DT && !result; i++) result = takeStep(run, away);
  assert.equal(result, 'retry');
  assert.equal(tutor.why, 'swerve');
  assert.equal(tutor.at, 5);
  assert.equal(tutor.repeats[5], 1);
});

test('a boat the river carries off the field rock is told it drifted, not that it steered away (round six)', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 5 && tutor.field);
  const lane = tutor.item.x, c = centre(s, s.y);
  s.x = lane + (lane > c ? -0.08 : 0.08); // the current's work, not the player's: no steering input moves it
  let result = null;
  for (let i = 0; i < 8 / DT && !result; i++) result = takeStep(run, stopped);
  assert.equal(result, 'retry');
  assert.equal(tutor.why, 'drift');
  assert.ok(WHY.includes('drift'));
});

test('the first missed ember is a miss the page can name, and each repeat has its own line', () => {
  const run = practice(), { s, tutor } = run;
  until(run, () => tutor.at === 1 && tutor.item);
  let result = null;
  for (let i = 0; i < 8 / DT && !result; i++) result = takeStep(run, stopped);
  assert.equal(result, 'miss');
  assert.equal(tutor.why, 'missed');
  assert.equal(tutor.repeats[1], 0, 'one miss does not repeat the lesson yet');
  result = null;
  for (let i = 0; i < 8 / DT && !result; i++) result = takeStep(run, stopped);
  assert.equal(result, 'retry');
  assert.ok(WHY.includes(tutor.why));
  assert.deepEqual([1, 2, 3, 4].map(n => againKey('tutRockAgain', n)), ['tutRockAgain', 'tutRockAgain2', 'tutRockAgain3', 'tutRockAgain3']);
  assert.equal(s.over, null);
});

test('every retry and miss names a cause the page has words for', async () => {
  const { tables: words } = await import('./words.js?v=37');
  for (const lang of Object.keys(words)) for (const why of WHY) assert.ok(words[lang][whyKey(why)], `${lang} ${whyKey(why)}`);
  for (const lang of Object.keys(words)) for (const key of ['tutSteerAgain', 'tutSteerMouseAgain', 'tutSteerKeysAgain', 'tutTiltAgain', 'tutPressAgain', 'tutEmberAgain', 'tutFadeAgain', 'tutHeartAgain', 'tutRockAgain', 'tutFieldAgain']) {
    const lines = [1, 2, 3].map(n => words[lang][againKey(key, n)]);
    assert.ok(lines.every(Boolean), `${lang} ${key}`);
    assert.equal(new Set(lines).size, 3, `${lang} ${key}: three distinct lines`);
  }
});

// Third blind pair, 2026-12-01, the native reader's review: one Turkish name for the force field, and Lantern's own Turkish wording of the
// recording switch and notice. English keeps the kit's words; the kit itself is unchanged, since other games word their switch their own way.
test('Turkish names the force field one way and words the recording switch as Lantern does', async () => {
  const { tables: words } = await import('./words.js?v=37'), { WORDS: LAB } = await import('../kit/lab.js');
  const tr = Object.values(words.tr).filter(v => typeof v === 'string');
  assert.deepEqual(tr.filter(v => /koruma alan/i.test(v)), [], 'no "koruma alanı" left');
  assert.equal(words.tr.powerName_field, 'Kalkan');
  // Round fourteen (a blind player: the Turkish switch said "share" where the English says "Record", and it records): it says "record" too.
  assert.equal(words.tr.record, 'Oynanışımı oyun laboratuvarı için kaydet');
  assert.ok(!/paylaş/.test(words.tr.record), 'the switch records, so it does not say share');
  assert.ok(words.tr.notice.startsWith('Oyun laboratuvarı oynanışını kaydeder,') && words.tr.notice.includes('“Oynanışımı oyun laboratuvarı için kaydet” işaretini kaldır'), 'the notice names the switch as it reads');
  assert.equal(words.tr.notice.replace('oynanışını', 'oyunu').replace('Oynanışımı oyun laboratuvarı için kaydet', 'Bu oyunu oyun laboratuvarı için kaydet'), LAB.tr.notice, 'the same notice as the kit\'s in meaning: only the two wordings differ');
  assert.equal(words.en.notice, LAB.en.notice); assert.equal(words.en.record, LAB.en.toggle);
  assert.ok(words.en.shopHow && words.tr.shopHow && /Crashes \(how a wreck looks\) and victories \(the show at dawn\)/.test(words.en.gotTap) && /Çarpışma efektleri ve zaferler \(.+\)/.test(words.tr.gotTap), 'How it works says what crashes and victories are (three short lines since round six)');
});

// Review round of 2026-11-30: a damaged save reads as numbers in range, and a run built from damaged stats is a normal run.
test('damaged saves read as numbers in range', () => {
  assert.deepEqual([whole('7', 0, 100), whole(250, 0, 100), whole(-3, 0, 100), whole('x', 0, 100), whole(Infinity, 0, 100), whole('9e999', 0, 100), whole(NaN, 0, 100), whole(2.9, 0, 100), whole(null, 1, 9)], [7, 100, 0, 0, 0, 0, 0, 2, 1]);
  assert.deepEqual(cleanStats({ hearts: '9e999', barrier: 1e9, calm: -4, wick: 'x', pull: 2.7, gold: 5 }), { hearts: 0, barrier: 2, calm: 0, wick: 0, pull: 2 }, 'each stat from 0 to its top; an unknown key is dropped');
  assert.deepEqual(cleanStats({ calm: 1 }), { calm: 1 }, 'a stat not saved stays absent'); assert.deepEqual(cleanStats(null), {}); assert.deepEqual(cleanStats('{"hearts":2}'), {});
  const s = create(7, 3, false, [], { hearts: 'x', barrier: Infinity, calm: '2', wick: {}, pull: -1 });
  assert.deepEqual(s.st, { hearts: 0, barrier: 0, calm: 2, wick: 0, pull: 0 }, 'the sim takes only whole stats in range');
  for (const [k, v] of Object.entries(s.st)) assert.ok(Number.isInteger(v) && v >= 0 && v <= STATS[k], k);
  assert.ok(Number.isFinite(s.calm) && Number.isFinite(s.take), 'the run’s numbers stay finite');
});

test('a drawn stone covers its whole hitbox (blind players, 2026-12-01: rocks hit before the drawing touched the boat)', async () => {
  const { STONE_POINTS, stoneRadius } = await import('./looks.js?v=6');
  // The distance from the stone's centre to each edge of its outline, in units of the drawn radius.
  const inradius = Math.min(...STONE_POINTS.map((a, i) => {
    const b = STONE_POINTS[(i + 1) % STONE_POINTS.length], ex = b[0] - a[0], ey = b[1] - a[1];
    return Math.abs(a[0] * ey - a[1] * ex) / Math.hypot(ex, ey);
  }));
  assert.ok(inradius >= 1, `the outline contains a circle of the drawn radius (${inradius.toFixed(3)})`);
  // Rocks run from radius 0.028 to 0.06 of the river's width (sim.js); the page draws them at rad * unit pixels.
  for (const unit of [242, 390, 620]) for (const dpr of [1, 2, 3]) for (let rad = 0.028; rad <= 0.06; rad += 0.004) {
    const hit = rad * unit * dpr;
    assert.ok(stoneRadius(hit, dpr) * inradius >= hit, `unit ${unit}, dpr ${dpr}, rad ${rad.toFixed(3)}`);
  }
});

test('short slides back and forth finish step one, with progress to show; waiting shows none', () => {
  // Round five, 2026-12-01: a blind player's short drags left step one where it was, with no sign of progress.
  const run = practice(), { s, tutor } = run;
  let side = 1, last = 0, rose = 0, range = 0;
  for (let i = 0; i < 15 / DT && tutor.at === 0; i++) {
    range = tutor.right - tutor.left;
    takeStep(run, ({ s }) => {
      if (Math.abs(s.x - run.start) >= 0.04) side = -Math.sign(s.x - run.start);
      return run.start + side * 0.05;
    });
    const p = steerProgress(tutor);
    if (p > last) rose++;
    if (tutor.at === 0) last = p;
  }
  assert.equal(tutor.at, 1, `short slides finish step one (${s.t.toFixed(1)} s)`);
  assert.ok(range < 0.16, `the slides never spanned the old range (${range.toFixed(3)}): the total travel finished the step`);
  assert.ok(rose > 10, `the bar fills while the boat moves (${rose} rises, ${s.t.toFixed(2)} s)`);
  const idle = practice();
  for (let i = 0; i < 10 / DT; i++) takeStep(idle, stopped);
  assert.equal(steerProgress(idle.tutor), 0, 'waiting shows no progress');
  assert.equal(idle.tutor.at, 0);
});

test('no rock takes two hearts: blows come at least the grace time apart and never from the same rock', () => {
  // Round five, 2026-12-01: a blind player saw one rock take two hearts. Close pairs are two rocks in one lane, 1.6 to 2.2 s apart.
  const aims = { straight: s => s.x, careful: policies.careful, greedy: policies.greedy };
  let blows = 0, same = 0, gap = Infinity;
  for (const night of [1, 5, 12, 25, 50]) for (const gentle of [true, false]) for (const aim of Object.values(aims)) for (let seed = 1; seed <= 12; seed++) {
    const s = create(seed * 31 + night, night, false, ABILITIES); s.gentle = gentle; s.hearts = 9;
    let last = null;
    for (let i = 0; i < 60 / DT && !s.over; i++) {
      step(s, aim(s));
      const n = s.events.filter(e => e === 'hurt' || e === 'hit').length;
      assert.ok(n <= 1, 'one blow a step at most');
      if (!n || s.impact.cause === 'bank') continue;
      blows++;
      let rock = null, near = Infinity;
      for (const k of s.rocks) { const d = Math.abs(Math.hypot(s.impact.x - k.x, s.impact.y - k.y) - k.rad); if (d < near) { near = d; rock = k; } }
      if (last) { gap = Math.min(gap, s.t - last.t); if (rock === last.rock) same++; }
      last = { t: s.t, rock };
    }
  }
  assert.ok(blows > 200, `enough blows to judge (${blows})`);
  assert.equal(same, 0, 'no rock struck twice');
  assert.ok(gap >= 1.6, `the closest blows are ${gap.toFixed(3)} s apart`);
});

test('a slide toward the next ember that ends before it is laid still counts: "get in front and wait" finishes the ember step', () => {
  // Round ten, 2026-12-01: a blind player on the line "Get in front of the ember and wait" caught two embers and the step held. Embers
  // alternate sides; the player slid across early and held still, so the boat was still travelling when lay() reset the steering.
  for (const seed of [1, 7, 2026]) {
    const run = practice(seed), { s, tutor } = run;
    until(run, () => tutor.at === 1);
    let caught = 0;
    for (let n = 0; n < 2; n++) {
      const before = s.taken;
      until(run, () => tutor.at !== 1 || (!tutor.item && s.t >= tutor.ready - 0.05), stopped);
      if (tutor.at !== 1) break;
      // The flick: one move toward the far side, then the finger rests. The page sets tutor.steering only while the finger moves.
      const y = s.y + 0.9 + 0.08 * tutor.assist, c = centre(s, y), far = s.x <= c ? c + half(s, y) - 0.08 : c - half(s, y) + 0.08;
      tutor.steering = true; stepTutor(s, tutor, far);
      for (let i = 0; i < 8 / DT && s.taken === before && tutor.at === 1; i++) stepTutor(s, tutor, far);
      if (s.taken > before) caught++;
    }
    assert.equal(caught, 2, `two embers caught (seed ${seed})`);
    for (let i = 0; i < 1 / DT && tutor.at === 1; i++) stepTutor(s, tutor, s.x);
    assert.equal(tutor.at, 2, `the ember step finished (seed ${seed}, repeats ${tutor.repeats})`);
    assert.equal(tutor.repeats[1], 0);
  }
});

test('round ten words: the Turkish fixes, one name for the settings toggle, a reed line without colour, keys and readouts in both languages', async () => {
  const { tables: words } = await import('./words.js?v=37');
  const tr = words.tr, en = words.en;
  assert.equal(tr.goalStat.replace('{low}', 'can'), 'sonraki gece için +1 can');
  assert.ok(tr.riverWhat_gentle.includes('yedek bir canla') && !/kalp/.test(tr.riverWhat_gentle));
  assert.deepEqual([tr.hit_pass, tr.hit_short], ['Uzun koruma', 'Kısa koruma']);
  assert.equal(tr.pack_crash, 'Çarpışma efektleri');
  for (const key of ['hitWhat_pass', 'lampWhat_flame']) assert.ok(tr[key].endsWith('Meydan okumalarda ve sıralamalarda hep bu ayar kullanılır.'), key);
  assert.ok(!/Kaza|kaza/.test(Object.values(tr).join(' ').replace(/kazan/gi, '')), 'no "kaza" left for a crash effect');
  for (const t of [en, tr]) {
    assert.notEqual(t.setMore, t.setLess, 'round fourteen: on page 2 the settings toggle names the way back, not "More settings"');
    assert.ok(!/green|yeşil/i.test(t.brush), 'the reed line does not rely on a colour');
    for (const key of ['fuelText', 'heartsText', 'keysLine', 'keysSteer', 'touchGoDesk', 'dayMine', 'dayMineEver', 'resultBestDay', 'emptyPhoneDay']) assert.ok(t[key], key);
  }
});

// Round fourteen (a blind phone player in How to play: the flame drained while the practice waited for the first slide, and the boat sat in
// the reeds while the blue light went by): outside the lesson about fading the flame never falls, at rest or in the reeds.
test('outside the fade lesson the practice never lowers the flame', () => {
  const run = practice(2026), { s, tutor } = run;
  const start = s.light;
  until(run, () => s.t > 8, stopped, 9);
  assert.equal(tutor.at, 0, 'still waiting for the first slide');
  assert.ok(s.light >= start, `the flame held while the practice waited (${start} -> ${s.light})`);
  // Into the reeds on the shield lesson: hold far past the bank.
  for (const seed of [1, 99, 2026]) {
    const r = practice(seed);
    r.tutor.at = 5; startTutor(r.s, r.tutor);
    const lit = r.s.light;
    let brushes = 0;
    until(r, ({ s }) => s.t > 6, ({ s }) => centre(s, s.y) - 1, 7);
    for (let i = 0; i < 2 / DT; i++) { r.tutor.steering = true; stepTutor(r.s, r.tutor, centre(r.s, r.s.y) - 1); brushes += r.s.events.includes('brush'); }
    assert.ok(r.s.light >= lit, `seed ${seed}: the reeds did not dim the practice's flame (${lit} -> ${r.s.light})`);
    assert.ok(r.s.brushed, `seed ${seed}: the boat is in the reeds`);
  }
});

test('round eighteen-A: a lesson failed LESSON_CAP times counts as done (the force field looped eight times for a blind player)', () => {
  const run = practice(), { tutor } = run;
  until(run, () => tutor.at === 5);
  until(run, () => tutor.at === 6, stopped, 600);
  assert.equal(tutor.repeats[5], LESSON_CAP);
  const first = practice(), t0 = first.tutor;
  until(first, () => t0.repeats[0] === LESSON_CAP + 1, stopped, 60 * 25);
  assert.equal(t0.at, 0, 'steering is never skipped by the cap');
});

// Round eighteen-B (a reload mid-practice resumes at the lesson reached, index.html lantern-tutor-at): a practice that starts cold at any
// later lesson runs to its end with no repeat, so no lesson needs state an earlier one left behind.
test('a practice started at any later lesson runs to the end', async () => {
  const { TUTOR } = await import('./tutorial.js?v=15');
  for (let at = 1; at < TUTOR.length; at++) for (const seed of [1, 2026]) {
    const s = create(seed, 1, false, []), tutor = createTutor(); tutor.at = at; startTutor(s, tutor);
    const run = { s, tutor, start: s.x };
    until(run, () => tutor.at >= TUTOR.length);
    assert.deepEqual(tutor.repeats, TUTOR.map(() => 0), `from lesson ${at} seed ${seed}: no repeat`);
  }
});

test('playtest 2026-12-23: lessons moved on from are kept, and a second practice holds only those', () => {
  const play = only => { const s = create(5, 1, false, []), tutor = createTutor(only); startTutor(s, tutor); let lesson = null;
    if (!only) tutor.at = 1; // steering has no cap, so an idle boat starts at the embers
    const seen = new Set([tutor.at]);
    for (let i = 0; lesson !== 'done' && i < 60 * 1200; i++) { lesson = stepTutor(s, tutor, s.x); if (lesson !== 'done') seen.add(tutor.at); }
    assert.equal(lesson, 'done'); return { undone: tutor.undone, seen: [...seen] }; };
  assert.deepEqual(play(null).undone, [1, 2, 3, 4, 5], 'an idle boat has learnt none of them');
  assert.deepEqual(play([3, 5]), { undone: [3, 5], seen: [3, 5] });
});
