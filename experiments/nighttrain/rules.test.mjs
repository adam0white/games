import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mulberry32 } from '../kit/seed.js';
import { start, play, evening, reply, trust, why, yields, promisable, danger, site, open, payday, save, replay, affordable,
  lines, puzzles, done, JOBS, SKILL, BONUS, PRICE, RULES, RULES_FROM } from './sim.js';
import { suggest } from './suggest.js';
import { choose } from './bots.js';
import { standing } from './people.js';

// Hand-worked rules. Each case sets up one evening and states what must follow.
const camp = { job: 'camp' }, all = job => [0, 1, 2, 3].map(() => ({ job }));
const fresh = (over = {}, rules = 1) => { const s = start({ level: 1, seed: 2, rules }); s.crews.forEach(c => { c.streak = 0; }); return Object.assign(s, over); };

// Saves from before rules 2 (recorded from the unchanged code) replay to the very
// same state: lines won, lost and still running, puzzles, dailies, every promise,
// a bonus settled, a feast, injuries, and a promise taken for no yards.
for (const { name, save: old, state } of JSON.parse(readFileSync(new URL('./old-saves.json', import.meta.url), 'utf8'))) {
  assert.equal(old.setup.rules, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(replay(old))), state, name);
}
// A new start gets rules 2 and says so; a daily switches on one date, for everybody.
assert.equal(start().setup.rules, RULES);
assert.equal(start({ puzzle: 'rock' }).setup.rules, 2);
assert.equal(start({ day: '2026-12-25' }).setup.rules, undefined);
assert.equal(RULES_FROM, '2026-12-26');
assert.equal(start({ day: RULES_FROM }).setup.rules, 2);
assert.equal(start({ day: '2027-01-01' }).setup.rules, 2);
assert.throws(() => start({ rules: 3 }));

// Rules 1, by hand. These hold for every line begun before rules 2, and all but
// the numbers for a broken word and for the works hold under rules 2 too.
// Same setup, same line. The daily is one seed and one middle line for everybody.
assert.deepEqual(start({ level: 3, seed: 7 }), start({ level: 3, seed: 7 }));
const day = start({ day: '2026-12-22' });
assert.deepEqual(day, start({ day: '2026-12-22', level: 5, gear: 'cook', trust: [.7, .7, .7, .7] }));
assert.ok(day.setup.level >= 1 && day.setup.level <= 4);
assert.notDeepEqual(day.sky.join() + day.setup.seed, start({ day: '2026-12-23' }).sky.join() + start({ day: '2026-12-23' }).setup.seed);
assert.throws(() => start({ level: 9 }));
assert.throws(() => start({ trust: [.5, .5, .5, .95] }));

// Human Framework holds the memory: a kept word raises trust, a broken one
// lowers it further than a kept one raised it, and the order of events matters.
const base = standing(0, .5, []);
assert.ok(Math.abs(base - .5) < 1e-9);
assert.ok(Math.abs(standing(0, .5, ['k:rest']) - .55) < .01);
assert.ok(Math.abs(standing(0, .5, ['b']) - .375) < .01);
assert.ok(standing(0, .5, ['b', 'b']) < standing(0, .5, ['b']));
assert.ok(standing(0, .5, ['-0.5']) < base && standing(0, .5, ['+0.3']) > base);

// A rested gang on its own trade says yes. The same gang, five nights in, says no.
let s = fresh();
assert.equal(reply(s, 0, { job: 'track' }).verdict, 'assented');
s.crews[0].streak = 5; s.crews[0].energy = 1;
assert.notEqual(reply(s, 0, { job: 'track' }).verdict, 'assented');

// Conviction is the foreman's own. Hale will not work for a company that owes
// his gang, however it is put. Insisting never turns a refusal.
s = fresh(); s.crews[1].owed = 'rest';
for (const order of [{ job: 'bridge' }, { job: 'bridge', promise: 'pay' }, { job: 'bridge', insist: true }])
  assert.equal(reply(s, 1, order).action, 'camp', JSON.stringify(order));
