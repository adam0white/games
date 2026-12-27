import { appendFileSync } from 'node:fs';
import { gameMatrix, gamesToCheck, phoneChecks, labAiTestsNeeded } from './lib.mjs';
import { registry, run } from './context.mjs';
const base = process.argv[2];
if (!base) throw new Error('Base commit required');
const paths = run('git', ['diff', '--name-only', base, 'HEAD']).split('\n').filter(Boolean);
const games = gamesToCheck(registry, paths, process.env.EVENT);
// The run on main after a merge checks no phone either: the pull request already checked what it changed.
// Every game and every phone check run nightly and by hand (schedule, workflow_dispatch).
const push = process.env.EVENT === 'push';
// Count selected games once, even when a game has several jobs.
const selected = JSON.stringify(games);
const matrix = JSON.stringify(gameMatrix(games));
const every = process.env.EVENT === 'schedule' || process.env.EVENT === 'workflow_dispatch';
const phoneOnly = push ? '' : every ? 'all' : phoneChecks(paths);
// Slow suites that only a few paths reach. Nightly and by hand they always run.
const touched = prefixes => every || paths.some(path => prefixes.some(prefix => path.startsWith(prefix)));
const cinderhill = touched(['experiments/cinderhill/', 'workers/cinderhill/', '.node-version', '.github/workflows/ci.yml']);
// experiments/kit/: the Haul page tests (workers/crumbwar/test) load the real kit, lab.js included. Games PR 533 changed only
// kit/lab.js, skipped them, and left two of them red on main (2026-11-29).
const workers = touched(['workers/', 'experiments/cinderhill/', 'experiments/exile/', 'experiments/kit/', 'package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml', '.node-version', '.github/workflows/ci.yml']);
const labai = every || labAiTestsNeeded(paths);
const phone = phoneOnly !== '';
if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `games=${selected}\nmatrix=${matrix}\ncount=${games.length}\ntotal=${registry.games.length}\nphone=${phone}\nphoneOnly=${phoneOnly}\ncinderhill=${cinderhill}\nworkers=${workers}\nlabai=${labai}\n`);
else console.log(selected);
