import { describe, expect, it } from 'vitest';
import { type Dawn, type GameState, newGame } from '../src/sim/dam.ts';
import { endingOf } from '../src/sim/ending.ts';
import { SAMPLE_DAWN } from '../src/ui/opener.ts';

const night = (n: number, over: Partial<Dawn> = {}): Dawn => ({
  ...structuredClone(SAMPLE_DAWN),
  night: n,
  mill: 'dry',
  square: 'dry',
  warnedAt: null,
  misses: [],
  ...over,
});
function week(over: Record<number, Partial<Dawn>>, nights = 5, change: (s: GameState) => void = () => {}) {
  const s = newGame(7);
  s.night = nights;
  s.phase = 'end';
  s.dawns = Array.from({ length: nights }, (_, i) => night(i + 1, over[i + 1]));
  change(s);
  return endingOf(s);
}
const lost: Partial<Dawn> = { overtopped: true, mill: 'flooded', square: 'flooded' };
const PATHS = {
  dry: week({}),
  'warned in time': week({ 5: { mill: 'saved', warnedAt: 7000 } }),
  'nobody warned': week({ 5: { mill: 'flooded' } }),
  'false alarm, then the phone off the hook': week({
    2: { warnedAt: 2800, falseAlarm: true },
    3: { phoneOff: true, mill: 'flooded' },
  }),
  'warned every night': week({
    2: { warnedAt: 2800, falseAlarm: true },
    3: { warnedAt: 4300, falseAlarm: true, phoneOff: true, heed: 'slowly' },
    4: { warnedAt: 5700, falseAlarm: true, phoneOff: true, heed: 'no' },
    5: { warnedAt: 7100, mill: 'flooded', phoneOff: true, heed: 'no' },
  }),
  'lost on Friday, warned': week({ 5: { ...lost, warnedAt: 7000 } }),
  'lost on Friday, nobody warned': week({ 5: lost }),
  'lost on Monday': week({ 1: lost }, 1),
};

describe('the ending', () => {
  it.each(Object.entries(PATHS))('says what became of all five: %s', (_, end) => {
    expect(end.people.map((p) => p.id)).toEqual(['lane', 'morgan', 'callum', 'dai', 'nerys']);
    for (const p of end.people) expect(p.text.length).toBeGreaterThan(60);
    expect(end.choices.length).toBeGreaterThan(0);
    expect(end.choices.length).toBeLessThanOrEqual(3);
    expect(JSON.stringify(end)).not.toMatch(/undefined|NaN|tally|score|points|this game| {2}/i);
  });
  it('gives each kind of week its own lane', () => {
    const lanes = Object.values(PATHS).map((e) => e.people[0]?.text);
    expect(new Set(lanes).size).toBeGreaterThanOrEqual(6);
  });
  it('joins the false alarm to the flood that nobody saw', () => {
    const end = PATHS['false alarm, then the phone off the hook'];
    expect(end.choices.join(' ')).toMatch(
      /On Tuesday I warned Mill Lane.*On Wednesday Nerys’s phone was off the hook/,
    );
    expect(end.people.at(-1)?.text).toContain('off the hook');
  });
  it('does not speak of Callum’s nights at the dam when the week ended before he came', () => {
    expect(PATHS['lost on Monday'].people[2]?.text).toContain('never worked a night');
  });
  it('does not keep Morgan’s house dry when the lane had water in it', () => {
    for (const [name, end] of Object.entries(PATHS)) {
      const wet = /Water came into|water took|Nobody in the lane/.test(end.people[0]?.text ?? '');
      expect(/house is dry/.test(end.people[1]?.text ?? ''), name).toBe(!wet);
    }
  });
  it('says what the desk did with a wrong figure, and not what it thought', () => {
    const miss = {
      at: 7000,
      who: 'callum',
      gauge: 'level',
      said: 5.9,
      truth: 4.7,
      cause: 'tired',
      caught: false,
    };
    const end = week({ 5: { misses: [miss as Dawn['misses'][number]] } });
    expect(end.choices.join(' ')).toContain('I did not have it read again');
  });
  it('remembers a torn shoulder and the insisting', () => {
    const end = week({}, 5, (s) => {
      for (const k of s.keepers) {
        k.strained = k.id === 'callum';
        k.week.insisted = k.id === 'dai' ? 6 : 0;
      }
    });
    expect(end.people[2]?.text).toContain('shoulder');
    expect(end.people[3]?.text).toContain('insisted 6 times');
  });
});
