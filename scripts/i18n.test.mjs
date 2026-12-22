// Translation tables (every experiments/**/words.js). Each fails with the file and the keys:
//   a key English has that another language the file declares lacks (the player would see English mid-sentence);
//   a key English declares that nothing in the game asks for (dead copy a translator would still be asked to translate).
// "Asks for" is read from the source, not run: a quoted key, a data-i18n* attribute, a template such as `level${n}` or
// `${id}_${v}`, or 'set_' + id, in the game's folder, the kit, or the words file's own helpers. A key built some other
// way reads as unused; ask for it with a literal or a template. Also the pseudo-locale for testing (?lang=xx, kit/i18n.js).
import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const kitDir = join(root, 'experiments/kit');
// Other threads own these games; their gaps are reported to them, not fixed here (2026-12-02 sweep). Remove a line when its
// owner has checked the list the test prints for it.
const SKIP_UNUSED = new Set(['experiments/lantern/words.js', 'experiments/advisors/words.js', 'experiments/kitchen/words.js']);

// A words file calls words(tables) or exports its tables. Loading it with a stand-in kit/i18n.js hands over the tables.
const STUB = 'data:text/javascript,' + encodeURIComponent('export function words(t) { (globalThis.__i18nTables ||= []).push(t); return { t: k => k, lang: () => "en", setLang: l => l, apply() {}, langs: Object.keys(t) }; }');
registerHooks({ resolve(spec, ctx, next) {
  if (/(^|\/)kit\/i18n\.js$/.test(spec) && /\/words\.js$/.test(ctx.parentURL || '')) return { url: STUB, shortCircuit: true };
  if (spec.startsWith('/kit/')) return { url: pathToFileURL(join(kitDir, spec.slice(5))).href, shortCircuit: true };
  return next(spec, ctx);
} });

function walk(dir, skipDirs, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) { if (!skipDirs.has(p)) walk(p, skipDirs, out); } else out.push(p);
  }
  return out;
}
const SOURCE = /\.(m?js|html)$/;
const all = walk(join(root, 'experiments'), new Set());
const wordFiles = all.filter(p => p.endsWith('/words.js'));
const wordDirs = new Set(wordFiles.map(p => dirname(p)));
const kitText = readdirSync(kitDir).filter(n => n.endsWith('.js')).map(n => readFileSync(join(kitDir, n), 'utf8')).join('\n');

