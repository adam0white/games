import assert from 'node:assert/strict';
import test from 'node:test';
import { addPlayer, command, createWorld } from '../experiments/exile/frontier/simulation.js';
import { applyMotion, motion, project } from '../experiments/exile/frontier/protocol.js';
import { panelStateKey } from '../experiments/exile/frontier/live-panel.js';
import { renderPanel } from '../experiments/exile/frontier/panels.js';

function invitation(t) {
  const w = createWorld({ seed: 4, difficulty: 'road' });
  const a = addPlayer(w, 'p1'), b = addPlayer(w, 'p2');
  assert.ok(command(w, a.id, { kind: 'duel', id: b.id }).ok);
  const host = { dataset: {}, querySelectorAll: () => [], querySelector: () => ({ scrollTop: 0 }) };
  const original = globalThis.document;
  globalThis.document = { getElementById: () => host };
  t.after(() => {
    if (original) globalThis.document = original;
    else delete globalThis.document;
  });
  function render(view, id, page = 'party') {
    renderPanel({ w: view, p: view.players[id], panel: { page }, room: { code: '' } }, true);
    return host.innerHTML;
  }
  return { w, a, b, render };
}

test('Player trade shows the price before accepting and uses the same currency on the button', t => {
  const { w, a, b, render } = invitation(t);
  const offer = action => {
    const result = command(w, a.id, action);
    assert.ok(result.ok, result.message);
    const text = render(project(w, b.id), b.id, 'offers').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
    assert.ok(command(w, a.id, { kind: 'withdraw', id: w.offers[0].id }).ok);
    return text;
  };
  assert.match(offer({ kind: 'post', key: 'wood', count: 2, want: 'coin', amount: 1 }), /2 timber for 1 crown\b/);
  assert.match(offer({ kind: 'post', key: 'arrow', count: 1, want: 'coin', amount: 11 }), /1 arrow for 11 crowns\b/);
  const id = a.gear.find(g => g.type === 'bow').id;
  const price = offer({ kind: 'list', id, amount: 1 });
  assert.match(price, /for 1 crown\b/);
  assert.match(price, /Buy · 1 crown\b/);
});

test('each archer can end an active bout outside invitation range', t => {
  const { w, a, b, render } = invitation(t);
  assert.ok(command(w, b.id, { kind: 'duel', id: a.id }).ok);
  b.x = a.x + 10;
  b.z = a.z;
  let action;
  for (const p of [a, b]) {
    const html = render(project(w, p.id), p.id);
    assert.match(html, /Find<\/button>/);
    const button = html.match(/data-do="act" data-value="([^"]+)"[^>]*>End bout<\/button>/);
    assert.ok(button, 'missing End bout for ' + p.title);
    action = JSON.parse(button[1].replaceAll('&quot;', '"'));
  }
  assert.ok(command(w, b.id, action).ok);
  assert.equal(a.duel, '');
  assert.equal(b.duel, '');
});

test('an open party panel expires a sparring invitation on a movement update', t => {
  const { w, a, b, render } = invitation(t);
  w.tick = w.dayTime = a.invite.until - 1;
  const view = structuredClone(project(w, b.id));
  const key = () => panelStateKey(view, view.players[b.id], 'party');
  const before = key();
  assert.match(render(view, b.id), /Accept bout/);
  w.tick = w.dayTime = a.invite.until;
  applyMotion(view, motion(w, b.id));
  assert.notEqual(key(), before);
  assert.doesNotMatch(render(view, b.id), /Accept bout/);
  assert.match(render(view, b.id), /Invite to bout/);
});
