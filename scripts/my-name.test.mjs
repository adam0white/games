import test from 'node:test';
import assert from 'node:assert/strict';
import { myName, typedName, lendLabel, lentLabel } from '../experiments/kit/my-name.js';
import { roomTrouble } from '../experiments/kit/room-trouble.js';
import { withLab } from '../experiments/today/room.js';

const store = () => { const m = new Map(); return { m, getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k) }; };
test('one name: the name typed last wins, a game’s own name is read and never changed, a lent label is not a name', () => {
  const was = [globalThis.localStorage, globalThis.sessionStorage];
  const local = store(), tab = store();
  Object.defineProperty(globalThis, 'localStorage', { value: local, configurable: true, writable: true });
  Object.defineProperty(globalThis, 'sessionStorage', { value: tab, configurable: true, writable: true });
  try {
    assert.equal(myName('Mira'), 'Mira'); assert.equal(local.m.size, 0, 'reading writes nothing');
    typedName('Nora'); assert.equal(myName('Mira'), 'Nora');
    typedName('Alexandria the Great'); // the shared name holds 16
    assert.equal(myName('Alexandria the Great'), 'Alexandria the Great'); assert.equal(myName('', 14), 'Alexandria the');
    assert.equal(myName('Mira', 14), 'Alexandria the', 'cut to what the game holds');
    typedName('Alex'); assert.equal(myName('Alexandria the Great'), 'Alex', 'a shorter name typed later wins');
    typedName(''); assert.equal(myName('Mira'), 'Alex', 'an empty box that never held it changes nothing');
    local.m.set('kit:name', 'ivy_92'); assert.equal(myName('Mira'), 'Mira', 'a board name does not replace a name the game has');
    assert.equal(myName(''), 'ivy_92', 'and fills an empty one');
    typedName('', 'ivy_92'); assert.equal(myName(''), '', 'emptied by the player: forgotten'); assert.equal(myName('Mira'), 'Mira');
    typedName('Alexandria the Great'); assert.equal(myName('', 14), 'Alexandria the');
    typedName('', 'Alexandria', 14); assert.equal(myName(''), 'Alexandria the Great', 'another name in the box: not the shared one');
    typedName('', 'Alexandria the', 14); assert.equal(myName('Mira'), 'Mira', 'emptied where only part of it fits');
    typedName('A<b>\u0007 name with 😀😀 more'); assert.equal(myName(''), 'Ab name with 😀😀 more'); assert.equal(myName('', 13), 'Ab name with', 'no half emoji');
    typedName('Ayla'); assert.equal(myName('Mira'), 'Ayla');
    local.m.delete('kit:name'); assert.equal(myName('Mira'), 'Mira', 'signed out: the typed name is forgotten'); assert.equal(myName(''), '');
    lendLabel('Soft Bee'); assert.equal(lentLabel(14), 'Soft Bee'); assert.equal(myName(''), '');
    lendLabel('Rainbow Butterfly'); assert.equal(lentLabel(14), 'Butterfly');
  } finally { Object.assign(globalThis, { localStorage: was[0], sessionStorage: was[1] }); }
});
test('a room out of reach: the page loads but the live connection does not, or there is no connection', async () => {
  assert.match(await roomTrouble('en', async () => ({ ok: true })), /live connection does not/);
  assert.match(await roomTrouble('tr', async () => { throw Error(); }), /bağlantı yok/);
});
test('lab options on the club page go along to its games', () => {
  assert.equal(withLab('/duel/?room=ASDF', '?labRunSource=agent&club=SECRET12&keys=1'), '/duel/?room=ASDF&labRunSource=agent&keys=1');
  assert.equal(withLab('/duel/?room=ASDF', ''), '/duel/?room=ASDF');
});
