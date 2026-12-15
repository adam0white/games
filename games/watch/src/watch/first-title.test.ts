/** The title page stands in index.html, so a slow connection shows it at once (shared/first-title.ts). */
import { build } from 'vite';
import { expect, it } from 'vitest';
import { checkBuiltPage, checkSameWords } from '../../../../shared/first-title-check.ts';

it('shows its words before any script or font, and fetches the game second', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  checkBuiltPage(
    [built].flat().flatMap((part) => ('output' in part ? part.output : [])),
    ['The Night Watch', 'Keep everyone alive and protect the grain until the snow melts in spring.'],
  );
}, 180_000);

it('says what the game says', () => {
  const hopes = 'The village’s hopes: “Take the winter as it comes.”';
  expect(() => checkSameWords('index.html', 'src', [hopes])).not.toThrow();
});
