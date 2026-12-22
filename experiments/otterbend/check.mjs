import assert from 'node:assert/strict';
import { start, play, replay, save, choices, briefing, won } from './sim.js';
import { ask, version } from './hf/otter-hf.js';
import { bot } from './bot.js';
import { t } from './text.js';
import { seeded } from '../kit/seed.js';
assert.equal(version, '4.17.0');
assert.throws(() => play(start(), 'pelican'), /Illegal/);
for (const id of choices(start())) {
  const s = play(start(), id);
  assert.equal(s.keeper.verdict, 'refused');
  assert.equal(s.keeper.reason, 'norm:settling');
  assert.notEqual(s.keeper.action, 'feed');
  assert(choices(s).includes('backing'));
  console.log(id, s.keeper);
  const test = briefing(s, 'feed');
  test.actor.principles = [];
  assert.equal(ask(test).verdict, 'assented');
}
let runs = 0, firsts = 0;
const people = {}, results = {};
for (const policy of ['curator', 'crowds', 'luxury', 'scatter']) {
  for (const first of ['otter', 'flamingo']) {
    for (const options of [
      ...[0, 1, 2].map(park => ({ park, earned: park })), { mode: 'sandbox' },
      ...[22, 23, 24, 25].map(d => ({ mode: 'daily', date: '2026-12-' + d })),
    ]) {
      const rand = seeded('test' + runs);
      let s = start(options);
      while (s.phase !== 'end') {
        assert(s.moves.length < 180);
        const move = bot(s, policy, first, rand);
        s = play(s, move);
        if (s.moves.length === 1 && s.phase === 'counter' && s.keeper.reason === 'norm:settling') firsts++;
        if (s.phase === 'group' && s.guest.verdict === 'refused') assert.equal(choices(s).length, 2);
      }
      assert.equal(s.logs.length, s.weeks);
      assert.deepEqual(replay(JSON.parse(JSON.stringify(save(s)))), s);
      runs++;
      const key = policy + '/' + s.mode;
      const row = results[key] ??= { n: 0, won: 0, visitors: 0, cash: 0, discoveries: 0 };
      row.n++; row.won += +won(s); row.visitors += s.visitors; row.cash += s.cash; row.discoveries += s.album.length;
      for (const log of s.logs) for (const role of ['keeper', 'guest']) {
        const { verdict, reason, action, plan } = log[role];
        const count = people[role] ??= { asks: 0, refusals: 0, reasons: {}, changes: {} };
        count.asks++;
        if (verdict === 'refused') {
          assert.notEqual(plan, action);
          count.refusals++;
          count.reasons[reason] = (count.reasons[reason] || 0) + 1;
        } else if (plan !== action) {
          const key = verdict + '/' + reason;
          count.changes[key] = (count.changes[key] || 0) + 1;
        }
      }
      if (policy === 'curator' && s.mode === 'campaign') console.log(first, s.park, s.visitors, s.cash, s.album.length, won(s));
    }
  }
}
assert.equal(firsts, runs);
console.log({ finished: runs, identicalReplays: runs, openingRefusals: firsts });
console.dir(people, { depth: null });
for (const [role, count] of Object.entries(people)) {
  console.log(role, (100*count.refusals/count.asks).toFixed(1)+'% refused');
  for (const [reason, n] of Object.entries(count.reasons)) {
    assert.notEqual(t(reason),reason);
    console.log(n,t(reason));
  }
}
const all=Object.values(people).reduce((sum,p)=>sum+p.asks,0);
const no=Object.values(people).reduce((sum,p)=>sum+p.refusals,0);
console.log(no,'of',all,'refused', (100*no/all).toFixed(1)+'%');
for (const r of Object.values(results)) for (const k of ['visitors','cash','discoveries']) r[k] = Math.round(r[k] / r.n);
console.table(results);
