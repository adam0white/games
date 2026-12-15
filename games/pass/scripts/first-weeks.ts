/**
 * Makes the files in src/starts/: the kitchen on the first Sunday, for every story in FIRST_WEEKS.
 * Run `pnpm run starts` after a change to the rules, the cooks' words or the framework. It plays ten weeks, which
 * takes about ten minutes. `pnpm run starts --check` plays them all and changes nothing.
 */
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';
import { beginAtWeekTwo, FIRST_WEEKS } from '../src/sim/firstweek.ts';
import { copyKitchen } from '../src/sim/kitchen.ts';

const folder = new URL('../src/starts/', import.meta.url);
const check = process.argv.includes('--check');
const wanted = new Set<string>();
let stale = 0;
for (const pace of [undefined, 'nevin'] as const)
  for (const seed of FIRST_WEEKS[pace ?? 'usual']) {
    const name = `${pace ?? 'usual'}-${seed}.bin`;
    wanted.add(name);
    const text = JSON.stringify(copyKitchen(beginAtWeekTwo(seed, pace)));
    if (check) {
      const same = gunzipSync(readFileSync(new URL(name, folder))).toString() === text;
      if (!same) stale += 1;
      console.log(name, same ? 'is current' : 'is out of date');
    } else {
      const packed = gzipSync(text, { level: 9 });
      writeFileSync(new URL(name, folder), packed);
      console.log(name, `${Math.round(packed.length / 1000)} kB`);
    }
  }
for (const name of readdirSync(folder))
  if (name.endsWith('.bin') && !wanted.has(name)) {
    if (check) stale += 1;
    else rmSync(new URL(name, folder));
    console.log(name, 'belongs to no story');
  }
if (stale) {
  console.error('Run `pnpm run starts` in games/pass and commit the files.');
  process.exitCode = 1;
}
