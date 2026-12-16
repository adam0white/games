import { accountGroup, SITE } from '../kit/account-sync.js';
import { collectSite, groupOf, realSave, resetKey } from '../kit/move.js';
import { decode, emptyDatabase, FORMAT, sameSchema, writeDatabase, writeLocalCopy } from '../kit/save-export.js';

export const ALL = 'pocket-picnic';

// A local key belongs to the game whose name it starts with, the rule account sync uses (kit/account-sync.js). A written
// list of keys missed about fifteen of them on its first day, so a reset left progress behind (2026-12-16).
const WATCH_KEYS = ['hf-watch-scene-look', 'hf-watch-scene-sound'];
const localOwner = key => {
  if (WATCH_KEYS.includes(key)) return 'watch';
  const slug = accountGroup(key);
  return slug === null || slug === SITE || slug.startsWith('misc-') ? null : slug;
};
// Each entry is the version-1 schema opened by the game. Keep legacy Watch databases in backups.
// Their writers are retired, so there is no current schema to create from a file.
const DATABASES = {
  'alder-quay': { saves: null },
  'games-rope-v1': { pages: null },
  'glance-copy-1': { copies: null },
  'glance-incoming-1': { reservations: 'id' },
  'murmur-persona-files': { continuity: null },
  'murmur-source-archives': { 'full-sources': 'revision' },
  'murmur-week': { week: null },
  'neighbours-hf4-prepared': { native: null },
  'night-watch-pages': { data: null, info: 'id' },
  'night-watch': null,
  'night-watch-views': null,
  'pass-journal': { head: null, chunks: ['lineage', 'first'] },
  'small-works-saves-hf4': { saves: null },
  'stairwell-native-cast-v5': { recoveries: 'key' },
  'stairwell-native-notebook': { notebook: null },
  'stairwell-persona-files': { continuity: null },
  warren: { pages: null },
};
const owner = (key, kind) => {
  if (kind === 'indexedDB') return Object.hasOwn(DATABASES, key) ? groupOf(key) : null;
  return localOwner(key);
};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
export class UnsupportedDatabase extends Error {}

/** Partition transferable game data without including site settings or unattributed databases. */
export function ownSaves(bundle) {
  const groups = new Map();
  for (const kind of ['localStorage', 'indexedDB']) {
    for (const [key, value] of Object.entries(bundle[kind])) {
      const slug = owner(key, kind);
      if (!slug) continue;
      if (!groups.has(slug)) groups.set(slug, { localStorage: {}, indexedDB: {} });
      Object.defineProperty(groups.get(slug)[kind], key, { value, enumerable: true });
    }
  }
  return groups;
}

export async function savedGames(storage = localStorage) {
  const bundle = await collectSite(storage, { filter: owner });
  const groups = ownSaves(bundle);
  return new Map([...groups].filter(([slug, group]) =>
    realSave(slug, group)));
}

export function backupFile(groups, game = ALL, now = new Date()) {
  const envelope = { format: FORMAT, game, origin: location.origin, exportedAt: now.toISOString(), localStorage: {}, indexedDB: {} };
  for (const [slug, group] of groups) {
    if (game !== ALL && game !== slug) continue;
    Object.assign(envelope.localStorage, group.localStorage);
    Object.assign(envelope.indexedDB, group.indexedDB);
  }
  return envelope;
}

function validPath(path) {
  return typeof path === 'string' || (Array.isArray(path) && path.length > 0 && path.every(p => typeof p === 'string'));
}

function validateDatabase(name, db) {
  if (!object(db) || !Number.isSafeInteger(db.version) || db.version < 1 || !object(db.stores)) throw new Error('Invalid save database');
  const layout = DATABASES[name];
  if (!layout) throw new UnsupportedDatabase('Unsupported save database');
  const schema = { version: 1, stores: Object.fromEntries(Object.entries(layout).map(([store, keyPath]) => [store, { keyPath, autoIncrement: false }])) };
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

export function readBackup(text) {
  const file = JSON.parse(text);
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
    const undo = writeLocalCopy(storage, here, incoming), written = [];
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

export async function resetGames(groups, storage = localStorage) {
  const current = await savedGames(storage);
  if ([...groups].some(([slug, group]) => JSON.stringify(current.get(slug)) !== JSON.stringify(group))) return false;
  for (const group of groups.values()) {
    if (Object.keys(group.indexedDB).length > 1) throw new UnsupportedDatabase('Reset needs one database transaction per game');
    for (const [name, db] of Object.entries(group.indexedDB)) validateDatabase(name, db);
  }
  for (const [slug, group] of groups) {
    const here = Object.entries(group.localStorage);
    if (JSON.stringify(localEntries(slug, storage)) !== JSON.stringify(here)) return false;
    // Write the hold before deleting any progress, including when another tab is running sync.
    storage.setItem(resetKey(slug), crypto.randomUUID());
    const sameLocal = () => JSON.stringify(localEntries(slug, storage)) === JSON.stringify(here);
    for (const [name, db] of Object.entries(group.indexedDB)) if (!(await emptyDatabase(name, db, sameLocal))) return false;
    if (!sameLocal()) return false;
    writeLocalCopy(storage, here, [], { replace: true });
  }
  return true;
}
