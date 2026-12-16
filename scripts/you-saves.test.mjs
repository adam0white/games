import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALL, backupFile, ownSaves, readBackup, resetGames, restoreGames, savedGames } from '../experiments/you/local-saves.js';
import { FORMAT } from '../experiments/kit/save-export.js';
import { FORMAT as MOVE_FORMAT, importSite, OLD, resetKey, travels } from '../experiments/kit/move.js';
import { realSave, hashGroup } from '../experiments/kit/account-sync.js';

globalThis.location ??= { origin: 'https://pocketpicnic.party' };
class Storage {
  constructor(entries) { this.values = new Map(Object.entries(entries)); }
  get length() { return this.values.size; }
  key(i) { return [...this.values.keys()][i] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, value); }
  removeItem(key) { this.values.delete(key); }
}
const original = { 'lantern-night': '3', 'lantern-tutorial': '1', 'his-word-save-v1': '{"day":2}', 'kit:lang': 'tr', 'hub:acct': '{"groups":{}}' };
const origin = new URL('../experiments/', import.meta.url);
const source = path => readFileSync(new URL(path, origin), 'utf8');

test('single and all backups include only each game’s keys and databases, including aliases', async () => {
  const local = new Storage({ ...original, 'fox:welcome': '1' });
  const groups = await savedGames(local);
  assert.deepEqual([...groups.keys()], ['word', 'lantern']);
  const all = backupFile(groups);
  assert.equal(all.game, ALL);
  assert.deepEqual(all.localStorage, { 'his-word-save-v1': '{"day":2}', 'lantern-night': '3', 'lantern-tutorial': '1' });
  assert.deepEqual(readBackup(JSON.stringify(all)), groups);
  const db = { version: 1, stores: { saves: { keyPath: null, autoIncrement: false, records: [['slot', 2]] } } };
  const withDatabases = ownSaves({ localStorage: original, indexedDB: { 'alder-quay': db, '/idbfs': db } });
  assert.deepEqual(backupFile(withDatabases, 'neighbours').indexedDB, { 'alder-quay': db });
  assert.deepEqual(backupFile(withDatabases, 'lantern').localStorage, { 'lantern-night': '3', 'lantern-tutorial': '1' });
});

test('restore validates the whole file up front and refuses to overwrite local progress', async () => {
  const local = new Storage(original);
  const one = backupFile(await savedGames(local), 'lantern');
  const malformed = [
    '',
    JSON.stringify({ ...one, game: 'word' }),
    JSON.stringify({ ...one, localStorage: { ...one.localStorage, 'kit:lang': 'en' } }),
    JSON.stringify({ ...one, localStorage: { 'lantern-night': 99 } }),
    JSON.stringify({ ...one, indexedDB: { 'lantern-data': { version: 1, stores: { x: { keyPath: null, autoIncrement: false, records: [['slot', { $: 'view', type: 'constructor', v: '' }]] } } } } }),
  ];
  for (const file of malformed) assert.throws(() => readBackup(file));
  local.setItem('lantern-night', '9');
  assert.deepEqual(await restoreGames(readBackup(JSON.stringify(one)), local), { restored: [], kept: ['lantern'] });
  assert.equal(local.getItem('lantern-night'), '9');
  const visited = new Storage({ 'lantern-tutorial': '0' });
  assert.deepEqual(await restoreGames(readBackup(JSON.stringify(one)), visited), { restored: ['lantern'], kept: [] });
  assert.equal(visited.getItem('lantern-tutorial'), '1');
});

test('reset is local and scoped, declines a changed save, and its backup restores', async () => {
  const local = new Storage(original);
  const groups = await savedGames(local), lantern = new Map([['lantern', groups.get('lantern')]]);
  const file = backupFile(lantern, 'lantern');
  assert.equal(file.format, FORMAT);
  local.setItem('lantern-night', '4');
  assert.equal(await resetGames(lantern, local), false);
  assert.equal(local.getItem('lantern-night'), '4');
  local.setItem('lantern-night', '3');
  assert.equal(await resetGames(lantern, local), true);
  assert.equal(local.getItem('lantern-night'), null);
  assert.equal(local.getItem('lantern-tutorial'), null);
  for (const key of ['his-word-save-v1', 'kit:lang', 'hub:acct']) assert.equal(local.getItem(key), original[key]);
  assert.deepEqual(await restoreGames(readBackup(JSON.stringify(file)), local), { restored: ['lantern'], kept: [] });
  assert.equal(local.getItem('lantern-night'), '3');
  assert.equal(await resetGames(await savedGames(local), local), true);
  for (const slug of ['lantern', 'word']) {
    assert.match(local.getItem(resetKey(slug)), /^[a-f\d-]{36}$/);
    assert.equal(travels(resetKey(slug)), false);
    local.removeItem(resetKey(slug));
  }
  assert.deepEqual(Object.fromEntries(local.values), { 'kit:lang': 'tr', 'hub:acct': '{"groups":{}}' });
});

