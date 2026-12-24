// node experiments/shadow/build-pages.mjs : writes pages.js, where each paper of Shade's diary lies.
// In every house room the square with the dearest good way over it (pageFault in diary.js). A room that has a square keeps it.
import { writeFileSync } from 'node:fs';
import { fnv1a } from '../kit/seed.js';
import { CHAPTERS } from './rooms.js';
import { PAGES } from './pages.js';
import { pageFault, pagePath } from './diary.js';
import { parse } from './sim.js';

// The seven rooms that teach one thing each have no paper: a paper would be a second thing.
const PLAIN = ['1f2v8ob', '1m4dfs1', '1e2c03q', '9z5j7b', 'c3t5rq', 'e0eq3o', '4gb4mw'];
const lines = [], none = [];
CHAPTERS.forEach((list, c) => list.forEach((text, i) => {
  const room = parse(text), id = fnv1a(text).toString(36);
  let best = id in PAGES ? PAGES[id] : -1, most = 0;
  if (best < 0 && !PLAIN.includes(id)) for (let cell = 0; cell < room.g.length; cell++) {
    if (pageFault(room, cell)) continue;
    const n = pagePath(room, cell).length; if (n > most) { most = n; best = cell; }
  }
  if (best < 0) none.push(`${c + 1}.${i + 1}`); else lines.push(`  '${id}': ${best}, // ${c + 1}.${i + 1}, ${pagePath(room, best).length - room.par + 1} moves more`);
}));
writeFileSync(new URL('./pages.js', import.meta.url), `// Made by build-pages.mjs: room id, and the square where the paper lies (row by row from 0).\nexport const PAGES = {\n${lines.join('\n')}\n};\n`);
console.log(lines.length, 'papers. Rooms without a good square:', none.join(' '));
