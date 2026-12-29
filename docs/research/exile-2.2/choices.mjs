// From this checkout, pass a clean Exile 2.1 games checkout as the only argument.
// Feed both implementations the same fictional inputs. Only the 2.1 result
// reaches the next step in a 2.1 test. Calls can nest, so counts are not sessions.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

const file = fileURLToPath(import.meta.url);
const current = resolve(import.meta.dirname, '../../..');
const story = dir => pathToFileURL(join(dir, 'experiments/exile/frontier/story') + sep).href;
const release = '967bee3273882750cfe2971f8a9d8b70664182cd';

if (resolve(process.argv[1]) === file) {
  assert.equal(process.argv.length, 3, 'Pass the path to a 2.1 games checkout');
  const prior = resolve(process.argv[2]);
  assert.notEqual(prior, current);
  const git = (...args) => execFileSync('git', args, { cwd: prior, encoding: 'utf8' }).trim();
  assert.equal(git('rev-parse', 'HEAD'), release);
  assert.equal(git('status', '--porcelain', '--untracked-files=no'), '');
  const tests = [
    'absence-view', 'absence', 'arrival', 'attendance', 'bowl', 'company', 'contacts',
    'crossroads', 'dawn-letter', 'errands', 'guide', 'inquest', 'lamb', 'passenger',
    'shelter', 'story', 'talk-terms', 'treaty', 'unavailable', 'vaults', 'visits',
  ].map(key => 'scripts/exile-' + key + '.test.mjs');
  const dir = mkdtempSync(join(tmpdir(), 'exile-dialogue-'));
  try {
    const counts = join(dir, 'counts.ndjson');
    execFileSync(process.execPath, ['--import', file, '--test', '--test-concurrency=1', ...tests], {
      cwd: prior, stdio: 'inherit', env: { ...process.env, EXILE_DIALOGUE_TOTALS: counts },
    });
    const rows = readFileSync(counts, 'utf8').trim().split('\n').map(line => JSON.parse(line));
    const sum = key => rows.reduce((n, row) => n + row[key], 0);
    const result = { files: rows.length, accepted: sum('accepted'), refused: sum('refused'), changed: sum('changed') };
    console.log(result);
    assert.deepEqual(result, { files: 21, accepted: 10906, refused: 469, changed: 0 });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
} else {
  const prior = story(process.cwd()), next = story(current);
  assert.notEqual(prior, next);
  assert(process.env.EXILE_DIALOGUE_TOTALS);
  const { host } = await import(new URL('../../hf/roles.js', prior));
  const { bind } = await import(new URL('../../hf/roles.js', next));
  const counts = { accepted: 0, refused: 0, changed: 0 };
  // Display copy may change. Keep every field that can affect a later choice.
  function receipt(result) {
    if (result == null) return result;
    const { message, title, ...rest } = result;
    return rest;
  }
  globalThis.compareChoice = (kind, previous, candidate, args) => {
    const copy = structuredClone(args);
    // A structured clone has no WeakMap entry. These are the two host facts
    // the old conversations read. The household-only path has no world.
    const h = kind === 'choose' ? null : host(args[0]);
    if (h?.deceased) {
      const ids = Object.keys(args[0].residents);
      const dead = new Set(ids.filter(id => h.deceased(id)));
      const away = new Set(ids.filter(id => h.unavailable(id)));
      bind(copy[0], { deceased: id => dead.has(id), unavailable: id => away.has(id) });
    }
    const a = previous(...args), b = candidate(...copy);
    counts[a?.ok ? 'accepted' : 'refused']++;
    if (!isDeepStrictEqual(structuredClone([args, receipt(a)]), structuredClone([copy, receipt(b)]))) counts.changed++;
    return a;
  };
  process.once('exit', () => appendFileSync(process.env.EXILE_DIALOGUE_TOTALS, JSON.stringify(counts) + '\n'));
  registerHooks({ load(url, context, nextLoad) {
    const mod = nextLoad(url, context);
    if (!url.startsWith(prior)) return mod;
    const name = url.slice(prior.length);
    const fn = name === 'index.js' ? 'choose' : ['treaty.js', 'inquest.js'].includes(name) ? 'decide' : null;
    if (!fn) return mod;
    const original = 'export function ' + fn + '(';
    const code = String(mod.source);
    assert.equal(code.split(original).length, 2);
    const dest = new URL(name, next).href;
    return { ...mod, source: code.replace(original, 'function previousChoice(') +
      '\nimport { ' + fn + ' as candidateChoice } from ' + JSON.stringify(dest) + ';\n' +
      'export function ' + fn + '(...args) { return globalThis.compareChoice(' +
      JSON.stringify(fn) + ', previousChoice, candidateChoice, args); }\n' };
  } });
}
