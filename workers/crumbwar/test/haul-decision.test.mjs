import test from "node:test";
import assert from "node:assert/strict";
import { decision } from "../public/crumbwar/haul/decision.js";
import { packFrame, unpackFrame } from "../public/crumbwar/haul/wire.js";
import {
  createHaul,
  haulDifficulty,
  orderCrew,
  stepHaul,
} from "../public/crumbwar/haul/sim.js";

function sample(grips, x = 0, tick = 200) {
  return {
    tick,
    difficulty: haulDifficulty(1, "short-haul"),
    cracker: { x, owner: null },
    grips,
    crews: [[{ x: -1, y: 0, phase: "back" }], [{ x: 1, y: 0, phase: "ready" }]],
  };
}
test("intercepts a cracker moving toward and away from the crew", () => {
  const away = decision(sample([1, 2]), 0, 0);
  const toward = decision(sample([2, 1]), 0, 0);
  assert.equal(away.arrival, 9); // stationary-distance estimate would incorrectly say 5
  assert.equal(toward.arrival, 4);
  assert.equal(toward.losesGrain, true);
  assert.equal(away.bank, 10);
  assert.equal(away.force, -1);
});
test("reports when bank or horn prevents interception", () => {
  const bank = decision(sample([1, 2], 0.8), 0, 0);
  assert.equal(bank.arrivalOutcome, "bank");
  assert.equal(bank.arrival, null);
  const horn = decision(sample([1, 1], 0, 880), 0, 0);
  assert.equal(horn.arrivalOutcome, "horn");
  assert.equal(horn.bankOutcome, "horn");
  const spent = sample([0, 0]);
  spent.cracker.owner = 1;
  assert.equal(decision(spent, 0, 0).arrivalOutcome, "spent");
});
test("prediction follows independent simulation when the current grip stays in place", () => {
  const s = createHaul(1, { layout: "short-haul" });
  orderCrew(s, 1, 0, "haul");
  while (s.grips[1] === 0) stepHaul(s);
  s.crews[0][0].x = s.cracker.x - 0.3;
  const start = s.tick,
    estimated = decision(s, 0, 0);
  assert.equal(estimated.arrivalOutcome, "arrival");
  orderCrew(s, 0, 0, "haul");
  while (s.crews[0][0].phase !== "grip" && !s.result) stepHaul(s);
  const actual = (s.tick - start) / 20;
  assert.ok(
    Math.abs(actual - estimated.arrival) < 1.5,
    `${actual} vs ${estimated.arrival}`,
  );
});

test('a crew returning from the sugar flank cannot cut ahead of the moving rim', () => {
  const s = createHaul(7);
  s.tick = s.difficulty.unlockTick;
  Object.assign(s.cracker, { x: 0.2, dir: 1 });
  Object.assign(s.crews[1][0], { x: 0.2, y: 0, job: 'haul', phase: 'grip' });
  s.grips[1] = 1;
  Object.assign(s.crews[0][0], { x: -0.52, y: 0.7, job: 'sugar', phase: 'back' });
  const estimate = decision(s, 0, 0);
  orderCrew(s, 0, 0, 'haul');
  let reached = false;
  while (s.cracker.owner === null && !s.result) stepHaul(s, event => {
    if (event.type === 'grip' && event.attached && event.seat === 0) reached = true;
  });
  assert.equal(reached, false);
  assert.equal(s.cracker.owner, 1);
  assert.equal(estimate.arrivalOutcome, 'bank');
});

test('a late-round frame predicts the observed bank and horn from its round', () => {
  const round = 8;
  const s = createHaul(7, { round });
  orderCrew(s, 0, 0, 'haul');
  while (!s.grips[0]) stepHaul(s);
  const start = s.tick;
  const { state } = unpackFrame(JSON.parse(packFrame(s, round, [true, false], [])));
  const forecast = decision(state, 0, 0);
  while (s.cracker.owner === null) stepHaul(s);
  assert.equal(forecast.bank, Math.ceil((s.tick - start) / 20));
  while (!s.result) stepHaul(s);
  assert.equal(forecast.remaining, Math.ceil((s.tick - start) / 20));
  assert.equal(s.tick, 739);
});

test('the frame keeps the fixed-grip bank forecast on the correct side of the horn', () => {
  const s = createHaul(1, { round: 5, layout: 'short-haul' });
  s.cracker.x = 0.1;
  while (s.tick < 423) stepHaul(s);
  orderCrew(s, 1, 0, 'haul');
  while (s.tick < 505) stepHaul(s);
  const { state } = unpackFrame(JSON.parse(packFrame(s, 5, [true, false], [])));
  const forecast = decision(state, 1, 0);
  while (!s.result) stepHaul(s);
  assert.equal(s.cracker.owner, null);
  assert.ok(s.cracker.x > 0.9999);
  assert.equal(forecast.bankOutcome, 'horn');
  assert.equal(forecast.bank, null);
});
