import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { ALL, backupFile, ownSaves, readBackup, resetGames, restoreGames, savedGames } from '../experiments/you/local-saves.js';
import { FORMAT } from '../experiments/kit/save-export.js';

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
  assert.deepEqual(Object.fromEntries(local.values), { 'kit:lang': 'tr', 'hub:acct': '{"groups":{}}' });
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
