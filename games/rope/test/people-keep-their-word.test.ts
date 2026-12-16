// Who agrees to wait, waits; who wants to go down says why; and the five do not sound like one person.
import { expect, it } from 'vitest';
import {
  type ClimbState,
  clock,
  earshot,
  MOUNTAINS,
  memberState,
  offersFor,
  personOf,
  queueInput,
  step,
  whyDown,
} from '../src/sim/climb.ts';
import { newSeason } from '../src/sim/season.ts';
import { VOICES } from '../src/sim/voice.ts';
import { playPlan } from './plans.ts';

const SLOW = 120_000;
/** Out on the first path, everyone together and walking up. */
function walking(seed: number): ClimbState {
  const { climb: c } = newSeason(seed);
  queueInput(c, { t: 'field-rules', bladder: true });
  queueInput(c, { t: 'lead', dir: 'up' });
  queueInput(c, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 25; i++) step(c);
  return c;
}

it(
  'a yes to waiting holds for half an hour, or until you ask for something else',
  () => {
    const c = walking(7);
    queueInput(c, { t: 'lead', dir: 'stop' });
    queueInput(c, { t: 'say', to: 'all', act: 'wait', force: 'ask' });
    const agreed = new Map<string, number>();
    const at = new Map<string, string>();
    const until = c.minute + 60;
    while (c.minute < until) {
      step(c);
      for (const l of c.lines)
        if (['assented', 'complied'].includes(l.verdict) && c.inputs[l.input]?.t === 'say')
          if ((c.inputs[l.input] as { act?: string }).act === 'wait' && !agreed.has(l.who)) {
            agreed.set(l.who, c.minute);
            at.set(l.who, JSON.stringify(memberState(c, l.who).pos));
          }
      for (const [who, from] of agreed)
        if (c.minute - from < 29)
          expect(JSON.stringify(memberState(c, who).pos), `${who} at ${clock(c.minute)}`).toBe(at.get(who));
    }
    expect(agreed.size).toBeGreaterThan(0);
    // Then they say that they have waited, and go on.
    expect(c.journal.some((j) => /had waited for \d+ minutes, as s?he had told you/.test(j.text))).toBe(true);
    const who = [...agreed.keys()][0]!;
    const m = memberState(c, who);
    m.waits = { from: c.minute, until: c.minute + 30 };
    const moves = () => offersFor(c, who).filter((o) => /^(up|down):/.test(o.id)).length;
    expect(moves()).toBe(0);
    delete m.waits;
    expect(moves()).toBeGreaterThan(0);
    expect(earshot(c)).toBeGreaterThan(0);
  },
  SLOW,
);

it(
  'nobody answers a request with the toilet, and the need is still met',
  () => {
    for (const words of Object.values(VOICES)) expect(JSON.stringify(words)).not.toMatch(/toilet|rocks/);
    const c = walking(7);
    for (let i = 0; i < 200; i++) step(c);
    for (const m of c.members) expect(offersFor(c, m.id).some((o) => o.action === 'relieve')).toBe(false);
    expect(c.lines.some((l) => l.reason === 'need:bladder')).toBe(false);
  },
  SLOW,
);

it('each of the five has their own way to say yes, later and no', () => {
  const keys = [
    'verdict.assented',
    'verdict.refused',
    'verdict.deferred',
    'verdict.deferred.later',
    'verdict.complied',
  ];
  const said = new Map<string, string>();
  for (const [who, words] of Object.entries(VOICES))
    for (const key of keys)
      for (const line of (words as Record<string, string[]>)[key]!) {
        expect(said.get(line), `${who} and ${said.get(line)}: ${line}`).toBeUndefined();
        said.set(line, who);
      }
  expect((VOICES.oskar as Record<string, string[]>)['verdict.complied']).toContain(
    'I will follow your plan, but I disagree.',
  );
});

it('a wish to go down comes with the reason in the record', () => {
  const { climb: c } = newSeason(7);
  const mem = memberState(c, 'nell');
  const offer = (action: string, terms: [string, number][]) => ({
    affordanceId: action === 'descend' ? 'down:snow' : 'up:ridge',
    action,
    utility: 0.2,
    terms: terms.map(([source, value]) => ({ source, value })),
  });
  const why = (down: [string, number][], up: [string, number][]) =>
    whyDown(c, mem, {
      chosenAffordanceId: 'down:snow',
      considered: [offer('descend', down), offer('climb', up)],
    });
  expect(why([['need:safety', 0.1]], [['need:safety', -0.2]])).toBe('unsafe');
  expect(why([['effort', -0.1]], [['effort', -0.5]])).toBe('tired');
  expect(why([['commitment:x', 0.4]], [])).toBe('call');
  // The dark is no reason at five in the morning.
  expect(why([['goal:down', 0.4]], [])).toBe('enough');
  mem.injuries.push({ at: c.minute, severity: 0.5, leg: 'snow', caught: false });
  expect(why([['need:safety', 0.1]], [])).toBe('hurt');
  expect(personOf(c, 'nell').name).toBe('Nell');
});

it(
  'nobody turns for home on a whole day without a word about why',
  () => {
    const c = playPlan(newSeason(3).climb, 'taught');
    const asks = c.lines.filter((l) => l.reason === 'asks:company');
    const turns = c.journal.filter((j) => j.text.includes('turned for home from'));
    expect(asks.length).toBeGreaterThan(0);
    for (const a of asks) expect(a.says.split(/[.!?] /).length).toBeGreaterThan(1);
    for (const t of turns)
      expect(t.text).toMatch(/, and turned for home|agreed with you|turned for home from the summit/);
    expect(MOUNTAINS[c.mountain]).toBeDefined();
  },
  SLOW,
);
