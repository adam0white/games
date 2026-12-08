import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build, imports } from './portal-zip.mjs';

test('imports: static, dynamic and script src', () => {
  assert.deepEqual(imports(`import { a } from './a.js?v=2'; const b = () => import("../kit/b.js"); import './c.js';\n<script src="/notes/button.js" defer></script>`),
    ['./a.js?v=2', '../kit/b.js', './c.js', '/notes/button.js']);
});

test('a portal copy of lantern loads from its own folder and asks this site for nothing', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'lantern', portal: 'itch', out: join(dir, 'lantern') });
    assert.ok(made.files > 20); assert.ok(made.size < 5 * 1024 * 1024, 'small enough for any portal');
    const page = readFileSync(join(made.out, 'index.html'), 'utf8');
    assert.match(page, /<script>window\.PORTAL = "itch";<\/script>\n<script type="module">/, 'PORTAL is set before the page script');
    assert.doesNotMatch(page, /\/notes\/button\.js/, 'no tester notes script');
    assert.doesNotMatch(page, /rel="manifest"/, 'no web app manifest: a copy is no app (2026-12-08)'); assert.ok(!existsSync(join(made.out, 'manifest.webmanifest')));
    assert.match(page, /<link rel="apple-touch-icon" href="\.\/apple-touch-icon\.png">/, 'the game\'s own icon, relative');
    assert.doesNotMatch(page, /from '\.\.\/kit\//, 'kit imports point inside the copy');
    assert.match(page, /from '\.\/kit\/save\.js'/);
    assert.match(readFileSync(join(made.out, 'modes', 'race.js'), 'utf8'), /from '\.\.\/kit\//);
    assert.ok(existsSync(join(made.out, 'kit', 'settings.js')) && existsSync(join(made.out, 'kit', 'dare.js')));
    assert.ok(!existsSync(join(made.out, 'NOTES.md')) && !existsSync(join(made.out, 'bots.mjs')), 'notes and bots stay home');
    assert.ok(!readdirSync(join(made.out, 'kit')).some(f => !f.endsWith('.js')), 'only kit modules');
    // The two places the page talks to this site are both behind PORTAL.
    assert.match(page, /async function boardCall\(body, url = BOARD_URL\) \{\n  if \(PORTAL\) return null;/);
    assert.match(readFileSync(join(made.out, 'kit', 'lab.js'), 'utf8'), /globalThis\.PORTAL\) return none;/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a page whose module script is loaded by src gets PORTAL before it, and loses the site icons', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'kitchen', portal: 'strict', out: join(dir, 'kitchen') });
    const page = readFileSync(join(made.out, 'index.html'), 'utf8');
    assert.match(page, /<script>window\.PORTAL = "strict";<\/script>\n<script type="module" src="\.\/main\.js">/, 'PORTAL before the first module');
    assert.equal(page.indexOf('window.PORTAL'), page.lastIndexOf('window.PORTAL'), 'set once');
    assert.doesNotMatch(page, /href="\/all\//, 'no icons from this site');
    assert.doesNotMatch(page, /\/notes\/button\.js/);
    assert.match(page, /src="\.\/kit\/visit\.js"/, 'the visit beacon is in the copy, where PORTAL switches it off');
    assert.match(readFileSync(join(made.out, 'kit', 'visit.js'), 'utf8'), /window\.PORTAL\) return;/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('cinderhill: the copy has no friends\' rooms, which need this site', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'cinderhill', portal: 'itch', out: join(dir, 'cinderhill') });
    assert.match(readFileSync(join(made.out, 'index.html'), 'utf8'), /<script>window\.PORTAL = "itch";<\/script>\n<script type="module" src="\.\/war\/main\.js">/);
    const main = readFileSync(join(made.out, 'war', 'main.js'), 'utf8');
    assert.match(main, /if \(PORTAL\) \$\('friends'\)\?\.remove\(\);\nconst NET = PORTAL \? '' :/, 'no room block and no room from the address');
    assert.match(main, /\} else if \(!PORTAL\) \{\n  \$\('roomVs'\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('kitchen: every compressed model art.js asks for first is in the copy, byte for byte', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'kitchen', portal: 'itch', out: join(dir, 'kitchen') });
    const source = new URL('../experiments/kitchen/', import.meta.url);
    const models = readdirSync(new URL('models/', source), { recursive: true }).filter(f => f.endsWith('.glb'));
    assert.ok(models.length >= 118, `${models.length} models`);
    for (const f of models) {
      assert.ok(existsSync(join(made.out, 'models', `${f}.gz`)), `models/${f}.gz is in the copy`);
      assert.ok(readFileSync(join(made.out, 'models', `${f}.gz`)).equals(readFileSync(new URL(`models/${f}.gz`, source))), `models/${f}.gz is unchanged`);
    }
    assert.ok(!made.dropped?.some(f => f.endsWith('.gz')), 'no compressed model is left out');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('cinderhill: the unused screenshots are not in the copy', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'cinderhill', portal: 'itch', out: join(dir, 'cinderhill') });
    assert.deepEqual(readdirSync(made.out).filter(f => /^(nest[1-5]|narrows)\.png$/.test(f)), []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('files of a kind it does not copy are reported, not hidden (Exile: Unity .unityweb)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    assert.ok(build({ slug: 'exile', out: join(dir, 'exile') }).dropped.some(f => f.endsWith('.unityweb')));
    assert.deepEqual(build({ slug: 'lantern', out: join(dir, 'lantern') }).dropped, []);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a bad name or portal is refused', () => {
  assert.throws(() => build({ slug: '../x' }), /not an experiment name/);
  assert.throws(() => build({ slug: 'lantern', portal: 'poki' }), /portal must be/);
});

test('a game\'s own icon stays as a relative link, this site\'s icon goes, and _headers is not reported', () => {
  const root = mkdtempSync(join(tmpdir(), 'portal-root-')), out = mkdtempSync(join(tmpdir(), 'portal-out-'));
  try {
    mkdirSync(join(root, 'experiments', 'fake'), { recursive: true }); mkdirSync(join(root, 'experiments', 'kit'));
    writeFileSync(join(root, 'experiments', 'kit', 'k.js'), 'export const k = 1;\n');
    writeFileSync(join(root, 'experiments', 'fake', 'icon.png'), 'png');
    writeFileSync(join(root, 'experiments', 'fake', '_headers'), '/*\n  X: y\n');
    writeFileSync(join(root, 'experiments', 'fake', 'index.html'), [
      '<link rel="icon" href="/fake/icon.png">', '<link rel="apple-touch-icon" href="/all/touch.png">',
      '<script type="module">import { k } from \'../kit/k.js\';</script>', ''].join('\n'));
    const made = build({ slug: 'fake', root, out });
    const page = readFileSync(join(out, 'index.html'), 'utf8');
    assert.match(page, /<link rel="icon" href="\.\/icon\.png">/);
    assert.doesNotMatch(page, /\/all\/touch\.png/);
    assert.deepEqual(made.dropped, []);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
});
