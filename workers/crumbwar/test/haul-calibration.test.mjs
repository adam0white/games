import test from 'node:test';
import assert from 'node:assert/strict';
import { BOT_ANCHORS } from '../public/haul/bot-anchors.js';
import { evidenceComplete, fitRatings, releaseChecks } from '../haul-calibration.mjs';
import frozen from '../calibration/haul-bots-4.json' with { type: 'json' };

test('paired draws have equal fitted Elo and Practice fixes the origin', () => {
  const row = Array(15).fill(2);
  assert.deepEqual(fitRatings([row]), Array(6).fill(1200));
  const gains = row.slice();
  // In the five Practice pairings the other bot wins three out of four.
  gains.fill(1,0,5);
  const ratings = fitRatings(Array(200).fill(gains));
  assert.equal(ratings[0], 1200);
  for (const rating of ratings.slice(1)) {
    assert.ok(Math.abs((rating - 1200) - 400*Math.log10(3)) < 1);
  }
});

test('published anchors put a newcomer near Tempo and keep Practice unrated', () => {
  assert.deepEqual(BOT_ANCHORS.bots.map(b=>[b.id,b.elo,b.rated]), [
    ['practice',1200,false], ['pollen',1300,true], ['tug',1408,true],
    ['tempo',1520,true], ['rival',1638,true], ['marshal',1724,true],
  ]);
});

test('calibration gates reject band drift and counter loss even when a repeatable opening wins every game', () => {
  const report = {
    sample:{layouts:['short-haul','short-sugar']},
    ranked:[{pair:['practice','pollen'],layoutScores:[.65,.65]}],
    adjacent:[{pair:['practice','pollen'],gap:100,interval:[.61,.68]}],
    counters:[{family:'novice',interval:[.02,.2]}],
    farming:[{novice:{wins:512,draws:0,losses:0}}],
  };
  const passes = () => releaseChecks(report).map(c=>c.pass);
  assert.deepEqual(passes(),[true,true]);
  report.counters[0].interval[0]=0;
  report.adjacent[0].gap=79.9;
  assert.deepEqual(passes(),[false,false]);
  report.adjacent[0].gap=100;
  report.adjacent[0].interval=[.59,.65];
  assert.deepEqual(passes(),[false,false]);
});

test('layout warnings identify the stronger bot without failing its pooled gate', () => {
  const pair = ['tempo', 'rival'];
  const matchup = {pair, layoutScores: [.449, .851]};
  const report = {
    sample: {layouts: ['short-sugar', 'short-haul']},
    adjacent: [{pair, gap: 100, interval: [.62, .68]}],
    ranked: [{pair: ['practice', 'rival'], layoutScores: [1, 1]}, matchup],
    counters: [],
  };
  const [gate] = releaseChecks(report);
  assert.equal(gate.pass, true);
  assert.deepEqual(gate.perLayout, [
    {layout: 'short-sugar', bot: 'rival', score: .449, level: 'WARNING'},
    {layout: 'short-haul', bot: 'rival', score: .851, level: 'WARNING'},
  ]);
  matchup.layoutScores = [.45, .85];
  assert.ok(releaseChecks(report)[0].perLayout.every(row => !row.level));
});

test('F21: the quick gate refuses frozen evidence with a missing, duplicated or empty band or counter', () => {
  assert.equal(evidenceComplete(frozen), true);
  assert.ok(releaseChecks(frozen).every(c => c.pass));
  const copy = () => structuredClone(frozen);
  const emptied = copy(); emptied.adjacent = []; emptied.counters = [];
  assert.ok(releaseChecks(emptied).every(c => c.pass), 'the band checks alone accept no evidence');
  assert.equal(evidenceComplete(emptied), false);
  const cases = [
    r => r.adjacent.pop(), r => r.counters.pop(), r => { r.adjacent[1] = r.adjacent[0]; },
    r => { r.counters[2] = r.counters[1]; }, r => { r.adjacent[0].interval = [.61, NaN]; }, r => { r.counters = []; },
  ];
  for (const change of cases) { const r = copy(); change(r); assert.equal(evidenceComplete(r), false, String(change)); }
});
