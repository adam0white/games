// Run the game page in Node. Keep its event handlers, saves and table client.
// No animation frames, timers or network. Inspect the first socket frame on demand.
import assert from 'node:assert/strict';
import test from 'node:test';
import { signOut } from '../account.js';

// The next player inherits the same browser's game saves after a successful sign-out.
export async function afterSignOut(t, saves) {
  const data = { ...saves, 'kit:name': 'Alice', 'hub:acct': '{"groups":{}}' };
  const request = t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url, '/account-api/signout');
    return Response.json({});
  });
  try {
    await signOut({ storage: { removeItem: key => delete data[key] } });
  } finally { request.mock.restore(); }
  assert.equal('kit:name' in data, false);
  return data;
}

let load = 0;
export async function page(t, game, initial = {}, { search = '', webdriver = false, blocked = false } = {}) {
  const data = new Map(Object.entries(initial)), sockets = [], nodes = new Map();
  const storage = {
    getItem(k) { if (blocked) throw Error('blocked'); return data.get(k) ?? null; },
    setItem(k, v) { if (blocked) throw Error('blocked'); data.set(k, String(v)); },
    removeItem(k) { if (blocked) throw Error('blocked'); data.delete(k); },
  };
  function element(id) {
    return {
      id, value: '', hidden: id === 'menuMore', firstElementChild: { classList: { toggle() {} } }, children: [], dataset: {},
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false }, style: { setProperty() {}, removeProperty() {} },
      addEventListener(k, f) { this['on' + k] = f; }, click() { this.onclick({ target: this }); },
      setAttribute() {}, focus() {}, after() {}, prepend() {}, append(...items) { this.children.push(...items); },
      replaceChildren(...items) { this.children = items; }, querySelector() {}, querySelectorAll: () => [], getContext() {},
    };
  }
  function get(id) {
    if (!nodes.has(id)) nodes.set(id, element(id));
    return nodes.get(id);
  }
  class Socket {
    constructor(url) { this.url = url; sockets.push(this); }
    send(text) { this.message = JSON.parse(text); }
    close() {}
  }
  const globals = {
    localStorage: storage, navigator: { webdriver }, location: new URL('https://example.org/' + game + '/' + search),
    history: { replaceState() {} }, WebSocket: Socket, window: { WebSocket: Socket },
    document: { ...element(), getElementById: get, createElement: element, body: element(), documentElement: element(), head: element() },
    matchMedia: () => ({ matches: true }), getComputedStyle: () => ({}), addEventListener() {},
    innerWidth: 0, innerHeight: 0, devicePixelRatio: 1, ResizeObserver: class { observe() {} }, requestAnimationFrame() {}, setInterval() {}, setTimeout() {},
    fetch() { assert.fail('unexpected fetch'); },
  };
  for (const [key, value] of Object.entries(globals)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => old ? Object.defineProperty(globalThis, key, old) : delete globalThis[key]);
  }
  await import(new URL('../../' + game + '/main.js?test=' + ++load, import.meta.url));
  return { get, sockets, data, storage };
}

export function type(field, value) {
  field.value = value;
  field.oninput({ target: field });
}
export function commit(field) { field.onchange?.({ target: field }); }

export function editChecks(open) {
  for (const other of ['Bob', 'Alice']) {
    test('clearing cannot delete ' + other + ' written by another tab during adoption', async t => {
      const p = await open(t), read = p.storage.getItem;
      type(p.field, 'Alice');
      p.storage.getItem = key => {
        const value = read(key);
        if (key === 'kit:name') {
          p.storage.getItem = read;
          p.data.set(key, other);
        }
        return value;
      };
      commit(p.field);
      type(p.field, ''); commit(p.field);
      assert.equal(p.data.get('kit:name'), other);
    });
  }

  test('only a valid completed edit can supply a name, even with a local save on load', async t => {
    const p = await open(t, { own: 'Old' });
    assert.equal(p.field.value, 'Old');
    assert.equal(p.data.has('kit:name'), false);
    type(p.field, '   '); commit(p.field);
    for (const v of ['F', 'Fe', 'Fern']) {
      type(p.field, v);
      assert.equal(p.saved(), v);
      assert.equal(p.data.has('kit:name'), false);
    }
    commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Fern');
  });

  test('clear compares the full adopted name, including through backspaces and a failed save', async t => {
    const p = await open(t);
    type(p.field, 'Fern'); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Fern');
    const write = p.storage.setItem;
    p.storage.setItem = (k, v) => { if (k !== 'kit:name') throw Error('full'); write(k, v); };
    type(p.field, ''); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Fern');
    p.storage.setItem = write;
    type(p.field, 'Fern'); commit(p.field);
    for (const v of ['Fer', 'Fe', 'F', '']) type(p.field, v);
    commit(p.field);
    assert.equal(p.data.get('kit:name'), '');
    type(p.field, 'Ivy'); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Ivy');
    p.data.set('kit:name', 'Other');
    type(p.field, ''); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Other');
  });

  test('clearing a suggestion or a different local edit cannot erase the shared name', async t => {
    const p = await open(t, { shared: 'Fern' });
    assert.equal(p.field.value, 'Fern');
    type(p.field, ''); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Fern');
    p.data.delete('kit:name');
    type(p.field, 'Ivy'); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Ivy');
    type(p.field, 'Ada'); commit(p.field);
    type(p.field, ''); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Ivy');
  });

  for (const agent of [{ search: '?labRunSource=agent' }, { webdriver: true }]) {
    test('automated edits leave the suggestion alone ' + JSON.stringify(agent), async t => {
      const p = await open(t, { shared: 'Fern', ...agent });
      assert.equal(p.field.value, 'Fern');
      type(p.field, ''); commit(p.field);
      assert.equal(p.data.get('kit:name'), 'Fern');
      p.data.delete('kit:name');
      type(p.field, 'Ada'); commit(p.field);
      assert.equal(p.data.has('kit:name'), false);
    });
  }

  test('blocked storage leaves editing usable and a later edit can be adopted', async t => {
    const p = await open(t, { blocked: true });
    type(p.field, 'Oak'); commit(p.field);
    assert.equal(p.data.has('kit:name'), false);
    p.storage.getItem = k => p.data.get(k) ?? null;
    p.storage.setItem = (k, v) => p.data.set(k, v);
    type(p.field, 'Elm'); commit(p.field);
    assert.equal(p.data.get('kit:name'), 'Elm');
  });
}
