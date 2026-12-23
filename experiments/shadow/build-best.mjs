// node experiments/shadow/build-best.mjs : the shortest way out of every walk room at each trust, 0 to 3. Run it after WALK grows.
// 0 means no way out. check.mjs works every number out again and fails if one differs.
import { writeFile } from 'node:fs/promises';
import { parse, start, solve } from './sim.js';
import { WALK } from './rooms.js';

const rows = WALK.map(text => { const room = parse(text); return [0, 1, 2, 3].map(bond => solve(room, { ...start(room), bond }).path?.length || 0); });
let body = '// Made by build-best.mjs: the shortest way out of each WALK room, in order, at trust 0, 1, 2, 3. 0: no way out. Do not edit.\nexport const BEST = [\n';
for (let i = 0; i < rows.length; i += 9) body += '  ' + rows.slice(i, i + 9).map(r => `[${r}],`).join(' ') + '\n';
await writeFile(new URL('./best.js', import.meta.url), body + '];\n');
console.log(rows.length, 'rooms');
