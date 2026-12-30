import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { encodeBody, hashGroup, RECORD } from '../experiments/kit/account-sync.js';
import { applyGroup, syncAccount } from '../experiments/kit/account.js';
import { FORMAT, importSite, OLD, resetKey } from '../experiments/kit/move.js';
import { backupFile, moveBackupOptions, readBackup, resetGames, savedGames, selectMoveBackup } from '../experiments/you/local-saves.js';

const site = new URL('../experiments/', import.meta.url);
const stub = source => 'data:text/javascript,' + encodeURIComponent(source);
const visual = {
  '/all/top.js': stub('export const topBar = () => ({ draw() {} });'),
  '/you/offline.js': stub('export const offlineLine = () => "Offline";'),
  '/all/site.js': stub('export const privacyHref = () => "/about/"; export const siteName = () => "Pocket Picnic Party";'),
  '/today/art.js': stub('export const artFrame = doc => doc.createElement("span"); export function fillArt() {}'),
};
registerHooks({ resolve(spec, context, next) {
  if (spec.startsWith('/')) return { url: visual[spec] ?? new URL(spec.slice(1), site).href, shortCircuit: true };
  return next(spec, context);
} });

class Storage {
  constructor(entries = {}) { this.values = new Map(Object.entries(entries)); }
  get length() { return this.values.size; }
  key(i) { return [...this.values.keys()][i] ?? null; }
  getItem(key) { return this.values.get(key) ?? null; }
  setItem(key, value) { this.values.set(key, String(value)); }
  removeItem(key) { this.values.delete(key); }
}
class Element {
  constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.handlers = {}; this.classList = { add() {} }; }
  append(...children) { this.children.push(...children); }
  replaceChildren() { this.children = []; }
  get lastChild() { return this.children.at(-1); }
  addEventListener(kind, fn) { this.handlers[kind] = fn; }
  click() { return this.handlers.click?.(); }
  showModal() { this.open = true; }
  close() { this.open = false; }
  remove() {}
  focus() {}
}
const db = (version, stores) => ({ version, stores });
const store = (keyPath, records = []) => ({ keyPath, autoIncrement: false, records: new Map(records) });
const copy = (keyPath, records) => ({ keyPath, autoIncrement: false, records });
function fakeIDB(databases) {
  const idb = {
    databases: async () => Object.keys(databases).map(name => ({ name })),
    cmp: (a, b) => String(a).localeCompare(String(b)),
    open(name) {
      const request = {};
      const open = () => {
        const { version, stores } = databases[name];
        request.result = { version, objectStoreNames: Object.assign(Object.keys(stores), { contains: key => key in stores }),
          close() {}, transaction(names, mode) {
            idb.beforeTransaction?.(name, mode);
            let pending = 0, stopped = false;
            const tx = { abort() { stopped = true; this.onabort?.(); } };
            const queue = run => {
              pending++;
              const req = {};
              setImmediate(() => {
                if (stopped) return;
                req.result = run();
                req.onsuccess?.();
                if (--pending === 0) setImmediate(() => { if (!pending && !stopped) tx.oncomplete?.(); });
              });
              return req;
            };
            tx.objectStore = key => {
              const shape = stores[key], rows = shape.records;
              return { ...shape, indexNames: [], getAllKeys: () => queue(() => [...rows.keys()]),
                getAll: () => queue(() => [...rows.values()]), count: () => queue(() => rows.size),
                put: (v, k) => queue(() => rows.set(k ?? v[shape.keyPath], v)),
                add: (v, k) => queue(() => rows.set(k ?? v[shape.keyPath], v)), clear: () => queue(() => rows.clear()) };
            };
            return tx;
          } };
        request.onsuccess();
      };
      queueMicrotask(() => { if (!idb.pauseOpen?.(name, open)) open(); });
      return request;
    },
  };
  return idb;
}
const until = async predicate => {
  // A deadline, not a count of turns: on a busy runner the unzip takes more turns than any fixed count.
  for (const end = performance.now() + 10_000; performance.now() < end;) { if (predicate()) return; await tick(); }
  assert.fail('The page did not finish updating');
};
function setup(t, { data = {}, databases = {}, lookup = null, search = '' } = {}) {
  const nodes = new Map(), requests = [];
  const get = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
  get('backup-all').disabled = get('reset-all').disabled = true;
  get('local-retry').firstElementChild = new Element('p');
  const window = new Element();
  window.PublicKeyCredential = function () {};
  const document = {
    getElementById: get, createElement: tag => new Element(tag), createTextNode: text => text,
    documentElement: {}, body: new Element('body'), querySelectorAll: () => [],
  };
  let download;
  t.mock.method(URL, 'createObjectURL', blob => { download = blob; return 'blob:test'; });
  t.mock.method(URL, 'revokeObjectURL', () => {});
  const timeout = globalThis.setTimeout;
  t.mock.method(globalThis, 'setTimeout', (fn, ms, ...args) => timeout(fn, ms === 60_000 ? 0 : ms, ...args));
  const storage = new Storage(data);
  const setGlobal = (key, value) => {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value, writable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, key, previous) : delete globalThis[key]);
  };
  const indexedDB = fakeIDB(databases);
  for (const [key, value] of Object.entries({ document, window, indexedDB, localStorage: storage, navigator: { language: 'en', credentials: { create() {} } },
    location: { origin: 'https://pocketpicnic.party', hostname: 'pocketpicnic.party', search },
    fetch: async (path, init) => {
      requests.push(path);
      if (path === '/kit/games.json') return Response.json({ games: [{ slug: 'rope', name: 'Rope' }, { slug: 'murmur', name: 'The Two Voices' }] });
      assert.ok(lookup, 'guest must make no account request');
      return lookup(path, init);
    },
  })) setGlobal(key, value);
  const run = () => import(new URL('you/you.js?case=' + encodeURIComponent(t.name), site));
  const row = slug => get('local-games').children.find(li => li.dataset.slug === slug);
  const file = () => download?.text().then(JSON.parse);
  return { get, storage, indexedDB, row, file, run, requests };
}
const lantern = { 'lantern-night': '3' };
const rope = n => db(1, { pages: store(null, [['slot', { night: n }]]) });
const murmur = {
  'murmur-week': db(1, { week: store(null, [['slot', 1]]) }),
  'murmur-source-archives': db(1, { 'full-sources': store('revision', [['r1', { revision: 'r1' }]]) }),
};
const archiveSaves = {
  'commonstead-native-current': db(2, { current: store(null, [['slot', 1]]), admission: store(null) }),
  valley: db(1, { volumes: store(null, [['slot', 1]]) }),
};

