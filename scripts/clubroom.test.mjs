import test from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { roomRead, setTable, removeTable, ROOM_GAMES, labelWords } from '../experiments/kit/clubroom.js';
import { renderRoom } from '../experiments/today/room.js';
import { startClubs } from '../experiments/today/clubs.js';
import { TABLES } from '../experiments/today/words.js';

const nasty = '<img src=x onerror=alert(1)>';
const club = { c: 'RAVEN234', k: 'x'.repeat(24), n: nasty };
const me = [1, 2], friend = [3, 4], now = 9_000_000;
const games = ['pitch', 'duel', 'pair', 'lantern-race'];
const hrefs = ['/small/pitch/?room=QWER', '/duel/?room=ASDF', '/pair/?room=ZXCV', '/lantern/?mode=race&room=TYUI'];
const room = {
  name: nasty, members: 2, day: '2026-12-22', rows: [{ g: 'lantern-daily', n: nasty, s: 45 }],
  me, here: [{ w: me, me: true }, { w: friend }], now,
  tables: games.map((g, i) => ({ g, code: hrefs[i].slice(-4), w: i ? friend : me, t: now - [0, 300000, 7200000, 59999][i], ...(!i && { mine: true }) })),
};
const checked = { ...room, name: nasty.slice(0, 24) };
const reply = (body, status = 200) => ({ fetcher: async () => Response.json(body, { status }) });

test('room calls send only the contract fields in a POST, including quiet only when off', async () => {
  const calls = [], { c, k } = club;
  const fetcher = async (url, req) => {
    calls.push([url, req.method, JSON.parse(req.body)]);
    return Response.json(url.endsWith('/room') ? room : { ok: true, extra: nasty });
  };
  assert.deepEqual(await roomRead(club, { fetcher }), checked);
  await roomRead(club, { fetcher, quiet: true });
  assert.deepEqual(await setTable(club, 'pitch', 'QWER', { fetcher }), { ok: true });
  assert.deepEqual(await removeTable(club, 'QWER', { fetcher }), { ok: true });
  assert.deepEqual(calls, [
    ['/lab-api/club/room', 'POST', { c, k }], ['/lab-api/club/room', 'POST', { c, k, q: true }],
    ['/lab-api/club/table', 'POST', { c, k, g: 'pitch', code: 'QWER' }], ['/lab-api/club/untable', 'POST', { c, k, code: 'QWER' }],
  ]);
});

test('drop bad labels, owners, game ids, codes, times and scores, and strip extra fields', async () => {
  const bad = [null, [0], [1, 2, 3], [0, -1], [32, 4], [1.2, 3], ['1', 0], nasty];
  const table = room.tables[0];
  const junk = { ...room, extra: nasty,
    here: [null, ...bad.map(w => ({ w })), { w: me, me: 1 }, ...room.here],
    rows: [null, { g: nasty, n: nasty, s: 1 }, { ...room.rows[0], s: '2' }, ...room.rows],
    tables: [null, ...bad.map(w => ({ ...table, w })), ...['QWERZ', 'qwer', 'QW3R', nasty, ['ABCD']].map(code => ({ ...table, code })),
      ...[-1, now + 1, '1', 1.1].map(t => ({ ...table, t })), { ...table, mine: 'true' }, { ...table, g: nasty },
      ...room.tables.map(row => ({ ...row, extra: nasty }))],
  };
  assert.deepEqual(await roomRead(club, reply(junk)), checked);
  for (const invalid of [{ me: [0, 32] }, { now: '1' }, { tables: {} }, { here: null }, { members: -1 }, { day: 1 }])
    assert.deepEqual(await roomRead(club, reply({ ...room, ...invalid })), { error: 'net' });
});

