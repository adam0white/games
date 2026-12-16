import { collectSite, groupOf, realSave, resetKey } from '../kit/move.js';
import { decode, emptyDatabase, FORMAT, sameSchema, writeDatabase, writeLocalCopy } from '../kit/save-export.js';

export const ALL = 'pocket-picnic';

// Local keys named by the games, with patterns only for declared settings or keyed collections.
const LOCAL = new Set(`
  advisors:hint advisors:season:v1 advisors:season:v2 advisors:season:v3
  alibi-practice alibi-save alibi-shift ant-promotion:cover ant-promotion:garden ant-promotion:hint ant-promotion:meadow ant-promotion:v1
  borrowed-save borrowed:hint cinderhill:game cinderhill:game:hint cinderhill:hint cinderhill:save
  cinderhill:war:campaign cinderhill:war:caste cinderhill:war:day cinderhill:war:doors cinderhill:war:falls
  cinderhill:war:finger cinderhill:war:forks cinderhill:war:growth cinderhill:war:guide cinderhill:war:guided
  cinderhill:war:hills cinderhill:war:home cinderhill:war:idle cinderhill:war:light cinderhill:war:lineage
  cinderhill:war:manners cinderhill:war:nest cinderhill:war:plants cinderhill:war:rival cinderhill:war:size
  cinderhill:war:skirmished cinderhill:war:sound cinderhill:war:style cinderhill:war:taught cinderhill:war:view cinderhill:war:visitor
  defence:campaign:v1 defence:hint defence:prefs defence:run:v1 defence:run:v2 defence:story:opening:v1
  ducklings-save ducklings:hint duel-ladder duel-save duel:hint fixit-save fixit:hint fixit:reload
  fox:run:v1 fox:welcome glance-cast-local-v3 glance-pace-v1 grapevine-more grapevine-save grapevine:hint
  harvest-barn harvest-music harvest-save harvest:hint
  kitchen-extra kitchen-gear kitchen-juggle kitchen-look kitchen-music kitchen-pace kitchen-people kitchen-rival
  kitchen-rival-on kitchen-rivalseen kitchen-rush kitchen-save kitchen-staff kitchen-story kitchen-strict kitchen-tools
  kitchen-tray kitchen-traylag kitchen:hint
  lantern-bank lantern-best-beyond lantern-best-endless lantern-best-level lantern-best-tower lantern-beyond
  lantern-board lantern-board-gone lantern-board-id lantern-crash lantern-daily lantern-daily-best lantern-daily-start
  lantern-dare-asked lantern-dare-done lantern-duet:v1 lantern-hint lantern-howto-seen lantern-intro lantern-knobs
  lantern-mode-duet:hint lantern-mode-duet:save lantern-mode-flame:name lantern-mode-flame:played lantern-mode-flame:hint
  lantern-mode-flame:carried lantern-mode-race:save lantern-mode-spark:save lantern-mode-spark:spark lantern-mode-spark:tips
  lantern-mode-tide:save lantern-mods-shut lantern-music lantern-name lantern-night lantern-off lantern-open-before lantern-owned
  lantern-presets lantern-pulsed lantern-race-best lantern-race-name lantern-race-played lantern-rebirths lantern-roll
  lantern-rolls lantern-share lantern-side3d lantern-spark:save lantern-spark:spark lantern-start lantern-stats
  lantern-stats-free lantern-steer lantern-steer-independent lantern-tide:night lantern-tower-at lantern-tower-floor
  lantern-tutor-at lantern-tutor-hint lantern-tutorial lantern-view lantern-win lantern-worn
  lefthand-guide-done lefthand-notice-v1 lefthand-run@5
  murmur-call-v1 murmur-halil-hints murmur-halil-v1 murmur-save-v1 murmur-week-v1
  alder-follow checkpoint-revision neighbours-guide-baseline neighbours-guide-skipped
  night-bells:daily night-bells:hint night-bells:more night-bells:music night-bells:save
  night-channels:gardens night-channels:hint night-channels:save
  night-flock-2:daily night-flock-2:music night-flock-2:save night-flock-2:stars
  night-podwire:book night-podwire:daily night-podwire:next-hint night-podwire:progress
  night-rubbing:daily night-rubbing:deep night-rubbing:hint night-rubbing:more night-rubbing:save night-rubbing:stars
  night-saltplate:daily night-saltplate:free night-saltplate:hint night-saltplate:hint-handle night-saltplate:save
  night-sand:hint night-sand:save
  night-vine:garden night-vine:hint night-vine:music night-vine:save
  pair:extra:v1 pair:filled:v1 pair:hide:v1 pair:hint pair:keys:v1 pair:local:v1 pair:me:v1 pair:notes:v1
  pair:pairs:v1 pair:past:v1 pair:prefs pair:ui:v1 pair:who:v1
  pass-save pass-save-journal-v1 pass-save-v1 pass-save-v2 pass-save-v3 pass-teaching-done
  pitch:hint pitch:v1 ring:hint ring:nights ring:v1 games-rope.pace games-rope.save.cast.v1 games-rope.save.v3
  sling-board-id sling-gardens sling-name sling-save sling:hint
  small-works-cast-local-v2 small-works-cast-outcomes-v1 small-works-source-journal-v2
  stairwell:notebook thankful:hint thankful:v1 warren.guide.seen hf-watch-scene-look hf-watch-scene-sound
  wild-pour:daily wild-pour:forecast-seen wild-pour:hint wild-pour:save
  wild2-face-shift:booth wild2-face-shift:daily wild2-face-shift:hint wild2-face-shift:save
  his-word-guide-v1 his-word-notice-v1 his-word-save-v1
`.trim().split(/\s+/));
const LOCAL_PATTERNS = [
  /^(advisors|alibi|borrowed|cinderhill|defence|ducklings|duel|fixit|flock|fox|grapevine|harvest|kitchen|night-saltplate|night-splitlight|pair|sling|vine):set:[a-z0-9_-]+(?:~def)?$/i,
  // Lantern's settings come from index.html, extras.js, mods/index.js and modes/flame.js.
  /^lantern:set:(?:river|outline|haptics|gain|hit|ice|lamp|sound|modLayout|howto)(?:~def)?$/,
  /^lantern:set:(?:mod|knob)_(?:tide|spark|duet|gale|moonless|drought|oneheart|restless|ice|skittish|pace|flame|bare|field|reach|hull|boulders)(?:~def)?$/,
  /^lantern:set:look_(?:trail|palette|chime|shape|duck|flies|echo|ember|tint|voice|confetti|whale|more|stretch|fine|cap|floor|random|wild|colour|wire|pixel|flip|giant|tiles|menuflip|font|boatname|stars|polite|title|theme)(?:~def)?$/,
  /^lantern-mode-flame:set:flame(?:View|Look|Pace|Difficulty|Milestone|Drop|Retry|Brighter)(?:~def)?$/,
  /^defence:campaign:award:v1:[a-z0-9-]+:[a-z]+$/,
  /^defence:challenge:v1:[a-z0-9-]+:\d+$/,
  /^night-rubbing:(?:proof:[1-9]\d*|print:[1-9]\d*(?::(?:survey|name|craft))?)$/,
  /^night-splitlight:(?:plate|sound|parts|daily|best|skipped|hint|done)$/,
  /^night-flock-2:hint-(?:drag|hold|outrun)$/,
  /^small-works-canonical-intro--?\d+$/,
  /^fox:(?:answer|bird|bite|call|night|street|towns):demo:(?:v1|look|motion|pace|sound)(?:~def)?$/,
  /^murmur-cast-source:[a-z0-9:_-]+$/i,
];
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
  if (key === 'hf-watch-scene-look' || key === 'hf-watch-scene-sound') return 'watch';
  return LOCAL.has(key) || LOCAL_PATTERNS.some(rule => rule.test(key)) ? groupOf(key) : null;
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
