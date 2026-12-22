import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { bothFinished, finishedWeek, keepFinished } from '../src/campaign/call/save.ts';
import { encode, HALIL_SAVE } from '../src/campaign/halil/save.ts';
import { accepts, apply, begin, type Input } from '../src/campaign/halil/view.ts';
import { fingerprint } from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { openWeek, readLog, weekLog } from '../src/ui/week-save.ts';

async function reopen(state: GameState, version = state.version) {
  const log = { ...weekLog(state, 'saved', 0), version };
  if (version === '0.14.0') assert.equal(readLog(JSON.stringify({ ...log, guests: true })), null);
  const parsed = readLog(JSON.stringify(log));
  if (!parsed) throw Error('The saved log was refused.');
  const restored = await openWeek(parsed, () => {});
  if (!restored) throw Error('The week did not replay.');
  assert.equal(restored.version, '0.15.0');
  assert.deepEqual(restored.facts, state.facts);
  assert.deepEqual(restored.final, state.final);
  return restored;
}

function checkCall(s: GameState) {
  const data = new Map<string, string>();
  const store = {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
    removeItem: (k: string) => {
      data.delete(k);
    },
  };
  keepFinished(store, s);
  assert.equal(bothFinished(store), null);
  let month = begin();
  const inputs: Input[] = [];
  while (month.step.kind !== 'last') {
    const action = accepts(month).includes('quiet') ? 'quiet' : 'go';
    inputs.push(action);
    month = apply(month, action);
  }
  data.set(HALIL_SAVE, encode(inputs));
  assert.partialDeepStrictEqual(bothFinished(store), finishedWeek(s));
}

/** Keep the state object held by the page, but continue with the run recovered from the log.
 * A packed copy discards the HF history that the Saturday fingerprints include. */
export async function resumeMonday(s: GameState) {
  const restored = await reopen(s);
  assert.equal(fingerprint(restored), fingerprint(s));
  Object.assign(s, restored);
}

export async function saturdayHash(s: GameState, index: number, policy: string) {
  if (policy === 'against' && index === 0) checkCall(s);
  if (policy === 'against' && index === 1) {
    const restored = await reopen(s, '0.14.0');
    Object.assign(s, restored);
    // A missing field in the migrated log must not survive from the page's original state.
    assert.deepEqual(s, restored);
  }
  assert.equal(s.day, 6 + index * 7);
  return createHash('sha256').update(fingerprint(s)).digest('hex');
}
