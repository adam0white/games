import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { appendFileSync, cpSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, existsSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { tmpdir } from 'node:os';
import { build, imports, zip } from './portal-zip.mjs';

test('imports: static, dynamic and script src', () => {
  assert.deepEqual(imports(`import { a } from './a.js?v=2'; const b = () => import("../kit/b.js"); import './c.js';\n<script src="/notes/button.js" defer></script>`),
    ['./a.js?v=2', '../kit/b.js', './c.js', '/notes/button.js']);
});

for (const portal of ['itch', 'strict']) test(`ant-promotion: Garden loads entirely from the ${portal} zip`, async t => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const { out } = build({ slug: 'ant-promotion', portal, out: join(dir, portal) });
  const archive = join(dir, 'unpacked');
  execFileSync('unzip', ['-q', zip(out).file, '-d', archive]);
  const files = new Set(readdirSync(archive, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile()).map(entry => join(entry.parentPath, entry.name)));
  const read = file => readFileSync(join(archive, file), 'utf8');
  const page = read('index.html');
  assert.ok(page.includes(`window.PORTAL = "${portal}"`));

  if (portal === 'strict') {
    // Inspect every extracted entry, including comments, unused files, kit, vendor and binary assets.
    for (const file of files) {
      let content = readFileSync(file, 'latin1');
      if (file === join(archive, 'vendor/r187/three.core.js')) {
        // Three creates XHTML elements with this namespace identifier. It never requests it.
        content = content.replace('document.createElementNS("http://www.w3.org/1999/xhtml",', '');
      }
      assert.equal(content.match(/:\/\/|(?<!\\)\/\/[\w\[]/)?.[0], undefined, file);
    }
  }

  // Exercise the same calls the menu, end cards and language switch make, without a DOM.
  const load = name => import(pathToFileURL(join(archive, 'kit', name)));
  const { langAsk, langLabel, targetOf } = await load('lang.js');
  assert.equal(typeof langLabel, 'function');
  assert.equal(targetOf('en'), 'tr');
  assert.equal(targetOf('tr'), 'en');
  const ask = langAsk({ after: assert.fail });
  ask.relabel();
  assert.doesNotMatch(read('kit/lang.js'), /lang-request|kit-lang-dialog|LANG_DISCORD/);
  const { hubLink } = await load('home.js');
  let touched = false;
  hubLink({ querySelector() { touched = true; } });
  assert.equal(touched, false, 'no More games link');
  assert.ok(!files.has(join(archive, 'kit/community.js')));

  function target(base, url) {
    const label = `${base} -> ${url}`;
    assert.match(url, /^\.\//, label);
    assert.doesNotMatch(url, /\.\.\/|\\/, label);
    const file = join(dirname(base), url.split(/[?#]/)[0]);
    assert.ok(files.has(join(archive, file)), label);
    return file;
  }

  // Walk the actual module graph, including dynamic imports and minified from"..." clauses.
  // The packager's imports() only reports relative specifiers, so check independently here.
  const modules = new Set(['index.html']);
  for (const [, src] of page.matchAll(/<script\b[^>]*\bsrc=["']([^"']+)["']/gi)) modules.add(target('index.html', src));
  for (const file of modules) {
    const code = read(file).replace(/^\s*\/\/.*$/gm, '');
    if (!file.includes('/')) {
      assert.equal(code.match(/https?:\/\/|\.\.\//)?.[0], undefined, `external URL in ${file}`);
      // Fail if a computed URL would escape the literal checks below. Three's generic loaders
      // take URL arguments, but Garden builds its geometry in code and never calls them.
      assert.ok(!/\b(?:fetch|import)\s*\((?!\s*["'`])/.test(code), `computed URL in ${file}`);
    }
    for (const [, url] of code.matchAll(/(?:[\s}]from|\bimport\s*\(?)\s*["'`]([^"'`\n]+)["'`]/g)) {
      modules.add(target(file, url));
    }
    // Garden assets use document-relative fetch URLs. Kit service requests aren't renderer assets.
    if (!file.startsWith('kit/')) {
      for (const [, url] of code.matchAll(/\bfetch\s*\(\s*["'`]([^"'`]+)["'`]/g)) target('index.html', url);
    }
  }
  const preloads = new Set();
  for (const [tag] of page.matchAll(/<link\b[^>]*\brel=["'](?:module)?preload["'][^>]*>/gi)) {
    preloads.add(target('index.html', tag.match(/\bhref=["']([^"']+)["']/i)[1]));
  }
  for (const file of ['garden3d.js', 'vendor/r187/three.module.js', 'vendor/r187/three.core.js']) {
    assert.ok(preloads.has(file), `preload ${file}`);
    assert.ok(modules.has(file), `import ${file}`);
  }
  assert.ok(modules.has('garden-animals.js') && modules.has('vendor/r187/BufferGeometryUtils.js'));
  assert.match(read('vendor/r187/three-LICENSE.txt'), /three\.js authors/);
});

function antFixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'portal-ant-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const source = join(root, 'experiments');
  for (const path of ['ant-promotion', 'kit', 'kitchen/vendor/r187']) {
    cpSync(new URL(`../experiments/${path}`, import.meta.url), join(source, path), { recursive: true });
  }
  return { source, make: () => build({ slug: 'ant-promotion', portal: 'strict', root }) };
}

test('ant-promotion: only module paths and preload hrefs move', t => {
  const { source, make } = antFixture(t);
  const vendor = '../kitchen/vendor/r187/three.core.js', local = './vendor/r187/three.core.js';
  const untouched = [
    `// import '${vendor}';`, `/* import('../kit/save.js') */`,
    `const example = "import x from '${vendor}'";`, `fetch('../kit/save.js');`,
    `const link = '<link rel="preload" href="${vendor}">';`,
  ].join('\n');
  const html = [
    `<a href="${vendor}">../kit/save.js</a>`, `<link rel="stylesheet" href="${vendor}">`,
    `<link rel="not-preload" href="${vendor}">`, `<div title='<link rel="preload" href="${vendor}">'></div>`,
    `<!-- <link rel="preload" href="${vendor}"> -->`, `<script type="module">${untouched}</script>`,
  ].join('\n');
  appendFileSync(join(source, 'ant-promotion/index.html'), `${html}\n<link data-href="${vendor}" href='${vendor}' rel="preload">`);
  writeFileSync(join(source, 'ant-promotion/extra.js'), `${untouched}\nimport '${vendor}'; import("../kit/save.js");`);
  const { out } = make();
  const page = readFileSync(join(out, 'index.html'), 'utf8');
  assert.ok(page.includes(html));
  assert.ok(page.includes(`<link data-href="${vendor}" href='${local}' rel="preload">`));
  assert.equal(readFileSync(join(out, 'extra.js'), 'utf8'), `${untouched}\nimport '${local}'; import("./kit/save.js");`);
});

test('ant-promotion: strict refuses external URLs anywhere in the copy', t => {
  const { source, make } = antFixture(t);
  for (const [path, url] of [
    ['ant-promotion/unused.png', '\0https://outside.test/image'],
    ['ant-promotion/unused.css', 'url(//outside.test/font)'],
    ['ant-promotion/data.json', String.raw`{"url":"https:\/\/outside.test\/data"}`],
    ['kit/save.js', '\n// HTTPS://outside.test/'],
    ['kitchen/vendor/r187/three.core.js', '\nfetch("http://www.w3.org/1999/xhtml");'],
    ['kitchen/vendor/r187/three-LICENSE.txt', 'http://www.w3.org/1999/xhtml/extra'],
  ]) {
    const file = join(source, path);
    const original = existsSync(file) ? readFileSync(file) : Buffer.alloc(0);
    appendFileSync(file, url);
    assert.throws(make, error => error.message.includes('external URL') && error.message.includes(path.split('/').at(-1)), path);
    writeFileSync(file, original);
  }
});

test('other games keep every entry byte for byte from the pre-Ant builder', async t => {
  // Pin the script blob from origin/main (4ef3da81). Give both builders the same inputs
  // so edits to a game or kit don't require updating a snapshot of its entire archive.
  const dir = mkdtempSync(join(tmpdir(), 'portal-baseline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const baseline = join(dir, 'baseline.mjs');
  writeFileSync(baseline, execFileSync('git', ['cat-file', 'blob', '138c8107e9bfb5fd30a12a12454414acf04b8001']));
  const before = await import(pathToFileURL(baseline));
  for (const slug of ['lantern', 'kitchen', 'cinderhill']) {
    for (const portal of ['itch', 'strict']) {
      const options = { slug, portal, root: dirname(import.meta.dirname) };
      const old = before.build({ ...options, out: join(dir, 'old') }).out;
      const current = build({ ...options, out: join(dir, 'current') }).out;
      // Compare the zip inputs. The zip headers also encode the build time.
      const entries = path => readdirSync(path, { recursive: true }).sort();
      const files = entries(old);
      assert.deepEqual(entries(current), files, `${slug} ${portal}`);
      for (const file of files) {
        if (statSync(join(old, file)).isDirectory()) continue;
        let now = readFileSync(join(current, file));
        // The one change since: a game's other pages set PORTAL too (2026-12-24; the test for Cinderhill's pages is below).
        if (file.endsWith('.html') && file !== 'index.html') now = Buffer.from(now.toString('utf8').replace(`<script>window.PORTAL = "${portal}";</script>\n`, ''));
        assert.ok(readFileSync(join(old, file)).equals(now), `${slug} ${portal} ${file}`);
      }
    }
  }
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

test('cinderhill: every page with a script knows it runs on a portal before the script starts', () => {
  const dir = mkdtempSync(join(tmpdir(), 'portal-'));
  try {
    const made = build({ slug: 'cinderhill', portal: 'strict', out: join(dir, 'cinderhill') });
    const pages = readdirSync(made.out, { recursive: true }).filter(f => f.endsWith('.html'));
    assert.ok(pages.includes('painter.html') && pages.includes(join('game', 'index.html')), pages.join());
    for (const f of pages) {
      const page = readFileSync(join(made.out, f), 'utf8'), first = page.search(/<script[\s>]/);
      if (first < 0) continue;
      const set = page.indexOf('<script>window.PORTAL = "strict";</script>'), module = page.search(/<script type="module"/);
      assert.ok(set >= 0 && (module < 0 || set < module), `${f} sets PORTAL before its modules, so nothing is recorded`);
      assert.doesNotMatch(page, /\/notes\/button\.js/, f);
    }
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
    for (const f of ['three.module.js','three.core.js','three-LICENSE.txt']) {
      assert.ok(existsSync(join(dir, 'exile', 'vendor', 'r187', f)), 'Exile portal needs ' + f);
    }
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