test('the game language dialog and the top bar use the same Discord wording', () => {
  const top = readFileSync(join(root, 'experiments/all/top.js'), 'utf8');
  const dialog = readFileSync(join(kitDir, 'lang.js'), 'utf8');
  const lines = [...top.matchAll(/\bdiscuss: (['"])(.*?)\1/g)].map(match => match[2]);
  assert.equal(lines.length, 2);
  assert.deepEqual([...dialog.matchAll(/\bdiscord: (['"])(.*?)\1(?=\s*})/g)].map(match => match[2]), lines);
});

const PLURAL = /\.(zero|one|two|few|many)$/;
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Every key a source asks for: the quoted literals, and one pattern for the keys it builds.
export function asked(text, shared = '') {
  const literals = new Set(), patterns = [];
  // Read token by token, not quote pair by quote pair: an apostrophe in a comment would throw the pairs out of step.
  for (const m of `${text}\n${shared}`.matchAll(/['"`]([\w.:@-]+)(?=['"`])/g)) literals.add(m[1]);
  // Built keys only from the game's own files: the kit builds its own keys, and its templates would excuse every game.
  for (const m of text.matchAll(/(?<![\w.:@-])([\w.:@-]*)((?:\$\{[^{}]*\}[\w.:@-]*)+)/g)) {
    const parts = [m[1], ...m[2].split(/\$\{[^{}]*\}/).slice(1)];
    if (parts.join('').length >= 1) patterns.push(parts.map(esc).join('.+'));
  }
  for (const m of text.matchAll(/['"]([\w.:@-]+)['"]\s*\+/g)) patterns.push(`${esc(m[1])}.+`);
  for (const m of text.matchAll(/\+\s*['"]([\w.:@-]+)['"]/g)) patterns.push(`.+${esc(m[1])}`);
  const built = patterns.length ? new RegExp(`^(?:${patterns.join('|')})$`) : null;
  const one = key => literals.has(key) || !!built?.test(key);
  // t.count('left', n) asks for 'left.one', 'left.few' and the other plural forms too.
  return key => one(key) || one(key.replace(PLURAL, ''));
}
// A words file's own helpers ask for keys too (t(n === 1 ? 'oneStar' : 'stars')); its key declarations do not count.
export const helpers = self => self.replace(/(^|[{,]\s*)(['"]?)([\w.:@-]+)\2\s*:/gm, '$1');

export function gaps(tables, isAsked) {
  const en = Object.keys(tables.en || {});
  // A plural form ('left.one') belongs to the languages that need it; English needs 'one', Turkish needs none.
  const missing = Object.keys(tables).filter(l => l !== 'en').map(l => [l, en.filter(k => !PLURAL.test(k) && !Object.hasOwn(tables[l] || {}, k))]).filter(([, ks]) => ks.length);
  return { missing, unused: en.filter(k => !isAsked(k)) };
}

async function tablesOf(file) {
  const before = (globalThis.__i18nTables ||= []).length;
  const mod = await import(pathToFileURL(file).href);
  const called = globalThis.__i18nTables.slice(before);
  if (called.length) return called;
  return Object.values(mod).filter(v => v && typeof v === 'object' && v.en && typeof v.en === 'object' && Object.keys(v).length > 1);
}

test('every words file: each declared language has every English key, and every English key is asked for', async () => {
  const problems = [];
  for (const file of wordFiles) {
    const rel = relative(root, file), dir = dirname(file);
    const nested = new Set([...wordDirs].filter(d => d !== dir && d.startsWith(dir + '/')));
    const text = all.filter(p => SOURCE.test(p) && p !== file && p.startsWith(dir + '/') && ![...nested].some(d => p.startsWith(d + '/')))
      .map(p => readFileSync(p, 'utf8')).join('\n');
    const isAsked = asked(`${text}\n${helpers(readFileSync(file, 'utf8'))}`, kitText);
    const sets = await tablesOf(file);
    assert.ok(sets.length, `${rel}: no tables found (call words(tables) or export them)`);
    for (const tables of sets) {
      const { missing, unused } = gaps(tables, isAsked);
      for (const [l, ks] of missing) problems.push(`${rel}: ${l} lacks ${ks.join(', ')}`);
      if (unused.length && !SKIP_UNUSED.has(rel)) problems.push(`${rel}: never asked for: ${unused.join(', ')}`);
    }
  }
  assert.deepEqual(problems, []);
});

test('the check fails on a missing Turkish key and on an unused key', () => {
  const tables = { en: { play: 'Play', left: '{n} left', old: 'Gone' }, tr: { play: 'Oyna', old: 'Eski' } };
  const isAsked = asked(`t('play'); el.textContent = t(\`le\${'f'}t\`); <b data-i18n="left">`);
  assert.deepEqual(gaps(tables, isAsked), { missing: [['tr', ['left']]], unused: ['old'] });
  // Built keys count: a template, a prefix and a suffix; a declaration in the words file does not.
  const built = asked(`t(\`\${id}_\${v}\`); t('set_' + id); t(kind + 'Cue'); ${helpers("const en = { oneStar: 'x', 'a.b': 'y' }; t(n === 1 ? 'oneStar' : 'stars');")}`);
  assert.deepEqual(['pace_quick', 'set_pace', 'jumpCue', 'oneStar', 'a.b', 'nope'].map(built), [true, true, true, true, false, false]);
});

test('?lang=xx brackets and lengthens every string, keeps placeholders filled, and is never saved', async () => {
  const saved = [];
  globalThis.location = new URL('https://example.test/game/?lang=xx');
  globalThis.localStorage = { getItem: () => null, setItem: (k, v) => saved.push([k, v]) };
  try {
    const { words } = await import(pathToFileURL(join(kitDir, 'i18n.js')).href);
    const w = words({ en: { play: 'Play', left: '{n} left', pair: ['one', 'two'] }, tr: { play: 'Oyna', left: '{n} kaldı' } });
    assert.equal(w.lang(), 'en', 'games index their own tables and formatters by lang()');
    assert.match(w.t('play'), /^\[Play·+\]$/);
    assert.match(w.t('left', { n: 3 }), /^\[3 left·+\]$/);
    assert.ok(w.t('left', { n: 3 }).length >= '3 left'.length * 1.4);
    assert.deepEqual(w.t('pair'), ['one', 'two'], 'a value that is not a string is handed back as it is');
    assert.equal(w.setLang('tr'), 'tr');
    assert.match(w.t('play'), /^\[Oyna·+\]$/, 'still marked after a switch, so a string that misses t() shows up in either language');
    assert.deepEqual(saved, [['kit:lang', 'tr']], 'xx itself is never remembered');
  } finally { delete globalThis.location; delete globalThis.localStorage; }
});

test('t.count picks the plural form by each language\'s own rule; t.day writes a day key in the language', async () => {
  const { words } = await import(pathToFileURL(join(kitDir, 'i18n.js')).href);
  const w = words({ en: { left: '{n} patches left', 'left.one': '{n} patch left' }, tr: { left: '{n} yatak kaldı' }, ar: { left: 'other {n}', 'left.one': 'one', 'left.two': 'two {n}', 'left.few': 'few {n}' } });
  w.setLang('en');
  assert.deepEqual([0, 1, 2].map(n => w.t.count('left', n)), ['0 patches left', '1 patch left', '2 patches left']);
  assert.equal(w.t.day('2026-12-01'), 'Dec 1', 'a day key, not 12-01');
  assert.equal(w.t.count('left', 1200, { n: '1,200' }), '1,200 patches left', 'a formatted number is shown, the raw one picks the form');
  w.setLang('tr');
  assert.deepEqual([1, 2].map(n => w.t.count('left', n)), ['1 yatak kaldı', '2 yatak kaldı'], 'Turkish has one form; English one is not borrowed');
  assert.equal(w.t.day('2026-12-01'), '1 Ara');
  assert.equal(w.t.day('2026-01-31'), '31 Oca', 'the same day in every time zone');
  w.setLang('ar');
  assert.deepEqual([1, 2, 3, 11].map(n => w.t.count('left', n)), ['one', 'two 2', 'few 3', 'other 11']);
  assert.deepEqual(gaps({ en: { left: 'x', 'left.one': 'y' }, tr: { left: 'z' } }, asked("t.count('left', n)")), { missing: [], unused: [] });
});

test('repeated draws reuse the current locale formatters', async t => {
  const { words } = await import(pathToFileURL(join(kitDir, 'i18n.js')).href);
  const made = [];
  for (const key of ['PluralRules', 'DateTimeFormat']) {
    const Native = Intl[key];
    t.mock.method(Intl, key, function (...args) {
      made.push([key, args[0]]);
      return new Native(...args);
    });
  }
  const w = words({ en: { n: '{n} lights', 'n.one': '{n} light' }, tr: { n: '{n} ışık' } });
  for (const [lang, count, date] of [['en', '1 light', 'Dec 1'], ['tr', '1 ışık', '1 Ara']]) {
    for (let i = 0; i < 60; i++) {
      w.setLang(lang);
      assert.equal(w.t.count('n', 1), count);
      assert.equal(w.t.day('2026-12-01'), date);
    }
  }
  assert.equal(made.length, 4, 'one constructor per formatter and locale across 120 draws');
});

test('a switch survives reload without losing the rest of the address or history state', async () => {
  const { words } = await import('../experiments/kit/i18n.js');
  const tables = { en: {}, tr: {} }, state = { position: 4 };
  let saved;
  globalThis.location = new URL('https://example.test/pair/?lang=tr&daily=1#play');
  globalThis.history = { state, replaceState(s, _, url) { this.state = s; globalThis.location = new URL(url); } };
  globalThis.localStorage = { getItem: () => saved, setItem: (_, v) => { saved = v; } };
  try {
    const w = words(tables);
    assert.equal(w.lang(), 'tr');
    w.setLang('en');
    assert.equal(words(tables).lang(), 'en');
    assert.equal(saved, 'en');
    assert.equal(history.state, state);
    assert.equal(location.href, 'https://example.test/pair/?lang=en&daily=1#play');
    delete globalThis.localStorage;
    w.setLang('tr');
    assert.equal(words(tables).lang(), 'tr');
    location.search = '?daily=1';
    w.setLang('en');
    assert.equal(location.search, '?daily=1');
  } finally { delete globalThis.location; delete globalThis.history; delete globalThis.localStorage; }
});
