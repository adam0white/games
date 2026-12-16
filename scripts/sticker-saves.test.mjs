import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { gzipSync } from 'node:zlib';

const pages = new URL('../experiments/', import.meta.url);
registerHooks({ resolve(specifier, context, next) {
  return next(specifier.startsWith('/') ? new URL('.' + specifier, pages).href : specifier, context);
} });
const { stickerSaves } = await import('../experiments/party/stickers.js');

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
