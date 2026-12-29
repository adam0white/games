import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Preserve import.meta.url so the separate restore process uses the base files.
registerHooks({
  load(url, context, next) {
    const original = next(url, context);
    if (!url.startsWith('file:') || original.format !== 'module') return original;
    const file = relative(process.cwd(), fileURLToPath(url));
    if (file.startsWith('..')) return original;
    return { ...original, source: readFileSync(resolve(process.env.EXILE_RESEARCH_TRIAL, file)) };
  }
});