test('only confirmed missing clubs and rejected memberships stop reads, failures resolve', async () => {
  for (const [status, body, error] of [[404, 'none', 'none'], [410, 'none', 'none'], [404, 'route', 'net'], [403, 'member', 'member'],
    [429, 'busy', 'busy'], [409, 'many', 'many'], [500, 'none', 'net'], [200, 'many', 'net']]) {
    assert.deepEqual(await setTable(club, 'pair', 'ASDF', reply({ error: body }, status)), { error });
  }
  assert.deepEqual(await roomRead(club, { fetcher: async () => new Response('missing', { status: 404 }) }), { error: 'net' });
  assert.deepEqual(await removeTable(club, 'QWER', reply({ ok: 'true' })), { error: 'net' });
  assert.deepEqual(await roomRead(club, { fetcher: async () => { throw Error(); } }), { error: 'net' });
  const hang = (_, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', reject));
  assert.deepEqual(await roomRead(club, { fetcher: hang, ms: 1 }), { error: 'net' });
});

test('32 distinct adjectives and animals per language, and matching room words', () => {
  for (const lang of ['en', 'tr']) {
    for (const [key, pos] of [['clubAdjectives', 0], ['clubAnimals', 1]]) {
      const list = TABLES[lang][key].split(' ');
      assert.equal(list.length, 32);
      assert.equal(new Set(list).size, 32);
      list.forEach((word, i) => assert.equal(labelWords([i, i], lang).split(' ')[pos], word));
    }
    for (const k of Object.keys(TABLES[lang]).filter(k => /^club[A-Z]/.test(k))) assert.ok(TABLES.en[k] && TABLES.tr[k], k);
  }
  assert.equal(labelWords([-1, 0], 'en'), '');
});

class Text { constructor(s) { this.textContent = String(s); } }
class El extends EventTarget {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.childNodes = []; this.attrs = {}; this.className = ''; }
  set innerHTML(v) { assert.fail('innerHTML was set to ' + v); }
  set textContent(v) { this.childNodes = [new Text(v)]; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  append(...nodes) { for (const n of nodes) { n.parent = this; this.childNodes.push(n); } }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  remove() { this.parent.childNodes = this.parent.childNodes.filter(n => n !== this); }
  focus() {}
  contains(node) { return all(this).includes(node); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  querySelector(selector) { return all(this).find(e => e.attrs?.['data-code'] && selector === `[data-code="${e.attrs['data-code']}"]`); }
}
const all = node => [node, ...(node.childNodes ?? []).flatMap(all)];
const byClass = (node, cls) => all(node).filter(n => n.className?.split(' ').includes(cls));
const doc = { createElement: tag => new El(tag), createTextNode: s => new Text(s) };
const ctx = (lang = 'en') => ({ lang, num: String, link: href => href,
  t: (key, vars) => TABLES[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]) });

test('the room renders text, local ages, labels and only the four game links', () => {
  assert.deepEqual(ROOM_GAMES.map(x => x.g), games);
  const box = renderRoom(doc, club, room, ctx());
  assert.deepEqual(byClass(box, 'club-label').map(n => n.textContent), ['Blue Panda (you)', 'Calm Finch']);
  assert.doesNotMatch(box.textContent, /<img/);
  for (const text of ['just now', '5 min ago', '2 h ago', 'set by Calm Finch', 'Paper Pitch']) assert.ok(box.textContent.includes(text), text);
  assert.deepEqual(byClass(box, 'club-sit').map(a => a.attrs.href), hrefs);
  assert.deepEqual(byClass(box, 'club-take').map(b => b.textContent), ['Take away']);
  assert.deepEqual(all(box).filter(n => n.tagName === 'A').map(a => a.textContent), Array(4).fill('Sit down'));
  const alone = renderRoom(doc, club, { ...room, here: [room.here[0]] }, ctx('tr'));
  assert.match(alone.textContent, /Mavi Panda \(sen\).*kulüp bağlantısını/);
  assert.match(alone.textContent, /Kâğıt Futbolu.*5 dk önce.*2 sa önce/);
});

test('take away removes the row. Set retries without navigation until the server accepts the generated code', async t => {
  const where = { href: '/party/' }, calls = [];
  const results = [[200, { ok: true }], [409, { error: 'many' }], [500, {}], [200, { ok: true }]];
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    calls.push([url, JSON.parse(req.body)]);
    const [status, body] = results.shift();
    return Response.json(body, { status });
  });
  const box = renderRoom({ ...doc, defaultView: { location: where } }, club, structuredClone(room), ctx());
  const one = cls => byClass(box, cls)[0];
  await one('club-take').onclick();
  assert.equal(calls[0][0], '/lab-api/club/untable');
  assert.equal(byClass(box, 'club-table').length, 3);
  assert.ok(one('club-choices').hidden);
  one('club-set').onclick();
  assert.equal(one('club-choices').hidden, false);
  const buttons = one('club-choices').childNodes;
  assert.deepEqual(buttons.map(n => n.textContent), ['Paper Pitch', 'Thumb Duel', 'Know Each Other', 'Lantern Race']);
  for (const message of ['clubMany', 'clubRoomOff']) {
    await buttons[2].onclick();
    assert.equal(one('club-room-note').textContent, TABLES.en[message]);
    assert.equal(where.href, '/party/');
  }
  const first = buttons[3].onclick();
  await buttons[3].onclick(); await first;
  assert.equal(calls.length, 4);
  const { g, code } = calls.at(-1)[1];
  assert.equal(g, 'lantern-race'); assert.match(code, /^[A-Z]{4}$/);
  assert.equal(where.href, '/lantern/?mode=race&room=' + code);
});

