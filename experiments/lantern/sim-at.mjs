import { execFileSync } from 'node:child_process';

const moduleURL = source => `data:text/javascript;base64,${Buffer.from(source).toString('base64')}`;

// Both comparison commands load historical sources. Resolve the curve from the
// same ref because relative imports cannot resolve from a data URL.
export function simAt(ref) {
  const cwd = new URL('.', import.meta.url);
  const show = path => execFileSync('git', ['show', `${ref}:${path}`], { cwd, encoding: 'utf8' });
  // Round eighteen-B: sim.js reads its story nights from nights.js (round eighteen-A), which also cannot resolve from a data URL; a ref
  // from before nights.js has no such import, and the replace leaves it as it was.
  const source = show('experiments/lantern/sim.js').replace(
    /\.\.\/kit\/curve\.js(?:\?v=\d+)?(?=['"])/,
    () => moduleURL(show('experiments/kit/curve.js')),
  ).replace(/\.\/nights\.js(?:\?v=\d+)?(?=['"])/, () => moduleURL(show('experiments/lantern/nights.js')));
  return import(moduleURL(source));
}
