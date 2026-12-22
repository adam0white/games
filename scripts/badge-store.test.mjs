import { test } from 'node:test';
import assert from 'node:assert/strict';
import { accountGroup, splitBundle } from '../experiments/kit/account-sync.js';
import { collectSite, importSite, moveDigest, OLD, groupOf, travels } from '../experiments/kit/move.js';
import { rememberVisits } from '../experiments/all/badge-chip.js';
import { streakNext } from '../experiments/all/played.js';

// Each module instance starts with empty page memory. Only the device is shared.
const tab = name => import('../experiments/all/badge-store.js?' + name);
const award = 'hub:acct:badge:', seen = 'hub:acct:badge-seen:';
function device(t) {
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  const data = new Map(), writes = [];
  const storage = {
    get length() { return data.size; },
    key: i => [...data.keys()][i],
    getItem: k => data.get(k) ?? null,
    setItem(k, v) { writes.push(k); data.set(k, v); },
  };
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
  t.after(() => old ? Object.defineProperty(globalThis, 'localStorage', old) : delete globalThis.localStorage);
  return { data, storage, writes };
}

test('two tabs interleaving their writes leave both awards on disk without storage events', async t => {
  const { storage, data, writes } = device(t);
  const party = await tab('party'), daily = await tab('daily');
  const get = storage.getItem;
  storage.getItem = key => {
    const prior = get(key);
    if (key === award + 'club') daily.rememberBadges(['feast'], true);
    return prior;
  };
  t.mock.method(Date, 'now', () => 500);
  party.rememberBadges(['club'], true);
  storage.getItem = get;
  assert.deepEqual(Object.fromEntries(data), {
    [award + 'club']: '500', [award + 'feast']: '500', [seen + 'club']: '1', [seen + 'feast']: '1',
  });
  const next = await tab('another');
  Date.now.mock.mockImplementation(() => 300);
  next.rememberBadges(['club', 'feast'], true);
  assert.equal(writes.length, 4, 'no rewrites when the clock moves back');
  assert.deepEqual(next.observedBadges(), { earned: new Set(['club', 'feast']), seen: new Set(['club', 'feast']) });
});

test('unknown ids and damaged times cannot inflate the count or be overwritten', async t => {
  const { data, writes } = device(t);
  const page = await tab('bad');
  data.set(award + 'unknown', '3');
  data.set(seen + 'unknown', '1');
  data.set(award + 'club', '1.5');
  data.set(award + 'dish', '0');
  data.set(award + 'win', '8');
  data.set(seen + 'win', 'true');
  page.rememberBadges(['future', 'constructor', 'club', 'dish']);
  assert.deepEqual(writes, []);
  assert.deepEqual(page.observedBadges(), { earned: new Set(['win']), seen: new Set() });
});

test('blocked writes retain earned and seen evidence and retry the original time', async t => {
  const { storage, data } = device(t);
  const page = await tab('quota');
  const set = storage.setItem;
  t.mock.method(Date, 'now', () => 200);
  storage.setItem = () => { throw Error('quota'); };
  assert.equal(page.rememberBadges(['visit-7'], true), false);
  assert.deepEqual(page.observedBadges(), { earned: new Set(['visit-7']), seen: new Set(['visit-7']) });
  storage.setItem = set;
  Date.now.mock.mockImplementation(() => 300);
  assert.equal(page.rememberBadges([]), true);
  assert.equal(data.get(award + 'visit-7'), '200');
  assert.equal(data.get(seen + 'visit-7'), '1');
  data.set(award + 'dish', '100');
  const get = storage.getItem;
  storage.getItem = () => { throw Error('blocked'); };
  assert.equal(page.rememberBadges(['dish']), false);
  storage.getItem = get;
  assert.equal(page.rememberBadges([]), true);
  assert.equal(data.get(award + 'dish'), '100');
});

test('the chip records all milestones proven by either side of streakNext', t => {
  const { data } = device(t);
  for (const [last, run, goals] of [['2026-12-17', 7, [3, 7]], ['2026-12-21', 29, [3, 7, 30]], ['bad', 30, []]]) {
    data.clear();
    const before = { last, run }, next = streakNext(before, '2026-12-22');
    rememberVisits(before, next.record.run);
    assert.deepEqual([...data.keys()], goals.map(n => award + 'visit-' + n));
  }
});

test('account sync excludes both prefixes and a host move fills only missing site keys', async t => {
  const { data, storage } = device(t);
  globalThis.location = { origin: OLD };
  t.after(() => delete globalThis.location);
  data.set('hub:opened', '{"ring":10}');
  const before = await collectSite(storage);
  for (const key of [award + 'club', award + 'dish', seen + 'club']) {
    assert.equal(accountGroup(key), null);
    assert.equal(groupOf(key), 'site');
    assert.ok(travels(key, 'same-browser'));
    data.set(key, key.startsWith(seen) ? '1' : '12');
  }
  const groups = splitBundle(await collectSite(storage, { mode: 'another-device' }));
  assert.deepEqual(Object.keys(groups), ['site']);
  assert.deepEqual(Object.keys(groups.site.localStorage), ['hub:opened']);
  const payload = await collectSite(storage);
  assert.equal(await moveDigest(payload), await moveDigest(before));
  data.clear();
  data.set(award + 'club', '30');
  data.set(award + 'win', '14');
  await importSite(payload, storage);
  assert.equal(data.get(award + 'club'), '30');
  assert.equal(data.get(award + 'win'), '14');
  assert.equal(data.get(award + 'dish'), '12');
  assert.equal(data.get(seen + 'club'), '1');
});
