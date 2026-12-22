// Exercise the room and badge handlers in Node. Dialog, storage, paint and visibility are test doubles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { badgeChip, rememberVisits } from '../experiments/all/badge-chip.js';

const pages = new URL('../experiments/', import.meta.url);
const stub = code => ({ shortCircuit: true, url: 'data:text/javascript,' + encodeURIComponent(code) });
registerHooks({ resolve(specifier, context, next) {
  if (specifier === './top.js') return stub('export const topBar = () => ({})');
  if (specifier === '/kit/audio.js') return stub('export const musicOn = () => false');
  if (['/kit/offline.js', '/kit/lab.js'].includes(specifier)) return stub('');
  return next(specifier.startsWith('/') ? new URL('.' + specifier, pages).href : specifier, context);
} });
const { rooms } = await import('../experiments/all/rooms.js');
const tick = () => new Promise(resolve => setImmediate(resolve));


function page(t, initial = {}, hash = '') {
  let mutation, closed = 0;
  const elements = {}, frames = [], window = new EventTarget(), data = new Map(Object.entries(initial)), observed = new Set();
  const replace = (name, value) => {
    const old = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, name, old) : delete globalThis[name]);
  };
  class Element extends EventTarget {
    dataset = {};
    classList = { add: cls => { this.animation = cls; } };
    isConnected = true;
    open = false;
    setAttribute() {}
    append(...children) { for (const child of children) if (child.id) elements[child.id] = child; }
    replaceChildren(...children) { this.children = children; }
    remove() { this.isConnected = false; if (elements[this.id] === this) delete elements[this.id]; }
    showModal() {
      if (this === elements.badgeSheet) assert.ok(!Object.values(elements).some(d => d.open));
      this.open = true;
      queueMicrotask(() => mutation?.());
    }
    close() { this.open = false; this.dispatchEvent(new Event('close')); }
    focus() { this.focused = true; }
  }
  for (const id of ['gear', 'badgeChip', 'badgeCount', 'badgeSheet', 'badgeBody', 'badgeList', 'badgeTotal', 'badgeClose'])
    elements[id] = new Element();
  let present, scans = 0, css, reduced = false;
  replace('document', Object.assign(new EventTarget(), {
    querySelector: selector => selector.startsWith('dialog[open]') && Object.values(elements).find(d =>
      d.open && (selector === 'dialog[open]' || d !== elements.badgeSheet)),
    getElementById: id => elements[id], createElement: () => new Element(),
    head: { append: link => { css = link; } }, body: new Element(),
  }));
  replace('location', { hash, search: '', pathname: '/' });
  replace('history', {
    state: {}, replaceState() { location.hash = ''; },
    pushState(state, _, to) { this.state = state; location.hash = to; },
    back() { this.state = {}; location.hash = ''; },
  });
  replace('MutationObserver', class {
    constructor(cb) { this.cb = cb; }
    observe() { mutation = this.cb; }
    disconnect() { mutation = null; }
  });
  replace('addEventListener', window.addEventListener.bind(window));
  replace('requestAnimationFrame', fn => frames.push(fn));
  replace('matchMedia', () => ({ matches: reduced }));
  replace('IntersectionObserver', class {
    constructor(cb) { present = cb; }
    observe(icon) { observed.add(icon); }
    unobserve(icon) { observed.delete(icon); }
    disconnect() { observed.clear(); }
  });
  replace('localStorage', { getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) });
  replace('indexedDB', { databases: async () => { scans++; return []; } });
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  const lang = () => 'en', store = { json: k => JSON.parse(localStorage.getItem(k)), text: localStorage.getItem };
  const book = badgeChip({ store, lang, t: key => key });
  const room = rooms({ room: 'games', lang, closed: () => closed++ });
  return {
    elements, book, room, data, observed, scans: () => scans, css: () => css, closed: () => closed,
    click: () => elements.badgeChip.dispatchEvent(new Event('click')),
    language() {
      const d = document.createElement('dialog');
      d.id = 'language'; d.className = 'kit-lang-dialog';
      document.body.append(d);
      d.showModal();
      return d;
    },
    paint: () => frames.splice(0).map(fn => fn()),
    go(hash) { location.hash = hash; window.dispatchEvent(new Event('hashchange')); },
    update(key, value) {
      data.set(key, JSON.stringify(value));
      window.dispatchEvent(Object.assign(new Event('storage'), { key, newValue: data.get(key) }));
    },
    reveal(id, fraction, calm = false) {
      reduced = calm;
      const target = [...observed].find(icon => icon.dataset.badge === id);
      assert.ok(target, id);
      present([{ target, isIntersecting: true, intersectionRatio: fraction }]);
      return target.animation;
    },
  };
}

test('lazy chip, cross-tab awards and presentation only on actual intersection', async t => {
  const p = page(t, { 'hub:acct:badge:unknown': '5' });
  rememberVisits({ last: '2026-12-20', run: 7 }, 1);
  p.paint();
  assert.equal(p.css(), undefined);
  assert.equal(p.scans(), 0);
  assert.equal(p.elements.badgeCount.textContent, '– / 28');
  await Promise.all(p.paint());
  p.paint();
  await tick();
  assert.equal(p.elements.badgeCount.textContent, '2 / 28');
  p.update('hub:results', { ring: { runs: 1, wins: 1 } });
  p.paint();
  assert.equal(p.elements.badgeCount.textContent, '5 / 28');
  p.update('hub:acct:badge:feast', 42);
  assert.equal(p.elements.badgeCount.textContent, '6 / 28');
  assert.equal(p.scans(), 1);
  p.go('#badges');
  p.css().onload();
  await tick();
  p.paint();
  assert.equal(p.scans(), 2, 'opening rereads databases');
  assert.equal(p.reveal('first', .2), undefined);
  assert.equal(p.reveal('first', .8), 'press-badge');
  p.elements.badgeSheet.close();
  assert.equal(p.data.get('hub:acct:badge-seen:first'), '1');
  assert.equal(p.data.has('hub:acct:badge-seen:visit-7'), false);
  p.go('#badges');
  await tick();
  p.paint();
  assert.equal(p.reveal('visit-7', 1, true), undefined);
  assert.equal(p.data.get('hub:acct:badge-seen:visit-7'), '1');
});

