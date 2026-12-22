/** Complete Saturday snapshots from ade826b2, before 0.16.0. Includes HF history, the input log and all story text in state. */
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';
import { bothFinished, finishedWeek, keepFinished } from '../src/campaign/call/save.ts';
import { encode, HALIL_SAVE } from '../src/campaign/halil/save.ts';
import { accepts, apply, begin, type Input } from '../src/campaign/halil/view.ts';
import {
  anotherWeek,
  cardView,
  fingerprint,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
} from '../src/sim/game.ts';
import type { GameState } from '../src/sim/types.ts';
import { willingness } from '../src/ui/presentation.ts';
import { openWeek, packWeek, readLog, unpackWeek, weekLog } from '../src/ui/week-save.ts';

const plays = [
  {
    policy: 'against',
    seed: 1000,
    hashes: [
      '38282041873955b34eb2172a0c41bc8c6442956c8ff33ebbe011c5cc996041f3',
      '9c60b13c5a7dd2a87a440220da913818e8807576b442b72fe4ca4a6ab230cf5a',
      'fcbb03cf19dc0eb74af7cda3d8f76210bbad6add78d274670b05dd56f5e82a60',
    ],
  },
  {
    policy: 'quiet',
    seed: 1007,
    hashes: [
      '6d01cbc3a06ec2fb24ff8b84b3632173136826d3263fe87374d6f4aec4352861',
      '8bc685ba53ef5168c9bbeb111983eda1f39de7c886b4654cafc87a3627b2d8de',
      '11884d32c95a52e48d20f5788199e5543fcad5875ec5121218e9a59431d6c1e2',
    ],
  },
  {
    policy: 'first',
    seed: 1019,
    hashes: [
      '3a1fdd90ef40efac7dbc9f97614b2e54d53c81642c649db552862358d084cc47',
      'bbd3ab84e286c1f6514cfca8248751b96b7384a667c2fcb4d6667b393a6e3394',
      'be4363ff872ad5cbb07854e225fb93e414252cd5803dde161e259e81778bd368',
    ],
  },
] as const;

async function reopen(state: GameState, version = state.version) {
  const log = { ...weekLog(state, 'saved', 0), version };
  if (version === '0.14.0') expect(readLog(JSON.stringify({ ...log, guests: true }))).toBeNull();
  const parsed = readLog(JSON.stringify(log));
  if (!parsed) throw Error('The saved log was refused.');
  const restored = await openWeek(parsed, () => {});
  if (!restored) throw Error('The week did not replay.');
  expect(restored.version).toBe('0.15.0');
  expect(restored.facts).toEqual(state.facts);
  expect(restored.final).toEqual(state.final);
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
  expect(bothFinished(store)).toBeNull();
  let month = begin();
  const inputs: Input[] = [];
  while (month.step.kind !== 'last') {
    const action = accepts(month).includes('quiet') ? 'quiet' : 'go';
    inputs.push(action);
    month = apply(month, action);
  }
  data.set(HALIL_SAVE, encode(inputs));
  expect(bothFinished(store)).toMatchObject(finishedWeek(s));
}

it.each(plays)(
  'keeps the 0.15.0 $policy run through all three Saturdays',
  async ({ seed, policy, hashes }) => {
    let s = newGame(seed, '0.15.0');
    for (const [index, hash] of hashes.entries()) {
      if (index) anotherWeek(s);
      while (s.phase !== 'end') {
        runToCard(s);
        if (s.phase === 'evening') {
          if (s.day === 1) {
            const restored = await reopen(s);
            expect(fingerprint(restored)).toBe(fingerprint(s));
            s = restored;
          }
          queueInput(s, { kind: 'next' });
          continue;
        }
        const m = openMoment(s);
        if (!m) continue;
        const options = optionsOf(s, m);
        const option =
          policy === 'against' ? (options.find((o) => o.id !== m.pull.to) ?? options[0]) : options[0];
        if (!option) throw Error('Missing choice.');
        queueInput(s, policy === 'quiet' ? { kind: 'quiet' } : { kind: 'say', option: option.id });
      }
      if (policy === 'against' && index === 0) checkCall(s);
      if (policy === 'against' && index === 1) s = await reopen(s, '0.14.0');
      expect(s.day).toBe(6 + index * 7);
      expect(createHash('sha256').update(fingerprint(s)).digest('hex')).toBe(hash);
    }
  },
  300_000,
);

it.each([
  ['0.15.0', 'tap', 'truth'],
  ['0.16.0', 'unlikely', 'lie'],
] as const)(
  'shows the %s forecast after a Monday arguing with the pencil',
  async (version, label, outcome) => {
    const s = newGame(1000, version);
    for (const option of ['up', 'reply', 'talk', 'outside', 'walk', 'call', 'write']) {
      runToCard(s);
      queueInput(s, { kind: 'say', option, insist: option === 'walk' || option === 'write' });
      expect(s.answer?.chosen).toBe(option);
    }
    runToCard(s);
    expect(s.phase).toBe('evening');
    const saved = await unpackWeek(await packWeek(s), weekLog(s, 'monday', 0));
    if (!saved) throw Error('Monday did not open.');
    queueInput(saved, { kind: 'next' });
    runToCard(saved);
    const view = cardView(saved);
    expect(view?.id).toBe('late-2');
    const truth = view?.options.find((o) => o.id === 'truth');
    if (!truth) throw Error('Missing choice.');
    expect(willingness(truth.lean, truth.pushed)).toBe(label);
    queueInput(saved, { kind: 'say', option: 'truth' });
    expect(saved.answer?.chosen).toBe(outcome);
  },
  90_000,
);
