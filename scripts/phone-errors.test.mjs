import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('the phone check never discards unrelated errors at the end of a 3D fallback run', async () => {
  const runner = await readFile(new URL('../experiments/kit/check/phone.mjs', import.meta.url), 'utf8');
  assert.equal(runner.includes('context.viewBad'), false, 'a run-wide filter lets unrelated errors pass');
});

test('only the injected request and its load diagnostics are expected, until the fallback appears', async () => {
  const { withViewAbort } = await import('../experiments/kit/check/view-abort.mjs');
  const context = {};
  let route;
  const page = {
    context: () => context,
    route: (_, handler) => { route = handler; },
    unroute: (_, handler) => { assert.equal(handler, route); route = null; },
  };
  const url = 'http://localhost/lantern/view3d.js?v=20';
  const request = { url: () => url };
  const message = (source, text = 'Failed to load resource: net::ERR_FAILED') => ({ location: () => ({ url: source }), text: () => text });
  await assert.rejects(withViewAbort(page, async () => {
    assert.equal(context.viewAbort, undefined);
    await route({ request: () => request, abort: () => {} });
    assert.equal(context.viewAbort.request, request);
    assert.equal(context.viewAbort.expected(message(url)), true);
    assert.equal(context.viewAbort.expected(message(url + '0')), false);
    assert.equal(context.viewAbort.expected(message('', 'Importing a module script failed.')), false);
    assert.equal(context.viewAbort.expected(message(url, 'unrelated exception')), false);
    const access = message('', `Cannot load ${url} due to access control checks.`);
    const followup = message('', 'Importing a module script failed.');
    assert.equal(context.viewAbort.expected(access), true);
    assert.equal(context.viewAbort.expected(followup), true);
    assert.equal(context.viewAbort.expected(followup), false);
    throw new Error('failed assertion');
  }), /failed assertion/);
  assert.equal(context.viewAbort, undefined);
  assert.equal(route, null);
});

test('phone failures include the first three unexpected errors, bounded separately', async () => {
  const { phoneFailure } = await import('../experiments/kit/check/phone-errors.mjs');
  const errors = ['Load failed', ...['a', 'b', 'c', 'd'].map(c => c.repeat(210))];
  const expected = ['a', 'b', 'c'].map(c => c.repeat(200)).join(' | ');
  const context = { labDown: true };
  assert.equal(phoneFailure(context, errors), 'page errors: ' + expected);
  assert.equal(phoneFailure(context, errors, 'wait failed'), 'wait failed — page errors: ' + expected);
  assert.equal(phoneFailure(context, ['Load failed']), null);
  assert.equal(phoneFailure({}, ['Load failed']), 'page errors: Load failed');
  assert.equal(phoneFailure({}, [], 'wait failed'), 'wait failed');
});

test('Spark timeout identifies a live river that has not hit anything yet', async () => {
  const { sparkSnapshot } = await import('../experiments/kit/check/phone-errors.mjs');
  const { start, tick } = await import('../experiments/lantern/modes/spark-sim.js');
  const game = start(34);
  for (let i = 0; i < 18; i++) tick(game, 0.5);
  Object.assign(game.s, { light: 0.0001, warm: 0, hearts: 0, extra: 30, safe: 0 });
  game.s.y += 1;
  for (let i = 0; i < 1200; i++) tick(game, 0.5);
  const state = { screen: 'play', playing: true, paused: false, target: 0.5 };
  const info = sparkSnapshot({ lanternState: () => state, lanternSpark: () => game });
  assert.equal(info.seed, 34);
  assert.equal(info.over, null);
  assert.equal(info.hearts, 0);
  assert.ok(info.light > 0.9 && info.t > 20);
  assert.equal(info.paused, false);
});
