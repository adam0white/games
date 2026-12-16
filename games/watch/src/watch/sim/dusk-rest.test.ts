/** A spoken night-off offer changes no body or choice without public HF events. */

import { describe, expect, it } from 'vitest';
import { requireValue } from '../../shared/require-value.ts';
import { physicalLedger } from './actor-world.ts';
import { type DuskRestRequest, duskRestAccount, endDuskRest } from './dusk-rest.ts';
import { WATCH_OLD_SAVE } from './hf4.ts';
import { WATCH_SCENARIO_VERSION } from './rules.ts';
import { replay, ruleHash, WatchRun } from './run.ts';

const fresh = () => {
  const run = new WatchRun(2026);
  run.input({ k: 'start' });
  run.input({ k: 'post', watcher: 'tamar', post: 'east-1' });
  run.input({ k: 'lantern', section: 'east' });
  return run;
};
describe('explicit dusk night off through HF4', () => {
  it('uses the current rules for new games and rejects unsupported scenarios without changing the run', () => {
    const run = fresh();
    expect(run.state.duskRest?.edition).toBe('dusk-rest@1');
    expect(run.state.localWarning?.edition).toBe('local-warning@1');
    expect(run.export().scenario).toBe(WATCH_SCENARIO_VERSION);
    const before = run.snapshotText();
    expect(run.input({ k: 'dusk-rest', who: 'not-a-watcher', until: 'dawn' })).toBe(false);
    expect(run.snapshotText()).toBe(before);
    expect(() => WatchRun.resume({ ...run.snapshot(), scenario: 23 })).toThrow(WATCH_OLD_SAVE);
    expect(() => WatchRun.resume({ ...run.snapshot(), scenario: 24 })).toThrow(WATCH_OLD_SAVE);
    expect(() => WatchRun.resume({ ...run.snapshot(), scenario: 25 })).toThrow(WATCH_OLD_SAVE);
    expect(() => WatchRun.resume({ ...run.snapshot(), origin: null } as never)).toThrow(WATCH_OLD_SAVE);
    expect(() => WatchRun.resume({ ...run.snapshot(), unknownField: true } as never)).toThrow(WATCH_OLD_SAVE);
    expect(() => replay({ ...run.export(), origin: null } as never)).toThrow(WATCH_OLD_SAVE);
    expect(run.input({ k: 'dusk-rest', who: 'tamar', until: 'dawn' })).toBe(true);
  });
  it('keeps the actual answer and any observed rest through pending cold restore and complete replay', () => {
    const run = fresh();
    const post = run.state.posts.tamar;
    expect(run.input({ k: 'dusk-rest', who: 'tamar', until: 'dawn' })).toBe(true);
    const first = requireValue(run.state.duskRest?.requests.tamar);
    expect(first.priorPost).toBe(post);
    expect(first.begunAt).toBeUndefined();
    const cold = WatchRun.resume(JSON.parse(run.snapshotText()));
    expect(cold.snapshotText()).toBe(run.snapshotText());
    run.input({ k: 'begin' });
    cold.input({ k: 'begin' });
    for (let n = 0; n < 8; n++) {
      run.step();
      cold.step();
      expect(cold.snapshotText()).toBe(run.snapshotText());
    }
    const request = requireValue(run.state.duskRest?.requests.tamar);
    expect(run.state.posts.tamar).toBe(post);
    if (request.begunAt !== undefined) {
      expect(
        physicalLedger(run.state).actions.some(
          (action) =>
            action.person === 'tamar' &&
            action.stage === 'start' &&
            action.status === 'accepted' &&
            action.offer.id === 'dusk-rest',
        ),
      ).toBe(true);
    }
    if (request.status === 'refused') {
      expect(request.begunAt).toBeUndefined();
      expect(duskRestAccount(run.state, 'tamar', request)).toContain('said no');
    } else if (request.begunAt === undefined) {
      expect(duskRestAccount(run.state, 'tamar', request)).not.toContain('began resting');
    }
    const full = JSON.parse(JSON.stringify(run.export()));
    expect(ruleHash(replay(full))).toBe(full.end.ruleHash);
    expect(() => replay({ ...full, scenario: 24 })).toThrow(WATCH_OLD_SAVE);
  });
  it('expires an unanswered host request without inventing rest or return', () => {
    const run = fresh();
    const request: DuskRestRequest = {
      askedAt: run.state.minute,
      until: run.state.minute + 1,
      priorPost: null,
      status: 'pending',
    };
    requireValue(run.state.duskRest).requests.tamar = request;
    endDuskRest(run.state, 'tamar', request.until, 'dawn');
    expect(request.status).toBe('expired');
    expect(request.begunAt).toBeUndefined();
    expect(request.returnedAt).toBeUndefined();
    expect(duskRestAccount(run.state, 'tamar', request)).toContain('You did not see Tamar of the Wall rest');
  });
});
