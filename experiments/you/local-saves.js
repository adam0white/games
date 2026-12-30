import { accountGroup, SITE } from '../kit/account-sync.js';
import { chosenSetting, collectSite, groupOf, realSave, resetKey, WATCH_SCENE_GROUP } from '../kit/move.js';
import { decode, emptyDatabase, FORMAT, inTurn, sameSchema, writeDatabase, writeLocalCopy } from '../kit/save-export.js';

export const ALL = 'pocket-picnic';

const localOwner = key => {
  const slug = accountGroup(key);
  if (groupOf(key) === 'watch' && slug !== null) return 'watch';
  return slug === null || slug === SITE || slug.startsWith('misc-') ? null : slug;
};
// Only declared schemas can be rebuilt from a file or cleared by this page.
const DATABASES = {
  'alder-quay': { saves: null },
  'commonstead-native-current': { current: null, admission: null },
  'games-rope-v1': { pages: null },
  'glance-copy-1': { copies: null },
  'glance-incoming-1': { reservations: 'id' },
  'murmur-persona-files': { continuity: null },
  'murmur-source-archives': { 'full-sources': 'revision' },
  'murmur-week': { week: null },
  'neighbours-hf4-prepared': { native: null },
  'night-watch-pages': { data: null, info: 'id' },
  'pass-journal': { head: null, chunks: ['lineage', 'first'] },
  'small-works-saves-hf4': { saves: null },
  'stairwell-native-cast-v5': { recoveries: 'key' },
  'stairwell-native-notebook': { notebook: null },
  'stairwell-persona-files': { continuity: null },
  valley: { volumes: null },
  warren: { pages: null },
};
const owner = (key, kind) => {
  if (kind === 'indexedDB') return Object.hasOwn(DATABASES, key) ? groupOf(key) : null;
  return localOwner(key);
};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export class UnsupportedDatabase extends Error {}

function partition(bundle, belongs) {
  const groups = new Map();
  for (const kind of ['localStorage', 'indexedDB']) {
    for (const [key, value] of Object.entries(bundle[kind])) {
      const slug = belongs(key, kind);
      if (!slug) continue;
      if (!groups.has(slug)) groups.set(slug, { localStorage: {}, indexedDB: {} });
      Object.defineProperty(groups.get(slug)[kind], key, { value, enumerable: true });
    }
  }
  return groups;
}

export const ownSaves = bundle => partition(bundle, owner);
const detectedOwner = (key, kind) => {
  if (kind === 'localStorage') return localOwner(key);
  if (key === '/idbfs') return 'unity';
  const slug = groupOf(key);
  return slug && slug !== SITE && slug !== 'lab' ? slug : null;
};

export function moveBackupOptions(left) {
  const names = left.filter(name => name !== 'hf-lab-pending');
  const game = name => detectedOwner(name, 'indexedDB') ?? 'other';
  const skipped = new Set(names.filter(name => !Object.hasOwn(DATABASES, name)).map(game));
  return { backup: names.filter(name => !skipped.has(game(name))), skipped: [...skipped] };
}

export const selectMoveBackup = bundle => selectSaves(partition(bundle, detectedOwner));

export async function savedGames(storage = localStorage) {
  const bundle = await collectSite(storage, { filter: detectedOwner });
  const groups = partition(bundle, detectedOwner);
  return new Map([...groups].filter(([slug, group]) =>
    realSave(slug, group) || Object.keys(group.localStorage).some(chosenSetting)));
}

export function backupFile(groups, game = ALL, now = new Date()) {
  const envelope = { format: FORMAT, game, origin: location.origin, exportedAt: now.toISOString(), localStorage: {}, indexedDB: {} };
  for (const [slug, group] of groups) {
    if (game !== ALL && game !== slug) continue;
    for (const [name, db] of Object.entries(group.indexedDB)) validateDatabase(name, db);
    Object.assign(envelope.localStorage, group.localStorage);
    Object.assign(envelope.indexedDB, group.indexedDB);
  }
  if (!Object.keys(envelope.localStorage).length && !Object.keys(envelope.indexedDB).length) throw new Error('Empty backup');
  return envelope;
}

function validPath(path) {
  return typeof path === 'string' || (Array.isArray(path) && path.length > 0 && path.every(p => typeof p === 'string'));
}

