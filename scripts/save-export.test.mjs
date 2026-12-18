// The save export for closing games (experiments/kit/save-export.js): the value encoding and key choice run here;
// the browser run with real IndexedDB, the download and the import is experiments/kit/check/save-export.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { encode, decode, localKeys, fileName, records, FORMAT } from '../experiments/kit/save-export.js';
import { SPEC as SMALLWORKS } from '../experiments/saves/smallworks/spec.js';
import { SPEC as NEIGHBOURS } from '../experiments/saves/neighbours/spec.js';
import { SPEC as LEFTHAND } from '../experiments/saves/lefthand/spec.js';
import { SPEC as WARREN } from '../experiments/saves/warren/spec.js';
import { SPEC as WORD } from '../experiments/saves/word/spec.js';

const roundTrip = async value => decode(JSON.parse(JSON.stringify(await encode(value))));

test('every structured-clone shape the games store survives JSON', async () => {
  const value = {
    text: 'çay', n: 3.5, no: null, yes: true, none: undefined, nan: NaN, inf: -Infinity, negZero: -0, big: 12345678901234567890n,
    when: new Date('2026-12-08T10:00:00Z'), list: [1, 'two', { three: 3 }],
    bytes: new Uint8Array([0, 1, 254, 255]).buffer, floats: new Float32Array([1.5, -2]),
    map: new Map([['a', 1], [2, { b: new Set([1, 2]) }]]), dollar: { $: 'not a tag', v: 1 },
    blob: new Blob(['hello'], { type: 'text/plain' }),
  };
  const back = await roundTrip(value);
  assert.equal(back.text, 'çay'); assert.equal(back.n, 3.5); assert.equal(back.no, null); assert.equal(back.yes, true);
  assert.ok(Object.hasOwn(back, 'none') && back.none === undefined);
  assert.ok(Number.isNaN(back.nan)); assert.equal(back.inf, -Infinity); assert.ok(Object.is(back.negZero, -0));
  assert.equal(back.big, 12345678901234567890n);
  assert.equal(back.when.toISOString(), '2026-12-08T10:00:00.000Z');
  assert.deepEqual(back.list, [1, 'two', { three: 3 }]);
  assert.deepEqual([...new Uint8Array(back.bytes)], [0, 1, 254, 255]);
  assert.ok(back.floats instanceof Float32Array); assert.deepEqual([...back.floats], [1.5, -2]);
  assert.ok(back.map instanceof Map); assert.equal(back.map.get('a'), 1); assert.deepEqual([...back.map.get(2).b], [1, 2]);
  assert.deepEqual(back.dollar, { $: 'not a tag', v: 1 });
  assert.equal(await back.blob.text(), 'hello'); assert.equal(back.blob.type, 'text/plain');
});

test('plain JSON is stored as is, so the file stays readable', async () => {
  const save = { day: 4, people: [{ id: 'p1', name: 'Ece' }] };
  assert.deepEqual(await encode(save), save);
});

test('invalid dates, file metadata, view backing bytes and ordinary property names survive the file', async () => {
  const bytes = new Uint8Array([8, 9, 10, 11]);
  const value = {
    invalid: new Date(NaN),
    file: new File([bytes], 'save.bin', { lastModified: 12345, type: 'application/octet-stream' }),
    view: bytes.subarray(1, 3),
    data: new DataView(bytes.buffer, 1, 2),
    properties: JSON.parse('{"__proto__":{"progress":9},"$":"literal"}'),
  };
  const back = await roundTrip(value);
  assert.ok(Number.isNaN(back.invalid.getTime()));
  assert.ok(back.file instanceof File);
  assert.equal(back.file.name, 'save.bin');
  assert.equal(back.file.lastModified, 12345);
  assert.equal(back.file.type, value.file.type);
  assert.deepEqual(new Uint8Array(await back.file.arrayBuffer()), bytes);
  for (const view of [back.view, back.data]) {
    assert.equal(view.byteOffset, 1);
    assert.equal(view.byteLength, 2);
    assert.deepEqual(new Uint8Array(view.buffer), bytes);
  }
  assert.deepEqual(back.view, value.view);
  assert.ok(back.data instanceof DataView);
  assert.deepEqual(back.properties, value.properties);
});

test('old exports of dates, blobs and views still decode', async () => {
  assert.equal(decode({ $: 'date', v: 0 }).getTime(), 0);
  assert.ok(Number.isNaN(decode({ $: 'date', v: null }).getTime()));
  assert.equal(await decode({ $: 'blob', v: 'AQI=' }).arrayBuffer().then(b => new Uint8Array(b)[1]), 2);
  assert.deepEqual(decode({ $: 'view', type: 'Uint8Array', v: 'AQI=' }), new Uint8Array([1, 2]));
});

const storage = keys => ({ length: keys.length, key: i => keys[i] ?? null });

