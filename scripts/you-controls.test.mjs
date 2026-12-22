import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { setImmediate as tick } from 'node:timers/promises';
import { encodeBody, hashGroup, RECORD } from '../experiments/kit/account-sync.js';
import { syncAccount } from '../experiments/kit/account.js';
import { FORMAT, importSite, OLD, resetKey } from '../experiments/kit/move.js';
import { backupFile, moveBackupOptions, readBackup, resetGames, savedGames, selectMoveBackup } from '../experiments/you/local-saves.js';

const site = new URL('../experiments/', import.meta.url);
const stub = source => 'data:text/javascript,' + encodeURIComponent(source);
const visual = {
  '/all/top.js': stub('export const topBar = () => ({ draw() {} });'),
  '/you/offline.js': stub('export const offlineLine = () => "Offline";'),
  '/all/site.js': stub('export const privacyHref = () => "/about/";'),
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
  const app = setup(t, { data: { ...lantern, [RECORD]: record, 'hub:acct:owner': '12345678' }, lookup: await accountCopy('lantern', group) });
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
  const app = setup(t, { data: { [RECORD]: record, 'hub:acct:owner': '12345678' }, lookup: await accountCopy('night-rubbing', group) });
  await app.run();
  await until(() => !window.youState().busy);
  assert.deepEqual(app.get('games').children, []);
});

test('14: Carbon Cabinet’s empty account card shows only Keep', async t => {
  const group = { localStorage: { 'night-rubbing:save': '{"level":1,"unlocked":1,"sound":true,"ink":"black"}' }, indexedDB: {} };
  const app = setup(t, { data: { [RECORD]: '{"groups":{}}', 'hub:acct:owner': '12345678', 'night-rubbing:save': '{"level":3,"unlocked":3}',
    [resetKey('night-rubbing')]: 'reset' }, lookup: await accountCopy('night-rubbing', group) });
  await app.run();
  await until(() => app.get('conflicts').children.length);
  const [, , account, actions] = app.get('conflicts').children[0].children;
  assert.equal(account.textContent, 'Your account: no save');
  assert.deepEqual(actions.children.map(button => button.textContent), ["Keep this device's"]);
});