for (const cached of [true, false]) test(`local saves render with the ${cached ? 'previous' : 'current'} household helper`, async t => {
  if (cached) {
    // Load the controls again against the earlier module interface.
    const controls = new URL('you/save-controls.js?cached', site).href;
    const helper = stub(`export { downloadSave } from '${new URL('kit/save-export.js', site)}';`);
    const hook = registerHooks({ resolve(id, context, next) {
      if (id === '/you/save-controls.js') return { url: controls, shortCircuit: true };
      if (context.parentURL === controls && id === '/kit/save-export.js') return { url: helper, shortCircuit: true };
      return next(id, context);
    } });
    t.after(() => hook.deregister());
  }
  const households = db(1, { households: store(null, [[1, { slot: 1 }]]) });
  const app = setup(t, { data: lantern, databases: { 'exile:alder:residents': households } });
  await app.run();
  await until(() => app.row('lantern'));
  assert.equal(!!app.row('exile-households'), !cached);
  assert.equal(app.get('local-count').textContent, cached ? '1' : '2');
  assert.equal(app.get('backup-all').disabled, false);
});

for (const lang of ['en', 'tr']) test(`Exile’s household and Early edition save stay distinct in backup and reset (${lang})`, async t => {
  const key = 'exile:alder:slot-1', native = 'exile:alder:residents';
  const homes = store(null, [[1, { slot: 1 }]]);
  const app = setup(t, { search: '?lang=' + lang, data: { [key]: 'early' }, databases: { [native]: db(1, { households: homes }) } });
  const label = lang === 'tr' ? /Exile · Haneler/ : /Exile · Households/;
  const early = lang === 'tr' ? /Eski kayıtlar/ : /Early saves/;
  await app.run();
  await until(() => app.row('exile-households'));
  await app.get('backup-all').click();
  const copy = await app.file();
  assert.deepEqual(copy.localStorage, { [key]: 'early' });
  assert.deepEqual(copy.indexedDB, {});
  assert.match(app.get('local-status').textContent, label);
  await app.row('exile').children[1].children[1].click();
  assert.match(app.get('reset-saves-text').textContent, early);
  assert.match(app.get('reset-saves-text').textContent, label);
  await app.get('backup-first').click();
  assert.match(app.get('reset-saves-status').textContent, label);
  await app.get('reset-cancel').click();
  assert.equal(app.storage.getItem(key), 'early');
  await app.get('reset-all').click();
  assert.match(app.get('reset-saves-text').textContent, label);
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.match(app.get('local-status').textContent, label);
  assert.equal(app.storage.getItem(key), null);
  assert.ok(app.row('exile-households'));
  assert.deepEqual([...homes.records.values()], [{ slot: 1 }]);
});

