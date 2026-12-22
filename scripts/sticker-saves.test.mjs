import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { gzipSync } from 'node:zlib';

const pages = new URL('../experiments/', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('/') ? new URL('.' + specifier, pages).href : specifier, context);
} });
const { stickerSaves } = await import('../experiments/party/stickers.js');
const { storyEvidence } = await import('../experiments/all/badge-sheet.js');

function databases(t, data) {
  const request = result => {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  };
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: {
    databases: async () => Object.keys(data).map(name => ({ name })),
    open(name) {
      assert.ok(Object.hasOwn(data, name), 'a sticker read cannot create a database');
      return request({
        close() {},
        transaction: (store, mode) => {
          assert.equal(mode, 'readonly');
          assert.ok(Object.hasOwn(data[name], store));
          const values = data[name][store];
          return { objectStore: () => ({
            get: key => request(values[key]), getAll: () => request(Object.values(values)), count: () => request(Object.keys(values).length),
          }) };
        },
      });
    },
  } });
  t.after(() => delete globalThis.indexedDB);
}

test('Rope and Stairwell autosaves require a move or a completed run', async t => {
  const climb = { v: 3, inputs: [], over: false, season: { history: [] } };
  const rope = { text: JSON.stringify(climb), state: { form: 'json', bytes: '' } };
  const world = { inputs: [], phase: 'morning' };
  const week = { revision: '1', save: { format: 'stairwell-save/1', state: { world } } };
  databases(t, {
    'games-rope-v1': { pages: { 'games-rope.save.v3': rope } },
    'stairwell-native-notebook': { notebook: { week } },
  });
  assert.deepEqual(await stickerSaves(), []);
  climb.season.history.push({ climbNo: 1, facts: {} });
  rope.text = JSON.stringify(climb);
  world.inputs.push({ action: 'talk' });
  assert.deepEqual((await stickerSaves()).sort(), ['rope', 'stairwell']);
  world.inputs.length = 0;
  world.phase = 'end';
  assert.deepEqual((await stickerSaves()).sort(), ['rope', 'stairwell']);
});

test('a legacy Night Watch chronicle earns a sticker only after play', async t => {
  const id = 'c:auto';
  const info = { [id]: { id, chronicle: 'c', kind: 'auto', year: 1, when: 'winter, dusk before the first night' } };
  const save = { state: { phase: 'dusk' }, log: [{ m: 0, i: { k: 'start' } }] };
  const data = { [id]: new Blob([gzipSync(JSON.stringify(save))]) };
  databases(t, { 'night-watch': { info, data } });
  assert.deepEqual(await stickerSaves(), []);
  save.log.push({ m: 0, i: { k: 'post', watcher: 'a', post: 'gate' } });
  data[id] = new Blob([gzipSync(JSON.stringify(save))]);
  assert.deepEqual(await stickerSaves(), ['watch']);
});

test('badges find older endings beside newer progress in the read-only story databases', async t => {
  const book = phase => ({ record: { host: { state: { phase }, inputs: [{}] } } });
  databases(t, {
    'pass-journal': { head: { kitchen: book('start'), closing: book('end') } },
    'murmur-week': { week: { first: JSON.stringify({ host: { inputs: [{ kind: 'say' }] } }), second: JSON.stringify({ host: { phase: 'end' } }) } },
    'night-watch-pages': { info: { a: { year: 2, when: 'the thaw' } } },
    'games-rope-v1': { pages: { 'games-rope.save.v3': { text: JSON.stringify({ over: true, season: { over: false } }) } } },
    'stairwell-native-notebook': { notebook: { week: { save: { state: { world: { phase: 'end' } } } } } },
  });
  const { played, endings } = await storyEvidence();
  assert.deepEqual(played.sort(), ['murmur', 'pass', 'rope', 'stairwell', 'watch']);
  assert.deepEqual(endings.sort(), ['murmur', 'pass', 'stairwell']);
  assert.deepEqual((await stickerSaves()).sort(), played);
});

test('failed reads keep only affected previous evidence, and successful empty scans clear it', async t => {
  const previous = { played: ['murmur', 'pass'], endings: ['pass'] };
  databases(t, { 'pass-journal': {} }); // head store unavailable, Murmur database gone
  assert.deepEqual(await storyEvidence(previous), { played: ['pass'], endings: ['pass'] });
  indexedDB.databases = async () => { throw Error('blocked'); };
  assert.deepEqual(await storyEvidence(previous), previous);
  indexedDB.databases = async () => [];
  assert.deepEqual(await storyEvidence(previous), { played: [], endings: [] });
});

test('a stalled open or read keeps just its own evidence and closes even a late connection', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const previous = { played: ['murmur', 'pass', 'watch'], endings: ['pass', 'watch'] };
  databases(t, {
    'games-rope-v1': { pages: { 'games-rope.save.v3': '{"over":true,"season":{"over":true}}' } },
    'pass-journal': {}, 'murmur-week': {},
  });
  const open = indexedDB.open, late = {};
  let closed = 0;
  indexedDB.open = name => {
    if (name === 'pass-journal') return late;
    if (name !== 'murmur-week') return open(name);
    const req = { result: {
      transaction: () => ({ objectStore: () => ({ getAll: () => ({}) }) }),
      close() { closed++; },
    } };
    queueMicrotask(() => req.onsuccess());
    return req;
  };
  const scan = storyEvidence(previous);
  await new Promise(resolve => setImmediate(resolve));
  t.mock.timers.tick(1999);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(closed, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(await scan, { played: ['murmur', 'pass', 'rope'], endings: ['pass', 'rope'] });
  assert.equal(closed, 1);
  late.result = { close() { closed++; }, transaction() { assert.fail('late reads must not start'); } };
  late.onsuccess();
  assert.equal(closed, 2);
  indexedDB.databases = async () => [];
  assert.deepEqual(await storyEvidence(previous), { played: [], endings: [] });
});

test('a stalled database enumeration keeps all previous evidence and never starts late reads', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  databases(t, {});
  const list = Promise.withResolvers();
  indexedDB.databases = () => list.promise;
  const previous = { played: ['rope'], endings: ['rope'] };
  const scan = storyEvidence(previous);
  t.mock.timers.tick(2000);
  assert.deepEqual(await scan, previous);
  let opened = false;
  indexedDB.open = () => { opened = true; };
  list.resolve([{ name: 'games-rope-v1' }]);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(opened, false);
});
