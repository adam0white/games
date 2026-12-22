import test from 'node:test';
import assert from 'node:assert/strict';
import { page, editChecks, type, commit } from '../kit/check/name-page.mjs';

async function pair(t, { own = '', shared, ...opts } = {}) {
  const initial = { 'pair:prefs': JSON.stringify({ names: [own, 'Partner'] }) };
  if (shared) initial['kit:name'] = shared;
  const p = await page(t, 'pair', initial, opts);
  p.get('moreButton').click();
  return { ...p, field: p.get('name0'), saved: () => JSON.parse(p.data.get('pair:me:v1')).name };
}
editChecks(pair);

test('one-phone Play accepts a visible suggestion only, never the other seat', async t => {
  const hidden = await page(t, 'pair', { 'kit:name': 'Fern' });
  hidden.get('play').click();
  assert.equal(window.pairState().names[0], '');
  const p = await pair(t, { shared: 'Fern' });
  assert.equal(p.field.value, 'Fern');
  assert.equal(p.get('name1').value, 'Partner');
  assert.equal(p.saved(), '');
  p.data.delete('kit:name');
  type(p.get('name1'), 'Ada'); commit(p.get('name1'));
  p.get('play').click();
  assert.deepEqual(window.pairState().names, ['Fern', 'Ada']);
  assert.equal(p.data.has('kit:name'), false);
});

test('two-phone edits use the same player, preserving the local choice over the suggestion', async t => {
  const p = await pair(t, { own: 'Local', shared: 'Shared' });
  assert.equal(p.field.value, 'Local');
  p.get('two').click(); p.get('whoEdit').click();
  const mine = p.get('myName');
  assert.equal(mine.value, 'Local');
  p.data.delete('kit:name');
  type(mine, ' Ada ');
  assert.equal(p.data.has('kit:name'), false);
  p.get('whoNext').click();
  assert.equal(p.data.get('kit:name'), 'Ada');
  assert.deepEqual(JSON.parse(p.data.get('pair:local:v1')).names, ['Ada', 'Partner']);
});

test('an invitation waits for Join and cannot write a clipped suggestion back', async t => {
  const shared = 'a'.repeat(13) + '🌱z';
  const p = await page(t, 'pair', { 'kit:name': shared }, { search: '?room=ABCD' });
  assert.equal(p.get('myName').value, 'a'.repeat(13));
  assert.equal(window.pairState().me.name, '');
  assert.equal(p.sockets.length, 0);
  p.data.delete('kit:name');
  p.get('joinGo').click();
  assert.equal(window.pairState().me.name, 'a'.repeat(13));
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(p.sockets.length, 1);
  assert.ok(!p.sockets[0].url.includes('aaaa'));
});

test('returning seats bypass the suggestion, and the animal fallback stays local', async t => {
  const search = '?room=ABCD';
  const back = await page(t, 'pair', { 'kit:name': 'Fern', 'kit-room:pair:ABCD': 'x'.repeat(18) }, { search });
  assert.equal(back.sockets.length, 1);
  assert.equal(window.pairState().me.name, '');
  const p = await page(t, 'pair');
  p.get('two').click(); p.get('whoNext').click();
  assert.ok(window.pairState().me.name);
  assert.equal(p.data.has('kit:name'), false);
  p.get('whoEdit').click();
  type(p.get('myName'), 'Ivy'); commit(p.get('myName'));
  assert.equal(p.data.get('kit:name'), 'Ivy');
});
