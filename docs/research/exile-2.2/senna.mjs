// One household. Both mornings use the same seed, route and trade.
// Only the time of the repurchase differs. No forced decisions or edits.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { choose, move, settle, replay } from '../../../experiments/exile/hf/playback.js';
import { checkpoint } from '../../../experiments/exile/hf/kernel.js';
import { forSeat } from '../../../experiments/exile/hf/host.js';
import { schedule } from '../../../experiments/exile/frontier/wayfarers.js';
import { recipeQuote } from '../../../experiments/exile/frontier/progress.js';
import { PLACES, siteAt, bearing, distance } from '../../../experiments/exile/frontier/valley.js';
import { lotQuote } from '../../../experiments/exile/frontier/economy.js';
import { clockText } from '../../../experiments/exile/frontier/mechanics.js';
import { exported, readJourney } from '../../../experiments/exile/frontier/record.js';

const stopEarly = process.argv.includes('--morning');
const end = stopEarly ? 190 : 4000;
const save = process.argv.includes('--saves');
const post = w => checkpoint(w, () => null).h.posts['carrier-joiner'];
const find = (w, job) => w.carriers.find(c => c.trade === job);

async function day(buy) {
  const s = settle({ seed: 135, difficulty: 'hearth', lived: true });
  const { w, record } = s, p = w.players.p1;
  const until = t => move(s, t - w.tick, { yaw: 1.107 });
  async function trade(side, price) {
    const view = forSeat(w, 'p1'), actor = view.players.p1;
    const terms = lotQuote(view, actor, siteAt(actor), 'salve', side, 1);
    assert.equal(terms.price, price);
    assert.equal((await choose(s, terms)).ok, true);
  }

  move(s, 25, { x: 1, z: -.5, yaw: 1.107 });
  assert.equal(clockText(w), '08:06');
  await trade('sell', 11);
  const receipts = [];
  let purchase;
  for (const tick of [42, 63, 84, 126, 188, 190]) {
    until(tick);
    if (tick === buy) {
      purchase = clockText(w);
      await trade('buy', 17);
    }
    if ([63, 126, 188].includes(tick)) {
      const { refused, loaded } = post(w), seller = find(w, 'joiner');
      receipts.push({ time: clockText(w), refused, paid: 54 - seller.coin, load: loaded?.id });
    }
  }

  const board = forSeat(w, 'p1'), visitor = board.players.p1;
  const seller = find(board, 'joiner');
  const { close, canLearn, who, need, next, price, meters } = schedule(board, seller, visitor);
  assert.ok(close && canLearn);
  assert.equal(who.name, 'Senna');
  assert.equal(PLACES[next].name, buy === 42 ? 'Lambing Hill' : 'Bell Ferry');
  assert.equal(p.bag.coin, 9);
  assert.equal(p.bag.salve, 1);
  const lesson = {
    time: clockText(w), site: PLACES[next].name, road: Math.round(meters), stayClose: need,
    pack: [seller.count, seller.key], ask: price,
  };
  assert.deepEqual([lesson.road, need, ...lesson.pack, price], buy === 42
    ? [80, 52, 2, 'salve', 23] : [42, 27, 2, 'wood', 5]);
  assert.deepEqual(receipts.map(r => r.paid), buy === 42 ? [36, 36, 36] : [0, 0, 8]);
  const start = { position: [p.x, p.z], pack: { ...p.bag } };
  const morning = exported(w, record);
  const copy = await replay(readJourney(morning), async () => {});
  assert.equal(exported(copy.w, copy.record), morning);
  assert.deepEqual(post(copy.w), post(w));
  assert.deepEqual(find(copy.w, 'joiner'), find(w, 'joiner'));
  const later = [];
  if (!stopEarly) {
    // Do not buy from either workshop or join a walk. Read receipts
    // from the authority, including facts that the traveller cannot see.
    for (const tick of [1200, 1620, 2080, 3820, end]) {
      until(tick);
      const a = find(w, 'joiner'), b = find(w, 'cobbler');
      later.push({
        time: clockText(w), hill: w.market.hill.salve,
        joiner: a.receipt, cobbler: b.receipt,
      });
    }
  }
  const actions = record.moves.filter(([n]) => !n);
  const steps = record.moves.flatMap(([n, ...row]) => Array(n).fill(row));
  const same = { actions, steps, start, position: [p.x, p.z], tick: w.tick };
  return { same, morning, observed: { purchase, receipts, lesson, later } };
}

