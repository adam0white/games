/** Both choices are actual HF decisions. A Keeper's blessing is neither of them. */
import { expect, it } from 'vitest';
import { actorRuntime, type Person } from './actor.ts';
import {
  canMarry,
  decide,
  GENERIC_CUSTOM,
  marry,
  proposalOffers,
  proposeOffer,
  spousesOf,
} from './actor-life.ts';
import { publicFixture, requirePerson } from './public-fixture.ts';
import { WatchRun } from './run.ts';

function couple(s: ReturnType<typeof publicFixture>) {
  return [requirePerson(s, 'danyal'), requirePerson(s, 'meryem')] as const;
}

function answer(asker: Person, answerer: Person, action: 'accept-proposal' | 'decline-proposal') {
  const offers = proposalOffers(answerer, asker).filter((o) => o.action === action);
  const record = decide(answerer, offers);
  expect(record.chosenAction).toBe(action);
  return record.id;
}

it('carries an outstanding proposal through a Watch save and consumes the two decisions once', () => {
  const s = publicFixture();
  const [asker, answerer] = couple(s);
  expect(canMarry(asker, answerer, GENERIC_CUSTOM).ok).toBe(true);
  const proposal = decide(asker, [proposeOffer(asker, answerer)]);
  expect(proposal.chosenAction).toBe('propose');
  expect(marry(asker, answerer, s.minute, GENERIC_CUSTOM).ok).toBe(false);
  const run = WatchRun.rebuilt({ seed: 7, log: [] }, s);
  const resumed = WatchRun.resume(run.snapshot());
  for (const branch of [run, resumed]) {
    const state = branch.state;
    const [from, to] = couple(state);
    const accepted = answer(from, to, 'accept-proposal');
    expect(Object.values(state.actors.proposalDecisions ?? {})).toEqual([{ asked: proposal.id, accepted }]);
    expect(marry(to, from, state.minute, GENERIC_CUSTOM).ok).toBe(false);
    expect(marry(from, requirePerson(state, 'tamar'), state.minute, GENERIC_CUSTOM).ok).toBe(false);
    expect(marry(from, to, state.minute, GENERIC_CUSTOM).ok).toBe(true);
    expect(marry(from, to, state.minute, GENERIC_CUSTOM).ok).toBe(false);
    expect(spousesOf(from)).toEqual([to.id]);
    expect(spousesOf(to)).toEqual([from.id]);
  }
  actorRuntime(s).verify();
  expect(resumed.snapshotText()).toBe(run.snapshotText());
});

it('rejects an unasked acceptance and requires a new proposal after a refusal', () => {
  const s = publicFixture();
  const [asker, answerer] = couple(s);
  answer(asker, answerer, 'accept-proposal');
  expect(marry(asker, answerer, s.minute, GENERIC_CUSTOM).ok).toBe(false);
  expect(decide(asker, [proposeOffer(asker, answerer)]).chosenAction).toBe('propose');
  answer(asker, answerer, 'decline-proposal');
  answer(asker, answerer, 'accept-proposal');
  expect(marry(asker, answerer, s.minute, GENERIC_CUSTOM).ok).toBe(false);
  expect(spousesOf(asker)).toEqual([]);
  expect(spousesOf(answerer)).toEqual([]);
  actorRuntime(s).verify();
});

it('keeps the adult minimum in the actual marriage custom', () => {
  const s = publicFixture(1800, (people) => {
    const young = people.find((p) => p.id === 'meryem');
    if (!young) throw new Error('Missing fixture actor');
    young.identity.birthAt = (1800 - 17 * 365 * 1440) * 60_000;
  });
  const [asker, answerer] = couple(s);
  expect(canMarry(asker, answerer, GENERIC_CUSTOM).ok).toBe(false);
});
