/** Actual speech queues once, and hearing comes only from an admitted public attention receipt. */

import { expect, it } from 'vitest';
import { actorRuntime } from './actor.ts';
import { WATCH_OLD_SAVE } from './hf4.ts';
import { deliverLocalWarnings, localWarningAccount, localWarningUnavailable } from './local-warning.ts';
import { replay, ruleHash, WatchRun } from './run.ts';
import { buildFrame } from './view.ts';

it('keeps a caution pending until HF receives it, then restores and replays its actual hearing account', () => {
  const run = new WatchRun(2026);
  run.input({ k: 'start' });
  run.input({ k: 'lantern', section: 'east' });
  run.input({ k: 'begin' });
  run.step();
  expect(localWarningUnavailable(run.state, 'tamar')).toBeNull();
  expect(run.input({ k: 'local-warning', who: 'tamar' })).toBe(true);
  expect(run.state.localWarning?.receipts.tamar).toMatchObject({ status: 'pending' });
  expect(localWarningAccount(run.state, 'tamar')).toContain('Waiting to see whether');
  const cold = WatchRun.resume(JSON.parse(run.snapshotText()));
  for (let n = 0; n < 8 && run.state.localWarning?.receipts.tamar?.status === 'pending'; n++) {
    run.step();
    cold.step();
    expect(cold.snapshotText()).toBe(run.snapshotText());
  }
  const receipt = run.state.localWarning?.receipts.tamar;
  expect(receipt?.status).toBe('delivered');
  const events = actorRuntime(run.state).read({
    perspective: { kind: 'host' },
    people: ['tamar'],
    select: ['events'],
  }).events;
  const heard = events.some(
    (event) =>
      event.data.kind === 'observation-attended' &&
      event.data.summary?.includes('Keep an eye on this stretch') &&
      event.data.attention > 0,
  );
  expect(receipt && 'heard' in receipt && receipt.heard).toBe(heard);
  expect(buildFrame(run.state, 0, false).requestReplies.map((r) => r.kind)).toEqual(
    heard ? [] : ['no-answer'],
  );
  expect(run.state.localWarning?.pending).toEqual([]);
  const full = JSON.parse(JSON.stringify(run.export()));
  expect(ruleHash(replay(full))).toBe(full.end.ruleHash);
  const before = run.snapshotText();
  expect(run.input({ k: 'local-warning', who: 'not-a-watcher' })).toBe(false);
  expect(run.snapshotText()).toBe(before);
  expect(() => WatchRun.resume({ ...run.snapshot(), scenario: 22 })).toThrow(WATCH_OLD_SAVE);
});

it('projects no answer when a caution fails at delivery, after it was available at dispatch', () => {
  const run = new WatchRun(2026);
  run.input({ k: 'start' });
  run.input({ k: 'lantern', section: 'east' });
  run.input({ k: 'begin' });
  run.step();
  const saidAt = run.state.minute;
  expect(run.input({ k: 'local-warning', who: 'tamar' })).toBe(true);
  expect(buildFrame(run.state, 0, false).requestReplies).toEqual([]);
  // Start delivery with Tamar outside the lantern's voice range.
  run.state.lantern = { x: 0, target: 0 };
  deliverLocalWarnings(run.state, saidAt);
  expect(run.state.localWarning?.receipts.tamar?.status).toBe('unavailable');
  expect(buildFrame(run.state, 0, false).requestReplies).toEqual([
    { id: `warning:tamar:${saidAt}`, who: 'tamar', section: null, kind: 'no-answer' },
  ]);
});