// Danger: a wet bridge without lamps. Lamps remove it.
s = fresh(); s.sky[0] = 'rain';
assert.equal(danger(s, 'bridge'), true);
assert.equal(reply(s, 1, { job: 'bridge' }).action, 'camp');
assert.equal(danger({ ...s, lamps: true }, 'bridge'), false);
assert.equal(reply({ ...s, lamps: true }, 1, { job: 'bridge' }).verdict, 'assented');
assert.equal(danger(fresh({ sky: ['storm'] }), 'track'), true);

// A night off, promised and given, is a kept promise.
s = fresh(); s.crews[0].rest = true;
let n = play(s, { orders: [camp, camp, camp, camp] });
assert.equal(n.crews[0].ledger.at(-1), 'k:rest');
assert.equal(n.tally.kept, 1); assert.equal(n.crews[0].rest, false);
assert.ok(trust(n, 0) > trust(s, 0));
// Promised and not given, it is broken: they are owed, and every tent hears.
n = play(s, { orders: [{ job: 'track' }, camp, camp, camp] });
assert.equal(n.last.said[0].job, 'track');
assert.equal(n.crews[0].owed, 'rest'); assert.equal(n.tally.broken, 1);
assert.ok(n.crews[0].ledger.includes('b'));
for (const i of [1, 2, 3]) { assert.deepEqual(n.crews[i].ledger, ['-0.3']); assert.ok(trust(n, i) < .5); }
// One night in camp makes a broken rest good.
const mended = play(n, { orders: [camp, camp, camp, camp] });
assert.equal(mended.crews[0].owed, '');

// Payday is every third night. A bonus is paid if the coin is there.
assert.deepEqual([0, 1, 2, 3, 4, 5].map(payday), [false, false, true, false, false, true]);
s = fresh({ night: 2 }); s.crews[2].pay = 1; s.coin = 5;
n = play(s, { orders: all('camp') });
assert.equal(n.coin, 5 - BONUS); assert.equal(n.crews[2].ledger.at(-1), 'k:pay'); assert.equal(n.tally.kept, 1);
s.coin = 1;
n = play(s, { orders: all('camp') });
assert.equal(n.coin, 1); assert.equal(n.crews[2].owed, 'pay'); assert.equal(n.tally.broken, 1);
assert.deepEqual(n.crews[0].ledger, ['-0.3']);
// A broken bonus is settled with coin, and only when there is one to settle.
assert.equal(affordable(n, { orders: all('camp'), settle: [2] }), false);
n.coin = PRICE.settle;
assert.equal(evening(n, { orders: all('camp'), settle: [2] }).crews[2].owed, '');
assert.equal(evening(n, { orders: all('camp'), settle: [2] }).coin, 0);
assert.equal(affordable(n, { orders: all('camp'), settle: [0] }), false);
// A bonus promised on payday itself waits for the next one.
s = fresh({ night: 2 }); s.crews[0].streak = 3;
assert.equal(reply(s, 0, { job: 'track', promise: 'pay' }).verdict, 'assented');
n = play(s, { orders: [{ job: 'track', promise: 'pay' }, camp, camp, camp] });
assert.equal(n.crews[0].pay, 1); assert.equal(n.coin, s.coin); assert.equal(n.tally.kept, 0);

// When the works close, a bonus still promised is paid or broken, and the gang remembers which.
s = fresh({ night: 7 }); s.crews[2].pay = 1; s.coin = BONUS;
n = play(s, { orders: all('camp') });
assert.equal(n.outcome, 'lost'); assert.equal(n.crews[2].ledger.at(-1), 'k:pay'); assert.ok(trust(n, 2) > .5);
s.coin = 0;
n = play(s, { orders: all('camp') });
assert.equal(n.crews[2].ledger.at(-1), 'b'); assert.ok(trust(n, 2) < .5); assert.deepEqual(n.crews[0].ledger, ['-0.3']);

