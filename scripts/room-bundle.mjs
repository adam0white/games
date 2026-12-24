// The rooms and tables of the live server (workers/lab-ai: Room, Table and their two handlers) as one browser file, for
// the side-by-side page /kit/two-up/ (docs/agent-play.md). Built into dist/ by scripts/build.mjs and never committed, so the
// page always runs the rules of the commit it ships with. The page supplies the platform: experiments/kit/two-up/net.js.
import { build } from 'vite';
import { resolve } from 'node:path';

const ENTRY = '\0two-up-rooms', STUB = '\0cloudflare-workers';
export async function roomBundle(root = '.') {
  const server = resolve(root, 'workers/lab-ai/src/index.mjs');
  const out = await build({
    root: resolve(root), configFile: false, logLevel: 'warn', publicDir: false,
    plugins: [{
      name: 'two-up-rooms', enforce: 'pre',
      resolveId: id => id === ENTRY ? ENTRY : id === 'cloudflare:workers' ? STUB : null,
      load: id => id === ENTRY ? `export { Room, Table, handleRoom, handleTable } from ${JSON.stringify(server)};`
        : id === STUB ? 'export class DurableObject { constructor(ctx, env) { this.ctx = ctx; this.env = env; } }' : null,
      // Only the four names above are used; without this the server's unrelated modules stay for their top-level code.
      transform: (code, id) => /\/(?:workers\/lab-ai|experiments|packages)\//.test(id) ? { code, map: null, moduleSideEffects: false } : null,
    }],
    build: { write: false, minify: true, target: 'es2022', rollupOptions: { input: ENTRY, preserveEntrySignatures: 'strict', output: { format: 'es', codeSplitting: false } } },
  });
  const files = (Array.isArray(out) ? out[0] : out).output;
  if (files.length !== 1) throw new Error(`room bundle: expected one file, got ${files.map(f => f.fileName).join(', ')}`);
  return files[0].code;
}