test('a failed Exile check offers retry, never an empty list, and leaves other backups available', async t => {
  const dbName = 'exile:alder:residents';
  const app = setup(t, { databases: { [dbName]: db(1, { households: store(null, [[1, { slot: 1 }]]) }) } });
  const open = app.indexedDB.open;
  app.indexedDB.open = () => { throw Error('Read interrupted'); };
  await app.run();
  await until(() => app.get('local-retry').hidden !== undefined);
  assert.equal(app.get('local-retry').hidden, false);
  assert.match(app.get('local-retry').firstElementChild.textContent, /check Exile households/);
  assert.equal(app.get('no-local-saves').hidden, true);
  app.storage.setItem('lantern-night', '3');
  await window.handlers.focus();
  assert.ok(app.row('lantern'));
  assert.equal(app.get('backup-all').disabled, false);
  await app.get('backup-all').click();
  assert.deepEqual((await app.file()).localStorage, lantern);
  assert.match(app.get('local-status').textContent, /Exile · Households/);
  app.indexedDB.open = open;
  await app.get('retry-saves').click();
  assert.equal(app.get('local-retry').hidden, true);
  assert.ok(app.row('exile-households'));
});

test('restore directs household files to Exile without writing a generic backup', async t => {
  const app = setup(t);
  await app.run();
  for (const format of ['alder-journey/1', 'exile-alder']) {
    app.get('save-file').files = [{ text: async () => JSON.stringify({ format }) }];
    await app.get('save-file').handlers.change();
    assert.match(app.get('local-status').textContent, /Exile.*Households.*Import household/);
    assert.equal(app.storage.getItem('exile:alder:slot-1'), null);
  }
  app.get('save-file').files = [{ text: async () => '{' }];
  await app.get('save-file').handlers.change();
  assert.match(app.get('local-status').textContent, /not a valid game backup/);
});

