import test from 'node:test';
import assert from 'node:assert/strict';
import { page, editChecks, type, commit, afterSignOut } from '../../kit/check/name-page.mjs';
import { shownName } from '../../../workers/lab-ai/src/board.mjs';

async function pitch(t, { own = '', shared, ...opts } = {}) {
  const initial = { 'pitch:v1': JSON.stringify({ name: own }) };
  if (shared) initial['kit:name'] = shared;
  const p = await page(t, 'small/pitch', initial, opts);
  if (!opts.search?.includes('room=')) p.get('friend').click();
  return { ...p, field: p.get('friendName'), saved: () => JSON.parse(p.data.get('pitch:v1')).name };
}
editChecks(pitch);

for (const action of ['New Table', 'Join']) {
  test(`after Alice signs out, another player pressing ${action} leaves the shared name absent`, async t => {
    const saves = await afterSignOut(t, { 'pitch:v1': JSON.stringify({ name: 'Alice' }) });
    const p = await page(t, 'small/pitch', saves, { search: '?room=ABCD' });
    assert.equal(p.get('friendName').value, 'Alice');
    if (action === 'Join') p.get('joinForm').onsubmit({ preventDefault() {} });
    else p.get('newTable').click();
    p.sockets[0].readyState = 1; p.sockets[0].onopen();
    assert.equal(p.sockets[0].message.n, 'Alice');
    assert.equal(p.data.has('kit:name'), false);
  });
}

test('undo to a normalized saved name restores the original save without adopting it', async t => {
  const p = await pitch(t, { own: 'Ａlice' });
  type(p.field, 'Alic'); type(p.field, 'Alice '); commit(p.field);
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(p.saved(), 'Ａlice');
  p.get('newTable').click();
  assert.equal(p.saved(), 'Ａlice');
});

test('a whitespace clear removes the adopted name and stays empty through New Table', async t => {
  const p = await pitch(t);
  type(p.field, 'Ada'); commit(p.field);
  assert.equal(p.data.get('kit:name'), 'Ada');
  type(p.field, ' '); commit(p.field);
  assert.equal(p.data.get('kit:name'), '');
  p.get('newTable').click();
  assert.equal(p.saved(), '');
});

test('clear rechecks ownership when another tab writes after the first read', async t => {
  const p = await pitch(t);
  type(p.field, 'Alice'); commit(p.field);
  type(p.field, '');
  const read = p.storage.getItem;
  p.storage.getItem = key => {
    const value = read(key);
    if (key === 'kit:name') {
      p.storage.getItem = read;
      p.data.set(key, 'Bob');
    }
    return value;
  };
  commit(p.field);
  assert.equal(p.data.get('kit:name'), 'Bob');
});

test('only a missing name gets a table-valid suggestion, and only New table commits it', async t => {
  const p = await pitch(t, { shared: ' Ｆern 🌱 ' });
  assert.equal(p.field.value, shownName(' Ｆern 🌱 '));
  assert.equal(p.saved(), '');
  assert.equal(p.sockets.length, 0);
  p.get('newTable').click();
  p.sockets[0].readyState = 1; p.sockets[0].onopen();
  assert.equal(p.sockets[0].message.n, 'Fern');
  assert.equal(p.saved(), 'Fern');
  assert.equal(p.data.get('kit:name'), ' Ｆern 🌱 ');
  assert.ok(!p.get('roomLink').value.includes('Fern'));
});

test('a local edit wins on reopening and clearing it leaves another game’s name alone', async t => {
  const p = await pitch(t, { own: 'Ada', shared: 'Fern' });
  assert.equal(p.field.value, 'Ada');
  type(p.field, 'Ivy'); commit(p.field); p.get('friend').click();
  assert.equal(p.field.value, 'Ivy');
  type(p.field, ''); commit(p.field);
  assert.equal(p.data.get('kit:name'), 'Fern');
  p.get('friend').click();
  assert.equal(p.field.value, '');
  p.get('newTable').click();
  p.sockets[0].readyState = 1; p.sockets[0].onopen();
  assert.equal(p.sockets[0].message.n, '');
});

test('a cosmetic edit to a clipped table suggestion leaves it unsaved', async t => {
  const p = await pitch(t, { shared: 'a'.repeat(15) + '𐐀' });
  p.data.delete('kit:name');
  type(p.field, p.field.value + ' '); commit(p.field);
  assert.equal(p.data.has('kit:name'), false);
  assert.equal(p.saved(), '');
});

test('reject invalid names and never adopt a shortened edit', async t => {
  const p = await pitch(t, { shared: '🌱' });
  assert.equal(p.field.value, '');
  p.data.delete('kit:name');
  for (const invalid of ['🌱', 'Quick bot', 'abcdefghijklmnopq']) {
    type(p.field, invalid); commit(p.field);
    assert.equal(p.data.has('kit:name'), false);
  }
  type(p.field, ' Ａda 🌱 '); commit(p.field);
  assert.equal(p.data.get('kit:name'), 'Ada');
});

test('Join accepts the visible suggestion but a returning seat reconnects without it', async t => {
  const shared = 'a'.repeat(15) + '𐐀', search = '?room=ABCD';
  const p = await pitch(t, { shared, search });
  assert.equal(p.field.value, 'a'.repeat(15));
  assert.equal(p.sockets.length, 0);
  p.data.delete('kit:name');
  p.get('joinForm').onsubmit({ preventDefault() {} });
  p.sockets[0].readyState = 1; p.sockets[0].onopen();
  assert.equal(p.sockets[0].message.n, p.field.value);
  assert.equal(p.data.has('kit:name'), false);
  const back = await page(t, 'small/pitch', { 'kit:name': shared, 'kit-room:pitch:ABCD': 'x'.repeat(18) }, { search });
  back.sockets[0].readyState = 1; back.sockets[0].onopen();
  assert.equal(back.sockets[0].message.n, '');
});