// An evening at a gang's fire costs nothing and they remember it.
s = fresh();
n = play(s, { orders: all('camp'), fire: 3 });
assert.equal(n.coin, s.coin); assert.ok(trust(n, 3) > trust(s, 3)); assert.equal(trust(n, 0), trust(s, 0));
assert.deepEqual(n.last.events[0], ['fire', 3]);
assert.throws(() => play(s, { orders: all('camp'), fire: 4 }));

// The works: three with the platelayers' own trade, two without, capped by rails.
s = fresh();
n = play(s, { orders: [{ job: 'track' }, { job: 'track' }, camp, camp] });
assert.equal(n.works[0].done, 5); assert.equal(n.rails, s.rails - 5);
s.rails = 1;
assert.equal(play(s, { orders: [{ job: 'track' }, camp, camp, camp] }).works[0].done, 1);
// Hauliers bring five rails, anybody else three.
s = fresh();
n = play(s, { orders: [{ job: 'haul' }, camp, camp, { job: 'haul' }] });
assert.equal(n.rails, s.rails + 8);
// Sites are fixed at dusk: work finished tonight does not spill onto the next stretch.
s = fresh(); s.works[0].done = 8; s.rails = 20;
n = play(s, { orders: [{ job: 'track' }, { job: 'track' }, camp, camp] });
assert.equal(n.works[0].done, 10); assert.equal(n.works[2].done, 0); assert.equal(n.coin, s.coin + 2);
// Rock nobody has timbered cannot be ordered cut as safe work.
s = start({ level: 2, seed: 2, rules: 1 }); s.crews.forEach(c => { c.streak = 0; });
assert.equal(site(s, 'tunnel'), -1); assert.equal(danger(s, 'tunnel'), true);
n = play(s, { orders: [camp, camp, { job: 'shore' }, camp] });
assert.equal(n.works[1].shored, true); assert.equal(danger(n, 'tunnel'), false);

// A different equally skilled job must not send the crew back to the first one.
s = start({ level: 2, seed: 1, rules: 1 });
for (const job of ['track', 'bridge', 'track']) {
  const r = reply(s, 3, { job });
  assert.equal(r.plan, job);
  assert.equal(r.action, job);
  n = play(s, { orders: [camp, camp, camp, { job }] });
  assert.equal(n.works[site(s, job)].done, 2);
}

// Bracing tonight protects tomorrow. Only buying timber protects tonight.
s = start({ level: 2, seed: 4, rules: 1 });
const cut = { job: 'tunnel', promise: 'pay' };
for (const job of ['camp', 'shore']) {
  n = play(s, { orders: [{ job }, camp, cut, camp] });
  assert.equal(n.last.said[2].hurt, true);
}
assert.equal(play(s, { orders: [camp, camp, cut, camp], buy: ['timber'] }).last.said[2].hurt, false);

// Illegal evenings are refused before anything changes.
s = fresh();
for (const move of [{ orders: [camp, camp, camp] }, { orders: all('dig') }, { orders: all('camp'), buy: ['rails', 'rails'] },
  { orders: [{ job: 'camp', insist: true }, camp, camp, camp] }, { orders: all('tunnel') }])
  assert.equal(affordable(s, move), false, JSON.stringify(move));
assert.equal(affordable({ ...s, coin: 1 }, { orders: all('camp'), buy: ['rails'] }), false);
assert.throws(() => play({ ...s, outcome: 'won' }, { orders: all('camp') }));

// A save is the setup and the moves, and replays to the same line.
n = play(play(fresh(), { orders: all('camp'), fire: 1 }), { orders: [{ job: 'track' }, camp, camp, { job: 'haul' }], buy: ['rails'] });
const saved = JSON.parse(JSON.stringify(save(n)));
assert.deepEqual(Object.keys(saved), ['v', 'setup', 'moves']);
assert.throws(() => replay({ v: 2, moves: [] }));
assert.deepEqual(replay(save(start())), start());

