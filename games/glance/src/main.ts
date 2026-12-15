import './ui/style.css';
import { firstTitle } from '../../../shared/first-title.ts';
import { fileEntry } from './entry.ts';

const entryMode = fileEntry(location.search, location.pathname);
if (entryMode === 'invalid') {
  const app = document.getElementById('app');
  // Nothing is recorded at such an address, so the notice goes with the title.
  for (const part of document.querySelectorAll('[data-first-notice], [data-first-late]')) part.remove();
  if (app) app.textContent = 'This file address is invalid. Use /glance/file/ to choose a saved file.';
} else if (
  entryMode === 'file' &&
  (location.pathname !== '/glance/file/' || new URLSearchParams(location.search).has('file'))
) {
  const query = new URLSearchParams(location.search);
  query.delete('file');
  const search = query.toString();
  location.replace(`/glance/file/${search ? `?${search}` : ''}${location.hash}`);
} else {
  // Redirect/refusal must finish before App, SDK, native continuity or SW initialization.
  await firstTitle({
    root: '#app',
    start: '#new',
    resume: '#cont',
    kept: /^glance/,
    load: async () => {
      const { _debug, start } = await import('./ui/app.ts');
      if (import.meta.env.DEV) (window as unknown as { __glance: typeof _debug }).__glance = _debug;
      start();
    },
  });
}
