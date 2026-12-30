import assert from 'node:assert/strict';
import test from 'node:test';
import { observe } from '../docs/research/exile-economy-2026-12-29/forks.mjs';

test('the journey observer follows a replaced carrier row and distinguishes booking from movement', () => {
  const original = { trade:'joiner', site:'mine', trips:61, sales:98, coin:223, earnings:548 };
  const w = { version:10, seed:20261229, difficulty:'road', day:81, tick:480000, dayLength:6000, dayTime:0,
    players:Array.from({length:6}, () => ({ online:true })), carriers:[original] };
  const changes = [];
  const fork = observe('both', w, original, (name, row) => {
    if (name === 'carrier') changes.push(row);
  });
  w.carriers = [{trade:'mason'}, {...original, trip:{to:'camp',depart:w.tick+1}}];
  const detail = c => ({to:c.trip.to,depart:c.trip.depart,meters:Math.max(0,w.tick-c.trip.depart)});
  for (let i=0; i<4; i++) {
    w.carriers = structuredClone(w.carriers);
    fork.tick(w, false, detail);
    w.tick++;
  }
  w.carriers = [{...original, site:'camp', trips:62, sales:99, receipt:{price:8}}];
  fork.tick(w, false);
  fork.tick(w, false);
  assert.deepEqual(changes.map(r => [r.active,r.bookings,r.departures,r.trips,r.units]), [
    [false,0,0,61,98],[true,1,0,61,98],[true,1,1,61,98],[false,1,1,62,99],
  ]);
  assert.equal(changes[1].booking.to, 'camp');
  assert.equal(changes[2].departure.meters, 1);
  assert.equal(changes[3].receipt.price, 8);
  assert.equal(original.trips, 61);
});
