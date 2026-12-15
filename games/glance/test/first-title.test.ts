/** The title page stands in index.html, so a slow connection shows it at once (shared/first-title.ts). */
import { build } from 'vite';
import { expect, it } from 'vitest';
import { checkBuiltPage, checkSameWords } from '../../../shared/first-title-check.ts';
import { durationWords } from '../src/ui/watch-copy.ts';

it('shows its words before any script or font, and fetches the game second', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  checkBuiltPage(
    [built].flat().flatMap((part) => ('output' in part ? part.output : [])),
    ['The Glance', 'You work at a night desk above a valley town.'],
  );
}, 180_000);

it('says what the game says', () => {
  const goal = `Keep the water below the top of the dam. Keep the town dry, or warn people before it floods. ${durationWords(true)}`;
  expect(() => checkSameWords('index.html', 'src', [goal])).not.toThrow();
});
