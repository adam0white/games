// The per-game checks (experiments/**/check.mjs), run nightly on one browser each (Chromium) by
// .github/workflows/game-checks.yml, outside the required `ci` check: a failure turns that run red and blocks nothing.
// Before 2026-12-02 no workflow ran them; four were found broken on main that day (lab-6v5m).
//   node scripts/nightly-checks.mjs [--shard=1/2] [--only=fixit,borrowed] [--list] [--timeout=600]
// PLAYWRIGHT must name a node_modules folder that holds playwright (grapevine joins 'playwright' onto it).
// A line is [path, arguments, node flags, seconds allowed (default --timeout)]. Each check takes its browser its own way, so every line names the arguments that pick Chromium only. A check that
// cannot pick a browser runs both (says so below). A check with no browser runs as is.
// A check left out is listed in SKIPPED with its tracker item; scripts/nightly-checks.test.mjs fails when a
// check.mjs is on neither list.
import { spawn } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

export const root = join(dirname(fileURLToPath(import.meta.url)), '..');

export const CHECKS = [
  ['experiments/advisors/check.mjs', []], // no browser
  ['experiments/alibi/check.mjs', ['--profile=pixel']],
  ['experiments/all/check.mjs', [], ['--experimental-vm-modules']], // no browser; node:vm SourceTextModule
  ['experiments/borrowed/check.mjs', ['chromium'], [], 1500], // the longest: past 600 s on a busy machine (2026-12-02)
  ['experiments/defence/check.mjs', []], // no browser
  ['experiments/ducklings/check.mjs', ['chromium-360x640'], [], 1500], // one of its three phone sizes: all three took 19.5 minutes on a busy Mac (2026-12-22)
  ['experiments/duel/check.mjs', ['chromium'], [], 1500], // plays whole endless runs in real time: 588 and 681 s on the Mac, past 600 s hosted (2026-12-22)
  ['experiments/fixit/check.mjs', ['chromium'], [], 1200], // 526 s on a busy machine (2026-12-02)
  ['experiments/grapevine/check.mjs', ['chromium']],
  ['experiments/harvest/check.mjs', ['chromium']],
  ['experiments/fox/check.mjs', [], [], 2400], // no browser; the whole suite took 23 minutes on the Mac mini (2026-12-21)
  ['experiments/fox/jobs/bird/check.mjs', []], // no browser
  ['experiments/fox/jobs/answer/check.mjs', []], // no browser
  ['experiments/fox/jobs/call/check.mjs', []], // no browser
  ['experiments/fox/jobs/lamp/check.mjs', []], // no browser
  ['experiments/fox/jobs/night/check.mjs', []], // no browser
  ['experiments/fox/jobs/street/check.mjs', []], // no browser
  ['experiments/fox/jobs/towns/check.mjs', []], // no browser
  ['experiments/fox/jobs/bite/check.mjs', []], // no browser
  ['experiments/pair/check.mjs', []], // no browser
  ['experiments/sling/check.mjs', ['chromium']],
  ['experiments/small/night-bells/check.mjs', ['chromium']],
  ['experiments/small/night-podwire/check.mjs', ['chromium']],
  ['experiments/small/night-sand/check.mjs', ['chromium']],
  ['experiments/small/night-splitlight/check.mjs', ['chromium']],
  ['experiments/small/pitch/check.mjs', ['chromium']],
  ['experiments/small/ring/check.mjs', ['chromium']],
  ['experiments/small/thankful/check.mjs', ['chromium']],
  ['experiments/small/wild-pour/check.mjs', ['chromium']],
  ['experiments/small/wild2-face-shift/check.mjs', ['--chromium']],
  ['experiments/today/check.mjs', ['chromium']], // lab-7rr: daily links and friends' links record nothing before the first input
  ['experiments/vine/check.mjs', ['chromium'], [], 1200], // fifteen beds in real time plus three polish parts: 483 s in parts on the Mac (2026-12-22)
  ['experiments/bucketline/check.mjs', []], // no browser
  ['experiments/nighttrain/check.mjs', []], // no browser
  ['experiments/nighttrain/page.check.mjs', ['chromium'], [], 1200], // software WebGL draws a few frames a second
  ['experiments/threecrowns/check.mjs', ['8301', '8400']], // no browser; the 100 seeds in its NOTES.md (30 are too few for its pass lines)
  ['experiments/threecrowns/puzzles.check.mjs', []], // no browser
  ['experiments/threecrowns/page.check.mjs', []], // no browser
  ['experiments/shadow/check.mjs', []], // no browser
  ['experiments/substitute/check.mjs', [], [], 1200], // no browser; 538 s on a hosted runner (2026-12-24)
  ['experiments/substitute/v3.check.mjs', [], [], 1500], // no browser: the rules; 524 s on a hosted runner under rules 6 (2026-12-24)
  ['experiments/substitute/path.check.mjs', [], [], 2400], // no browser: matches and lessons; 10.5 minutes on a hosted runner under rules 6 (2026-12-24)
  ['experiments/substitute/moments.check.mjs', []], // no browser, 40 s
];
// path -> why it is left out, with its tracker item.
export const SKIPPED = {
  // Fails on main at 'Turkish result card: everything is on the screen' (the home link sits below the window); a layout
  // fix, not a check fix. Back on CHECKS with the fix.
  'experiments/small/night-saltplate/check.mjs': 'Turkish result card layout fails on main, lab-9pjk',
  // Pass on macOS but fail in the pinned Linux image (first Game checks run): Flock's pause sheet never shows its map
  // button, and two Next taps do not advance the level. Back on CHECKS once
  // reproduced in that image and fixed.
  'experiments/flock/check.mjs': 'after Pause, at evening 20, neither map button shows on Linux, lab-qvhx',
  'experiments/small/night-channels/check.mjs': 'Next does not advance the level on Linux, lab-qvhx',
  'experiments/small/night-rubbing/check.mjs': 'Next does not return to play on Linux, lab-qvhx',
};

