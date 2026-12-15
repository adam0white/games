/** Full current-pin public climb and playtest-export proof; no browser, shelf or model. */
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { snapshot, startClimb } from '../src/sim/climb.ts';
import { FRAMEWORK_VERSION, packState, runCheck } from '../src/sim/hf4.ts';
import { exportClimb, replayExport } from '../src/sim/season.ts';
import { playScripted } from '../test/script.ts';

const began = performance.now();
const stamp = (stage: string) =>
  console.log(JSON.stringify({ stage, elapsedMs: Math.round(performance.now() - began) }));
const climb = startClimb(3, 3);
const start = packState(climb);
playScripted(climb, { turnAt: 12 * 60 });
assert.equal(climb.over, true);
stamp('complete-climb');
// This climb was not begun by a season, so the file carries its start.
const exported = { ...exportClimb(start, climb, FRAMEWORK_VERSION), start };
stamp('complete-export');
const restored = replayExport(exported);
assert.equal(snapshot(restored), exported.state);
stamp('complete-game-replay');
const file = process.argv[2];
if (file) writeFileSync(file, gzipSync(JSON.stringify(exported)));
console.log(
  JSON.stringify({
    framework: FRAMEWORK_VERSION,
    minute: climb.minute,
    over: climb.over,
    inputs: climb.inputs.length,
    bytes: Buffer.byteLength(JSON.stringify(exported)),
    runSha256: runCheck(climb).sha256,
    gameReplayExact: true,
    elapsedMs: Math.round(performance.now() - began),
  }),
);