test('Small Works exports its own keys only, without the feedback name', () => {
  const keys = ['small-works-cast-local-v2', 'small-works-cast-outcomes-v1', 'small-works-source-journal-v2', 'small-works-canonical-intro-7',
    'small-works-hf-lab-feedback-name', 'hf-lab-recording-off', 'kit:music', 'lantern:best', 'small-worksX'];
  assert.deepEqual(localKeys(storage(keys), SMALLWORKS), ['small-works-canonical-intro-7', 'small-works-cast-local-v2', 'small-works-cast-outcomes-v1', 'small-works-source-journal-v2']);
  assert.deepEqual(SMALLWORKS.dbs, ['small-works-saves-hf4']);
});

test('Neighbours exports its own keys only, without the feedback name', () => {
  const keys = ['alder-follow', 'neighbours-guide-skipped', 'neighbours-hf-lab-feedback-name', 'alder-follow-x', 'hf-lab-recording-off'];
  assert.deepEqual(localKeys(storage(keys), NEIGHBOURS), ['alder-follow', 'neighbours-guide-skipped']);
  assert.deepEqual(NEIGHBOURS.dbs, ['alder-quay', 'neighbours-hf4-prepared']);
});

test('the specs name the keys and databases the games actually use', () => {
  const source = file => readFileSync(new URL(`../archive/games/${file}`, import.meta.url), 'utf8');
  const store = source('smallworks/src/workshop-storage.ts');
  for (const name of ['small-works-cast-local-v2', 'small-works-cast-outcomes-v1', 'small-works-source-journal-v2', 'small-works-saves-hf4']) assert.ok(store.includes(`'${name}'`), name);
  assert.match(source('neighbours/neighbours/src/ui/persistence.ts'), /const DATABASE = "alder-quay";/);
  assert.match(source('neighbours/neighbours/src/prepared-town-store.ts'), /indexedDB\.open\("neighbours-hf4-prepared", 1\)/);
  assert.match(source('neighbours/neighbours/src/App.tsx'), /"neighbours-guide-skipped"/);
  assert.match(source('neighbours/neighbours/src/ui/useVisitorSession.ts'), /"alder-follow"/);
  assert.match(source('lefthand/src/shelf.ts'), /const KEY = "lefthand-run@5";/);
  assert.match(source('lefthand/src/main.ts'), /localStorage\.setItem\("lefthand-guide-done", "1"\)/);
  assert.match(source('lefthand/src/main.ts'), /localStorage\.setItem\("lefthand-notice-v1", "1"\)/);
  assert.match(source('warren/src/ui/store.ts'), /const DB = 'warren';\s+const STORE = 'pages';/);
  assert.match(source('warren/src/ui/app.ts'), /const SAVE_KEY = 'hill';/);
  assert.match(source('warren/src/ui/app.ts'), /localStorage\.setItem\('warren\.guide\.seen', '1'\)/);
  assert.match(source('word/src/main.ts'), /const saveKey = 'his-word-save-v1';\s+const noticeKey = 'his-word-notice-v1';\s+const guideKey = 'his-word-guide-v1';/);
});

test('The Left Hand, The Warren and His Word export their own saves and settings', () => {
  const keys = [
    'lefthand-run@5', 'lefthand-guide-done', 'lefthand-notice-v1', 'lefthand-run@5-example',
    'warren.guide.seen', 'warren-lab-feedback-name', 'warren.guide.seen-example',
    'his-word-save-v1', 'his-word-notice-v1', 'his-word-guide-v1', 'his-word-save-v1-example',
    'hf-lab-recording-off',
  ];
  assert.deepEqual(localKeys(storage(keys), LEFTHAND), ['lefthand-guide-done', 'lefthand-notice-v1', 'lefthand-run@5']);
  assert.deepEqual(LEFTHAND.saves, ['lefthand-run@5']);
  assert.deepEqual(localKeys(storage(keys), WARREN), ['warren.guide.seen']);
  assert.deepEqual(WARREN.dbs, ['warren']);
  assert.deepEqual(localKeys(storage(keys), WORD), ['his-word-guide-v1', 'his-word-notice-v1', 'his-word-save-v1']);
  assert.deepEqual(WORD.saves, ['his-word-save-v1']);
});

test('the save index links to each closed game’s export page', () => {
  const page = file => readFileSync(new URL(`../experiments/saves/${file}`, import.meta.url), 'utf8');
  const index = page('index.html');
  const specs = [SMALLWORKS, NEIGHBOURS, LEFTHAND, WARREN, WORD];
  assert.deepEqual([...index.matchAll(/href="\.\/([a-z]+)\/"/g)].map(match => match[1]), specs.map(spec => spec.game));
  for (const spec of specs) {
    assert.equal(spec.closes, '2026-12-15');
    assert.match(page(`${spec.game}/index.html`), /<script type="module" src="\.\/page\.js"><\/script>/);
    assert.match(page(`${spec.game}/page.js`), /archiveNotice\(\{ \.\.\.SPEC, closed: true \}/);
  }
});

test('file name and record count', () => {
  assert.equal(fileName('smallworks', new Date('2026-12-08T23:30:00Z')), 'smallworks-save-2026-12-08.json');
  const envelope = { format: FORMAT, localStorage: { a: '1', b: '2' }, indexedDB: { db: { version: 1, stores: { s: { records: [[1, 2], [3, 4], [5, 6]] }, t: { records: [] } } } } };
  assert.equal(records(envelope), 5);
});
