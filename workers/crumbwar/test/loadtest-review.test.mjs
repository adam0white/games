import assert from 'node:assert/strict';
import { test } from 'node:test';
import { call, latency } from '../loadtest/arena-load.mjs';

const API = 'http://127.0.0.1:8812/haul/api/arena/';
const stub = locations => {
  const seen = [];
  const fetcher = async (url, init) => {
    seen.push({ url, cookie: init.headers.Cookie });
    const location = locations.shift();
    return location ? new Response(null, { status: 307, headers: { location } }) : new Response('{}', { status: 200 });
  };
  return { seen, fetcher };
};

test('F17: the Arena load script forwards its cookie only along one same-origin redirect', async () => {
  const legacy = stub([API.replace('/haul/api/arena/', '/crumbwar/api/arena/haul/') + 'status?copyGuest=1']);
  assert.equal((await call('status', { cookie: 'c=1', fetcher: legacy.fetcher })).status, 200);
  assert.equal(legacy.seen.length, 2);
  const foreign = stub(['https://elsewhere.test/steal']);
  assert.equal((await call('status', { cookie: 'c=1', fetcher: foreign.fetcher })).status, 'redirect-refused');
  assert.deepEqual(foreign.seen.map(s => s.url), [API + 'status']);
  const userinfo = stub(['http://127.0.0.1:8812@elsewhere.test/']);
  assert.equal((await call('status', { cookie: 'c=1', fetcher: userinfo.fetcher })).status, 'redirect-refused');
  const cycle = stub([API + 'status', API + 'status', API + 'status']);
  assert.equal((await call('status', { cookie: 'c=1', fetcher: cycle.fetcher })).status, 'redirect-refused');
  assert.equal(cycle.seen.length, 2);
});

test('F18: the latency summary keeps slow responses and handles an empty sample', () => {
  const sample = [...Array(90).fill(10), ...Array(10).fill(4000)];
  assert.deepEqual(latency(sample), { p50: 10, p95: 4000, p99: 4000, max: 4000 });
  assert.deepEqual(latency([]), { p50: null, p95: null, p99: null, max: null });
});
