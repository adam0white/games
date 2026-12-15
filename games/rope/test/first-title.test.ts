/** The title page stands in index.html, so a slow connection shows it at once (shared/first-title.ts). */
import { readFileSync } from 'node:fs';
import { build } from 'vite';
import { expect, it, vi } from 'vitest';
import { checkBuiltPage, checkSameWords } from '../../../shared/first-title-check.ts';

it('shows its words before any script or font, and fetches the game second', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  checkBuiltPage(
    [built].flat().flatMap((part) => ('output' in part ? part.output : [])),
    ['The Rope', 'Lead them up and bring them home. They can say no.'],
  );
}, 180_000);

it('says what the game says', () => {
  expect(() => checkSameWords('index.html', 'src')).not.toThrow();
});

it('stands over the game until its title is drawn, then passes an early press on', async () => {
  const { firstTitle } = await import('../../../shared/first-title.ts');
  const { Window } = await import('happy-dom');
  const window = new Window({ url: 'http://localhost/rope/' });
  window.document.write(readFileSync('index.html', 'utf8').replace(/<script[\s\S]*<\/script>/, ''));
  Object.assign(window, { indexedDB: { databases: async () => [] } });
  for (const name of ['document', 'localStorage', 'indexedDB', 'MutationObserver', 'HTMLElement'] as const)
    vi.stubGlobal(name, Reflect.get(window, name));
  const { document } = globalThis;
  let arrive = () => {};
  const pressed = vi.fn();
  const done = firstTitle({
    root: '#app',
    start: '[data-a=new]',
    resume: '[data-a=continue]',
    other: '.page',
    kept: /^(games-)?rope/,
    load: () =>
      new Promise<void>((resolve) => {
        arrive = resolve;
      }),
  });
  const button = document.querySelector<HTMLButtonElement>('[data-first-start]');
  await vi.waitFor(() => expect(button?.disabled).toBe(false));
  button?.click();
  const app = document.querySelector('#app');
  // The game puts its empty panels in place before its title.
  app?.append(document.createElement('footer'));
  await window.happyDOM.waitUntilComplete();
  expect(document.querySelector('[data-first-title]')).not.toBeNull();
  const start = document.createElement('button');
  start.dataset.a = 'new';
  start.addEventListener('click', pressed);
  app?.append(start);
  await vi.waitFor(() => expect(pressed).toHaveBeenCalledOnce());
  expect(document.querySelector('[data-first-title]')).toBeNull();
  arrive();
  await done;
  vi.unstubAllGlobals();
});