test('3: a completed reset wins over an account database take still opening', { todo: 'Needs ordering of cross-tab reset and account apply' }, async t => {
  const local = rope(3), remote = { localStorage: { 'games-rope.pace': 'auto' }, indexedDB: {
    'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 4 }]]) }),
  } };
  const previous = { localStorage: {}, indexedDB: { 'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 3 }]]) }) } };
  const record = JSON.stringify({ groups: { rope: { v: 1, h: await hashGroup('rope', previous), t: 1 } } });
  const lookup = await accountCopy('rope', remote);
  const app = setup(t, { data: { [RECORD]: record, 'hub:acct:owner': '12345678' }, databases: { 'games-rope-v1': local }, lookup });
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

for (const [lang, pick] of [['en', 'leave'], ['tr', 'bring']]) test(`shared browser: /you/ waits for an explicit ${pick} in ${lang}`, async t => {
  const writes = [];
  const app = setup(t, {
    data: { [RECORD]: JSON.stringify({ account: 'aaaaaaaa', groups: {} }), 'kit:lang': lang, 'kit:name': 'Ada' },
    lookup: async (path, init) => {
      if (init.method === 'PUT') { writes.push(path); return Response.json({ version: 1 }); }
      return Response.json({ account: 'bbbbbbbb', passkeys: 1, groups: [] });
    },
  });
  await app.run();
  await until(() => !window.youState().busy);
  assert.deepEqual(writes, []);
  assert.equal(app.get('browser-choice').hidden, false);
  assert.match(app.get('summary').textContent, lang === 'tr' ? /başka bir hesap/i : /another account/i);
  await app.get('browser-' + pick).click();
  assert.equal(app.get('browser-choice').hidden, true);
  assert.deepEqual(writes, pick === 'leave' ? [] : ['/account-api/group/site']);
  if (pick === 'leave') {
    assert.equal(app.get('browser-review').hidden, false);
    await app.get('browser-review').click();
    assert.equal(app.get('browser-choice').hidden, false);
    assert.deepEqual(writes, []);
    await app.get('browser-bring').click();
    assert.deepEqual(writes, ['/account-api/group/site']);
  }
});

test('shared browser: changing Leave to Bring on /you/ uses the other account’s current language', async t => {
  let lookup = await accountCopy('site', { localStorage: { 'kit:lang': 'en' } });
  const writes = [];
  const app = setup(t, {
    data: { [RECORD]: JSON.stringify({ account: 'aaaaaaaa', groups: {} }), 'kit:lang': 'tr' },
    lookup: (path, init) => {
      if (init.method !== 'GET') writes.push(path);
      return lookup(path);
    },
  });
  await app.run();
  await until(() => !window.youState().busy);
  await app.get('browser-leave').click();
  assert.equal(app.storage.getItem('kit:lang'), 'en');
  lookup = await accountCopy('site', { localStorage: { 'kit:lang': 'tr' } });
  await app.get('browser-review').click();
  await app.get('browser-bring').click();
  assert.equal(app.storage.getItem('kit:lang'), 'tr');
  assert.equal(document.documentElement.lang, 'tr');
  assert.deepEqual(writes, []);
});

test('shared browser: using account settings still leaves progress for Bring them in', async t => {
  const lookup = await accountCopy('sling', { localStorage: { 'sling-name': 'Bee', 'sling-best': '5' } });
  const writes = [];
  const app = setup(t, {
    data: { [RECORD]: JSON.stringify({ account: 'aaaaaaaa', groups: {} }), 'sling-name': 'Ada', 'sling-best': '9' },
    lookup: (path, init) => {
      if (init.method !== 'GET') writes.push(path);
      return lookup(path);
    },
  });
  await app.run();
  await until(() => !window.youState().busy);
  assert.equal(app.get('browser-choice').hidden, false);
  assert.equal(app.get('waiting').hidden, true);
  await app.get('browser-leave').click();
  assert.equal(app.storage.getItem('sling-name'), 'Bee');
  assert.equal(app.storage.getItem('sling-best'), '9');
  assert.equal(app.get('waiting').hidden, false);
  app.storage.setItem('sling-best', '10');
  await app.get('bring').click();
  assert.equal(app.storage.getItem('sling-best'), '10', 'local play after the offer requires another press');
  await app.get('bring').click();
  assert.equal(app.storage.getItem('sling-best'), '5');
  assert.deepEqual(writes, []);
});

test('shared browser: cached /you/ renders a restricted sign-in without enabling uploads', async t => {
  // Pin the page from origin/main before lab-vr4w. Its render() reads RECORD directly via readRecord.
  const page = execFileSync('git', ['show', '9a5de180741a11c4f6568efe653a3c02c6086452:experiments/you/you.js'], { encoding: 'utf8' });
  const writes = [];
  const app = setup(t, { data: { 'hub:acct:owner': 'aaaaaaaa', 'kit:lang': 'en', ...lantern },
    lookup: (path, init) => {
      if (path.endsWith('/options')) return Response.json({ id: 'test', options: { challenge: 'AA' } });
      if (path.endsWith('/verify') || path.endsWith('/signout')) return Response.json({ ok: true });
      if (init.method !== 'GET') writes.push(path);
      return Response.json({ account: 'bbbbbbbb', passkeys: 1, groups: [] });
    } });
  navigator.credentials.get = async () => ({ rawId: new ArrayBuffer(1), response: { clientDataJSON: new ArrayBuffer(1) } });
  await import(stub(page));
  assert.equal(window.youState().view, 'guest');
  await app.get('signin').click();
  assert.equal(window.youState().last.browserChoice.account, 'bbbbbbbb');
  assert.equal(window.youState().view, 'account');
  await app.get('bring').click();
  assert.equal(app.storage.getItem(RECORD), null);
  assert.deepEqual(writes, []);
  await app.get('signout').click();
  assert.equal(window.youState().view, 'guest');
});

test('shared browser: blocked storage leaves /you/ usable without account requests', async t => {
  const app = setup(t);
  t.mock.method(app.storage, 'getItem', () => { throw new Error('blocked'); });
  await app.run();
  assert.equal(window.youState().view, 'guest');
  assert.deepEqual(app.requests.filter(path => path.startsWith('/account-api/')), []);
});

for (const mixed of ['older account module', 'missing choice controls']) test(`shared browser: mixed offline copies with ${mixed} keep local saves usable and uploads paused`, async t => {
  const app = setup(t, { data: { ...lantern, [RECORD]: '{"groups":{}}', 'kit:lang': 'en' } });
  if (mixed === 'older account module') {
    visual['/kit/account.js'] = stub(`export { HOST, passkeysWork, signedIn, createAccount, signIn, addPasskey, removePasskey, signOut, deleteAccount, syncAccount, settleConflict, EmptyCopy, keptGroups } from "${new URL('kit/account.js', site)}";`);
    t.after(() => delete visual['/kit/account.js']);
  } else {
    t.mock.method(document, 'getElementById', id => id.startsWith('browser-') && id !== 'browser-choice' ? null : app.get(id));
  }
  await app.run();
  await until(() => app.row('lantern') && !window.youState().busy);
  assert.equal(app.get('browser-choice').hidden, true);
  assert.match(app.get('status').textContent, /reload/i);
  await app.get('signin').click();
  await app.get('bring').click();
  assert.deepEqual(app.requests.filter(path => path.startsWith('/account-api/')), []);
  assert.equal(app.storage.getItem('lantern-night'), '3');
});

test('shared browser: database-only handoff pauses before IndexedDB writes', async t => {
  const app = setup(t, { data: { [RECORD]: '{"groups":{}}', 'hub:acct:owner': 'bbbbbbbb' },
    databases: { 'games-rope-v1': db(1, { pages: store(null) }) } });
  let paused;
  app.indexedDB.beforeTransaction = (_, mode) => {
    if (mode === 'readwrite') paused = !app.storage.getItem(RECORD) && !!app.storage.getItem('hub:acct:shared');
  };
  const old = { format: FORMAT, from: OLD, localStorage: {}, indexedDB: { 'games-rope-v1': db(1, { pages: copy(null, [['slot', { night: 2 }]]) }) } };
  await importSite(old, app.storage);
  assert.equal(paused, true);
});

test('shared browser: a 412 followed by the original account stops after one state read and reports the interruption', async t => {
  const account = 'aaaaaaaa';
  const app = setup(t, {
    data: { [RECORD]: JSON.stringify({ account, groups: {} }), 'hub:acct:owner': account, 'kit:name': 'Ada', ...lantern },
    lookup: (path, init) => init.method === 'PUT' ? new Response(null, { status: 412 }) : Response.json({ account, groups: [] }),
  });
  await app.run();
  await until(() => !window.youState().busy);
  assert.deepEqual(app.requests.filter(p => p.startsWith('/account-api/')), ['/account-api/state', '/account-api/group/lantern', '/account-api/state']);
  assert.match(app.get('status').textContent, /stopped/i);
});

test('shared browser: a failed Leave does not promise or perform a later settings retry', async t => {
  const app = setup(t, {
    data: { [RECORD]: '{"groups":{}}', 'kit:name': 'Ada' },
    lookup: path => path.endsWith('/state') ? Response.json({ account: 'bbbbbbbb', groups: [{ slug: 'site', version: 1 }] }) : new Response(null, { status: 503 }),
  });
  await app.run();
  await until(() => !window.youState().busy);
  await app.get('browser-leave').click();
  assert.match(app.get('status').textContent, /could not/i);
  assert.doesNotMatch(app.get('status').textContent, /tried again/i);
  await syncAccount({ sendOnly: true, settings: true });
  assert.equal(app.requests.filter(p => p.endsWith('/group/site')).length, 1);
  assert.equal(app.storage.getItem('kit:name'), 'Ada');
});
