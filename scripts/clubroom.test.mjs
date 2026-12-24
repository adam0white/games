import test from 'node:test';
import { registerHooks } from 'node:module';
import assert from 'node:assert/strict';
import { setImmediate as tick } from 'node:timers/promises';
import { roomRead, setTable, removeTable, ROOM_GAMES, labelWords } from '../experiments/today/clubroom.js';
import { renderRoom, residents } from '../experiments/today/room.js';
import { model } from '../experiments/today/pulse.js';
import { startClubs } from '../experiments/today/clubs.js';
import { TABLES } from '../experiments/today/words.js';
import { fakeClubTable } from '../experiments/kit/check/pages.mjs';

const nasty = '<img src=x onerror=alert(1)>';
const club = { c: 'RAVEN234', k: 'x'.repeat(24), n: nasty };
const me = [1, 2], friend = [3, 4], now = 9_000_000;
const games = ['pitch', 'duel', 'pair', 'lantern-race'];
const hrefs = ['/small/pitch/?room=QWER&host=1', '/duel/?room=ASDF', '/pair/?room=ZXCV', '/lantern/?mode=race&room=TYUI'];
const room = {
  name: nasty, members: 2, day: '2026-12-22', rows: [{ g: 'lantern-daily', n: nasty, s: 45 }],
  me, here: [{ w: me, me: true }, { w: friend }], now,
  tables: games.map((g, i) => ({ g, code: hrefs[i].match(/room=([A-Z]{4})/)[1], w: i ? friend : me, t: now - [0, 300000, 7200000, 59999][i], ...(!i && { mine: true }) })),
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
  focus() { if (this.ownerDocument) this.ownerDocument.activeElement = this; }
  get classList() { return this.className.split(' '); }
  isEqualNode(other) {
    const tree = n => n instanceof Text ? n.textContent
      : [n.tagName, n.className, n.attrs, n.hidden, n.disabled, n.childNodes.map(tree)];
    return JSON.stringify(tree(this)) === JSON.stringify(tree(other));
  }
  cloneNode() {
    const copy = n => { if (n instanceof Text) return new Text(n.textContent); const e = new El(n.tagName); Object.assign(e, { className: n.className, attrs: { ...n.attrs }, hidden: n.hidden, disabled: n.disabled }); e.append(...n.childNodes.map(copy)); return e; };
    return copy(this);
  }
  replaceWith(node) { const at = this.parent.childNodes; at[at.indexOf(this)] = node; node.parent = this.parent; }
  contains(node) { return all(this).includes(node); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  querySelectorAll(selector) {
    return all(this).filter(e => selector.split('.').slice(1).every(cls => e.classList?.includes(cls)));
  }
  querySelector(selector) {
    if (selector.startsWith('.')) return byClass(this, selector.slice(1))[0];
    return all(this).find(e => e.attrs?.['data-code'] && selector === `[data-code="${e.attrs['data-code']}"]`);
  }
}
const all = node => [node, ...(node.childNodes ?? []).flatMap(all)];
const byClass = (node, cls) => all(node).filter(n => n.className?.split(' ').includes(cls));
const doc = { createElement: tag => new El(tag), createTextNode: s => new Text(s) };
const ctx = (lang = 'en') => ({ lang, num: String,
  t: (key, vars) => TABLES[lang][key].replace(/\{(\w+)\}/g, (_, k) => vars[k]) });

const pulse = model({ day: room.day, boards: [
  { game: 'lantern-daily', rows: [{ n: 'Mira', s: 1000 }, { n: 'Careful bot', s: 738, b: 1 }] },
  { game: 'sling-daily', rows: [{ n: 'Quick bot', s: 994_996, b: 1 }, { n: 'Careful bot', s: 993_990, b: 1 }] },
  { game: 'lantern', rows: [{ n: 'Drift bot', s: 901, b: 1 }] },
] });

test('residents rank names per club, independent of scores, input order and other missing bots', () => {
  const rows = [...pulse.botRows, { game: 'lantern-daily', n: 'Greedy bot', s: 400, bot: true },
    { game: 'sling-daily', n: 'Shaky bot', s: 992_960, bot: true }];
  const names = (code, input) => residents(code, input).map(r => r.n);
  const pair = names(club.c, rows);
  assert.equal(new Set(pair).size, 2);
  assert.notDeepEqual(names('CREW2345', rows).sort(), [...pair].sort());
  assert.deepEqual(names(club.c, rows.toReversed().map(r => ({ ...r, s: 42 }))), pair);
  assert.deepEqual(names(club.c, rows.filter(r => pair.includes(r.n))), pair);
  assert.deepEqual(residents(club.c, []), []);
  assert.deepEqual(residents(club.c, [{ game: 'lantern-daily', n: 'Quick bot', s: 500, bot: false }]), []);
  assert.deepEqual(names(club.c, pulse.botRows.filter(r => r.n === 'Careful bot')), ['Careful bot']);
});

test('one labelled resident per name, both daily scores and one invitation each in English and Turkish', () => {
  for (const lang of ['en', 'tr']) {
    const tr = lang === 'tr';
    const box = renderRoom(doc, club, room, { ...ctx(lang), botRows: pulse.botRows });
    const [block] = byClass(box, 'club-residents');
    assert.ok(block.textContent.startsWith(tr ? 'Oda sakinleri' : 'Residents'));
    assert.deepEqual(byClass(block, 'bot').map(n => n.textContent), ['bot', 'bot']);
    assert.deepEqual(byClass(block, 'score').map(n => n.textContent).sort(), tr
      ? ['Fener · 738', 'Tohum Sapanı · 5 tohum, 4 sn', 'Tohum Sapanı · 6 tohum, 10 sn']
      : ['Lantern · 738', 'Seed Sling · 5 seeds, 4s', 'Seed Sling · 6 seeds, 10s']);
    const rows = byClass(block, 'club-resident');
    assert.equal(rows.length, 2);
    for (const [game, name, invitation] of [
      ['lantern', tr ? 'Dikkatli' : 'Careful', tr ? 'Bugünkü nehirde' : 'on today’s river'],
      ['sling', tr ? 'Hızlı' : 'Quick', tr ? 'Bugünkü bahçede' : 'in today’s garden'],
    ]) {
      const [a] = byClass(rows.find(row => row.textContent.startsWith(name)), 'club-beat');
      assert.equal(a.attrs.href, '/' + game + '/?daily=1' + (tr ? '&lang=tr' : ''));
      assert.ok(a.textContent.includes(invitation));
    }
    assert.equal(byClass(box, 'club-here')[0].textContent, byClass(renderRoom(doc, club, room, ctx(lang)), 'club-here')[0].textContent);
  }
});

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
  one('club-take').onclick();
  assert.equal(calls.length, 0, 'the first tap only asks');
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
  page.createElement = tag => Object.assign(new El(tag), { ownerDocument: page });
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

test('residents use only the current pulse, never change member counts or issue a request, and respect a saved opt-out', async t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse(room.day) });
  const { page, sheet, body, get, toggle } = clubPage();
  const data = storage(t, [club]), calls = [];
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    calls.push([url, JSON.parse(req.body)]);
    return Response.json(room);
  });
  const app = startClubs({ doc: page, where: { href: 'https://example.org/party/' }, ...ctx() });
  await tick();
  const card = get('clubs'), blocks = () => byClass(card, 'club-residents').length;
  const check = byClass(body, 'club-show-bots')[0].childNodes[0];
  assert.ok(check.checked);
  assert.equal(calls.length, 1, 'closed sheet reads only the club card');
  sheet.open = true; toggle(); await tick();
  const before = app.state();
  assert.equal(blocks(), 0);
  t.mock.timers.tick(26000); // A normal room poll is now allowed, but the pulse must not trigger one.
  app.setPulse(pulse);
  assert.equal(blocks(), 1);
  assert.deepEqual(app.state(), before);
  assert.equal(byClass(card, 'club-row').length, 1);
  assert.match(byClass(card, 'club-who')[0].textContent, /1 of 2 shared/);
  assert.deepEqual(before.clubs[0].room, { here: 2, tables: 4 });
  for (const missing of [null, model({ day: room.day, boards: [] }), { ...pulse, day: '2026-12-21' }]) {
    app.setPulse(missing);
    assert.equal(blocks(), 0);
  }
  check.checked = false; check.onchange();
  assert.equal(data.get('kit:room:residents'), '0');
  app.setPulse(pulse);
  assert.equal(blocks(), 0);
  sheet.open = false; toggle();
  const next = clubPage();
  next.sheet.open = true;
  const reopened = startClubs({ doc: next.page, where: { href: 'https://example.org/party/' }, ...ctx() });
  reopened.setPulse(pulse);
  await tick();
  const saved = byClass(next.body, 'club-show-bots')[0].childNodes[0];
  assert.equal(saved.checked, false);
  assert.equal(byClass(next.get('clubs'), 'club-residents').length, 0);
  saved.checked = true; saved.onchange();
  assert.equal(byClass(next.get('clubs'), 'club-residents').length, 1);
  saved.checked = false; saved.onchange();
  assert.equal(byClass(next.get('clubs'), 'club-residents').length, 0);
  assert.deepEqual(calls, Array(2).fill([['/lab-api/club/read', { c: club.c }], ['/lab-api/club/room', { c: club.c, k: club.k }]]).flat());
});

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
  data.set('kit-room:quiet', '1'); // Another tab opted out.
  t.mock.timers.tick(24999); app.draw(); sheet.open = false; toggle(); sheet.open = true; toggle();
  assert.equal(calls.length, 2);
  t.mock.timers.tick(5001); await tick();
  assert.equal(calls.length, 3); assert.equal(calls[2].q, true);
  byClass(get('clubs'), 'club-take')[0].onclick();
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

