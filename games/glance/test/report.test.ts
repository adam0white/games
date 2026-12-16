import { expect, it } from 'vitest';
import type { Dawn } from '../src/sim/dam.ts';
import { SAMPLE_DAWN } from '../src/ui/opener.ts';
import { fateWords, missGroups, reportBody } from '../src/ui/report.ts';

const miss = (at: number, over: Partial<Dawn['misses'][number]> = {}): Dawn['misses'][number] => ({
  at,
  who: 'dai',
  gauge: 'level',
  said: 3.4,
  truth: 4.2,
  cause: 'sleepy',
  caught: false,
  ...over,
});
const dawn = (over: Partial<Dawn>): Dawn => ({ ...structuredClone(SAMPLE_DAWN), night: 3, ...over });

it('lists every wrong figure, and gives each reason once', () => {
  const misses = [
    ...Array.from({ length: 9 }, (_, i) => miss(2800 + i * 20)),
    miss(3000, { who: 'nerys', gauge: 'bridge', said: 2, truth: 3, cause: 'unattributed', caught: true }),
  ];
  const html = reportBody(dawn({ misses }));
  expect(html.match(/<li>/g)).toHaveLength(10);
  expect(html.match(/more tired than he felt/g)).toHaveLength(1);
  expect(html).toContain('Nerys, looking at the steps in the dark');
  expect(html).toContain('You caught one of ten.');
  expect(missGroups(misses)).toHaveLength(2);
});

it('says when the lane was warned for nothing, and when it was close', () => {
  expect(fateWords(dawn({ mill: 'dry', warnedAt: 4300, falseAlarm: true }))).toContain(
    'It was a false alarm',
  );
  const close = fateWords(dawn({ mill: 'dry', warnedAt: 4300, closeCall: true }));
  expect(close).toContain('one step below the lane');
  expect(close).not.toContain('false alarm');
  expect(fateWords(dawn({ mill: 'flooded', warnedAt: 4300, heed: 'no' }))).toContain('nobody got out of bed');
});

it('tells what is left behind the dam for tonight, but not after Friday', () => {
  expect(reportBody(dawn({}))).toContain('tonight starts from there');
  expect(reportBody(dawn({ night: 5 }))).not.toContain('tonight starts from there');
});

it('speaks of a shoulder only on the morning after it was hurt', () => {
  expect(reportBody(dawn({ strain: [] }))).not.toContain('shoulder');
  expect(reportBody(dawn({ strain: ['callum'] }))).toContain('Callum hurt his shoulder');
});

it('blames the small hours only for a figure read in the small hours', () => {
  const at = (hour: number, minute: number) =>
    missGroups([miss(1440 * 2 + hour * 60 + minute, { cause: 'trough' })]);
  expect(at(3, 0)[0]?.heading).toContain('small hours');
  expect(at(23, 32)[0]?.heading).toContain('more tired than he felt');
});