export function allChecks(dir = join(root, 'experiments'), out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name.startsWith('.')) continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) allChecks(p, out); else if (name === 'check.mjs' || name.endsWith('.check.mjs')) out.push(relative(root, p));
  }
  return out.sort();
}

// Shard k of n (1-based): every nth check, so the slow ones spread.
export const shard = (list, k, n) => list.filter((_, i) => i % n === k - 1);

// Runs each check in turn, each in its own process group, killed after timeoutMs. Resolves to the failed lines.
export async function runChecks(list, { timeoutMs = 600_000, cwd = root, log = console.log } = {}) {
  const failed = [];
  for (const [path, args, flags = [], allowed] of list) {
    const limit = allowed ? allowed * 1000 : timeoutMs;
    const t0 = Date.now();
    log(`::group::${path} ${args.join(' ')}`);
    const code = await new Promise(done => {
      const child = spawn(process.execPath, [...flags, path, ...args], { cwd, stdio: 'inherit', detached: true });
      const timer = setTimeout(() => { try { process.kill(-child.pid, 'SIGKILL'); } catch { /* already gone */ } done('timeout'); }, limit);
      child.on('exit', (c, sig) => { clearTimeout(timer); done(c ?? sig); });
      child.on('error', e => { clearTimeout(timer); done(e.message); });
    });
    log('::endgroup::');
    const secs = Math.round((Date.now() - t0) / 1000);
    if (code === 0) log(`ok   ${path} (${secs} s)`);
    else { failed.push({ path, code }); log(`FAIL ${path}: ${code === 'timeout' ? `timed out after ${limit / 1000} s` : `exit ${code}`} (${secs} s)`); }
  }
  return failed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=')[1];
  const [k, n] = (arg('shard') ?? '1/1').split('/').map(Number);
  // --only=fixit,small/night-splitlight runs the lines whose path contains any of those (a by-hand rerun of a few).
  const only = (arg('only') ?? '').split(',').map(s => s.trim()).filter(Boolean);
  const list = shard(only.length ? CHECKS.filter(([p]) => only.some(o => p.includes(o))) : CHECKS, k, n);
  if (process.argv.includes('--list')) { for (const [p, a] of list) console.log(p, ...a); process.exit(0); }
  const failed = await runChecks(list, { timeoutMs: Number(arg('timeout') ?? 600) * 1000 });
  console.log(failed.length ? `\n${failed.length} of ${list.length} checks failed:\n${failed.map(f => `  ${f.path} (${f.code})`).join('\n')}` : `\nall ${list.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}