const other = { ...club, c: 'CREW2345' };
async function openRooms(t, { list = [club], lang = 'en', query = '', lookup, read = () => Response.json(room) } = {}) {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'], now: Date.parse(room.day) });
  const { page, get, sheet, body, toggle } = clubPage(), data = storage(t, list), calls = [];
  sheet.open = true;
  page.documentElement.lang = lang;
  page.defaultView.location = { href: 'https://example.org/party/' + query };
  t.mock.method(globalThis, 'fetch', async (url, req) => {
    if (lookup && url.endsWith('/read') && JSON.parse(req.body).c === other.c) return lookup();
    if (url.endsWith('/read') || url.endsWith('/join')) return Response.json(room);
    if (url.endsWith('/table') || url.endsWith('/untable')) return Response.json({ ok: true });
    const body = JSON.parse(req.body);
    calls.push(body);
    return read(body, calls.length);
  });
  const app = startClubs({ doc: page, where: page.defaultView.location, ...ctx(lang) });
  await tick();
  const check = byClass(body, 'club-presence')[0].childNodes[0];
  const presence = on => { check.checked = on; check.onchange(); };
  const advance = async ms => { t.mock.timers.tick(ms); await tick(); };
  const one = cls => byClass(get('clubs'), cls)[0];
  // Node's EventTarget has no capture phase. Deliver the click to the sheet first.
  const press = target => {
    sheet.dispatchEvent(Object.defineProperty(new Event('click'), 'target', { value: target }));
    target.dispatchEvent(new Event('click'));
  };
  return { app, page, sheet, body, toggle, data, calls, check, presence, advance, one, press };
}