test('a move backup restores Murmur whole and leaves unsupported games and queued records out', async t => {
  const empty = { 'murmur-week': db(1, { week: store(null) }),
    'murmur-persona-files': db(1, { continuity: store(null) }),
    'murmur-source-archives': db(1, { 'full-sources': store('revision') }) };
  const app = setup(t, { databases: empty });
  const localStorage = { 'murmur-finished-v1': '1', 'stairwell-finished': '1' };
  const indexedDB = {
    'murmur-week': db(1, { week: copy(null, [['slot', 1]]) }),
    'murmur-persona-files': db(1, { continuity: copy(null, [['person', { day: 3 }]]) }),
    'murmur-source-archives': db(1, { 'full-sources': copy('revision', [['r1', { revision: 'r1', day: 3 }]]) }),
    'stairwell-native-notebook': db(1, { notebook: copy(null, [['slot', 2]]) }),
    'stairwell-native-cast-v4': db(1, { recoveries: copy('key', [['r1', { key: 'r1' }]]) }),
    'hf-lab-pending': db(1, { pieces: copy('id', [['q1', { id: 'q1' }]]) }),
  };
  const legacy = ['/idbfs', 'night-watch', 'mono-hearsay-v1', 'mono-hearsay-persona-files-v1', 'games:goodhands'];
  assert.deepEqual(moveBackupOptions([...Object.keys(indexedDB), ...legacy]), {
    backup: Object.keys(empty), skipped: ['stairwell', 'unity', 'watch', 'hearsay', 'goodhands'],
  });
  assert.deepEqual(moveBackupOptions(['hf-lab-pending']), { backup: [], skipped: [] });
  const { ready, skipped } = selectMoveBackup({ localStorage, indexedDB });
  assert.deepEqual(skipped, ['stairwell']);
  const file = backupFile(ready);
  assert.deepEqual(Object.keys(file.indexedDB), Object.keys(empty));
  assert.deepEqual(file.localStorage, { 'murmur-finished-v1': '1' });

  await app.run();
  app.get('save-file').files = [{ text: async () => JSON.stringify(file) }];
  await app.get('save-file').handlers.change();
  assert.equal(app.get('local-status').textContent, 'Restored: The Two Voices.');
  assert.equal(app.storage.getItem('murmur-finished-v1'), '1');
  for (const [name, { stores }] of Object.entries(empty)) {
    for (const [storeName, { records }] of Object.entries(stores)) {
      assert.deepEqual([...records], indexedDB[name].stores[storeName].records, name);
    }
  }
});

test('5: backup buttons download the current Rope records and refresh Watch rows', async t => {
  const databases = { 'games-rope-v1': rope(3) };
  const app = setup(t, { databases });
  await app.run();
  await until(() => app.row('rope'));
  databases['games-rope-v1'].stores.pages.records.set('slot', { night: 4 });
  await app.row('rope').children[1].children[0].click();
  assert.equal((await app.file()).indexedDB['games-rope-v1'].stores.pages.records[0][1].night, 4);
  databases['games-rope-v1'].stores.pages.records.set('slot', { night: 5 });
  await app.get('backup-all').click();
  assert.equal((await app.file()).indexedDB['games-rope-v1'].stores.pages.records[0][1].night, 5);
  app.storage.setItem('hf-watch-scene-look', 'ink');
  window.handlers.storage({ key: 'hf-watch-scene-look' });
  await until(() => app.row('watch'));
  databases['games-rope-v1'].stores.pages.records.clear();
  await window.handlers.focus();
  assert.equal(app.row('rope'), undefined);
  databases['games-rope-v1'].stores.pages.records.set('slot', { night: 6 });
  await window.handlers.focus();
  assert.ok(app.row('rope'), 'a first IndexedDB save gets a row when the player returns');
});

test('6: Reset all names games with two databases before clearing the rest', async t => {
  const app = setup(t, { data: lantern, databases: murmur });
  await app.run();
  await until(() => app.row('murmur'));
  await app.get('reset-all').click();
  assert.match(app.get('reset-saves-text').textContent, /The Two Voices/);
  assert.match(app.get('reset-saves-text').textContent, /skip/i);
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.equal(app.storage.getItem('lantern-night'), null);
  assert.match(app.get('local-status').textContent, /Lantern/);
  assert.match(app.get('local-status').textContent, /The Two Voices/);
  assert.equal(murmur['murmur-week'].stores.week.records.size, 1);
  assert.equal(app.storage.getItem(resetKey('murmur')), null);
});