// Rules 2. Each crew's yes follows trust and tiredness.
const says = (streak, faith, promise = '', pay = 0) => {
  const s = fresh({}, 2), c = s.crews[0];
  Object.assign(c, { streak, energy: Math.max(1, 5 - streak), pay });
  return reply(s, 0, { job: 'track', ...(promise && { promise }) }, { faith }).verdict === 'assented';
};
// Two nights in a row for a fair boss, three for one they trust.
assert.deepEqual([0, 1, 2, 3].map(n => says(n, .5)), [true, true, false, false]);
assert.deepEqual([0, 1, 2, 3].map(n => says(n, .58)), [true, true, true, false]);
// A bonus buys the next night, once: not again until it is paid, not from a tired
// crew, and not from a crew that has stopped believing you.
assert.deepEqual([2, 3, 4, 5].map(n => says(n, .5, 'pay')), [true, true, false, false]);
assert.deepEqual([2, 3].map(n => says(n, .5, 'pay', 1)), [false, false]);
assert.equal(says(2, .38, 'pay'), false);
// A promised night off carries them further than coin.
assert.deepEqual([2, 3, 4, 5].map(n => says(n, .5, 'rest')), [true, true, true, false]);
// A night off that was kept is worth more to them than a bonus that was paid.
assert.ok(standing(0, .5, ['k:rest'], 2) - .5 > 3 * (standing(0, .5, ['k:pay'], 2) - .5));
assert.ok(standing(0, .5, ['k:pay'], 2) > .5);

// A broken word changes what the other crews answer the next night.
s = fresh({}, 2); s.crews[0].rest = true;
Object.assign(s.crews[2], { streak: 1, energy: 4 }); Object.assign(s.crews[3], { streak: 1, energy: 4, ledger: ['k:rest'] });
const nextNight = first => play(s, { orders: [first, camp, { job: 'track' }, { job: 'haul' }] });
const kept = nextNight(camp), broken = nextNight({ job: 'track' });
assert.equal(broken.crews[0].owed, 'rest');
const coinAsk = { job: 'track', promise: 'pay' };
assert.equal(reply(kept, 2, coinAsk).verdict, 'assented');      // a bonus still works
assert.notEqual(reply(broken, 2, coinAsk).verdict, 'assented'); // and now it does not
assert.equal(why(broken, 2, coinAsk), 'trust');
assert.equal(reply(kept, 3, { job: 'haul' }).verdict, 'assented');
assert.notEqual(reply(broken, 3, { job: 'haul' }).verdict, 'assented');

// Work that would do nothing: they turn back and rest, and no promise is booked.
s = fresh({}, 2); s.works[0].done = s.works[0].need - 3; s.crews[1].streak = 2; s.crews[1].energy = 3;
n = play(s, { orders: [{ job: 'track' }, coinAsk, camp, camp] });
assert.deepEqual([n.last.said[1].job, n.last.said[1].out, n.last.said[1].idle], ['camp', 0, 'full']);
assert.equal(n.crews[1].pay, 0); assert.equal(n.crews[1].streak, 0);
assert.ok(!n.last.events.some(e => e[0] === 'promised'));
assert.deepEqual(yields(s, [{ job: 'track' }, coinAsk, camp, camp])[1].track, { adds: 0, idle: 'full' });
assert.deepEqual(yields(s, [camp, coinAsk, camp, camp])[1].track, { adds: 2, idle: '' });
assert.deepEqual(yields({ ...s, rails: 0 }, all('camp'))[0].track, { adds: 0, idle: 'rails' });
assert.deepEqual(yields({ ...s, rails: 0 }, [camp, camp, camp, { job: 'track' }])[3].haul, { adds: 5, idle: '' });
s = start({ level: 2, seed: 2 }); s.crews.forEach(c => { c.streak = 0; });
assert.deepEqual(yields(s, [{ job: 'shore' }, camp, camp, camp])[1].shore, { adds: 0, idle: 'braced' });