test('opting out sends a quiet read for each club immediately, even on close', async t => {
  const { sheet, toggle, data, calls, presence } = await openRooms(t, { list: [club, other] });
  presence(false);
  sheet.open = false; toggle(); await tick();
  assert.deepEqual(calls.slice(2), [club, other].map(({ c, k }) => ({ c, k, q: true })));
  assert.equal(data.get('kit-room:quiet'), '1');
});

test('turning presence back on cancels queued withdrawals for every club', async t => {
  const pending = Promise.withResolvers();
  const { calls, presence, advance } = await openRooms(t, {
    list: [club, other], read: async () => { await pending.promise; return Response.json(room); },
  });
  presence(false); presence(true);
  pending.resolve(); await tick();
  assert.equal(calls.length, 2);
  await advance(30000);
  assert.deepEqual(calls.slice(2), [club, other].map(({ c, k }) => ({ c, k })));
});

test('a later opt-out in another tab wins over this tab’s last choice', async t => {
  const { calls, data, presence, advance, check } = await openRooms(t);
  presence(false); await tick(); presence(true);
  data.set('kit-room:quiet', '1');
  await advance(30000);
  assert.equal(calls.at(-1).q, true);
  assert.equal(check.checked, false);
});

test('a suspended read never overlaps another read, including an opt-out followed by close', async t => {
  const first = Promise.withResolvers(), second = Promise.withResolvers();
  const { calls, page, sheet, toggle, presence } = await openRooms(t, {
    list: [club, other], read: (_, n) => [first, second][n - 1]?.promise ?? Response.json(room),
  });
  for (const state of ['hidden', 'visible']) {
    if (state === 'visible') t.mock.timers.setTime(Date.now() + 60000);
    page.visibilityState = state;
    page.dispatchEvent(new Event('visibilitychange'));
    await tick();
  }
  presence(false); sheet.open = false; toggle();
  assert.equal(calls.length, 2);
  first.resolve(Response.json(room)); await tick();
  assert.deepEqual(calls.slice(2), [{ c: club.c, k: club.k, q: true }]);
  second.resolve(Response.json(room)); await tick();
  assert.deepEqual(calls.slice(3), [{ c: other.c, k: other.k, q: true }]);
});