function validateDatabase(name, db) {
  if (!object(db) || !Number.isSafeInteger(db.version) || db.version < 1 || !object(db.stores)) throw new Error('Invalid save database');
  const layout = DATABASES[name];
  if (!Object.hasOwn(DATABASES, name)) throw new UnsupportedDatabase('Unsupported save database');
  const schema = { version: name === 'commonstead-native-current' ? 2 : 1, stores: Object.fromEntries(Object.entries(layout).map(([store, keyPath]) => [store, { keyPath, autoIncrement: false }])) };
  for (const store of Object.values(db.stores)) {
    if (!object(store) || (store.keyPath !== null && !validPath(store.keyPath)) || typeof store.autoIncrement !== 'boolean' || !Array.isArray(store.records)) throw new Error('Invalid save store');
    const indexes = store.indexes ?? [];
    if (!Array.isArray(indexes) || indexes.some(ix => !object(ix) || typeof ix.name !== 'string' || !validPath(ix.keyPath) || typeof ix.unique !== 'boolean' || typeof ix.multiEntry !== 'boolean')) throw new Error('Invalid save index');
    for (const record of store.records) {
      if (!Array.isArray(record) || record.length !== 2) throw new Error('Invalid save record');
      // Decode the tags before any storage is touched. The decoder only constructs structured data.
      const key = decode(record[0]);
      if (globalThis.indexedDB) indexedDB.cmp(key, key);
      decode(record[1]);
    }
  }
  if (!sameSchema(schema, db)) throw new UnsupportedDatabase('Invalid save database schema');
}

export function selectSaves(groups, { reset = false } = {}) {
  const ready = new Map(), skipped = [];
  for (const [slug, group] of groups) {
    const databases = Object.entries(group.indexedDB);
    try {
      if (reset && databases.length > 1) throw new UnsupportedDatabase('Reset needs one database transaction per game');
      for (const [name, db] of databases) validateDatabase(name, db);
      ready.set(slug, group);
    } catch { skipped.push(slug); }
  }
  return { ready, skipped };
}

export function readBackup(text) {
  const file = JSON.parse(text);
  if (file?.format === 'alder-journey/1' || file?.format === 'exile-alder') {
    throw Object.assign(new Error('Import this household in Exile.'), { household: true });
  }
  if (file?.format !== FORMAT || !object(file.localStorage) || !object(file.indexedDB)) throw new Error('Invalid save file');
  const groups = ownSaves(file);
  for (const kind of ['localStorage', 'indexedDB']) {
    for (const [key, value] of Object.entries(file[kind])) {
      const slug = owner(key, kind);
      if (!slug || (file.game !== ALL && file.game !== slug)) throw new Error('Save file contains data outside its game');
      if (kind === 'indexedDB') validateDatabase(key, value);
      else if (typeof value !== 'string') throw new Error('Invalid saved value');
    }
  }
  if (!groups.size) throw new Error('Empty save file');
  return groups;
}

// Unknown data may be a newer or older save. It can block a restore, but cannot be written or removed by it.
const possibleOwner = (key, kind) => owner(key, kind) ?? groupOf(key);
const localEntries = (slug, storage, belongs = owner) => {
  const keys = Array.from({ length: storage.length }, (_, i) => storage.key(i));
  return keys.filter(key => key !== null && belongs(key, 'localStorage') === slug).sort().map(key => [key, storage.getItem(key)]);
};

/** Restore unoccupied groups. First-visit defaults can give way to a backup. */
export async function restoreGames(groups, storage = localStorage) {
  const restored = [], kept = [];
  for (const [slug, group] of groups) {
    for (const [name, db] of Object.entries(group.indexedDB)) {
      if (owner(name, 'indexedDB') !== slug) throw new Error('Save file contains data outside its game');
      validateDatabase(name, db);
    }
    const incoming = Object.entries(group.localStorage);
    if (incoming.some(([key, value]) => owner(key, 'localStorage') !== slug || typeof value !== 'string')) {
      throw new Error('Save file contains data outside its game');
    }
    const current = await collectSite(storage, { filter: (key, kind) => possibleOwner(key, kind) === slug });
    const here = localEntries(slug, storage, possibleOwner);
    if (realSave(slug, { ...current, localStorage: Object.fromEntries(here) })) {
      kept.push(slug);
      continue;
    }
    const currentKeys = new Map(here);
    const copy = incoming.filter(([key, value]) => {
      const preference = key.replace(/~def$/, '');
      return currentKeys.get(key) !== value && (!chosenSetting(preference) || !currentKeys.has(preference));
    });
    if (!copy.length && !Object.keys(group.indexedDB).length) { kept.push(slug); continue; }
    const undo = writeLocalCopy(storage, here, copy), written = [];
    try {
      for (const [name, db] of Object.entries(group.indexedDB)) {
        await writeDatabase(name, db, { emptyOnly: true });
        written.push([name, db]);
      }
    } catch (error) {
      undo();
      for (const [name, db] of written) await emptyDatabase(name, db);
      throw error;
    }
    restored.push(slug);
  }
  return { restored, kept };
}

