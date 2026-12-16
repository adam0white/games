/** The thaw page's words on the granary and the year ahead, against the rules that set them. */
import { expect, it } from 'vitest';
import { aheadOf } from './ahead.ts';
import { living } from './life.ts';
import { PassingStory } from './passing.ts';
import { publicFixture } from './public-fixture.ts';
import { EAT_PER_HEAD, endWinter, SOW_SEED } from './season.ts';

function thawed(grain: number) {
  const s = publicFixture();
  s.hardship = true;
  s.grain = grain;
  s.winter = { ...s.winter, question: null };
  endWinter(s);
  return s;
}

it('says where the grain went when the granary is full enough, and when it is not', () => {
  const rich = thawed(40);
  const eat = Math.ceil(living(rich).length * EAT_PER_HEAD);
  expect(rich.phase).toBe('thaw');
  expect(rich.yearGrain.hungry).toBe(false);
  const full = aheadOf(rich).granary.join(' ');
  expect(full).toContain(`${rich.yearGrain.eaten} sacks are set aside`);
  expect(rich.yearGrain.eaten).toBeGreaterThanOrEqual(eat - 1);
  expect(full).toContain(`${SOW_SEED} more to sow`);
  expect(full).not.toMatch(/smaller|weak/);

  const poor = thawed(0);
  if (poor.phase !== 'thaw') throw new Error('One hungry spring does not end a village');
  expect(poor.yearGrain.hungry).toBe(true);
  const empty = aheadOf(poor).granary.join(' ');
  expect(empty).toContain('no grain left');
  expect(empty).toContain('no seed to sow');
  expect(empty).toContain('start the next winter weak');
}, 120_000);

it('gives one reason, from what this winter did', () => {
  const s = publicFixture();
  s.yearGrain.breaches = { mill: 3, west: 1 };
  expect(aheadOf(s).reason).toContain('the mill wall 3 times');
  const tamar = s.cast.tamar;
  if (!tamar) throw new Error('missing');
  tamar.status = 'dead';
  tamar.stood = true;
  s.farewells.push({
    who: 'tamar',
    name: 'Tamar',
    year: 1,
    minute: s.minute,
    text: '',
    were: [],
    did: [],
    memory: null,
  });
  expect(aheadOf(s).reason).toContain('Tamar is dead');
});

it('counts the days to the thaw, not the days since a winter the player did not see begin', () => {
  const s = publicFixture();
  s.minute = 6 * 1440;
  s.winterNight = s.winter.nights;
  expect(new PassingStory(s).view(s).when).toBe('24 days to the thaw');
});
