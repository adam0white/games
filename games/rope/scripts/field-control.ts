/** Current public host intake/voiding control. No browser, model or shelf. */
import assert from 'node:assert/strict';
import { queueInput, replay, snapshot, startClimb, step } from '../src/sim/climb.ts';
import { FRAMEWORK_VERSION, packState, readBladder, runCheck } from '../src/sim/hf4.ts';
import { recordInputs } from '../test/archive.ts';

const admitted = recordInputs();
const climb = startClimb(4, 3);
const start = packState(climb);
queueInput(climb, { t: 'say', to: 'oskar', act: 'drink', force: 'ask' });
for (let i = 0; i < 600 && !climb.over; i++) step(climb);
const completed = admitted.filter(
  (input) =>
    input.kind === 'action.resolved' &&
    input.payload.outcome?.status === 'completed' &&
    input.payload.outcome.actionId === 'relieve' &&
    input.payload.outcome.actual?.voidedBladder === true,
);
assert.ok(completed.length > 0, 'At least one actor must actually finish a chosen step-aside action');
assert.ok(climb.people.every((p) => readBladder(p) !== undefined));
assert.equal(snapshot(replay(start, climb.inputs, climb.minute)), snapshot(climb));
console.log(
  JSON.stringify({
    framework: FRAMEWORK_VERSION,
    completedVoids: completed.length,
    gameReplayExact: true,
    runSha256: runCheck(climb).sha256,
  }),
);