test('429 and network failures back off once per poll across clubs, cap at 5 min and recover', async t => {
  const { calls, advance, app } = await openRooms(t, { list: [club, other], read: ({ c }, n) => {
    if (n <= 2) return Response.json({}, { status: 429 });
    if (n <= 10 && c === club.c) throw Error('offline');
    return Response.json(room);
  } });
  for (const seconds of [60, 120, 240, 300, 300, 30]) {
    const before = calls.length;
    await advance(seconds * 1000 - 1);
    if (seconds > 30) app.draw();
    assert.equal(calls.length, before, 'early retry before ' + seconds);
    await advance(1);
    assert.deepEqual(calls.slice(before).map(call => call.c), [club.c, other.c]);
  }
});

test('rooms resting for the month: a plain line, and the next look waits five minutes', async t => {
  const { calls, advance, one } = await openRooms(t, { read: (_, n) =>
    n === 1 ? Response.json(room) : Response.json({ error: 'rest' }, { status: 503 }) });
  await advance(30000);
  assert.equal(calls.length, 2);
  assert.equal(one('club-room-note').textContent, TABLES.en.clubRoomRest);
  await advance(299999);
  assert.equal(calls.length, 2);
  await advance(1);
  assert.equal(calls.length, 3);
});

test('a second club added during a slow 429 shares the retry delay', async t => {
  const slow = Promise.withResolvers();
  const { calls, data, app, advance } = await openRooms(t, { read: (_, n) => n === 1 ? slow.promise : Response.json(room) });
  await advance(1000);
  data.set('kit:clubs', JSON.stringify({ v: 1, list: [club, other] }));
  app.draw(); await tick();
  slow.resolve(Response.json({}, { status: 429 })); await tick();
  await advance(30000);
  assert.deepEqual(calls.map(c => c.c), [club.c, other.c]);
  await advance(30000);
  assert.equal(calls.length, 4);
});

