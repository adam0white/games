import assert from 'node:assert/strict';
import test from 'node:test';
import { resetKeys, verifyAccess } from '../src/access.mjs';

const TEAM = 'team.cloudflareaccess.com';
const AUD = 'a'.repeat(64);
const env = { ACCESS_TEAM: TEAM, ACCESS_AUD: AUD };
const NOW = 1_800_000_000_000;

const b64url = bytes => Buffer.from(bytes).toString('base64url');
const enc = value => b64url(Buffer.from(JSON.stringify(value)));

async function keyPair(kid) {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  return { kid, privateKey: pair.privateKey, jwk: { kty: 'RSA', kid, n: jwk.n, e: jwk.e, alg: 'RS256', use: 'sig' } };
}

async function sign(key, claims, header = {}) {
  const head = enc({ alg: 'RS256', kid: key.kid, typ: 'JWT', ...header });
  const body = enc(claims);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key.privateKey, new TextEncoder().encode(`${head}.${body}`));
  return `${head}.${body}.${b64url(new Uint8Array(signature))}`;
}

const claims = (extra = {}) => ({ aud: [AUD], iss: `https://${TEAM}`, email: 'One@Example.test', exp: NOW / 1000 + 600, iat: NOW / 1000, nbf: NOW / 1000, ...extra });

function certs(...keys) {
  const fetched = [];
  const fetcher = async url => { fetched.push(url); return new Response(JSON.stringify({ keys: keys.map(k => k.jwk) })); };
  return { fetcher, fetched };
}

test('a good token for this application gives the lower-cased email; a service token gives its name', async () => {
  resetKeys();
  const key = await keyPair('k1');
  const { fetcher, fetched } = certs(key);
  assert.deepEqual(await verifyAccess(await sign(key, claims()), env, { now: NOW, fetcher }), { email: 'one@example.test' });
  assert.deepEqual(fetched, [`https://${TEAM}/cdn-cgi/access/certs`]);
  const service = claims({ email: undefined, common_name: 'abc.access', aud: AUD });
  assert.deepEqual(await verifyAccess(await sign(key, service), env, { now: NOW, fetcher }), { service: 'abc.access' });
  assert.equal(fetched.length, 1, 'keys are cached');
});

test('wrong audience, wrong issuer, expired, not yet valid, bad signature, other algorithms: all refused', async () => {
  resetKeys();
  const key = await keyPair('k1');
  const stranger = await keyPair('k1'); // same key id, different key: a forged signature
  const { fetcher } = certs(key);
  const check = token => verifyAccess(token, env, { now: NOW, fetcher });
  assert.equal(await check(await sign(key, claims({ aud: ['b'.repeat(64)] }))), null, 'another Access application on the team');
  assert.equal(await check(await sign(key, claims({ iss: 'https://other.cloudflareaccess.com' }))), null);
  assert.equal(await check(await sign(key, claims({ exp: NOW / 1000 - 120 }))), null);
  assert.equal(await check(await sign(key, claims({ exp: undefined }))), null);
  assert.equal(await check(await sign(key, claims({ nbf: NOW / 1000 + 600 }))), null);
  assert.equal(await check(await sign(stranger, claims())), null);
  const good = await sign(key, claims());
  const [head, body] = good.split('.');
  assert.equal(await check(`${enc({ alg: 'none', kid: 'k1' })}.${body}.`), null);
  assert.equal(await check(`${enc({ alg: 'HS256', kid: 'k1' })}.${body}.${good.split('.')[2]}`), null);
  assert.equal(await check(`${head}.${enc({ ...claims(), email: 'two@example.test' })}.${good.split('.')[2]}`), null, 'claims changed after signing');
  for (const junk of [undefined, null, '', 'a.b', 'a.b.c', `${head}.${body}`]) assert.equal(await check(junk), null);
  assert.equal(await check(await sign(key, claims({ email: undefined }))), null, 'neither an email nor a service name');
  assert.equal(await verifyAccess(good, { ACCESS_TEAM: TEAM }, { now: NOW, fetcher }), null, 'no audience configured admits nobody');
});