/**
 * Clears the confirmed games. fence(slugs) (kit/account.js refuseEarlierUploads) runs once, between the reset marks and
 * the clearing: from the marks on no sync pass sends the old save, and the fence turns away one already on its way. Each
 * game is compared again after it, so a save written meanwhile is kept.
 * On the page a reset holds the account's turn (kit/account.js resetInTurn), so another tab's first upload cannot end a mark
 * under it; without Web Locks it still can. Two known limits; neither loses a save. A page closed during the fence leaves the marks of every confirmed game with
 * nothing cleared: new progress in such a game is not sent until the player answers its card. And a first upload (the
 * account has no copy yet) that another tab starts during the fence ends the mark, so that game is skipped and the
 * player presses Reset again. A sync pass must not take a mark away because the saves are equal: a reset still at its
 * fence looks the same.
 */
export async function resetSelectedGames(groups, storage = localStorage, { fence = async () => {}, step = () => {} } = {}) {
  const current = await savedGames(storage);
  const { ready, skipped } = selectSaves(groups, { reset: true });
  const reset = [], partial = [], marked = [];
  for (const [slug, group] of ready) {
    const here = Object.entries(group.localStorage);
    const mark = crypto.randomUUID();
    // The scene settings already have their own group in existing accounts.
    const marks = (slug === 'watch' ? [slug, WATCH_SCENE_GROUP] : [slug]).map(game => {
      const key = resetKey(game);
      return [key, storage.getItem(key), game];
    });
    const sameLocal = () => JSON.stringify(localEntries(slug, storage)) === JSON.stringify(here);
    const unmark = () => {
      for (const [key, previous] of marks) if (storage.getItem(key) === mark) {
        if (previous === null) storage.removeItem(key);
        else storage.setItem(key, previous);
      }
    };
    if (JSON.stringify(current.get(slug)) !== JSON.stringify(group) || !sameLocal()) { skipped.push(slug); continue; }
    try {
      // A pending clear must hold off sync, even before its transaction commits.
      for (const [key] of marks) storage.setItem(key, mark);
    } catch { unmark(); skipped.push(slug); continue; }
    marked.push({ slug, group, here, marks, unmark, unchanged: () => marks.every(([key]) => storage.getItem(key) === mark) && sameLocal() });
  }
  if (marked.length) await fence(marked.flatMap(({ marks }) => marks.map(([, , game]) => game))).catch(() => {});
  let lost = null;
  for (const { slug, group, here, unmark, unchanged } of marked) {
    let cleared = false;
    // The turn went to another tab (this one stood still too long): its pass may be sending this save, so leave it.
    if (!lost) try { step(); } catch (error) { lost = error; }
    if (lost) { unmark(); skipped.push(slug); continue; }
    try {
      await inTurn(async () => {
        for (const [name, db] of Object.entries(group.indexedDB)) cleared = await emptyDatabase(name, db, unchanged);
        if ((!cleared && Object.keys(group.indexedDB).length) || !unchanged()) throw new Error('The local save changed.');
        writeLocalCopy(storage, here, [], { replace: true });
      });
      reset.push(slug);
    } catch {
      if (!cleared) unmark();
      (cleared ? partial : skipped).push(slug);
    }
  }
  if (lost && !reset.length && !partial.length) throw lost; // nothing was reset: the page says another tab went first
  return { reset, skipped, partial };
}

export async function resetGames(groups, storage = localStorage, options) {
  const { skipped, partial } = await resetSelectedGames(groups, storage, options);
  return !skipped.length && !partial.length;
}