// The last night has no tomorrow, and no later payday.
s = fresh({}, 2); s.night = s.nights - 1; s.coin = 3;
const lastRest = [{ job: 'track', promise: 'rest' }, camp, camp, camp];
assert.equal(promisable(s, 'rest'), false); assert.equal(affordable(s, { orders: lastRest }), false);
assert.throws(() => play(s, { orders: lastRest }));
assert.equal(affordable({ ...s, night: s.nights - 2 }, { orders: lastRest }), true);
assert.equal(promisable(s, 'pay'), true); assert.equal(promisable(s, 'pay', 1), false);
assert.equal(affordable(s, { orders: [coinAsk, camp, camp, camp] }), true);
assert.equal(affordable(s, { orders: [coinAsk, coinAsk, camp, camp] }), false);
assert.equal(affordable(s, { orders: [coinAsk, camp, camp, camp], buy: ['rails'] }), false);

// Random evenings under rules 2. The preview is what the night does; the plan at
// dusk never keeps a useless job while a useful one is open; every no has one
// reason, and taking that reason away turns it into a yes; saves replay.
const uselessHaul = (s, orders, i) => s.rails + orders.slice(0, i).filter(o => o.job === 'haul').length * 3
  >= s.works.reduce((sum, w) => sum + (w.kind === 'plain' ? Math.max(0, w.need - w.done) : 0), 0);
const seen = {};
let noes = 0, one = 0;
for (let seed = 1; seed <= 24; seed++) {
  const random = mulberry32(seed), roll = list => list[Math.floor(random() * list.length)];
  let s = start({ level: seed % 6, seed });
  while (!s.outcome) {
    const plan = suggest(s, s.moves.at(-1)?.orders), row = yields(s, plan);
    plan.forEach(({ job }, i) => {
      const c = s.crews[i];
      if (c.hurt || c.rest || c.owed === 'rest') return assert.equal(job, 'camp');
      if (job !== 'camp') return assert.ok(row[i][job].adds, `${seed}/${s.night}: crew ${i} keeps ${job} for nothing`);
      for (const other of JOBS) if (other !== 'camp' && !danger(s, other) && row[i][other].adds)
        assert.ok(other === 'haul' && uselessHaul(s, plan, i), `${seed}/${s.night}: crew ${i} rests, ${other} is useful`);
    });
    const orders = s.crews.map(() => {
      const job = roll(JOBS.filter(job => job === 'camp' || open(s, job)));
      return job === 'camp' ? { job } : { job, ...roll([{}, {}, { promise: 'pay' }, { promise: 'rest' }, { insist: true }]) };
    });
    if (!affordable(s, { orders })) orders.forEach(o => { delete o.promise; });
    const told = yields(s, orders), next = play(s, { orders });
    next.last.said.forEach((r, i) => {
      const { adds, idle } = r.verdict === 'hurt' ? { adds: 0 } : told[i][r.action];
      if (r.hurt) return;
      assert.equal(r.out, adds, `${seed}/${s.night}: crew ${i} ${r.action}`);
      assert.equal(r.idle || '', idle || '');
      if (!r.out) assert.ok(!next.last.events.some(e => e[0] === 'promised' && e[1] === i));
      const fact = why(s, i, orders[i]);
      seen[fact] = (seen[fact] || 0) + 1;
      if (r.verdict === 'assented') return assert.equal(fact, '');
      if (fact === 'hurt') return;
      const c = s.crews[i], facts = { owed: [c.owed, { owed: false }], risk: [danger(s, orders[i].job), { danger: false }],
        unpaid: [c.pay, { unpaid: 0 }], trust: [trust(s, i) < .5, { faith: .5 }], shaken: [c.scare, { scare: 0 }],
        tired: [c.streak || c.energy < 5, { streak: 0, energy: 5 }] };
      assert.ok(facts[fact][0], `${seed}/${s.night}: "${fact}" is not true of crew ${i}`);
      const alone = reply(s, i, orders[i], facts[fact][1]).verdict === 'assented';
      noes++; if (alone) one++;
      // When no single fact flips it, all of them together must.
      else assert.equal(reply(s, i, orders[i], Object.assign({}, ...Object.values(facts).filter(f => f[0]).map(f => f[1]))).verdict, 'assented');
    });
    s = next;
  }
  assert.equal(JSON.stringify(replay(JSON.parse(JSON.stringify(save(s))))), JSON.stringify(s));
}
for (const fact of ['', 'tired', 'trust', 'unpaid', 'risk', 'owed', 'shaken']) assert.ok(seen[fact], 'never seen: ' + (fact || 'yes'));
// In the wild games above, full of broken words, one fact alone explains three noes in four and
// the rest have two or more. In the games a first player has, one fact explains nearly every no.
assert.ok(one / noes > .7, `one fact explains ${one} of ${noes}`);
let met = 0, plain = 0;
const lifts = { owed: { owed: false }, risk: { danger: false }, unpaid: { unpaid: 0 }, trust: { faith: .5 }, shaken: { scare: 0 }, tired: { streak: 0, energy: 5 } };
for (const bot of ['habit', 'careful']) for (let seed = 1; seed <= 12; seed++) {
  let s = start({ level: seed % 6, seed });
  while (!s.outcome) {
    for (const [i, order] of suggest(s, s.moves.at(-1)?.orders).entries()) for (const promise of ['', 'pay']) {
      if (order.job === 'camp') continue;
      const ask = { ...order, ...(promise && { promise }) }, fact = why(s, i, ask);
      if (!fact) continue;
      met++; if (reply(s, i, ask, lifts[fact]).verdict === 'assented') plain++;
    }
    s = play(s, choose(s, bot));
  }
}
assert.ok(plain / met > .95, `one fact explains ${plain} of ${met}`);
console.log(`one fact explains ${plain} of ${met} noes in ordinary play, ${one} of ${noes} in wild play`);

