import test from 'node:test';
import assert from 'node:assert/strict';
import { page, editChecks, type, commit } from '../kit/check/name-page.mjs';

async function pair(t, { own = '', shared, two = false, ...opts } = {}) {
  const initial = { 'pair:prefs': JSON.stringify({ names: [own, 'Partner'] }) };
  if (shared) initial['kit:name'] = shared;
  const p = await page(t, 'pair', initial, opts);
  p.get(two ? 'two' : 'moreButton').click();
  if (two && own) p.get('whoEdit').click();
  return { ...p, field: p.get(two ? 'myName' : 'name0'), saved: () => JSON.parse(p.data.get('pair:me:v1')).name };
}
const invite = (t, initial = {}) => page(t, 'pair', initial, { search: '?room=ABCD' });
editChecks((t, opts) => pair(t, { ...opts, two: true }));

test('one-phone More and Play leave the shared name out of both seats', async t => {
  const hidden = await page(t, 'pair', { 'kit:name': 'Fern' });
  hidden.get('play').click();
  assert.equal(window.pairState().names[0], '');
  const p = await pair(t, { shared: 'Fern' });
  assert.equal(p.get('name1').value, 'Partner');
  assert.equal(p.saved(), '');
  p.get('sound').click();
  p.data.delete('kit:name');
  type(p.get('name1'), 'Ada'); commit(p.get('name1'));
  p.get('play').click();
  assert.deepEqual(window.pairState().names, ['', 'Ada']);
  assert.equal(p.saved(), '');
  assert.equal(p.field.value, '');
  assert.equal(p.data.has('kit:name'), false);
});

test('a space after the generated animal changes neither save, even on reload', async t => {
  const p = await invite(t), field = p.get('myName');
  assert.ok(field.value);
  type(field, field.value + ' '); commit(field);
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(window.pairState().me.name, '');
  await invite(t, Object.fromEntries(p.data));
  assert.equal(window.pairState().me.name, '');
});

test('an equivalent edit cannot restore a clipped suggestion after another game clears it', async t => {
  const p = await invite(t, { 'kit:name': 'é'.repeat(12) + ' 🌱Z' });
  const field = p.get('myName');
  assert.equal(field.value, 'é'.repeat(12));
  p.data.delete('kit:name');
  type(field, 'e\u0301' + 'é'.repeat(11) + ' '); commit(field);
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(window.pairState().me.name, '');
});

test('clearing a saved name survives colour redraw, Join and reload', async t => {
  const p = await invite(t, { 'kit:name': 'Personal', 'pair:prefs': JSON.stringify({ names: ['Pseudonym', ''] }) });
  const field = p.get('myName');
  assert.equal(field.value, 'Pseudonym');
  type(field, ''); commit(field);
  p.get('swMe').children[1].click();
  assert.equal(field.value, '');
  p.get('joinGo').click();
  assert.equal(p.sockets.length, 1);
  assert.equal(window.pairState().me.name, '');
  assert.equal(JSON.parse(p.data.get('pair:local:v1')).names[0], '');
  assert.equal(p.data.get('kit:name'), 'Personal');
  await page(t, 'pair', Object.fromEntries(p.data));
  assert.equal(window.pairState().me.name, '');
});

test('starting a separate table from an invitation does not submit its name', async t => {
  const p = await invite(t, { 'kit:name': 'Personal' });
  p.get('ownGo').click();
  assert.equal(window.pairState().me.name, '');
});

test('clearing on the name step can advance and make a table without an animal', async t => {
  const p = await page(t, 'pair');
  p.get('two').click();
  type(p.get('myName'), ''); commit(p.get('myName'));
  p.get('whoNext').click();
  assert.equal(p.get('whoRow').hidden, true);
  p.get('make').click();
  assert.equal(window.pairState().me.name, '');
  p.get('linkBack').click();
  p.get('whoEdit').click();
  assert.equal(p.get('myName').value, '');
});

test('NFC expansion beyond 16 code points never adopts a prefix', async t => {
  const p = await pair(t), value = '\u0958'.repeat(8) + 'Z';
  type(p.field, value); commit(p.field);
  assert.equal(p.saved(), value);
  assert.equal(p.data.has('kit:name'), false);
});

test('equivalent edits keep ownership after profile normalization', async t => {
  const p = await pair(t);
  for (const value of ['Joë Lee', 'Joe\u0308  Lee', '']) {
    type(p.field, value); commit(p.field);
  }
  assert.equal(p.data.get('kit:name'), '');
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
