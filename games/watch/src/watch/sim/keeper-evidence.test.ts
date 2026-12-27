/** Inspect actual HF readings after a host choice; the page never writes trust. */
import { expect, it } from 'vitest';
import { actorRuntime } from './actor.ts';
import { flushActors } from './actor-world.ts';
import { takeOffer } from './fair.ts';
import { settleLifeCard } from './life.ts';
import { publicFixture } from './public-fixture.ts';

function flushReadings(s: ReturnType<typeof publicFixture>) {
  const witness = new Map(
    s.actors.queued.flatMap((i) =>
      i.kind === 'voice.evidence-received' ? [[i.payload.evidenceId, i.payload.person] as const] : [],
    ),
  );
  flushActors(s, s.minute);
  const events = actorRuntime(s).read({
    perspective: { kind: 'host' },
    people: [],
    select: ['events'],
  }).events;
  return (who: string) =>
    events.flatMap((e) =>
      e.data.kind === 'voice-evidence' &&
      e.data.voiceId === 'keeper' &&
      witness.get(e.data.evidenceId) === who
        ? [e.data]
        : [],
    );
}

it.each(['bless', 'refuse', null])(
  'records an answered lesson request with its actual sign (%s)',
  (answer) => {
    const s = publicFixture();
    settleLifeCard(s, { kind: 'practise', who: 'kian', other: 'tamar' }, answer);
    const readings = flushReadings(s);
    const events = readings('kian');
    if (!answer) expect(events).toEqual([]);
    else {
      expect(events).toHaveLength(1);
      const event = events[0];
      if (!event) throw new Error('Missing Keeper response');
      expect(event.evidence).toMatchObject({
        kind: 'request',
        action: 'sling-lessons',
        granted: answer === 'bless',
      });
      expect(Math.sign(event.after - event.before)).toBe(answer === 'bless' ? 1 : -1);
    }
    actorRuntime(s).verify();
  },
);

it('records actual birth visits and gifts only when a sack is available', () => {
  const s = publicFixture();
  s.grain = 1;
  const card = { kind: 'birth', who: 'samira', other: 'pell' };
  settleLifeCard(s, card, 'visit');
  settleLifeCard(s, card, 'grain');
  settleLifeCard(s, card, 'grain');
  const readings = flushReadings(s);
  expect(
    readings('samira')
      .map((e) => e.evidence.action)
      .sort(),
  ).toEqual(['birth-grain', 'birth-visit']);
  expect(s.grain).toBe(0);
  actorRuntime(s).verify();
});

it('lets each villager learn from the same succession decision', () => {
  const s = publicFixture();
  s.phase = 'fair';
  s.gateKeeper = 'samira';
  s.fair = {
    max: 2,
    picks: [],
    offers: [
      { id: 'heir', label: 'Heir', text: '', cost: 0, target: 'kian' },
      { id: 'heir2', label: 'Heir', text: '', cost: 0, target: 'tamar' },
    ],
  };
  expect(takeOffer(s, 'heir')).toBe(true);
  const readings = flushReadings(s);
  for (const [id, sign] of [
    ['kian', 1],
    ['tamar', -1],
    ['samira', -1],
  ] as const) {
    const event = readings(id)[0];
    if (!event) throw new Error('Missing Keeper act');
    expect(event.evidence).toMatchObject({ kind: 'act', action: 'name-heir' });
    expect(Math.sign(event.after - event.before)).toBe(sign);
  }
  actorRuntime(s).verify();
});
