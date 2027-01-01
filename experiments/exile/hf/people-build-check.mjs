// Node-only bundle for the trial. Use the same published engine instance
// for full archival replay and for runtime continuation.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';

const setup = createRequire(resolve(process.env.EXILE_HF_BUILD ?? '.', 'package.json'));
const driver = setup('esbuild'), sdk = '@adam0white/human-framework';
const engine = setup.resolve(sdk);
const version = setup(sdk + '/package.json').version;
assert.equal(version, '5.1.3', 'Install the exact HF package in EXILE_HF_BUILD');
assert.equal(driver.version, '0.28.2');
const directory = dirname(setup.resolve(sdk + '/package.json'));
const license = await readFile(join(directory, 'LICENSE'), 'utf8');
const notice = (await readFile(join(directory, 'dist/core/libm.js'), 'utf8')).match(/\/\*\s*\* fdlibm notices:[\s\S]*?\*\//)?.[0];
assert(notice);

export function swap(source, from, to, count = 1) {
  assert.equal(source.split(from).length, count + 1, 'Review the trial adapter at ' + from);
  return source.replaceAll(from, () => to);
}

export async function build(entry, presentation, workshops = false) {
  const { outputFiles } = await driver.build({
    define: { TRIAL_CREW: String(workshops) },
    write: false, bundle: true, format: 'esm', target: 'es2022', platform: 'browser', minify: true,
    stdin: { resolveDir: import.meta.dirname, contents: entry }, alias: { [sdk]: engine },
    banner: { js: '/* Human Framework ' + version + '\n' + license.trim() + '\n*/\n' + notice },
    plugins: [{
      name: 'post-trial',
      setup(build) {
        const load = (filter, transform) => build.onLoad({ filter }, async ({ path }) => ({
          contents: transform(await readFile(path, 'utf8')),
        }));
        if (presentation) {
          load(/frontier\/main\.js$/, presentation.main);
          load(/frontier\/folio\.js$/, presentation.folio);
          load(/frontier\/cues\.js$/, presentation.cues);
        }
        // Both trials use one 5.1.3 clock. Resolve the host's static and
        // dynamic imports to the same package as replay, including new pins.
        build.onResolve({ filter: /^\.\/engine(?:-\d+(?:\.\d+)*)?\.js$/ }, ({ resolveDir }) =>
          resolveDir === import.meta.dirname ? { path: engine } : undefined);
      },
    }],
  });
  return outputFiles[0].text;
}
