/** The title page stands in index.html, so a slow connection shows it at once (shared/first-title.ts). */
import { build } from 'vite';
import { expect, it } from 'vitest';
import { checkBuiltPage, checkSameWords } from '../../../shared/first-title-check.ts';
import { weekOf } from '../src/sim/campaign.ts';
import { lira } from '../src/ui/words.ts';

it('shows its words before any script or font, and fetches the game second', async () => {
  const built = await build({ logLevel: 'silent', build: { write: false } });
  checkBuiltPage(
    [built].flat().flatMap((part) => ('output' in part ? part.output : [])),
    ['The Pass', 'You have taken over Nevin’s small restaurant.'],
  );
}, 180_000);

it('says what the game says', () => {
  const bank = `The bank wants ${lira(weekOf(1).bill)} (Turkish lira) by closing time on Saturday.`;
  expect(() => checkSameWords('index.html', 'src', [bank])).not.toThrow();
});