test('7: Back up all names excluded Watch databases and writes a readable file', async t => {
  const app = setup(t, { data: lantern, databases: { 'night-watch-views': db(1, { old: store(null, [['slot', 1]]) }) } });
  await app.run();
  await until(() => app.row('watch'));
  await app.get('backup-all').click();
  const file = await app.file();
  assert.ok(readBackup(JSON.stringify(file)).has('lantern'));
  assert.match(app.get('local-status').textContent, /Night Watch/);
  assert.match(app.get('local-status').textContent, /skip/i);
});

test('8: Back up all and Reset all include archived Commonstead and Valley saves', async t => {
  const app = setup(t, { data: lantern, databases: archiveSaves });
  await app.run();
  await until(() => app.row('lantern'));
  await app.get('backup-all').click();
  assert.deepEqual([...readBackup(JSON.stringify(await app.file())).keys()].sort(), ['commonstead', 'lantern', 'valley']);
  await app.get('reset-all').click();
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.equal(archiveSaves['commonstead-native-current'].stores.current.records.size, 0);
  assert.equal(archiveSaves.valley.stores.volumes.records.size, 0);
});

test('10: Reset all reports the completed game and the game that changed', async t => {
  const databases = { 'games-rope-v1': rope(3) };
  const app = setup(t, { data: lantern, databases });
  await app.run();
  await until(() => app.row('rope'));
  await app.get('reset-all').click();
  app.indexedDB.beforeTransaction = (name, mode) => {
    if (name === 'games-rope-v1' && mode === 'readwrite') databases[name].stores.pages.records.set('slot', { night: 4 });
  };
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.equal(app.storage.getItem('lantern-night'), null);
  assert.equal(databases['games-rope-v1'].stores.pages.records.get('slot').night, 4);
  assert.match(app.get('local-status').textContent, /Reset: .*Lantern/);
  assert.match(app.get('local-status').textContent, /changed or is open in another tab, so it was not reset: The Rope/);
});

async function accountCopy(slug, group) {
  const body = await encodeBody(group);
  return path => path === '/account-api/state'
    ? Response.json({ account: '12345678', passkeys: 1, groups: [{ slug, version: 2, updatedAt: 5 }] })
    : Response.json({ body, version: 2 });
}
test('11: local reset and restore redraw the account panel on the same page', async t => {
  const group = { localStorage: lantern, indexedDB: {} };
  const record = JSON.stringify({ groups: { lantern: { v: 2, h: await hashGroup('lantern', group), t: 5 } } });
  const app = setup(t, { data: { ...lantern, [RECORD]: record }, lookup: await accountCopy('lantern', group) });
  await app.run();
  await until(() => app.row('lantern') && !window.youState().busy);
  assert.equal(app.get('waiting').hidden, true);
  await app.get('reset-all').click();
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.equal(app.get('waiting').hidden, false);
  assert.match(app.get('waitingNames').textContent, /Lantern/);
  app.get('save-file').files = [{ text: async () => JSON.stringify({ format: 'play-save-export/1', game: 'lantern', ...group }) }];
  await app.get('save-file').handlers.change();
  await until(() => !app.get('local-saves').inert);
  assert.equal(app.get('waiting').hidden, true);
  assert.equal(app.get('conflicts').children.length, 0);
});

test('13: checked empty Carbon Cabinet never appears under Kept in your account', async t => {
  const group = { localStorage: { 'night-rubbing:save': '{"level":1,"unlocked":1,"sound":true,"ink":"black"}' }, indexedDB: {} };
  const record = JSON.stringify({ groups: { 'night-rubbing': { v: 2, h: await hashGroup('site', {}), t: 5 } } });
  const app = setup(t, { data: { [RECORD]: record }, lookup: await accountCopy('night-rubbing', group) });
  await app.run();
  await until(() => !window.youState().busy);
  assert.deepEqual(app.get('games').children, []);
});

