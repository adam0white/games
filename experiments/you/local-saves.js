import { collectSite, fresh, groupOf } from '../kit/move.js';
import { decode, emptyDatabase, FORMAT, writeDatabase } from '../kit/save-export.js';

export const ALL = 'pocket-picnic';
const owner = key => {
  const group = groupOf(key);
  return ['site', 'lab', 'today', 'small'].includes(group) ? null : group;
};
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const nonempty = db => Object.values(db.stores).some(store => store.records.length);

/** Partition transferable game data without including site settings or unattributed databases. */
export function ownSaves(bundle) {
  const groups = new Map();
  for (const kind of ['localStorage', 'indexedDB']) {
    for (const [key, value] of Object.entries(bundle[kind])) {
      const slug = owner(key);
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
    Object.keys(group.localStorage).some(key => !fresh(slug, key)) || Object.values(group.indexedDB).some(nonempty)));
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

function validateDatabase(db) {
  if (!object(db) || !Number.isSafeInteger(db.version) || db.version < 1 || !object(db.stores)) throw new Error('Invalid save database');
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
}

export function readBackup(text) {
  const file = JSON.parse(text);
  if (file?.format !== FORMAT || !object(file.localStorage) || !object(file.indexedDB)) throw new Error('Invalid save file');
  const groups = ownSaves(file);
  for (const kind of ['localStorage', 'indexedDB']) {
    for (const [key, value] of Object.entries(file[kind])) {
      const slug = owner(key);
      if (!slug || (file.game !== ALL && file.game !== slug)) throw new Error('Save file contains data outside its game');
      if (kind === 'indexedDB') validateDatabase(value);
      else if (typeof value !== 'string') throw new Error('Invalid saved value');
    }
  }
  if (!groups.size) throw new Error('Empty save file');
  return groups;
}

/** Restore unoccupied groups. First-visit defaults can give way to a backup. */
export async function restoreGames(groups, storage = localStorage) {
  const restored = [], kept = [];
  for (const [slug, group] of groups) {
    const current = ownSaves(await collectSite(storage, { filter: key => owner(key) === slug })).get(slug);
    const here = current?.localStorage ?? {};
    if (Object.values(current?.indexedDB ?? {}).some(nonempty) || Object.keys(here).some(key => !fresh(slug, key))) {
      kept.push(slug);
      continue;
    }
    for (const [name, db] of Object.entries(group.indexedDB)) await writeDatabase(name, db, { addOnly: true });
    for (const [key, value] of Object.entries(group.localStorage)) {
      if (storage.getItem(key) === (here[key] ?? null)) storage.setItem(key, value);
    }
    restored.push(slug);
  }
  return { restored, kept };
}

export async function resetGames(groups, storage = localStorage) {
  const current = await savedGames(storage);
  if ([...groups].some(([slug, group]) => JSON.stringify(current.get(slug)) !== JSON.stringify(group))) return false;
  for (const group of groups.values()) {
    for (const name of Object.keys(group.indexedDB)) await emptyDatabase(name);
    for (const [key, value] of Object.entries(group.localStorage)) if (storage.getItem(key) === value) storage.removeItem(key);
  }
  return true;
}