test('restore and reset take only the game\'s own keys and declared databases, and Watch backups must match its version-1 schema', async () => {
  const store = (keyPath, records = []) => ({ keyPath, autoIncrement: false, records });
  const watch = { version: 1, stores: { data: store(null), info: store('id', [['slot', { id: 'slot' }]]) } };
  const backup = (game, localStorage, indexedDB = {}) => JSON.stringify({ format: FORMAT, game, localStorage, indexedDB });
  for (const key of ['pitch:v1', 'kit:lang', 'hub:acct', 'hf-lab-player', 'unknown-key', 'lantern:agent']) {
    assert.throws(() => readBackup(backup('lantern', { [key]: '1' })), key);
  }
  assert.ok(readBackup(backup('lantern', { 'lantern:set:knob_hull~def': '1', 'lantern:set:look_boatname': '1' })).has('lantern'));
  assert.throws(() => readBackup(backup('lantern', {}, { 'lantern-made-up': watch })));
  assert.throws(() => readBackup(backup('watch', {}, { 'night-watch-pages': { ...watch, version: 2 } })));
  assert.throws(() => readBackup(backup('watch', {}, { 'night-watch-pages': { ...watch, stores: { ...watch.stores, data: store('id') } } })));
  const settings = { 'hf-watch-scene-look': 'ember', 'hf-watch-scene-sound': '1' };
  assert.ok(readBackup(backup('watch', settings, { 'night-watch-pages': watch })).has('watch'));
  const local = new Storage({ ...settings, 'kit:lang': 'tr', 'unknown-key': 'keep' });
  const confirmed = await savedGames(local);
  assert.deepEqual([...confirmed.keys()], ['watch']);
  assert.equal(await resetGames(confirmed, local), true);
  assert.match(local.getItem(resetKey('watch')), /^[a-f\d-]{36}$/);
  assert.equal(local.getItem(resetKey('misc-hf-watch')), local.getItem(resetKey('watch')));
  local.removeItem(resetKey('watch'));
  local.removeItem(resetKey('misc-hf-watch'));
  assert.deepEqual(Object.fromEntries(local.values), { 'kit:lang': 'tr', 'unknown-key': 'keep' });
});

test('a backup holds all of a game\'s progress, and comes back whole after a reset', async () => {
  const saves = { 'pitch:v1': '{"level":4}', 'pitch:more': '{"rung":3,"solved":[1,2]}', 'advisors:prefs': '{}', 'defence:training:run:v1': '{"day":2}',
    'kitchen-save': '{"day":6}', 'kitchen-staffdue': '2', 'pair:me:v1': '{"n":1}', 'pair:pastwho:v1': '["a"]', 'murmur-finished-v1': '1', 'haul:finished-casual': '3' };
  const local = new Storage({ ...saves, 'kit:lang': 'tr' }), before = await savedGames(local), text = JSON.stringify(backupFile(before));
  for (const key of Object.keys(saves)) assert.ok(text.includes(`"${key}"`), `${key} is in the backup`);
  assert.equal(await resetGames(before, local), true);
  assert.deepEqual([...local.values.keys()].filter(key => !key.startsWith('hub:acct:reset:')), ['kit:lang'], 'nothing of a game is left');
  const back = await restoreGames(readBackup(text), local);
  assert.deepEqual(back.kept, []);
  for (const [key, value] of Object.entries(saves)) assert.equal(local.getItem(key), value);
});

test('reset refuses a write queued after confirmation but before the IndexedDB clear transaction', async t => {
  const rows = new Map([['slot', { night: 19 }]]);
  let inject = false;
  const transaction = (_stores, mode) => {
    if (mode === 'readwrite' && inject) {
      inject = false;
      rows.set('slot', { night: 20 });
    }
    let pending = 0, stopped = false;
    const tx = { abort() { stopped = true; tx.onabort?.(); } };
    const request = action => {
      pending++;
      const out = {};
      setImmediate(() => {
        if (stopped) return;
        out.result = action();
        out.onsuccess?.();
        if (--pending === 0) setImmediate(() => { if (!pending && !stopped) tx.oncomplete?.(); });
      });
      return out;
    };
    tx.objectStore = () => ({
      keyPath: null, autoIncrement: false, indexNames: [],
      getAllKeys: () => request(() => [...rows.keys()]),
      getAll: () => request(() => [...rows.values()]),
      count: () => request(() => rows.size),
      clear: () => request(() => rows.clear()),
    });
    return tx;
  };
  const previous = globalThis.indexedDB;
  globalThis.indexedDB = {
    cmp: (a, b) => a.localeCompare(b),
    databases: async () => [{ name: 'games-rope-v1' }],
    open: () => {
      const request = { result: { version: 1, objectStoreNames: ['pages'], close() {}, transaction } };
      queueMicrotask(() => request.onsuccess());
      return request;
    },
  };
  t.after(() => { if (previous) globalThis.indexedDB = previous; else delete globalThis.indexedDB; });
  const local = new Storage({ 'games-rope.pace': 'auto' }), confirmed = await savedGames(local);
  inject = true;
  assert.equal(await resetGames(confirmed, local), false);
  assert.deepEqual(rows.get('slot'), { night: 20 });
  assert.equal(local.getItem('games-rope.pace'), 'auto');
  assert.equal(local.getItem(resetKey('rope')), null, '9: a refused reset leaves no account mark');
  assert.equal(await resetGames(await savedGames(local), local), true);
  assert.equal(rows.size, 0);
});

