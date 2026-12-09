import { workerFirst } from '../worker-settings.mjs';

// The documented matching: '*' matches any characters, '/' included ("deep matching"); a pattern starting with '!'
// excludes, and an exclusion wins (https://developers.cloudflare.com/workers/static-assets/binding/#run_worker_first;
// checked with wrangler dev on 2026-12-09: with ['/*', '!/*.js'], /a/ and /nope ran the Worker, /a/b/c.js did not).
const matches = (pattern, path) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(path);
export const first = (path, list = workerFirst) => list.some(p => !p.startsWith('!') && matches(p, path)) && !list.some(p => p.startsWith('!') && matches(p.slice(1), path));