// Each puzzle has a clean solution under its rules, even without visits. Sending
// everyone straight to the track fails. The orders are in the order on the page.
const track = { job: 'track' }, bridge = { job: 'bridge' }, tunnel = { job: 'tunnel' }, haul = { job: 'haul' };
const bonus = order => ({ ...order, promise: 'pay' }), off = order => ({ ...order, promise: 'rest' });
const span = { orders: [bridge, bonus(bridge), bridge, bridge] };
for (const [rules, puzzle, moves] of [
  [1, 'delivery', [{ orders: [track, haul, bonus(track), track] }]],
  [1, 'downpour', [span, { orders: [track, camp, bonus(track), track] }]],
  [1, 'rock', [{ orders: [track, track, tunnel, bonus(track)], buy: ['timber'] },
    { orders: [bonus(tunnel), tunnel, tunnel, camp] }]],
  [1, 'crossing', [span, { orders: [track, { job: 'shore', promise: 'rest' }, bonus(track), track], buy: ['rails'] },
    { orders: [tunnel, camp, { ...tunnel, promise: 'rest' }, tunnel] }]],
  [2, 'delivery', [{ orders: [track, haul, bonus(track), track] }]],
  [2, 'delivery', [{ orders: [track, track, camp, track], buy: ['rails'] }]],
  [2, 'downpour', [{ orders: [track, off(bridge), off(bridge), bridge] }, { orders: [track, camp, camp, track] }]],
  [2, 'rock', [{ orders: [bonus(track), track, tunnel, off(track)], buy: ['timber'] }, { orders: [camp, tunnel, tunnel, camp] }]],
  [2, 'crossing', [{ orders: [track, off(bridge), off(bridge), bridge] }, { orders: [track, camp, camp, track], buy: ['rails'] },
    { orders: [camp, tunnel, tunnel, bonus(tunnel)], buy: ['timber'] }]],
]) {
  const root = start({ puzzle, rules });
  const solved = moves.reduce(play, root);
  assert.equal(solved.outcome, 'won', puzzle);
  assert.equal(solved.tally.broken + solved.tally.pushed + solved.tally.hurt, 0);
  assert.deepEqual(replay(JSON.parse(JSON.stringify(save(solved)))), solved);
  let missed = root;
  while (!missed.outcome) missed = play(missed, { orders: all(site(missed, 'track') < 0 ? 'camp' : 'track') });
  assert.equal(missed.outcome, 'lost');
}
console.log('rules ok');
