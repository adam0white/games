import { expect, it } from 'vitest';
import { aboutYou, keeperOf, type NightFacts, newGame, queueInput, step, watchFrom } from '../src/sim/dam.ts';
import { watch } from '../src/sim/hf4.ts';

/** An ordinary dry night with a few plain requests. */
const night = (facts: Partial<NightFacts> = {}): NightFacts => ({
  id: 'dai',
  night: 2,
  overtopped: false,
  spilled: false,
  mill: 'dry',
  openedEarly: false,
  dozed: false,
  sentToSleep: false,
  otherContact: false,
  asked: 5,
  insisted: 0,
  complied: 0,
  refused: 0,
  turns: 2,
  trustGained: 0,
  ...facts,
});
const PRAISE =
  /That’s the job|That was good|asked me properly|You listen|did it right|usually does|learning how|good night/;

it.each(['dai', 'callum', 'bilal'] as const)('%s never praises a night that went wrong', (id) => {
  for (const wrong of [{ overtopped: true }, { mill: 'flooded' as const }])
    for (const good of [
      {},
      { openedEarly: true },
      { refused: 1 },
      { trustGained: 1 },
      { asked: 0 },
      { turns: 4, night: 3 },
    ])
      expect(aboutYou(night({ id, ...good, ...wrong }))).not.toMatch(PRAISE);
});

it('does not praise the early opening when water still went over the lip', () => {
  expect(aboutYou(night({ openedEarly: true }))).toContain('That’s the job');
  const spilled = aboutYou(night({ openedEarly: true, spilled: true }));
  expect(spilled).not.toContain('That’s the job');
  expect(spilled).toContain('spillway');
});

it('says the desk was quiet only when nothing at all reached him', () => {
  expect(aboutYou(night({ asked: 0 }))).toContain('quiet on the radio');
  expect(aboutYou(night({ asked: 0, otherContact: true }))).not.toContain('quiet on the radio');
});

it('counts insisted requests, and does not call them proper asking', () => {
  expect(aboutYou(night({ insisted: 4, complied: 1 }))).toContain('insisted 4 times');
  expect(aboutYou(night({ insisted: 4, trustGained: 1 }))).not.toContain('asked me properly');
});

it('lets Callum learn the wheel only when he turned it', () => {
  expect(aboutYou(night({ id: 'callum', night: 3, turns: 1 }))).toContain('use the wheel');
  expect(aboutYou(night({ id: 'callum', night: 3, turns: 0 }))).not.toContain('wheel');
});

it('names a sleep on watch, and tells an ordered rest from it', () => {
  expect(aboutYou(night({ dozed: true, asked: 20 }))).toContain('fell asleep');
  expect(aboutYou(night({ sentToSleep: true }))).toContain('sent me to sleep');
});

it('says what happened on a night that was played: every request insisted on, and a body told once', async () => {
  const s = newGame(1);
  // The body hears where he sits or stands when that changes, not again each minute.
  const body = watch(s.people[0] as never);
  const serve = body.serve.bind(body);
  let told = 0;
  body.serve = ((until: never, inputs: never[] = []) => {
    told += (inputs as { kind: string }[]).filter((i) => i.kind === 'ambient.received').length;
    return serve(until, inputs as never);
  }) as never;
  while (s.phase === 'watch') {
    const m = s.minute - watchFrom(1);
    if (m % 30 === 10) queueInput(s, { kind: 'ask', keeper: 'dai', job: 'level', insist: true });
    step(s);
  }
  const { insisted } = keeperOf(s, 'dai').night;
  expect(insisted).toBeGreaterThan(10);
  const dawn = s.dawns.at(-1);
  if (dawn?.mill === 'dry' && !dawn.overtopped)
    expect(dawn.lines[0]?.aboutYou).toBe(`You insisted ${insisted} times. I don’t forget that.`);
  else throw Error('This seed no longer gives a dry night. Choose another.');
  expect(told).toBeGreaterThan(0);
  expect(told).toBeLessThan(60);
}, 120_000);
