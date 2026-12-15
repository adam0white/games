/** The title page stands in index.html, so a slow connection shows it at once (shared/first-title.ts). */
import { build } from 'vite';
import { expect, it } from 'vitest';
import { checkBuiltPage, checkSameWords } from '../../../shared/first-title-check.ts';

it('shows its words before any script or font, and fetches the game second', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  checkBuiltPage(
    [built].flat().flatMap((part) => ('output' in part ? part.output : [])),
    ['The Stairwell', 'You’re the new caretaker.'],
  );
}, 180_000);

it('says what the game says', () => {
  expect(() => checkSameWords('index.html', 'src')).not.toThrow();
});