function clubPage() {
  const ids = new Map();
  const get = id => { if (!ids.has(id)) ids.set(id, new El('div')); return ids.get(id); };
  const sheet = get('clubsSheet'), body = get('body'), page = new EventTarget(), win = new EventTarget();
  sheet.querySelector = () => body;
  let toggle;
  win.MutationObserver = class { constructor(fn) { toggle = fn; } observe() {} };
  Object.assign(page, doc, { defaultView: win, documentElement: { lang: 'en' }, visibilityState: 'visible', getElementById: get });
  return { page, get, sheet, body, toggle: () => toggle() };
}

function storage(t, list) {
  const data = new Map([['kit:clubs', JSON.stringify({ v: 1, list })]]);
  const old = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v),
  } });
  t.after(() => { if (old) Object.defineProperty(globalThis, 'localStorage', old); else delete globalThis.localStorage; });
  return data;
}

test('an unavailable room module leaves the public club card and its actions intact', async t => {
  const { page, get, sheet, body } = clubPage();
  sheet.open = true;
  storage(t, [club]);
  const calls = [];
  t.mock.method(globalThis, 'fetch', async url => { calls.push(url); return Response.json(room); });
  let blocked = false;
  const hooks = registerHooks({ resolve(specifier, context, next) {
    if (specifier === './room.js' && context.parentURL.endsWith('/today/clubs.js')) {
      blocked = true;
      throw new Error('not cached');
    }
    return next(specifier, context);
  } });
  t.after(() => hooks.deregister());
  const app = startClubs({ doc: page, where: { href: 'https://example.org/party/' }, ...ctx() });
  await tick();
  assert.ok(blocked);
  assert.deepEqual(calls, ['/lab-api/club/read']);
  assert.equal(app.state().clubs[0].room, null);
  assert.equal(byClass(body, 'club-presence').length, 0);
  for (const cls of ['club-row', 'club-invite', 'club-leave']) assert.equal(byClass(get('clubs'), cls).length, 1);
});

test('only visible, open sheets poll, per club, at 30 s with a 25 s minimum. Terminal answers stick', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now });
  const { page, get, sheet, body, toggle } = clubPage();
  const second = { ...club, c: 'CREW2345' };
  const data = storage(t, [club, second]);
  const calls = [], reads = [], late = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    const body = JSON.parse(req.body);
    if (url.endsWith('/read')) { reads.push(body.c); return Response.json(room); }
    if (url.endsWith('/untable')) return Response.json({ ok: true });
    calls.push(body);
    if (body.c === second.c) return Response.json({ error: 'none' }, { status: 404 });
    if (calls.length === 3) return late.promise;
    if (calls.length === 4) return Response.json({ error: 'member' }, { status: 403 });
    return Response.json(room);
  });
  const app = startClubs({ doc: page, where: { href: 'https://example.org/party/' }, ...ctx() });
  await tick();
  assert.deepEqual(reads, [club.c, second.c]);
  assert.equal(calls.length, 0);
  const visibility = state => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')); };
  visibility('hidden'); sheet.open = true; toggle(); app.draw(); t.mock.timers.tick(60000);
  assert.equal(calls.length, 0);
  visibility('visible'); await tick();
  assert.deepEqual(calls.map(x => x.c), [club.c, second.c]);
  assert.ok(!('q' in calls[0]));
  assert.deepEqual(app.state().clubs.map(x => x.room), [{ here: 2, tables: 4 }, null]);
  const check = all(body).find(n => n.type === 'checkbox');
  assert.ok(check.checked);
  check.checked = false; check.onchange();
  assert.equal(data.get('kit:room:quiet'), '1');
  t.mock.timers.tick(24999); app.draw(); sheet.open = false; toggle(); sheet.open = true; toggle();
  assert.equal(calls.length, 2);
  t.mock.timers.tick(5001); await tick();
  assert.equal(calls.length, 3); assert.equal(calls[2].q, true);
  await byClass(get('clubs'), 'club-take')[0].onclick();
  assert.equal(app.state().clubs[0].room.tables, 3);
  late.resolve(Response.json(room)); await tick();
  assert.equal(app.state().clubs[0].room.tables, 3, 'a late read cannot undo Take away');
  sheet.open = false; toggle(); t.mock.timers.tick(60000);
  assert.equal(calls.length, 3);
  sheet.open = true; toggle(); await tick();
  assert.equal(calls.length, 4);
  assert.equal(byClass(get('clubs'), 'club-room').length, 0);
  t.mock.timers.tick(60000); app.draw(); visibility('visible'); await tick();
  assert.equal(calls.length, 4);
});

test('a Thumb Duel table brings its setter as the host and everyone else as a guest', () => {
  const duel = ROOM_GAMES.find(x => x.g === 'duel');
  assert.equal(duel.href('ASDF', true), '/duel/?room=ASDF&host=1');
  assert.equal(duel.href('ASDF', false), '/duel/?room=ASDF');
});
