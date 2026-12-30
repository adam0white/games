// Run through lab/scripts/suite-lock.ts. Uses Git and tar. No installed game dependencies.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync,
  readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const commit = '6b6501df3fa627c587c89a44dbfa864749742a39';
const here = import.meta.dirname;
const root = resolve(here, '../../..');
const arms = {
  control: [], lesson: [], follow: [], forks: [], plots: ['idlecrew'], table: ['home-table'], worth: ['cargo-worth'],
  priority: ['need-priority'], combined: ['idlecrew', 'home-table', 'need-priority'],
  rested: ['nap'], supper: ['bedside'], stalled: ['harvest-work'],
  crew: ['free-crew', 'home-table', 'need-priority'],
};
const [arm, seed, dest, prior, days = '16'] = process.argv.slice(2);
assert(Object.hasOwn(arms, arm) && ['1', '461', '20261229'].includes(seed) && dest,
  'repeat.mjs ARM SEED NEW-DIRECTORY [PREVIOUS-PREFIX|-] [DAYS]');
assert(/^(?:[1-9]|1[0-6])$/.test(days));
const lesson = arm === 'lesson' || arm === 'follow';
if (lesson) {
  assert(seed === '20261229' && prior && prior !== '-' && process.argv.length === 6,
    'repeat.mjs lesson|follow 20261229 NEW-DIRECTORY DAWN-17-OR-81-PREFIX');
}
if (arm === 'forks') {
  assert(seed === '20261229' && prior && prior !== '-' && process.argv.length === 6,
    'repeat.mjs forks 20261229 NEW-DIRECTORY DAWN-81-PREFIX');
}
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = readFileSync(join(here, 'modules.sha256'), 'utf8');
assert.equal(sha(manifest), '0a04559dbc8364f2476de08907c9d32361f2cd3f7861e57ee18c3f19920b73cb');
const files = manifest.trimEnd().split('\n').map(line => line.split('  '));
const tmp = mkdtempSync(join(tmpdir(), 'alder-'));
function apply(cwd, name) {
  const args = ['apply', '--unidiff-zero', '--whitespace=error', join(here, name + '.patch')];
  execFileSync('git', args, { cwd });
}
try {
  const base = join(tmp, 'base'), trial = join(tmp, 'trial');
  mkdirSync(base);
  const archive = execFileSync('git', ['archive', commit, 'package.json', ...files.map(([, f]) => f)],
    { cwd: root, maxBuffer: 16 * 1024 * 1024 });
  execFileSync('tar', ['-xf', '-'], { cwd: base, input: archive });
  apply(base, 'frozen-runtime-base');
  for (const [hash, f] of files) assert.equal(sha(readFileSync(join(base, f))), hash, f);
  cpSync(base, trial, { recursive: true });
  for (const name of arms[arm]) apply(trial, name);
  const helper = 'scripts/exile-research-fields.mjs';
  if (existsSync(join(trial, helper))) copyFileSync(join(trial, helper), join(base, helper));

  // The original study overlaid only the parent. Every room wake ran on the base.
  const env = { ...process.env, EXILE_STUDY_LIVES: '1', EXILE_STUDY_FOOD: '1',
    EXILE_MARKET_COPY: resolve(dest, 'dawn.gz'), EXILE_RESEARCH_TRIAL: trial };
  delete env.EXILE_MARKET_INPUT;
  delete env.EXILE_MARKET_PREVIOUS;
  if (prior && prior !== '-') {
    env.EXILE_MARKET_INPUT = resolve(prior + '.gz');
    env.EXILE_MARKET_PREVIOUS = resolve(prior + '.ndjson');
  }
  mkdirSync(dest);
  const file = arm === 'forks' ? 'forks.json' : lesson ? arm + '.ndjson' : 'dawn.ndjson';
  const out = openSync(join(dest, file), 'wx');
  try {
    if (arm === 'forks') {
      execFileSync(process.execPath, [join(here, 'forks.mjs'), base, resolve(prior), resolve(dest)],
        { cwd: base, stdio: ['ignore', out, 'inherit'] });
    } else if (lesson) {
      execFileSync(process.execPath, [join(here, 'lesson.mjs'), base, resolve(prior), ...(arm==='follow' ? ['--follow'] : [])],
        { cwd: base, stdio: ['ignore', out, 'inherit'] });
    } else execFileSync(process.execPath, ['--import', join(here, 'overlay.mjs'),
      'scripts/bench-exile-kernel.mjs', days, '6', seed, 'road', 'tick', 'prime'],
    { cwd: base, env, stdio: ['ignore', out, 'inherit'] });
  } finally { closeSync(out); }
} finally { rmSync(tmp, { force: true, recursive: true }); }