test('an unknown key id refetches the keys once (key rotation), and a failed fetch admits nobody', async () => {
  resetKeys();
  const old = await keyPair('old');
  const rotated = await keyPair('new');
  let serve = [old];
  const fetched = [];
  const fetcher = async url => { fetched.push(url); return new Response(JSON.stringify({ keys: serve.map(k => k.jwk) })); };
  assert.ok(await verifyAccess(await sign(old, claims()), env, { now: NOW, fetcher }));
  serve = [old, rotated];
  // Within a minute of the last fetch an unknown id does not refetch, so junk ids cannot hammer the endpoint.
  assert.equal(await verifyAccess(await sign(rotated, claims()), env, { now: NOW, fetcher }), null);
  assert.equal(fetched.length, 1);
  // Review 2026-12-07: the same warm cache, a minute and a bit later (inside the five-minute key lifetime), fetches
  // the list once more for the unknown id and admits the rotated key. Before, a reset hid this path.
  assert.ok(await verifyAccess(await sign(rotated, claims()), env, { now: NOW + 61 * 1000, fetcher }));
  assert.equal(fetched.length, 2);
  resetKeys();
  let failures = 0;
  const failing = async () => { failures++; return new Response('down', { status: 500 }); };
  assert.equal(await verifyAccess(await sign(old, claims()), env, { now: NOW, fetcher: failing }), null);
  // After a failed fetch, the next requests within a few seconds do not hit the endpoint again.
  assert.equal(await verifyAccess(await sign(old, claims()), env, { now: NOW, fetcher: failing }), null);
  assert.equal(failures, 1);
  resetKeys();
  assert.ok(await verifyAccess(await sign(rotated, claims()), env, { now: NOW, fetcher }));
});

test('requests that arrive while the keys load share one fetch and all pass', async () => {
  resetKeys();
  const key = await keyPair('cold');
  let fetches = 0;
  const fetcher = async () => { fetches++; await new Promise(r => setTimeout(r, 30)); return new Response(JSON.stringify({ keys: [key.jwk] })); };
  const token = await sign(key, claims());
  const results = await Promise.all([1, 2, 3].map(() => verifyAccess(token, env, { now: NOW, fetcher })));
  assert.deepEqual(results, [1, 2, 3].map(() => ({ email: 'one@example.test' })));
  assert.equal(fetches, 1);
});

test('a key that will not import is skipped, and the others still work', async () => {
  resetKeys();
  const good = await keyPair('good');
  const fetcher = async () => new Response(JSON.stringify({ keys: [{ kty: 'RSA', kid: 'broken', e: 'AQAB' }, good.jwk] }));
  assert.ok(await verifyAccess(await sign(good, claims()), env, { now: NOW, fetcher }));
});

// Sweep 2026-12-02: a known key id was served from the isolate's cache with no age limit, so a key Access had retired
// kept working in a warm isolate.
test('a retired key stops working once the cached list is older than its life; a failing endpoint fails closed later', async () => {
  resetKeys();
  const old = await keyPair('old'), next = await keyPair('next');
  let serve = [old], down = false, fetches = 0;
  const fetcher = async () => { fetches++; return down ? new Response('down', { status: 500 }) : new Response(JSON.stringify({ keys: serve.map(k => k.jwk) })); };
  const at = t => ({ now: NOW + t, fetcher }), long = claims({ exp: NOW / 1000 + 3 * 3600 });
  assert.ok(await verifyAccess(await sign(old, long), env, at(0)));
  serve = [next];
  assert.ok(await verifyAccess(await sign(old, long), env, at(60_000)), 'within the list\'s life the cached key still works');
  assert.equal(fetches, 1);
  assert.equal(await verifyAccess(await sign(old, long), env, at(6 * 60_000)), null, 'past it the list is fetched again and the old key is gone');
  assert.ok(await verifyAccess(await sign(next, long), env, at(6 * 60_000)), 'the new key works');
  down = true;
  assert.ok(await verifyAccess(await sign(next, long), env, at(12 * 60_000)), 'a brief outage keeps the last good list');
  assert.equal(await verifyAccess(await sign(next, long), env, at(6 * 60_000 + 61 * 60_000)), null, 'an hour past the last good list nobody is admitted');
});
