import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { captureSet, locked, openGame } from '../experiments/all/capture.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(import.meta.dirname, '.capture-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const read = path => readFileSync(path, 'utf8');
const files = ['-loop', '', '-m', '-s'];
function encode(key, dir, content = 'new') {
  const slug = key.split(':')[0];
  for (const suffix of files) writeFileSync(join(dir, slug + suffix + '.webp'), content);
  return { slug, still: content.length, loop: content.length, seconds: 5, ms: 5000, fps: 10 };
}

test('a failed poster after a loop leaves the whole requested batch unchanged', async t => {
  const out = fixture(t), manifest = join(out, 'sizes.json');
  const old = JSON.stringify(['fox', 'haul'].map(key => encode(key, out, 'old take')));
  writeFileSync(manifest, old);
  await assert.rejects(captureSet(['fox', 'haul'], out, (key, dir) => {
    if (key === 'fox') return encode(key, dir);
    writeFileSync(join(dir, 'haul-loop.webp'), 'new');
    throw new Error('cwebp failed');
  }), /cwebp failed/);
  for (const file of readdirSync(out)) assert.equal(read(join(out, file)), file === 'sizes.json' ? old : 'old take', file);
});

test('publication rolls back earlier replacements on a later filesystem error', async t => {
  const out = fixture(t);
  writeFileSync(join(out, 'haul-loop.webp'), 'old');
  mkdirSync(join(out, 'haul-s.webp'));
  await assert.rejects(captureSet(['haul'], out, encode));
  assert.equal(read(join(out, 'haul-loop.webp')), 'old');
  assert.deepEqual(readdirSync(out).sort(), ['haul-loop.webp', 'haul-s.webp']);
});

test('partial recapture preserves unrelated rows and updates the entire set', async t => {
  const out = fixture(t), manifest = join(out, 'sizes.json');
  const other = encode('other', out, 'unchanged');
  writeFileSync(manifest, JSON.stringify([other, encode('haul', out, 'old take')]));
  await captureSet(['haul'], out, encode);
  assert.deepEqual(JSON.parse(read(manifest)), [other, { slug: 'haul', still: 3, loop: 3, seconds: 5, ms: 5000, fps: 10 }]);
  for (const suffix of files) assert.equal(read(join(out, 'haul' + suffix + '.webp')), 'new');
});

test('a missing still stops publication even if the encoder reported success', async t => {
  const out = fixture(t);
  await assert.rejects(captureSet(['haul'], out, (key, dir) => {
    const entry = encode(key, dir);
    rmSync(join(dir, 'haul-m.webp'));
    return entry;
  }), /haul-m.webp/);
  assert.deepEqual(readdirSync(out), []);
});

test('candidates and empty batches never rewrite or create sizes.json', async t => {
  const out = fixture(t), manifest = join(out, 'sizes.json');
  await captureSet(['haul:alt'], out, encode);
  assert.equal(existsSync(manifest), false);
  assert.equal(read(join(out, 'haul-alt/haul-loop.webp')), 'new');
  const original = JSON.stringify([encode('haul', out, 'old')]);
  writeFileSync(manifest, original);
  for (const keys of [['haul:previous'], []]) {
    await captureSet(keys, out, encode);
    assert.equal(read(manifest), original);
  }
  await assert.rejects(captureSet(['missing'], out, encode), /no such game/);
  assert.equal(read(manifest), original);
});

test('malformed manifests fail closed, and only a missing manifest starts a new list', async t => {
  const out = fixture(t), manifest = join(out, 'sizes.json');
  await captureSet(['fox'], out, encode);
  const valid = JSON.parse(read(manifest));
  assert.equal(valid[0].slug, 'fox');
  for (const bad of ['[', '{}', '[null]', '[{"slug":"fox"}]', JSON.stringify([...valid, ...valid])]) {
    writeFileSync(manifest, bad);
    await assert.rejects(captureSet(['haul'], out, encode), /sizes.json/);
    assert.equal(read(manifest), bad);
    assert.equal(existsSync(join(out, 'haul.webp')), false);
  }
});

test('the lock propagates ENOENT, bounds contention and releases only its own lock', async t => {
  const lock = join(fixture(t), 'lock');
  // Fail on any unexpected sleep, even if the retry loop has no deadline.
  const timer = t.mock.method(globalThis, 'setTimeout', () => assert.fail('unexpected retry'));
  await assert.rejects(locked(assert.fail, join(lock, 'missing'), 0), { code: 'ENOENT' });
  writeFileSync(lock, 'not a lock directory');
  await assert.rejects(locked(assert.fail, lock), { code: 'EEXIST' });
  rmSync(lock);
  mkdirSync(lock);
  await assert.rejects(locked(assert.fail, lock, 0), /timed out/i);
  assert.ok(existsSync(lock));
  timer.mock.mockImplementationOnce(resolve => { rmSync(lock, { recursive: true }); resolve(); });
  await assert.rejects(locked(() => { throw new Error('take failed'); }, lock), /take failed/);
  assert.equal(existsSync(lock), false);
});

for (const key of ['haul', 'haul:previous', 'haul:alt', 'haul:round1']) {
  test(key + ' starts practice from a fresh profile with the solo link hidden', async () => {
    let practice = false, ready = false, order;
    const page = {
      async goto(href) {
        const url = new URL(href);
        assert.equal(url.searchParams.get('labRunSource'), 'agent');
        assert.equal(url.searchParams.get('lang'), 'en');
        practice = url.pathname === '/haul/play/' && url.searchParams.get('mode') === 'practice';
      },
      locator(selector) {
        assert.notEqual(selector, '#solo', 'fresh lobby hides #solo');
        assert.ok(practice);
        if (selector === '#field') return { boundingBox: () => ({ x: 0, y: 0, width: 390, height: 500 }) };
        assert.equal(selector, '#allocation');
        return { evaluate: fn => fn({ dispatchEvent(event) { assert.equal(event.type, 'input'); order = this.value; } }) };
      },
      async waitForFunction() { ready = practice; },
      async waitForSelector(selector) { assert.equal(selector, '#allocation:enabled'); ready = practice; },
      async evaluate() {}, async addStyleTag() {}, async focus() {},
    };
    const context = {
      newPage: () => page,
      async route(pattern, handle) {
        assert.match('https://example.test/haul/play/haul.js', pattern);
        const source = read(new URL('../workers/crumbwar/public/haul/play/haul.js', import.meta.url));
        await handle({
          fetch: async () => ({ ok: () => true, text: async () => source }),
          fulfill: ({ body }) => assert.match(body, /window\.previewHaul =/),
        });
      },
    };
    await openGame(key, context, {});
    assert.ok(ready);
    if (key === 'haul') assert.equal(order, '9');
  });
}