test('the first paint counts known keys only, including on a direct link', async t => {
  const p = page(t, { 'hub:acct:badge:club': '3', 'hub:acct:badge:future': '9', 'hub:acct:badge:run': 'oops' }, '#badges');
  assert.equal(p.elements.badgeCount.textContent, '1 / 28');
  p.css().onload();
  await tick();
  assert.ok(p.elements.badgeSheet.open);
  p.go('#elsewhere');
  assert.equal(p.elements.badgeSheet.open, false);
  assert.equal(location.hash, '#elsewhere');
});

test('Forward and chip presses leave Settings and the language dialog alone without a deferred open', async t => {
  const p = page(t);
  await p.room.openSettings();
  p.go('#badges');
  await tick();
  assert.ok(p.elements.settings.open);
  assert.equal(p.css(), undefined);
  p.elements.settings.close();
  assert.equal(p.closed(), 1);
  await tick();
  assert.equal(location.hash, '#badges');
  assert.equal(p.elements.badgeSheet.open, false);
  p.go('#prior');
  const language = p.language();
  p.click();
  assert.equal(location.hash, '#prior');
  p.go('#badges');
  await tick();
  assert.ok(language.open);
  assert.equal(p.css(), undefined);
  language.close();
  await tick();
  assert.equal(p.elements.badgeSheet.open, false);
  assert.equal(location.hash, '#badges');
});

test('a later dialog closes Badges without moving focus or history, including Settings without a hash change', async t => {
  const p = page(t);
  p.click();
  p.css().onload();
  await tick();
  assert.ok(p.elements.badgeSheet.open);
  await p.room.openSettings();
  await tick();
  assert.ok(p.elements.settings.open);
  assert.equal(p.elements.badgeSheet.open, false);
  assert.equal(p.elements.badgeChip.focused, undefined);
  assert.equal(location.hash, '#badges');
  p.elements.settings.close();
  p.click();
  await tick();
  assert.ok(p.elements.badgeSheet.open);
  const language = p.language();
  await tick();
  assert.ok(language.open);
  assert.equal(p.elements.badgeSheet.open, false);
  assert.equal(location.hash, '#badges');
});

test('a pending badge open rechecks the hash and competing dialogs after loading', async t => {
  const p = page(t);
  p.go('#badges');
  p.go('#settings');
  p.css().onload();
  await tick();
  assert.ok(p.elements.settings.open);
  assert.equal(p.elements.badgeSheet.open, false);
  p.elements.settings.close();
  assert.equal(p.closed(), 1);
  p.click();
  const language = p.language();
  await tick();
  assert.ok(language.open);
  assert.equal(p.elements.badgeSheet.open, false);
  assert.equal(location.hash, '');
});

test('CSS times out after 1.5 s, opens the fallback, and retries after both timeout and error', async t => {
  const p = page(t);
  p.click();
  const first = p.css();
  await tick();
  t.mock.timers.tick(1499);
  await tick();
  assert.equal(p.elements.badgeSheet.open, false);
  t.mock.timers.tick(1);
  await tick();
  p.paint();
  assert.ok(p.elements.badgeSheet.open);
  assert.equal(p.elements.badgeList.children.length, 28);
  assert.equal(first.isConnected, false);
  p.elements.badgeSheet.close();
  p.click();
  const second = p.css();
  assert.notEqual(second, first);
  second.onerror();
  await tick();
  assert.ok(p.elements.badgeSheet.open);
  p.elements.badgeSheet.close();
  p.click();
  assert.notEqual(p.css(), second);
  p.css().onload();
  await tick();
  assert.ok(p.elements.badgeSheet.open);
});

test('an open and several returns during a scan cause one trailing read of the newer Rope save', async t => {
  const p = page(t);
  const waiting = Promise.withResolvers();
  let scans = 0;
  indexedDB.databases = () => ++scans === 1 ? waiting.promise : [{ name: 'games-rope-v1' }];
  const request = result => {
    const req = { result };
    queueMicrotask(() => req.onsuccess());
    return req;
  };
  indexedDB.open = () => request({
    transaction: () => ({ objectStore: () => ({ get: () => request('{"over":true,"season":{"over":true}}') }) }),
    close() {},
  });
  p.paint();
  await Promise.all(p.paint());
  p.paint();
  assert.equal(p.elements.badgeCount.textContent, '– / 28');
  p.go('#badges');
  p.css().onload();
  await tick();
  p.paint();
  p.book.refresh();
  document.dispatchEvent(new Event('hub:played'));
  assert.equal(scans, 1);
  waiting.resolve([]);
  await tick();
  p.paint();
  assert.equal(scans, 2);
  assert.ok(p.data.has('hub:acct:badge:ending'));
  assert.equal(p.elements.badgeCount.textContent, '3 / 28');
});
