import { expect, it } from 'vitest';
import { actorRuntime, readActor } from './actor.ts';
import { captureWatchPerson } from './cast.ts';
import { postSection } from './config.ts';
import { WatchWorld } from './people.ts';
import { endState, replay, WatchRun } from './run.ts';

it('captures Kian and Ada after ordinary dawn preparation and replays the complete chapter', async () => {
  const run = new WatchRun(42);
  expect(run.input({ k: 'start' })).toBe(true);
  run.input({ k: 'post', watcher: 'tamar', post: `${run.state.warned}-1` });
  run.input({ k: 'lantern', section: run.state.warned });
  const kianPost = run.state.openPosts.find((post) => post !== `${run.state.warned}-1`)!;
  // Keep the original placement, which now requires releasing the other watcher explicitly.
  const occupant = Object.keys(run.state.posts).find(
    (who) => who !== 'kian' && run.state.posts[who] === kianPost,
  );
  if (occupant) expect(run.input({ k: 'post', watcher: occupant, post: null })).toBe(true);
  expect(run.input({ k: 'post', watcher: 'kian', post: kianPost })).toBe(true);
  expect(run.state.posts.kian).toBe(kianPost);
  run.input({ k: 'lantern', section: postSection(kianPost) });
  expect(run.input({ k: 'dusk-rest', who: 'kian', until: 'dawn' })).toBe(true);
  run.input({ k: 'lantern', section: run.state.warned });
  expect(run.input({ k: 'begin' })).toBe(true);
  for (let guard = 0; guard < 1000 && run.state.phase === 'night'; guard++) run.step();
  expect(run.state.phase).toBe('dawn');
  const dawnSleep = new WatchWorld(run.state)
    .affordancesFor(readActor(run.state, 'kian')!)
    .find((offer) => offer.action === 'sleep');
  expect(dawnSleep?.norms ?? []).not.toContainEqual({ normId: 'keep-watch', relation: 'violates' });
  expect(run.input({ k: 'refugeVisit', choice: 'ask' })).toBe(true);
  expect(run.state.refugeVisit?.status).toBe('agreed');
  expect(run.input({ k: 'refugeVisit', choice: 'prepare' })).toBe(true);
  expect(run.state.refugeDeparture).toBeDefined();
  const transfer = captureWatchPerson(run.state, 'hf.cast.kian.watch', []);
  expect(transfer.watchCare).toEqual(run.state.refugeDeparture?.watchCare);
  const portable = transfer.portable as import('@adam0white/human-framework').PortablePerson;
  // What is carried is a check of the run, never the run.
  expect(transfer.checkpoint).toMatchObject(run.state.refugeDeparture?.check ?? {});
  expect(JSON.stringify(transfer).length).toBeLessThan(1024 * 1024);
  expect(portable.version).toBe(2);
  if (portable.version !== 2) throw Error('Expected retained departure');
  expect(portable.retained.at).toBe(run.state.refugeDeparture?.check.sourceAt);
  expect(
    portable.retained.agenda.commitments.some(
      (c) => c.actions.includes('return-with-ada') && c.status === 'pending',
    ),
  ).toBe(true);
  const file = JSON.parse(JSON.stringify(run.export()));
  expect(JSON.stringify(file)).not.toContain('hf-run-copy');
  expect(endState(replay(file)).fullHash).toBe(endState(run.state).fullHash);
  actorRuntime(run.state).verify();
}, 180000);

it('joins travel obligations with a final and and no Oxford comma', () => {
  const run = new WatchRun(42);
  const watch = 'the current watch';
  const preparation = 'preparations for a visit with Ada';
  expect(() => captureWatchPerson(run.state, 'hf.cast.kian.watch', [watch])).toThrow(
    'Finish the current watch in this chapter before continuing elsewhere.',
  );
  expect(() => captureWatchPerson(run.state, 'hf.cast.kian.watch', [watch, preparation])).toThrow(
    'Finish the current watch and preparations for a visit with Ada in this chapter before continuing elsewhere.',
  );
  expect(() =>
    captureWatchPerson(run.state, 'hf.cast.kian.watch', [watch, preparation, 'the return journey']),
  ).toThrow(
    'Finish the current watch, preparations for a visit with Ada and the return journey in this chapter before continuing elsewhere.',
  );
});
