import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { check, HABITS, playRecorded, RULES, type Spoken } from '../scripts/truth.ts';
import { JOB_THANKS, SIT_LINES, THANKS } from '../src/sim/building-copy.ts';

test('no line in a played week claims something the player did not do', () => {
  for (const habit of Object.values(HABITS)) {
    const { faults, fired } = check(playRecorded(1000, habit));
    expect(faults).toEqual([]);
    // A check that tests nothing proves nothing.
    expect(fired['is awake and here when speaking']).toBeGreaterThan(40);
    expect(Object.keys(fired).length).toBeGreaterThan(6);
  }
}, 600_000);

test('the check finds a false line', () => {
  const record = playRecorded(1000, { news: false, sit: false, ring: false, request: 1 }, 600);
  const here = record.spoken.find((entry) => entry.line.kind === 'voice') as Spoken;
  const say = (text: string, change: Partial<Spoken> = {}) =>
    check({ ...record, spoken: [{ ...here, ...change, line: { ...here.line, text } }] }).faults.map(
      (fault) => fault.rule,
    );
  expect(say(here.line.text)).toEqual([]);
  expect(say('I still hear your bell through the pillow.')).toContain('rang the bell');
  expect(say('There is a notice about night visitors by the street door.')).toContain(
    'that notice hangs by the street door',
  );
  expect(say('You have helped me so much.')).toContain('helped often');
  const asleep = { ...here.asleep, [here.line.who]: true } as Spoken['asleep'];
  expect(say(here.line.text, { asleep })).toContain('is awake and here when speaking');
}, 300_000);

test('every line that a resident says about the player’s own acts has a condition or a rule', () => {
  const always = [...Object.values(THANKS), ...Object.values(JOB_THANKS), ...Object.values(SIT_LINES)]
    .flat()
    .filter((line): line is string => typeof line === 'string');
  // What the caretaker has just done is true by itself: these are said at a delivery, a finished job or a sitting.
  const history =
    /\b(always|never|again|every (day|time)|for once|so (much|often)|all week|still hear your)\b/i;
  const claims = always.filter((line) => /\byou(r|’ve|’re)?\b/i.test(line) && history.test(line));
  for (const line of claims)
    expect(
      RULES.some((rule) => rule.says.test(line)),
      line,
    ).toBe(true);
  expect(readFileSync(new URL('../src/sim/news.ts', import.meta.url), 'utf8')).not.toMatch(
    /\b(thank you for|you have (been|helped|done))\b/i,
  );
});