test('a quota error rolls back a partially restored game so the same file can be retried', async () => {
  const local = new Storage({ 'lantern-tutorial': '0' });
  const copy = readBackup(JSON.stringify({ format: FORMAT, game: 'lantern', indexedDB: {},
    localStorage: { 'lantern-night': '3', 'lantern-tutorial': '1', 'lantern-bank': '300' } }));
  const set = local.setItem.bind(local);
  local.setItem = (key, value) => {
    if (key === 'lantern-bank') throw new DOMException('Full', 'QuotaExceededError');
    set(key, value);
  };
  await assert.rejects(restoreGames(copy, local), { name: 'QuotaExceededError' });
  assert.deepEqual(Object.fromEntries(local.values), { 'lantern-tutorial': '0' });
  local.setItem = set;
  assert.deepEqual(await restoreGames(copy, local), { restored: ['lantern'], kept: [] });
  assert.equal(local.getItem('lantern-bank'), '300');
});

test('Carbon Cabinet first-visit values are defaults for restore, sync and host migration', async () => {
  const defaults = { 'night-rubbing:save': '{"ink":"black","level":1,"unlocked":1,"sound":true}',
    'night-rubbing:more': '{"v":1,"level":1,"unlocked":1}' };
  const real = { ...defaults, 'night-rubbing:save': '{"level":3,"unlocked":3,"sound":true,"ink":"black"}' };
  const slug = 'night-rubbing', copy = { localStorage: real, indexedDB: {} }, local = new Storage(defaults);
  assert.equal((await savedGames(local)).size, 0);
  assert.equal(realSave(slug, { localStorage: defaults }), false);
  assert.equal(await hashGroup(slug, { localStorage: defaults }), await hashGroup(slug, {}));
  assert.equal(realSave(slug, { localStorage: { ...defaults, 'night-rubbing:more': '{"v":1,"level":3,"unlocked":3}' } }), true);
  assert.equal(realSave(slug, { localStorage: { ...defaults, 'night-rubbing:save': defaults['night-rubbing:save'].replace('true', 'false') } }), true);
  assert.deepEqual(await restoreGames(new Map([[slug, copy]]), local), { restored: [slug], kept: [] });
  const moved = new Storage(defaults);
  assert.deepEqual((await importSite({ format: MOVE_FORMAT, from: OLD, ...copy }, moved)).brought, [slug]);
  assert.equal(moved.getItem('night-rubbing:save'), real['night-rubbing:save']);
});

test('privacy can be read in both languages without a host link, and game metadata names the current site', () => {
  const about = source('about/index.html');
  assert.doesNotMatch(about, /(?:play|human)\.adamwhite\.work/);
  assert.match(about, /this site's game lab server/);
  assert.match(about, /sitenin oyun laboratuvarı sunucusuna/);
  assert.match(about, /Record this play[\s\S]+for the game lab/);
  assert.match(about, /180 gün/);
  for (const slug of ['lantern', 'ant-promotion', 'cinderhill', 'defence', 'exile', 'kitchen']) {
    assert.doesNotMatch(source(`${slug}/index.html`), /play\.adamwhite\.work/, slug);
  }
  assert.doesNotMatch(source('lantern/words.js'), /play\.adamwhite\.work/);
  assert.match(source('lantern/index.html'), /privacy\.href = lang\(\) === 'tr' \? '\/about\/\?lang=tr#gizlilik' : '\/about\/#privacy'/);
  assert.doesNotMatch(source('kit/move-page.js'), /play\.adamwhite\.work/);
});

test('1: file restore keeps a lesson and selected settings but can replace defaults', async () => {
  const copy = readBackup(JSON.stringify({ format: FORMAT, game: 'lantern', indexedDB: {}, localStorage: {
    'lantern-tutor-at': '3', 'lantern:set:sound': '1', 'lantern:set:lamp': 'flame',
  } }));
  const tutorial = new Storage({ 'lantern-start': '1', 'lantern-tutor-at': '1' });
  assert.deepEqual([...(await savedGames(tutorial)).keys()], ['lantern']);
  assert.deepEqual(await restoreGames(copy, tutorial), { restored: [], kept: ['lantern'] });
  assert.equal(tutorial.getItem('lantern-tutor-at'), '1');
  const settings = new Storage({ 'lantern-tutor-at': '0', 'lantern:set:sound': '0', 'lantern:set:lamp': 'band' });
  assert.ok((await savedGames(settings)).has('lantern'));
  assert.deepEqual(await restoreGames(copy, settings), { restored: ['lantern'], kept: [] });
  assert.equal(settings.getItem('lantern-tutor-at'), '3');
  assert.equal(settings.getItem('lantern:set:sound'), '0');
  assert.equal(settings.getItem('lantern:set:lamp'), 'band');
  assert.equal((await savedGames(new Storage({ 'lantern-tutor-at': '0', 'lantern:set:river~def': 'gentle' }))).size, 0);
});