test('403 and 404 stop only the current membership until replacement or removal', async t => {
  const { calls, data, app, advance } = await openRooms(t, { read: (_, n) => {
    if (n === 1) return Response.json({ error: 'member' }, { status: 403 });
    if (n === 2) return Response.json({ error: 'none' }, { status: 404 });
    return Response.json(room);
  } });
  const replace = async list => { data.set('kit:clubs', JSON.stringify({ v: 1, list })); app.draw(); await tick(); };
  const fresh = { ...club, k: 'y'.repeat(24) };
  await advance(60000); await replace([club]);
  assert.equal(calls.length, 1);
  await replace([fresh]); await advance(60000);
  assert.deepEqual(calls.map(call => call.k), [club.k, fresh.k]);
  await replace([]); await replace([fresh]); await advance(30000);
  assert.ok(app.state().clubs[0].room);
});

test('presence expires during backoff and returns with a fresh answer', async t => {
  const { one, app, advance } = await openRooms(t, { read: (_, n) =>
    n === 2 || n === 3 ? Response.json({}, { status: 429 }) : Response.json(room) });
  await advance(30000); await advance(60000);
  assert.ok(one('club-here'));
  await advance(1);
  assert.equal(!!one('club-here'), false);
  assert.equal(app.state().clubs[0].room.here, 0);
  await advance(119999);
  assert.ok(one('club-here'));
});

test('each table expires on server time plus elapsed time even between retries', async t => {
  const minute = 60000, now = 2 * 86400000;
  const tables = room.tables.map((row, i) => ({ ...row, t: now - [1438, 19, 1438, 19][i] * minute }));
  const { one, app, advance } = await openRooms(t, { read: (_, n) => {
    if (n > 1) throw Error('offline');
    return Response.json({ ...room, now, tables });
  } });
  const links = () => byClass(one('club-room'), 'club-sit').map(a => a.attrs.href);
  await advance(30000); await advance(30000);
  assert.deepEqual(links(), hrefs);
  await advance(1);
  assert.deepEqual(links(), [hrefs[0], hrefs[2]]);
  await advance(60000);
  assert.deepEqual(links(), []);
  assert.equal(app.state().clubs[0].room.tables, 0);
});

test('same visible content keeps the live region intact, including residents and an open picker', async t => {
  const { one, app, advance } = await openRooms(t, { read: (_, n) =>
    Response.json({ ...room, now: now + n, members: n, tables: room.tables.slice(0, 2) }) });
  app.setPulse(pulse);
  one('club-set').onclick();
  const box = one('club-room');
  await advance(30000);
  app.setPulse(pulse);
  assert.ok(one('club-room') === box);
  one('club-take').onclick();
  await one('club-take').onclick();
  assert.equal(app.state().clubs[0].room.tables, 1);
});

test('Take away preserves checkbox focus after an unchanged repaint', async t => {
  const { one, page, body } = await openRooms(t);
  one('club-take').onclick(); // the first tap asks
  const take = one('club-take'), check = byClass(body, 'club-show-bots')[0].childNodes[0];
  take.focus();
  const removal = take.onclick();
  check.focus(); check.checked = false; check.onchange();
  assert.ok(one('club-take') === take);
  await removal;
  assert.equal(one('club-take'), undefined);
  assert.ok(page.activeElement === check);
});

test('Take away with focus moved to the same row sends focus to Set a table', async t => {
  const { one, page } = await openRooms(t);
  one('club-take').onclick(); // the first tap asks
  const take = one('club-take'), sit = one(take.classList[0].replace('take', 'sit'));
  take.focus();
  const removal = take.onclick();
  sit.focus();
  await removal;
  assert.ok(page.activeElement === one('club-set'));
});

