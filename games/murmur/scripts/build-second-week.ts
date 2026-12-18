/** From the game directory: fnm exec --using=26.12.0 -- node scripts/build-second-week.ts */
import { writeFileSync } from 'node:fs';
import { buildSecondWeek, SECOND_WEEK_SEED } from '../src/ui/second-week-copy.ts';

const { log, packed } = await buildSecondWeek(SECOND_WEEK_SEED);
writeFileSync(
  new URL('../src/ui/second-week-data.json', import.meta.url),
  `${JSON.stringify({ log, packed: Buffer.from(packed).toString('base64') }, null, 2)}\n`,
);