test('14: Carbon Cabinet’s empty account card shows only Keep', async t => {
  const group = { localStorage: { 'night-rubbing:save': '{"level":1,"unlocked":1,"sound":true,"ink":"black"}' }, indexedDB: {} };
  const app = setup(t, { data: { [RECORD]: '{"groups":{}}', 'night-rubbing:save': '{"level":3,"unlocked":3}',
    [resetKey('night-rubbing')]: 'reset' }, lookup: await accountCopy('night-rubbing', group) });
  await app.run();
  await until(() => app.get('conflicts').children.length);
  const [, , account, actions] = app.get('conflicts').children[0].children;
  assert.equal(account.textContent, 'Your account: no save');
  assert.deepEqual(actions.children.map(button => button.textContent), ["Keep this device's"]);
});

test('3: a completed reset wins over an account database take still opening', async t => {
  const local = rope(3), remote = { localStorage: { 'games-rope.pace': 'auto' }, indexedDB: {
    'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 4 }]]) }),
  } };
  const previous = { localStorage: {}, indexedDB: { 'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 3 }]]) }) } };
  const record = JSON.stringify({ groups: { rope: { v: 1, h: await hashGroup('rope', previous), t: 1 } } });
  const lookup = await accountCopy('rope', remote);
  const app = setup(t, { data: { [RECORD]: record }, databases: { 'games-rope-v1': local }, lookup });
  let release;
  app.indexedDB.pauseOpen = (_, open) => {
    if (release || app.storage.getItem('games-rope.pace') === null) return false;
    release = open;
    return true;
  };
  const pending = syncAccount({ storage: app.storage, fetch: lookup });
  await until(() => release);
  assert.equal(await resetGames(await savedGames(), app.storage), true);
  release();
  const report = await pending;
  assert.equal(local.stores.pages.records.size, 0);
  assert.deepEqual(report.taken, []);
});

// A take of Rope's account copy, stopped after its localStorage half and before its database opens. locks: Node's own Web
// Locks, or none (the browser fallback).
const pausedTake = (t, locks) => {
  const local = rope(3), remote = { localStorage: { 'games-rope.pace': 'auto' }, indexedDB: {
    'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 4 }]]) }),
  } };
  const app = setup(t, { data: { 'games-rope.old': 'x' }, databases: { 'games-rope-v1': local } });
  if (locks) navigator.locks = locks;
  let release;
  app.indexedDB.pauseOpen = (_, open) => {
    if (release || app.storage.getItem('games-rope.pace') === null) return false;
    release = open;
    return true;
  };
  return { ...app, local, night: () => local.stores.pages.records.get('slot')?.night, take: () => applyGroup('rope', remote, app.storage),
    paused: () => until(() => release), release: () => release() };
};
const webLocks = navigator.locks;

test('a reset waits its turn while an account copy is being written; the copy stops and the old save stays whole', async t => {
  const app = pausedTake(t, webLocks), pending = app.take();
  await app.paused();
  const confirmed = await savedGames();
  let done = false;
  const reset = resetGames(confirmed, app.storage).finally(() => { done = true; });
  for (let i = 0; i < 50; i++) await tick();
  assert.equal(done, false);
  app.release();
  await assert.rejects(pending, { status: 409 });
  // What the player confirmed was half a copy, so nothing is cleared: the page says the save changed.
  assert.equal(await reset, false);
  assert.equal(app.night(), 3);
  assert.equal(app.storage.getItem('games-rope.old'), 'x');
  assert.equal(app.storage.getItem('games-rope.pace'), null);
  assert.equal(app.storage.getItem(resetKey('rope')), null, 'no reset mark stays for a game that was not reset');
});

test('a database save the game writes while an account copy waits its turn is kept', async t => {
  const local = rope(3), record = JSON.stringify({ groups: { rope: { v: 1, h: await hashGroup('rope', { localStorage: {}, indexedDB: { 'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 3 }]]) }) } }), t: 1 } } });
  const lookup = await accountCopy('rope', { localStorage: { 'games-rope.pace': 'auto' }, indexedDB: { 'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 4 }]]) }) } });
  const app = setup(t, { data: { [RECORD]: record }, databases: { 'games-rope-v1': local }, lookup });
  // The turn comes only after the game has saved.
  let turn;
  navigator.locks = { request: async (name, options, work) => { await new Promise(resolve => { turn = resolve; }); return work(); } };
  const pending = syncAccount({ storage: app.storage, fetch: lookup });
  await until(() => turn);
  local.stores.pages.records.set('slot', { night: 9 });
  turn();
  assert.deepEqual([(await pending).taken, local.stores.pages.records.get('slot')], [[], { night: 9 }]);
  assert.equal(app.storage.getItem('games-rope.pace'), null, 'neither half of the copy is written');
});

for (const [how, locks] of [['with Web Locks', webLocks], ['without Web Locks', null]]) {
  test(`a waiting reset's mark stops an account copy and leaves one whole save (${how})`, async t => {
    const app = pausedTake(t, locks), pending = app.take();
    await app.paused();
    // The reset's mark is here and nothing is cleared yet: the copy stops and both halves of the old save are back.
    app.storage.setItem(resetKey('rope'), 'waiting');
    app.release();
    await assert.rejects(pending, { status: 409 });
    assert.equal(app.night(), 3);
    assert.equal(app.storage.getItem('games-rope.pace'), null);
    assert.equal(app.storage.getItem('games-rope.old'), 'x');
  });
}

test('a save the game writes while a reset waits for the server is kept', async t => {
  const app = setup(t, { data: lantern }), confirmed = await savedGames();
  const fence = async slugs => { assert.deepEqual(slugs, ['lantern']); assert.ok(app.storage.getItem(resetKey('lantern'))); app.storage.setItem('lantern-night', '4'); };
  assert.equal(await resetGames(confirmed, app.storage, { fence }), false);
  assert.equal(app.storage.getItem('lantern-night'), '4');
  assert.equal(app.storage.getItem(resetKey('lantern')), null);
  assert.equal(await resetGames(await savedGames(), app.storage, { fence: async () => { throw new Error('offline'); } }), true);
  assert.equal(app.storage.getItem('lantern-night'), null);
});

test('Reset on the page tells the account server once, before it clears', async t => {
  const calls = [], answer = await accountCopy('lantern', { localStorage: lantern, indexedDB: {} });
  const app = setup(t, { data: { ...lantern, 'night-vine:save': '{"day":2}', [RECORD]: '{"groups":{}}' }, lookup: (path, init) => {
    if (path !== '/account-api/reset') return answer(path);
    calls.push([JSON.parse(init.body).slugs.sort(), app.storage.getItem('lantern-night')]);
    return Response.json({ error: 'not found' }, { status: 404 });
  } });
  await app.run();
  await until(() => app.row('lantern') && !window.youState().busy);
  await app.get('reset-all').click();
  await app.get('reset-confirm').click();
  await until(() => !app.get('local-saves').inert);
  assert.deepEqual(calls, [[['lantern', 'vine'], '3']]);
  assert.equal(app.storage.getItem('lantern-night'), null, 'an older account server does not stop the reset');
});

test('19: a refused second move database rolls back the first and permits retry', async t => {
  const first = db(1, { week: store(null) }), second = db(1, { wrong: store(null) });
  const databases = { 'murmur-week': first, 'murmur-source-archives': second };
  const app = setup(t, { databases });
  const old = { format: FORMAT, from: OLD, localStorage: {}, indexedDB: {
    'murmur-week': db(1, { week: copy(null, [['slot', 1]]) }),
    'murmur-source-archives': db(1, { 'full-sources': copy('revision', [['r1', { revision: 'r1' }]]) }),
  } };
  await assert.rejects(importSite(old, app.storage), /different stores/);
  assert.equal(first.stores.week.records.size, 0);
  databases['murmur-source-archives'] = db(1, { 'full-sources': store('revision') });
  assert.deepEqual((await importSite(old, app.storage)).brought, ['murmur']);
  assert.equal(first.stores.week.records.size, 1);
  assert.equal(databases['murmur-source-archives'].stores['full-sources'].records.size, 1);
});