test('a disappearing action sends focus to Set a table in the same room', async t => {
  const { one, page, advance } = await openRooms(t, { read: (_, n) =>
    Response.json({ ...room, tables: n === 1 ? room.tables : [] }) });
  one('club-sit').focus();
  await advance(30000);
  assert.ok(page.activeElement === one('club-set'));
});

test('Sit down and Take away names include the localized game title', () => {
  for (const lang of ['en', 'tr']) {
    const box = renderRoom(doc, club, room, ctx(lang));
    for (const row of byClass(box, 'club-table')) {
      for (const action of [...byClass(row, 'club-sit'), ...byClass(row, 'club-take')]) {
        assert.ok(action.attrs['aria-label']?.includes(action.textContent));
        assert.ok(action.attrs['aria-label'].includes(row.childNodes[0].textContent));
      }
    }
  }
});

for (const status of [404, 429, 503, 'offline']) test('failed invitation stays quiet until a sheet control is pressed: ' + status, async t => {
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { replaceState() {} } });
  t.after(() => { delete globalThis.history; });
  const pending = Promise.withResolvers();
  const { calls, one, advance, press, sheet } = await openRooms(t, { query: '?club=' + other.c, lookup: () => pending.promise });
  if (status === 'offline') pending.reject(Error('offline'));
  else pending.resolve(Response.json({ error: 'none' }, { status }));
  await tick();
  sheet.dispatchEvent(new Event('click'));
  await advance(30000);
  assert.deepEqual(calls.map(c => c.q), [true, true]);
  press(one('club-set'));
  await advance(30000);
  assert.deepEqual(calls.map(c => c.q), [true, true, undefined]);
});

for (const choice of ['skip', 'join']) test('reads stay quiet until invitation answer: ' + choice, async t => {
  Object.defineProperty(globalThis, 'history', { configurable: true, value: { replaceState() {} } });
  t.after(() => { delete globalThis.history; });
  const { calls, one, advance, press } = await openRooms(t, { query: '?club=' + other.c });
  await advance(30000);
  assert.deepEqual(calls.map(c => c.q), [true, true]);
  press(one('club-' + choice)); await tick();
  await advance(30000);
  assert.ok(calls.length > 2 && calls.slice(2).every(c => !('q' in c)));
});

test('Turkish room links keep the language for guests and setters', async t => {
  const { one, page } = await openRooms(t, { lang: 'tr' });
  assert.deepEqual(byClass(one('club-room'), 'club-sit').map(a => a.attrs.href), hrefs.map(h => h + '&lang=tr'));
  one('club-set').onclick();
  await one('club-game-duel').onclick();
  assert.match(page.defaultView.location.href, /^\/duel\/\?room=[A-Z]{4}&host=1&lang=tr$/);
});

test('the phone check server accepts six stored tables and rejects the seventh', () => {
  const tables = [];
  const set = code => fakeClubTable(tables, { g: 'pitch', code }, (status, body) => [status, body]);
  for (const code of ['AAAA', 'BBBB', 'CCCC', 'DDDD', 'EEEE', 'FFFF']) assert.deepEqual(set(code), [200, { ok: true }]);
  assert.deepEqual(set('GGGG'), [409, { error: 'many' }]);
  assert.equal(tables.length, 6);
});

test('people and minutes change in place: a button about to be pressed stays the same button', async t => {
  const { one, advance } = await openRooms(t, { read: (_, n) => Response.json({ ...room, now: now + (n - 1) * 60000, here: n === 1 ? [...room.here, { w: [5, 6] }] : room.here }) });
  const box = one('club-room'), set = one('club-set'), sit = one('club-sit'), by = one('club-by').textContent;
  await advance(30000); await advance(30000);
  assert.ok(one('club-room') === box && one('club-set') === set && one('club-sit') === sit);
  assert.notEqual(one('club-by').textContent, by);
  assert.equal(byClass(box, 'club-label').length, 2);
});