// Sample only the visible joiner's position, once per second. Keep the
// heading fixed and choose between the eight keyboard directions and rest.
async function follow(morning, yaw, expected) {
  const session = await replay(readJourney(morning), async () => {});
  const { w, record } = session, p = w.players.p1;
  const lesson = { kind: 'road', id: 'joiner', day: 1, action: 'learn' };
  const lock = () => recipeQuote(w, p, 'hingeAxe').lock;
  assert.equal(lock(), 'Walk with the joiner');
  assert.equal((await choose(session, lesson)).ok, true);
  let previousXP = p.xp, previousDistance = 0;
  while (p.trek && w.tick < 2100) {
    const board = forSeat(w, 'p1'), me = board.players.p1;
    const { at } = schedule(board, find(board, 'joiner'), me);
    const angle = yaw + Math.round((bearing(me, at) - yaw) / (Math.PI / 4)) * (Math.PI / 4);
    const input = distance(me, at) > 4.5 ? { x: Math.sin(angle), z: -Math.cos(angle), yaw } : { yaw };
    previousXP = p.xp;
    previousDistance = Math.floor(p.trek.walked);
    move(session, 20 - w.tick % 20, input);
  }
  assert.equal(p.trek, null);
  const teacher = find(w, 'joiner'), badge = p.patterns.joiner;
  const sales = teacher.receipt;
  const remarks = w.events.filter(e => e.kind === 'lesson' && e.text.startsWith('Senna ·'));
  const result = {
    arrival: clockText(w), destination: sales.site, sale: sales.earned, heard: remarks.length,
    credited: badge?.meters ?? previousDistance, earned: p.xp - previousXP, total: p.xp,
  };
  assert.deepEqual(result, expected);
  assert.equal(p.bag.iron, 0);
  assert.equal(recipeQuote(w, p, 'hingeAxe').cost.iron, 1);
  if (expected.earned) {
    assert.equal(badge?.name, 'Senna');
    assert.equal(badge.site, sales.site);
    assert.equal(lock(), '');
  } else {
    assert.equal(badge, undefined);
    assert.equal(lock(), 'Walk with the joiner');
  }
  const body = exported(w, record), restored = await replay(readJourney(body), async () => {});
  assert.equal(exported(restored.w, restored.record), body);
  return result;
}

const early = await day(42), late = await day(84);
assert.deepEqual(early.same, late.same);
assert.equal(late.same.steps.length, end);
assert.equal(late.same.actions.length, 2);
if (save) {
  const dir = 'senna-135';
  mkdirSync(dir, { mode: 0o700 });
  for (const [name, run] of [['hill-0810', early], ['ferry-0820', late]]) {
    writeFileSync(join(dir, 'senna-' + name + '.json'), run.morning, { flag: 'wx', mode: 0o600 });
  }
}
for (const run of [early, late]) console.log(JSON.stringify(run.observed));

if (process.argv.includes('--walk')) {
  const hill = await follow(early.morning, 1.107, {
    arrival: '16:00', destination: 'hill', sale: 50, heard: 2, credited: 80, earned: 22, total: 32,
  });
  const ferry = await follow(late.morning, Math.PI / 2, {
    arrival: '14:28', destination: 'crossing', sale: 12, heard: 2, credited: 41, earned: 22, total: 32,
  });
  const missed = await follow(late.morning, 1.107, {
    arrival: '14:28', destination: 'crossing', sale: 12, heard: 1, credited: 20, earned: 0, total: 2,
  });
  console.log(JSON.stringify({ hill, ferry, missed }));
}
