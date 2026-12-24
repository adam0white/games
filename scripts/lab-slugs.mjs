// Which game names the pages send play records under, and which the lab accepts (LAB_PROTOTYPES in the lab's games.ts).
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

export const SLUG_SOURCE = 'lab/apps/site/src/lab/games.ts';
export const LAB_RELEASE = 'https://human.adamwhite.work/lab/release.json';

export function acceptedSlugs(source) {
  const list = source.match(/LAB_PROTOTYPES[^=]*=\s*\[([\s\S]*?)\];/);
  if (!list) throw new Error('LAB_PROTOTYPES not found in games.ts');
  return new Set([...list[1].replace(/\/\/.*$/gm, '').matchAll(/'([a-z0-9-]+)'/g)].map(m => m[1]));
}

export function senders(root) {
  const out = [];
  const walk = d => {
    for (const name of readdirSync(d)) {
      const path = join(d, name);
      if (statSync(path).isDirectory()) { if (name !== 'node_modules' && name !== 'kit') walk(path); continue; }
      if (!/\.(m?js|html)$/.test(name)) continue;
      for (const m of readFileSync(path, 'utf8').matchAll(/(?<![\w.$])lab\(\s*['"]([a-z0-9-]+)['"]/g))
        out.push({ slug: m[1], file: relative(root, path) });
    }
  };
  walk(join(root, 'experiments'));
  return out;
}

// The lab Worker is deployed by hand (npm run deploy in lab/), the pages by the Deploy workflow. On 2026-12-23 a new game's
// page went live an hour before the lab knew its name, and every record of it was refused. So the pages wait for the lab:
// the live lab names the commit it was built from, and that commit's list must hold every name these pages send under.
// A lab that cannot be read does not stop the pages (it says nothing about the names); it prints a warning.
export async function checkLiveLab({ root, run, get = fetch, log = console.log }) {
  let commit, source;
  try {
    const res = await get(LAB_RELEASE, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`http ${res.status}`);
    commit = (await res.json()).commit;
    if (!/^[a-f0-9]{40}$/.test(commit ?? '')) throw new Error('no commit in release.json');
    source = run('git', ['show', `${commit}:${SLUG_SOURCE}`]);
  } catch (error) { log(`::warning::Could not read the live lab's list of games (${error.message}); not checked`); return null; }
  const accepted = acceptedSlugs(source), missing = [...new Set(senders(root).map(s => s.slug))].filter(slug => !accepted.has(slug));
  if (missing.length) throw new Error(`The live lab (${commit.slice(0, 12)}) does not accept records of: ${missing.join(', ')}. Deploy the lab first (npm run deploy in lab/), then run the Deploy workflow again.`);
  log(`The live lab (${commit.slice(0, 12)}) accepts every game these pages record.`);
  return commit;
}
