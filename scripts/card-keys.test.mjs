// cardKeys (experiments/kit/keys.js): a press meant for the board must not skip a result card, and Enter goes on from it.
import test from 'node:test';
import assert from 'node:assert/strict';

const heard = { keydown: [], keyup: [] };
globalThis.addEventListener = (type, f) => { heard[type]?.push(f); };
const { cardKeys, resultCard } = await import('../experiments/kit/keys.js');
function press(type, key, { repeat = false, control = false } = {}) {
  const e = { key, repeat, prevented: false, stopped: false, isTrusted: true, target: { closest: () => (control ? {} : null), tagName: 'DIV' },
    preventDefault() { e.prevented = true; }, stopImmediatePropagation() { e.stopped = true; } };
  for (const f of heard[type]) { f(e); if (e.stopped) break; }
  return e;
}
test('cardKeys: quiet at first, then Enter presses the main button and Space is left alone', async () => {
  let clicks = 0, open = true;
  const card = cardKeys(() => open ? { click: () => clicks++ } : null, { quiet: 40 });
  card.shown();
  for (const key of ['Enter', ' ']) {
    assert.ok(press('keydown', key, { control: true }).prevented, 'a press on the focused button just after the card opens does nothing');
    assert.ok(press('keyup', key, { control: true }).prevented, 'nor does letting it go, which is when Space presses a button');
  }
  assert.equal(clicks, 0);
  await new Promise(r => setTimeout(r, 60));
  assert.ok(!press('keydown', ' ').prevented); assert.equal(clicks, 0, 'Space is the game\'s');
  assert.ok(!press('keydown', 'Enter', { control: true }).prevented); assert.equal(clicks, 0, 'a focused control presses itself');
  press('keydown', 'Enter'); assert.equal(clicks, 1);
  open = false; press('keydown', 'Enter'); assert.equal(clicks, 1, 'nothing while no card is up');
});
test('cardKeys: a key held since before the card stays quiet until it is let go', async () => {
  let clicks = 0;
  const card = cardKeys(() => ({ click: () => clicks++ }), { quiet: 20 });
  card.shown(); press('keydown', 'Enter', { repeat: true });
  await new Promise(r => setTimeout(r, 30));
  assert.ok(press('keydown', 'Enter', { repeat: true, control: true }).prevented);
  assert.equal(clicks, 0);
});

// resultCard: cardKeys for a game's result card, plus focus on the main button once the quiet time is over.
const waitFor = ms => new Promise(r => setTimeout(r, ms));
function page({ focus = 'BODY', dialog = null } = {}) {
  const part = (id, more = {}) => ({ id, textContent: id, isConnected: true, disabled: false, attrs: {}, heard: [], focused: [],
    hasAttribute(n) { return n in this.attrs; }, setAttribute(n, v) { this.attrs[n] = v; }, removeAttribute(n) { delete this.attrs[n]; },
    checkVisibility() { return !this.hidden; }, closest: () => null, contains: () => false, addEventListener(type, f) { if (!this.heard.includes(f)) this.heard.push(f); },
    focus(options) { this.focused.push(options); document.activeElement = this; }, ...more });
  const body = part('body'), at = focus === 'BODY' ? body : focus;
  const all = { end: part('end'), title: part('title'), line: part('line'), empty: part('empty', { textContent: '' }), gone: part('gone', { hidden: true }), next: part('next', { clicks: 0, click() { this.clicks++; } }) };
  globalThis.document = { body, documentElement: part('html'), activeElement: at, getElementById: id => all[id], querySelectorAll: () => (dialog ? [dialog] : []) };
  return all;
}
const words = { title: ['title'], text: ['line', 'empty', 'gone'], quiet: 30 };
test('resultCard: the button takes focus once, after the quiet time, without scrolling, and the card says its result', async () => {
  const all = page(), card = resultCard('end', () => all.next, words);
  card.shown();
  assert.deepEqual(all.next.focused, [], 'not while the keys are quiet');
  assert.equal(all.end.attrs.role, 'dialog'); assert.equal(all.end.attrs['aria-labelledby'], 'title');
  assert.equal(all.end.attrs['aria-describedby'], 'line', 'only the lines that are shown and say something');
  await waitFor(50); assert.deepEqual(all.next.focused, [{ preventScroll: true }]);
});
test('resultCard: a held key that first repeats after the quiet time does not press the button', async () => {
  const all = page(), card = resultCard('end', () => all.next, words);
  card.shown(); await waitFor(50);
  const event = (repeat, key = 'Enter') => { const e = { key, repeat, prevented: false, preventDefault() { e.prevented = true; } }; for (const f of all.next.heard) f(e); return e.prevented; };
  assert.equal(event(true), true); assert.equal(event(false), false, 'a new press is the button\'s');
  assert.equal(event(true, ' '), true); assert.equal(event(true, 'Tab'), false, 'a held Tab goes on past the button');
});
test('resultCard: focus stays where the player put it, and under an open dialog or a closed card', async () => {
  for (const [what, options, open] of [['a control', { focus: { isConnected: true, checkVisibility: () => true, closest: () => ({}) } }, true],
    ['a dialog', { dialog: { checkVisibility: () => true, contains: () => false } }, true], ['a closed card', {}, false]]) {
    const all = page(options); let up = true;
    const card = resultCard('end', () => (up ? all.next : null), words);
    card.shown(); up = open; await waitFor(50);
    assert.deepEqual(all.next.focused, [], what);
    if (what !== 'a control') { press('keydown', 'Enter'); assert.equal(all.next.clicks, 0, `${what}: Enter`); }
    up = false;
  }
});
test('resultCard: a card whose main button is hidden this time is left alone', async () => {
  const all = page(), card = resultCard('end', () => all.next, words); all.next.hidden = true;
  card.shown(); await waitFor(50);
  assert.deepEqual(all.end.attrs, {}); assert.deepEqual(all.next.focused, []);
  press('keydown', 'Enter'); assert.equal(all.next.clicks, 0);
});
test('resultCard: it listens only from the first card on, so a lab recorder attached before that hears every press', () => {
  const all = page(), before = heard.keydown.length, card = resultCard('end', () => all.next, words);
  assert.equal(heard.keydown.length, before); card.shown(); card.shown(); assert.equal(heard.keydown.length, before + 1);
});
test('resultCard: a card without its main button does not keep the last card\'s words', async () => {
  const all = page(), card = resultCard('end', () => all.next, words);
  card.shown(); assert.ok(all.end.attrs['aria-describedby']);
  all.next.hidden = true; card.shown();
  assert.deepEqual(Object.keys(all.end.attrs), ['role']);
});
test('cardKeys: Space tapped over and over does not press the button, up to three quiet times', async () => {
  const card = cardKeys(() => ({ click() {} }), { quiet: 60 }); card.shown();
  await waitFor(40); assert.ok(press('keydown', ' ', { control: true }).prevented); press('keyup', ' ');
  await waitFor(40); assert.ok(press('keydown', ' ', { control: true }).prevented, 'after 60 ms, but only 40 since the last tap'); press('keyup', ' ');
  await waitFor(150); assert.ok(!press('keydown', ' ', { control: true }).prevented);
});
test('cardKeys: a release that never came does not take the next one from play', () => {
  let up = true; const card = cardKeys(() => (up ? { click() {} } : null), { quiet: 40 });
  card.shown(); press('keydown', ' '); up = false;
  assert.ok(!press('keyup', ' ').prevented);
});
