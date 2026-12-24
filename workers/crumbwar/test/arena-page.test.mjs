import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { readFileSync } from 'node:fs';
import { tables } from '../public/haul/lobby-words.js';
import { BOT_ANCHORS } from '../public/haul/bot-anchors.js';
import { botListing } from '../public/haul/ratings.js';
import { apiBase, connectDuel, recordingFields } from '../public/haul/ranked-transport.js';
import { HAUL_VERSION, packFrame } from '../public/haul/play/wire.js';
import { createHaul } from '../public/haul/play/sim.js';

function globals(t, values) {
  for (const [key, value] of Object.entries(values)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
}
function transport(t, kind = 'ranked') {
  const sockets = [], states = [], phases = [], ended = [], faults = [];
  class Socket {
    static OPEN = 1;
    readyState = 1;
    sent = [];
    constructor(url) { this.url = url; sockets.push(this); }
    close() { this.readyState = 3; }
    send(data) { this.sent.push(data); }
    receive(data) { this.onmessage({ data: typeof data === 'string' ? data : JSON.stringify(data) }); }
  }
  globals(t, { location: new URL('https://example.org/haul/'), WebSocket: Socket });
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now: 10000 });
  const match = { id: crypto.randomUUID(), kind };
  const client = connectDuel(match, {
    onState: (state, seat) => states.push([state.tick, seat]), onStatus() {}, onEvent() {},
  }, { phase: (p, seconds) => phases.push(seconds === undefined ? p : [p, seconds]), result: (...args) => ended.push(args), lost: code => faults.push(code) });
  t.after(() => client.close());
  return { client, sockets, states, phases, ended, faults, match };
}

test('the duel transport only accepts the assigned seat and round and reports a settled outcome once', t => {
  const { client, sockets: [ws], match, ended, phases } = transport(t);
  assert.equal(ws.url.pathname, apiBase + 'play');
  assert.equal(ws.url.searchParams.get('match'), match.id);
  assert.equal(ws.url.searchParams.get('v'), String(HAUL_VERSION));
  assert.equal(ws.url.protocol, 'wss:');
  const frame = packFrame(createHaul(), 1, [true, true], []);
  ws.receive(frame);
  assert.equal(client.allocate(5), false);
  ws.receive({ kind: 'welcome', seat: 1, mode: 'ranked' });
  ws.receive({ kind: 'waiting' });
  assert.equal(client.spend('grip'), false);
  ws.receive(frame);
  assert.equal(client.allocate(5), true);
  assert.equal(client.spend('rush'), true);
  assert.deepEqual(ws.sent, ['[1,"pull",5]', '[1,"spend","rush"]']);
  ws.receive({ kind: 'reconnecting', remainingMs: 2600 });
  t.mock.timers.tick(1000);
  assert.equal(client.spend('rush'), false);
  ws.receive(frame);
  assert.deepEqual(phases.slice(0, 3), ['waiting', 'playing', ['opponentAway', 3]]);
  assert.deepEqual(phases.slice(-2), [['opponentAway', 2], 'playing']);
  ws.receive({ kind: 'result', reason: 'forfeit', winner: 1 });
  ws.receive({ kind: 'result', reason: 'forfeit', winner: 1 });
  assert.deepEqual(ended, [['forfeit', 1, 1]]);
  assert.equal(client.allocate(6), false);
});

test('a lost socket retries the same seat, discards old input and stops when another tab owns it', t => {
  const { client, sockets, states, faults } = transport(t, 'invite');
  const welcome = { kind: 'welcome', seat: 0, mode: 'invite' };
  const frame = packFrame(createHaul(), 1, [true, true], []);
  sockets[0].receive(welcome); sockets[0].receive(frame);
  sockets[0].onclose({ code: 1006 });
  assert.equal(client.spend('grip'), false);
  t.mock.timers.tick(1000);
  assert.equal(sockets[1].url.href, sockets[0].url.href);
  sockets[0].receive(frame);
  sockets[1].receive(frame);
  assert.equal(states.length, 1);
  sockets[1].receive(welcome); sockets[1].receive(frame);
  assert.deepEqual(states, [[0, 0], [0, 0]]);
  assert.deepEqual(sockets[1].sent, []);
  sockets[1].onclose({ code: 4001 });
  t.mock.timers.tick(30000);
  assert.deepEqual(faults, [4001]);
  assert.equal(sockets.length, 2);
});

test('F6: a version mismatch stops redialing at once', t => {
  const { sockets, faults } = transport(t);
  sockets[0].onclose({ code: 4005 });
  t.mock.timers.tick(30000);
  assert.deepEqual(faults, [4005]);
  assert.equal(sockets.length, 1);
});

test('a Practice seat cannot become a ranked recording', t => {
  const { sockets, faults } = transport(t, 'practice');
  sockets[0].receive({ kind: 'welcome', seat: 1, mode: 'ranked' });
  assert.deepEqual(faults, [1008]);
  assert.deepEqual(recordingFields('practice'), { mode: 'haul-practice', rivalMode: 'practice', ratingEligible: false });
  assert.deepEqual(recordingFields('invite'), { mode: 'haul-invite', rivalMode: 'rival', ratingEligible: false });
});

// Parse the shipped HTML so an extra button, a missing hidden attribute, or a
// control moved to a visible parent changes the in-process page assertions.
class Element {
  constructor(tag) {
    this.tag = tag; this.children = []; this.dataset = {}; this.classList = { add() {} }; this.textContent = '';
  }
  append(...children) { for (const child of children) { if (child.parent) child.parent.children = child.parent.children.filter(el => el !== child); child.parent = this; this.children.push(child); } }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  remove() { this.parent.children = this.parent.children.filter(child => child !== this); this.parent = null; }
  before(child) { if (child.parent) child.remove(); child.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this), 0, child); }
  after(child) { if (child.parent) child.remove(); child.parent = this.parent; this.parent.children.splice(this.parent.children.indexOf(this) + 1, 0, child); }
  focus() {}
  addEventListener(name, handler) { this['on' + name] = handler; }
  setAttribute(k, v) { this[k] = v; }
  matches(selector) {
    if (selector.startsWith('#')) return this.id === selector.slice(1);
    if (selector.startsWith('[')) return this[selector.slice(1, -1)] !== undefined;
    if (selector.includes('.')) {
      const [tag, name] = selector.split('.');
      return (!tag || tag === this.tag) && this.className?.split(' ').includes(name);
    }
    return this.tag === selector;
  }
  querySelectorAll(selector) {
    return this.children.flatMap(child => [...(child.matches(selector) ? [child] : []),
      ...(child.tag === 'template' ? [] : child.querySelectorAll(selector))]);
  }
  querySelector(selector) { return this.querySelectorAll(selector)[0]; }
  cloneNode() {
    const node = Object.assign(new Element(this.tag), this, { children: [], parent: null });
    node.append(...this.children.map(child => child.cloneNode())); return node;
  }
  get visible() { return !this.hidden && (!this.parent || this.parent.visible && (this.parent.tag !== 'details' || this.parent.open)); }
}
function parsePage(html) {
  const root = new Element('document'), stack = [root];
  for (const [token] of html.matchAll(/<![^>]*>|<[^>]+>|[^<]+/g)) {
    const parent = stack.at(-1);
    if (token.startsWith('<!')) continue;
    if (token.startsWith('</')) { stack.pop(); continue; }
    if (!token.startsWith('<')) { parent.textContent += token.trim(); continue; }
    const tag = /^<(\w+)/.exec(token)[1], node = new Element(tag);
    for (const [, key, value] of token.slice(tag.length + 1).matchAll(/([\w-]+)(?:="([^"]*)")?/g)) {
      node[key === 'class' ? 'className' : key] = value ?? true;
      if (key.startsWith('data-')) node.dataset[key.slice(5).replace(/-(\w)/g, (_, c) => c.toUpperCase())] = value;
    }
    parent.append(node);
    if (!['input', 'br', 'link', 'meta'].includes(tag)) stack.push(node);
    if (tag === 'template') node.content = { cloneNode() {
      const fragment = new Element('fragment'); fragment.append(...node.children.map(child => child.cloneNode())); return fragment;
    } };
  }
  return root;
}
const lobbyHTML = readFileSync(new URL('../public/haul/index.html', import.meta.url), 'utf8');
const playHTML = readFileSync(new URL('../public/haul/play/index.html', import.meta.url), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));
let pageCount = 0;
async function page(t, lang, { match = null, incoming = false, reloadQueue = false, offline = false, board = [], bots,
  home, now = Date.now(), resetInMs = 1000, saved = {}, recordEvent, turnstile, first = '0', session = new Map() } = {}) {
  const doc = parsePage(lobbyHTML), get = id => doc.querySelector('#' + id);
  doc.documentElement = doc.querySelector('html');
  doc.body = doc.querySelector('body');
  doc.getElementById = get;
  doc.importNode = node => node.cloneNode();
  doc.createElement = tag => new Element(tag);
  const calls = [], bodies = [], sockets = [], events = new EventTarget();
  const profile = { rating: 1500, games: 0, provisional: true };
  const listing = bots ?? BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { day: 20785 }));
  const snap = { board, bots: listing, waitMs: 0, resetInMs, recent: [], queued: reloadQueue, match, profile, invite: null };
  const network = { guest: Boolean(match || reloadQueue || bots), fail: offline };
  const url = new URL('https://example.org/haul/?lang=' + lang);
  if (home) url.searchParams.set('home', home);
  // These tests describe the home every returning guest sees; first: '' gives a brand-new guest's one-button visit.
  if (first) url.searchParams.set('first', first);
  if (incoming) url.hash = '#invite=' + crypto.randomUUID();
  globals(t, {
    sessionStorage: { setItem: (k, v) => session.set(k, v), getItem: k => session.get(k) ?? null, removeItem: k => session.delete(k) },
    ...(recordEvent && { recordEvent }),
    ...(turnstile && { window: { turnstile } }),
    location: url, document: doc, PORTAL: 'test', addEventListener: events.addEventListener.bind(events),
    localStorage: { getItem(key) { return saved[key] ?? null; }, setItem(key, value) { saved[key] = value; } },
    history: { replaceState(_, __, value) { url.href = new URL(value, url); } },
    DOMParser: class { parseFromString(html) { return parsePage(html); } },
    WebSocket: class { static OPEN = 1; readyState = 1; constructor() { sockets.push(this); } close() {} },
    fetch: async (path, opts) => {
      if (network.fail) throw new Error('No network');
      if (path === '/haul/play/') return new Response(playHTML);
      assert.ok(path.startsWith('/haul/api/arena/'));
      const action = path.slice(apiBase.length);
      assert.equal(opts.headers['X-Haul-Bot-Terms'], '1');
      if (opts.method === 'POST') assert.equal(opts.referrerPolicy, 'same-origin');
      calls.push([opts.method, action]);
      if (opts.body) bodies.push([action, JSON.parse(opts.body)]);
      if (action === 'status' && !network.guest) return Response.json(null);
      if (action === 'guest' && turnstile && !network.guest) {
        const token = opts.headers['X-Turnstile-Token'];
        network.tokens = [...network.tokens ?? [], token ?? null];
        if (token !== 'pass') return Response.json({ error: 'refused', sitekey: 'site-key',
          code: token ? 'turnstile-failed' : 'turnstile-required' }, { status: 403 });
      }
      if (action === 'guest') network.guest = true;
      if (network.budget && ['join', 'challenge'].includes(action)) return Response.json(network.budget, { status: 503 });
      if (action === 'tester-unlock') {
        assert.ok(network.guest);
        assert.ok(saved['notes.k']);
        snap.bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { testerUnlock: true, day: 20785 }));
      }
      if (action === 'challenge' && network.staleChallenge) return new Response(null, { status: 409 });
      if (action === 'challenge' && network.nextMatch) snap.match = network.nextMatch;
      if (action === 'join') snap.queued = true;
      if (action === 'cancel' || action === 'fallback') { snap.queued = false; snap.invite = null; }
      if (action === 'invite') snap.invite = { token: crypto.randomUUID(), expiresAt: Date.now() + 300000 };
      return Response.json(action === 'board' ? { board, bots: listing, resetInMs } : snap);
    },
  });
  const hooks = registerHooks({ resolve(spec, context, next) {
    if (recordEvent && spec === '/kit/lab.js') return next('data:text/javascript,' + encodeURIComponent(
      'export const lab = () => ({ notice() {}, toggle() {}, retext() {}, event: globalThis.recordEvent });'
    ), context);
    if (spec.startsWith('/kit/')) return next(new URL('../../../experiments' + spec, import.meta.url).href, context);
    if (spec === './play/haul.js') return next('data:text/javascript,' + encodeURIComponent(
      'export const haulReady = Promise.resolve(); export function start(mode, duel) { duel.connect({ onState() {}, onEvent() {}, onStatus() {} }); } export function finishDuel() {}'
    ), context);
    return next(spec, context);
  } });
  t.after(() => hooks.deregister());
  t.mock.timers.enable({ apis: ['Date', 'setTimeout', 'setInterval'], now });
  await import('../public/haul/lobby.js?test=' + ++pageCount);
  await flush();
  const actions = (scope = get('play-card')) => [...scope.querySelectorAll('button'), ...scope.querySelectorAll('a')]
    .filter(el => el.visible).map(el => el.textContent).sort();
  const botRows = () => get('bot-list').children.filter(row => row.dataset.bot);
  const press = id => get(id).onclick({ currentTarget: get(id), preventDefault() {} });
  const poll = async () => { t.mock.timers.tick(1500); await flush(); };
  return { doc, get, calls, bodies, snap, network, sockets, events, actions, press, poll, botRows };
}

for (const [lang, words] of Object.entries(tables)) {
  test(lang + ' newcomer sees five challenges, their terms, and both ways to unlock Marshal', async t => {
    const p = await page(t, lang);
    assert.equal(p.get('tester-tools'), undefined);
    assert.equal(p.get('tester-unlock'), undefined);
    assert.equal(p.get('tester-result'), undefined);
    assert.deepEqual(p.calls, [['GET', 'status'], ['GET', 'board']]);
    const rows = p.botRows();
    assert.equal(rows.length, 6);
    assert.equal(p.get('bot-ladder').visible, true);
    for (const [i, id] of ['practice','pollen','tug','tempo','rival','marshal'].entries()) {
      assert.ok(rows[i].querySelector('strong').textContent.includes(words['name-' + id]));
      assert.match(rows[i].querySelector('strong').textContent, /\d+ Elo/);
      assert.equal(rows[i].querySelector('p').textContent, id === 'practice' ? words['line-practice'] : words.hiddenHabit);
      assert.equal(Boolean(rows[i].querySelector('button')), p.snap.bots[i].unlocked);
      const allowance = rows[i].querySelectorAll('small')[1];
      assert.equal(allowance?.textContent, i ? words.ratedLeft.replace('{n}', '3') : undefined);
      if (p.snap.bots[i].unlocked) assert.equal(rows[i].querySelector('button').textContent,
        words.challengeBot.replace('{name}', words['name-' + id]));
    }
    assert.equal(rows[0].querySelector('small').textContent, words.practice);
    assert.equal(rows[1].querySelector('small').textContent, words.eligible);
    assert.equal(rows[2].querySelector('small').textContent, words.eligible);
    assert.equal(rows[5].querySelector('small').textContent, words.unlockBy.replace('{previous}', words['name-rival']).replace('{elo}', p.snap.bots[5].unlockElo));
    await rows[2].querySelector('button').onclick();
    assert.deepEqual(p.bodies.at(-1), ['challenge', { id: 'tug', version: BOT_ANCHORS.version, elo: p.snap.bots[2].elo, rated: true, k: 32, day: 20785 }]);
    await p.press('ranked');
    p.snap.botOffered = true;
    p.snap.offer = { id: 'tempo', version: BOT_ANCHORS.version, elo: 1494, rated: true, k: 32, day: 20785, reason: 'eligible' };
    await p.poll();
    assert.equal(p.get('bot-ladder').hidden, true);
    assert.ok(p.get('offer-terms').textContent.includes('Tempo · Bot · 1494 Elo'));
    assert.ok(p.get('offer-terms').textContent.includes(words.counts));
    assert.equal(p.get('fallback').textContent, words.playOffer.replace('{name}', 'Tempo'));
    await p.press('fallback');
    const { reason, ...terms } = p.snap.offer;
    assert.deepEqual(p.bodies.at(-1), ['fallback', terms]);
  });

  test(lang + ' tester can unlock every bot from settings and challenge Marshal', async t => {
    const saved = { 'notes.k': 'present' }, events = [];
    const p = await page(t, lang, { saved, recordEvent: (...args) => events.push(args) });
    p.press('tab-options');
    const tools = p.get('options').querySelector('#tester-tools');
    assert.equal(tools.querySelector('h2').textContent, words.testerTools);
    assert.deepEqual(p.actions(tools), [words.unlockEveryBot]);
    assert.equal(p.get('tester-result').hidden, true);
    assert.equal(p.botRows().at(-1).querySelector('button'), undefined);
    const pressUnlock = p.get('tester-unlock').onclick;
    await pressUnlock();
    assert.deepEqual(p.calls.slice(-2), [['POST', 'guest'], ['POST', 'tester-unlock']]);
    assert.deepEqual(p.bodies.at(-1), ['tester-unlock', {}]);
    assert.deepEqual(events, [['test', { tool: 'unlock-all' }]]);
    assert.equal(p.get('tester-result').visible, true);
    assert.equal(p.get('tester-result').textContent, words.allBotsUnlocked);
    const rows = p.botRows();
    for (const row of rows) {
      assert.ok(row.querySelector('button'));
      assert.ok(!row.querySelector('strong').textContent.includes(words.passed));
      assert.equal(row.querySelector('p').textContent, words['line-' + row.dataset.bot]);
    }
    const reason = lang === 'en' ? 'Unlocked with the tester button · unrated' : 'Test düğmesiyle açıldı · derecesiz';
    assert.equal(rows.at(-1).querySelector('small').textContent, reason);

    delete saved['notes.k'];
    p.events.dispatchEvent(Object.assign(new Event('storage'), { key: 'notes.k' }));
    assert.equal(p.get('tester-tools'), undefined);
    await pressUnlock();
    assert.equal(p.calls.filter(([, action]) => action === 'tester-unlock').length, 1);
    p.network.nextMatch = { id: crypto.randomUUID(), kind: 'bot', botId: 'marshal', botElo: p.snap.bots.at(-1).elo,
      rated: false, unratedReason: 'tester-unlock' };
    await rows.at(-1).querySelector('button').onclick();
    assert.equal(p.bodies.at(-1)[1].id, 'marshal');
    assert.equal(p.bodies.at(-1)[1].rated, false);
    assert.equal(p.bodies.at(-1)[1].k, 0);
    assert.ok(p.get('match-kind').textContent.includes(reason));
  });

  test(lang + ' public board interleaves six fixed markers without consuming human places', async t => {
    const tempo = BOT_ANCHORS.bots.find(bot => bot.id === 'tempo').elo;
    // The server's provisional flag decides the label, not the game counts (Clover has 12 games but no five horns yet).
    const board = [{ alias: 'Clover', rating: tempo + 1, games: 4, botGames: 8, provisional: true },
      { alias: 'Spruce', rating: tempo, games: 1, botGames: 2, provisional: true }, { alias: 'Elm', rating: tempo, games: 5, botGames: 3, provisional: false }];
    const p = await page(t, lang, { board });
    const rows = p.get('board').children;
    assert.deepEqual(rows.map(row => row.children[0].textContent), [
      words['name-marshal'], words['name-rival'], '#1 Clover', words['name-tempo'], '#2 Spruce', '#3 Elm',
      words['name-tug'], words['name-pollen'], words['name-practice'],
    ]);
    const markers = rows.filter(row => row.className === 'bot-marker');
    assert.deepEqual(markers.map(row => Number(row.children[1].textContent)), BOT_ANCHORS.bots.map(bot => bot.elo).reverse());
    for (const row of markers) {
      assert.equal(row.children[2].textContent, words.fixedBot);
      assert.equal(row.children[2].colSpan, 2);
    }
    assert.equal(rows[2].children[1].textContent, (tempo + 1) + ' · ' + words.provisional);
    assert.equal(rows[4].children[1].textContent, tempo + ' · ' + words.provisional);
    assert.equal(rows[5].children[1].textContent, tempo);
    assert.equal(p.get('no-board').hidden, true);
  });

  test(lang + ' Climb shows rank alone below three published players', async t => {
    const p = await page(t, lang);
    await p.press('new-guest');
    for (const [rank, total] of [[4, 12], [1, 1], [2, 2], [2, 3], [1, null]]) {
      Object.assign(p.snap.profile, { publishedRank: rank, publishedTotal: total });
      await p.press('reload');
      assert.equal(p.get('published-rank').textContent, total >= 3
        ? words.publishedRank.replace('{n}', rank).replace('{total}', total) : '#' + rank);
    }
  });

  test(lang + ' capped bot stays playable and its status refreshes at midnight UTC', async t => {
    const bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { used: [1, 2].includes(i) ? 3 : 0 }));
    const p = await page(t, lang, { bots, now: Date.UTC(2026, 10, 28, 7), resetInMs: 1000 });
    const tug = () => p.botRows()[2];
    assert.equal(tug().querySelector('small').textContent, words['bot-cap']);
    assert.equal(p.botRows()[1].querySelector('small').textContent, words['bot-cap']);
    assert.match(tug().querySelector('small').textContent, /00:00 UTC/);
    assert.ok(tug().querySelector('button'));
    const challengeBeforeReset = tug().querySelector('button').onclick;
    p.snap.resetInMs = 86400000;
    await p.poll();
    assert.equal(tug().querySelector('small').textContent, words['bot-cap']);
    p.snap.bots[1] = botListing(BOT_ANCHORS, 1);
    p.snap.bots[2] = botListing(BOT_ANCHORS, 2);
    await p.poll();
    assert.equal(tug().querySelector('small').textContent, words.eligible);
    assert.equal(p.botRows()[1].querySelector('small').textContent, words.eligible);
    assert.equal(p.get('board-table').hidden, false);
    assert.equal(p.get('no-board').textContent, words.noBoard);
    p.network.staleChallenge = true;
    await challengeBeforeReset();
    assert.deepEqual(p.calls.slice(-2), [['POST', 'challenge'], ['GET', 'status']]);
    assert.equal(p.bodies.at(-1)[1].rated, false);
    assert.equal(p.get('feedback').textContent, words.offerChanged);
    assert.equal(tug().querySelector('small').textContent, words.eligible);
  });

  for (const beaten of [false, true]) test(lang + ' settled loss respects the bot helper flag ' + beaten, async t => {
    const match = { kind: 'bot', botId: 'tempo', botElo: 1300, rated: false, id: crypto.randomUUID() };
    const bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { won: beaten }));
    const p = await page(t, lang, { match, bots });
    await p.press('resume');
    assert.ok(p.get('match-kind').textContent.includes(words.unrated));
    assert.equal(p.get('match-cue').hidden, true);
    const ws = p.sockets.at(-1);
    ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
    ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'horn', winner: 1 }) });
    await flush();
    assert.equal(p.get('match-cue').hidden, !beaten);
    assert.equal(p.get('match-cue').textContent, beaten ? words['cue-tempo'] : '');
  });

  test(lang + ' a stale challenge shows the assigned terms and waits for explicit Resume', async t => {
    const p = await page(t, lang);
    const stale = p.botRows()[2].querySelector('button');
    p.snap.match = { kind: 'bot', botId: 'tug', botElo: p.snap.bots[2].elo, rated: true, k: 16,
      botVersion: 'revised-policy', day: Date.UTC(2026, 10, 29) / 86400000, id: crypto.randomUUID() };
    p.network.staleChallenge = true;
    await stale.onclick();
    await p.poll();
    assert.equal(p.sockets.length, 0);
    assert.deepEqual(p.actions(), [words.resume]);
    assert.ok(p.get('feedback').textContent.includes(words.offerChanged));
    const pinned = words.reservedTerms.replace('{k}', '16').replace('{date}', '2026-11-29').replace('{version}', 'revised-policy');
    assert.ok(p.get('feedback').textContent.includes(pinned));
    assert.ok(p.get('feedback').textContent.includes(words.counts));
    await p.press('resume');
    assert.equal(p.sockets.length, 1);
    assert.ok(!p.get('match-kind').textContent.includes(pinned));
  });

  test(lang + ' settled result shows authoritative Elo, unlock and current rematch terms', async t => {
    const match = { kind: 'bot', botId: 'tug', botElo: 1400, rated: true, id: crypto.randomUUID() };
    const p = await page(t, lang, { match });
    await p.press('resume');
    const ws = p.sockets[0];
    ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
    p.snap.match = null;
    p.snap.recent = [{ matchId: match.id, botId: 'tug', result: 'win', rated: true, delta: 11, unlockedBot: 'tempo' }];
    p.snap.bots[2] = botListing(BOT_ANCHORS, 2, { used: 3, day: 20785 });
    p.get('end').hidden = false;
    ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'horn', winner: 0 }) });
    await flush();
    assert.equal(p.get('end').querySelector('#bot-result').hidden, false);
    assert.equal(p.get('settled-rating').textContent, '+11 Elo');
    assert.equal(p.get('bot-unlocked').textContent, words.unlocked.replace('{name}', 'Tempo'));
    assert.ok(p.get('rematch-terms').textContent.includes(words['bot-cap']));
    assert.equal(p.get('bot-rematch').textContent, words.rematch);
    p.network.nextMatch = { ...match, id: crypto.randomUUID(), rated: false, unratedReason: 'bot-cap' };
    await p.press('bot-rematch');
    assert.equal(p.sockets.length, 1, 'the final order cannot activate Rematch');
    t.mock.timers.tick(1000);
    await p.press('bot-rematch');
    const [action, submitted] = p.bodies.at(-1);
    assert.equal(action, 'challenge');
    assert.deepEqual(submitted, { id: 'tug', elo: p.snap.bots[2].elo, version: BOT_ANCHORS.version, day: 20785, rated: false, k: 0 });
    assert.equal(p.sockets.length, 2);
    assert.equal(p.get('bot-result').hidden, true);
    assert.ok(p.get('match-kind').textContent.includes(words['bot-cap']));
  });

  test(lang + ' a rated bot forfeit shows the loss and settled Elo in play and history', async t => {
    const match = { id: crypto.randomUUID(), kind: 'bot', botId: 'tug', botElo: 1400, rated: true };
    const p = await page(t, lang, { match });
    p.snap.recent = [{ ...match, matchId: match.id, result: 'loss', reason: 'forfeit', delta: -21 }];
    await p.poll();
    const history = p.get('results').children[0].textContent;
    for (const label of [words.loss, words.forfeit, '-21 Elo']) assert.ok(history.includes(label));
    await p.press('resume');
    const ws = p.sockets[0];
    ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
    p.snap.match = null;
    ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'forfeit', winner: 1 }) });
    await flush();
    assert.equal(p.get('match-state').textContent, words.forfeit + ' · ' + words.lost);
    assert.equal(p.get('settled-rating').textContent, '-21 Elo');
  });

  test(lang + ' a rematch conflict displays the reserved terms before resuming', async t => {
    const match = { kind: 'bot', botId: 'tug', botElo: 1400, rated: true, id: crypto.randomUUID() };
    const p = await page(t, lang, { match });
    await p.press('resume');
    const ws = p.sockets[0];
    ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
    p.snap.match = null;
    p.snap.recent = [{ matchId: match.id, botId: 'tug', result: 'win', rated: true, delta: 10 }];
    ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'horn', winner: 0 }) });
    await flush();
    t.mock.timers.tick(1000);
    p.network.staleChallenge = true;
    p.snap.match = { ...match, id: crypto.randomUUID(), botVersion: 'reserved-policy', k: 16, day: 1 };
    await p.press('bot-rematch');
    const termsText = p.get('rematch-terms').textContent;
    assert.ok(termsText.includes(words.offerChanged));
    assert.ok(termsText.includes(words.reservedTerms.replace('{k}', '16').replace('{date}', '1970-01-02').replace('{version}', 'reserved-policy')));
    assert.equal(p.get('bot-rematch').textContent, words.resume);
    assert.equal(p.sockets.length, 1);
    await p.press('bot-rematch');
    assert.equal(p.sockets.length, 2);
  });

  test(lang + ' a void has no rating claim and disabling Bot tips hides the horn counter', async t => {
    const match = { kind: 'bot', botId: 'rival', botElo: 1600, rated: true, id: crypto.randomUUID() };
    const p = await page(t, lang, { match, saved: { 'haul:set:botTips': 'off' } });
    const voidRow = { ...match, matchId: match.id, reason: 'void', result: 'void', delta: 0 };
    p.snap.recent = [voidRow];
    await p.poll();
    assert.ok(!p.get('results').children[0].textContent.includes(words.counts));
    await p.press('resume');
    const ws = p.sockets[0];
    ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
    p.snap.match = null;
    p.snap.recent = [{ ...voidRow, result: 'loss', reason: 'horn', rated: false, unratedReason: 'range' }];
    ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'horn', winner: 1 }) });
    await flush();
    assert.equal(p.get('match-cue').hidden, true);
    assert.equal(p.get('settled-rating').textContent, words.range);
  });

  for (const home of ['climb', 'doors', 'arena']) {
    test(lang + ' ' + home + ' fresh, queue, practice, offer, invite and retry', async t => {
      const p = await page(t, lang, { home });
      const check = (...keys) => assert.deepEqual(p.actions(), keys.map(k => words[k]).sort());
      assert.ok(p.get('ranked').visible);
      assert.ok(p.get('your-rating').visible);
      assert.deepEqual(p.calls, [['GET', 'status'], ['GET', 'board']]);
      assert.equal(p.get('duels').dataset.home, home);
      assert.equal(Number(p.get('rating').textContent), 1500);
      assert.equal(p.get('rank-label').textContent, words.provisionalCount.replace('{n}', '0').replace('{total}', '5'));
      assert.equal(p.get('next-bot').visible, home === 'climb');
      assert.equal(p.get('pick-bot').visible, home === 'doors');
      assert.equal(p.get('preview').visible, home === 'arena');
      assert.equal(p.get('ranked').parent, p.get('main-actions'));
      assert.equal(p.get('casual'), undefined);
      if (home === 'climb') assert.equal(p.get('published-rank').textContent, words.unpublished);
      if (home === 'doors') p.press('pick-bot');
      if (home === 'arena') assert.equal(p.get('tab-bots')['aria-expanded'], 'true');
      assert.ok(p.get('bot-ladder').visible);
      const ladder = p.get('bot-list').children;
      const position = ladder.findIndex(row => row.className === 'ladder-player');
      assert.deepEqual(ladder.slice(0, position).map(row => row.dataset.bot),
        BOT_ANCHORS.bots.filter(bot => bot.elo <= 1500).map(bot => bot.id));
      assert.deepEqual(ladder.slice(position + 1).map(row => row.dataset.bot),
        BOT_ANCHORS.bots.filter(bot => bot.elo > 1500).map(bot => bot.id));
      // A guest with no finished game starts with Coach (unrated); "Learn with Coach" would repeat it on Climb.
      assert.equal(ladder.find(row => row.className === 'next').dataset.bot, 'practice');
      if (home === 'climb') assert.ok(p.get('next-bot').textContent.includes(words['name-practice']));
      if (home === 'climb') assert.ok(p.get('next-bot').textContent.includes(words.unrated));
      assert.equal(p.get('solo').visible, home !== 'climb');
      await p.press('ranked');
      assert.deepEqual(p.calls.slice(-2), [['POST', 'guest'], ['POST', 'join']]);
      check('whileWaiting', 'leaveQueue');
      assert.equal(p.get('feedback').textContent, words.searching.replace('{elapsed}', '0:00'));
      p.snap.botOffered = true;
      await p.poll();
      check('whileWaiting', 'leaveQueue'); // A legacy boolean alone is not an offer.
      assert.equal(p.get('bot-offer').hidden, true);
      p.press('queue-practice');
      const frame = p.get('queue-game').children[0];
      assert.equal(new URL(frame.src).searchParams.get('queued'), '1');
      for (let i = 0; i < 2; i++) {
        await p.poll();
        check('stop', 'leaveQueue');
        const visibleLines = ['p', 'div', 'label', 'strong', 'span'].flatMap(tag => p.get('play-card').querySelectorAll(tag))
          .filter(el => el.visible && el.textContent.trim());
        assert.deepEqual(visibleLines.map(el => el.textContent), [words.practicing]);
        assert.deepEqual(p.get('queue-game').children, [frame]);
      }
      p.network.fail = true;
      await p.poll();
      check('stop', 'leaveQueue');
      assert.equal(p.get('feedback').textContent, words.queueReconnecting);
      assert.equal(p.get('cancel-queue').disabled, true);
      assert.equal(p.get('queue-practice').disabled, false);
      assert.deepEqual(p.get('queue-game').children, [frame]);
      p.network.fail = false;
      await p.poll();
      check('stop', 'leaveQueue');
      assert.equal(p.get('cancel-queue').disabled, false);
      assert.equal(p.get('feedback').textContent, words.practicing);
      assert.deepEqual(p.get('queue-game').children, [frame]);
      p.snap.waitMs = 67000;
      await p.poll();
      p.press('queue-practice');
      check('whileWaiting', 'leaveQueue');
      assert.equal(p.get('feedback').textContent, words.searching.replace('{elapsed}', '1:07'));
      assert.equal(p.calls.some(([_, action]) => action === 'cancel'), false);
      p.press('queue-practice');
      assert.equal(new URL(p.get('queue-game').children[0].src).searchParams.get('queued'), '1');
      p.press('queue-practice');
      p.snap.offer = { ...p.snap.bots[2], rated: false, reason: 'bot-cap', k: 0 };
      await p.poll();
      assert.equal(p.get('bot-offer').hidden, false);
      await p.press('fallback');
      assert.deepEqual(p.calls.at(-1), ['POST', 'fallback']);
      assert.ok(p.get('ranked').visible);
      assert.ok(p.get('your-rating').visible);
      assert.ok(p.get('invite-host').visible);
      await p.press('invite-host');
      check('share', 'cancelInvite');
      assert.match(p.get('invite-url').value, /\/haul\/\?src=friend#invite=/, 'the invite counts as a friend\'s link');
      p.network.fail = true;
      await p.poll();
      check('retry');
      assert.equal(p.get('feedback').textContent, words.offline);
      p.network.fail = false;
      await p.press('reload');
      check('share', 'cancelInvite');
      await p.press('cancel-invite');
      assert.ok(p.get('ranked').visible);
      assert.ok(p.get('your-rating').visible);
    });

    test(lang + ' ' + home + ' incoming invite shows accept and dismiss, and dismiss restores idle', async t => {
      const p = await page(t, lang, { home, incoming: true });
      assert.deepEqual(p.actions(), [words.accept, words.dismiss].sort());
      assert.equal(p.get('feedback').textContent, words.incoming);
      p.press('dismiss');
      assert.ok(p.get('ranked').visible);
      assert.equal(location.hash, '');
    });

    test(lang + ' ' + home + ' assigned, live and finished duel render only their own actions', async t => {
      const p = await page(t, lang, { home, match: { kind: 'ranked', opponent: 'Clover', id: crypto.randomUUID() } });
      assert.deepEqual(p.actions(), [words.resume]);
      await p.press('resume');
      assert.equal(p.get('duels').hidden, true);
      const game = p.doc.querySelector('main.game');
      const gameButtons = () => game.querySelectorAll('button').filter(el => el.visible).map(el => el.id).sort();
      assert.deepEqual(gameButtons(), ['grip', 'language', 'rush']);
      assert.deepEqual(game.querySelectorAll('a').filter(el => el.visible).map(el => el.id), ['back']);
      const link = p.get('back');
      assert.equal(link.textContent, words.leave);
      assert.equal(p.get('match-state').textContent, words.waiting);
      const ws = p.sockets.at(-1);
      ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'ranked' }) });
      ws.onmessage({ data: JSON.stringify({ kind: 'reconnecting', remainingMs: 11000 }) });
      assert.equal(p.get('match-state').textContent, words.opponentAway.replace('{name}', 'Clover').replace('{seconds}', '11'));
      t.mock.timers.tick(1000);
      assert.equal(p.get('match-state').textContent, words.opponentAway.replace('{name}', 'Clover').replace('{seconds}', '10'));
      ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'forfeit', winner: 0 }) });
      assert.deepEqual(gameButtons(), ['language']);
      assert.equal(link.textContent, words.back);
      assert.equal(p.get('match-state').textContent, words.forfeit + ' · ' + words.won);
      const other = lang === 'tr' ? 'en' : 'tr';
      p.doc.documentElement.lang = other;
      p.events.dispatchEvent(new Event('haul-language'));
      assert.deepEqual(game.querySelectorAll('a').filter(el => el.visible).map(el => el.textContent), [tables[other].back]);
    });
  }
}

test('an assigned rival replaces embedded practice after polling a restored ticket', async t => {
  const p = await page(t, 'en', { reloadQueue: true });
  p.press('queue-practice');
  p.snap.queued = false;
  p.snap.match = { kind: 'ranked', id: crypto.randomUUID() };
  await p.poll();
  assert.deepEqual(p.get('queue-game').children, []);
  assert.equal(p.sockets.length, 1);
  assert.equal(p.get('duels').hidden, true);
});

test('F2: a tab that only sees another tab\'s queue shows Resume and does not take the seat', async t => {
  const p = await page(t, 'en', { reloadQueue: true });
  p.snap.queued = false;
  p.snap.match = { kind: 'ranked', id: crypto.randomUUID() };
  await p.poll();
  assert.equal(p.sockets.length, 0);
  assert.deepEqual(p.actions(), [tables.en.resume]);
  await p.press('resume');
  assert.equal(p.sockets.length, 1, 'an explicit Resume still enters');
});

test('F2: pressing Play marks only this tab as the one that follows the queue', async t => {
  const session = new Map();
  const p = await page(t, 'en', { session });
  await p.press('ranked');
  assert.equal(session.get('haul:lobby-follow'), '1');
  await p.press('cancel-queue');
  assert.equal(session.has('haul:lobby-follow'), false);
  assert.deepEqual(p.bodies.at(-1), ['cancel', { queue: true }]);
});

test('F2: the tab that queued still enters by itself after a reload', async t => {
  const p = await page(t, 'en', { reloadQueue: true, session: new Map([['haul:lobby-follow', '1']]) });
  p.snap.queued = false;
  p.snap.match = { kind: 'ranked', id: crypto.randomUUID() };
  await p.poll();
  assert.equal(p.sockets.length, 1);
});

test('F5: a first-time tab reuses the guest another tab just made instead of making a second', async t => {
  const p = await page(t, 'en');
  assert.deepEqual(p.calls, [['GET', 'status'], ['GET', 'board']]);
  p.network.guest = true; // another tab finished enrolling; this browser now has its cookie
  await p.press('ranked');
  assert.deepEqual(p.calls.slice(2), [['GET', 'status'], ['POST', 'join']]);
});

test('a profile response cannot open a bot match reserved on another tab', async t => {
  const p = await page(t, 'en', { reloadQueue: true });
  p.snap.queued = false;
  p.snap.match = { kind: 'bot', botId: 'rival', botElo: 1600, rated: true, id: crypto.randomUUID() };
  p.get('alias').value = 'Clover';
  p.get('profile').onsubmit({ preventDefault() {} });
  await flush();
  assert.equal(p.sockets.length, 0);
  assert.deepEqual(p.actions(), [tables.en.resume]);
});

test('an unavailable ranked service leaves Coach available and restores the Arena ladder on retry', async t => {
  const p = await page(t, 'en', { home: 'arena', offline: true });
  assert.ok(p.get('solo').visible && p.get('reload').visible);
  assert.equal(p.get('tab-bots').visible, false);
  p.press('solo');
  const url = new URL(p.get('solo').href);
  assert.equal(url.pathname, '/haul/play/');
  assert.equal(url.searchParams.get('mode'), 'practice');
  assert.equal(p.get('feedback').textContent, tables.en.offline);
  p.network.fail = false;
  await p.press('reload');
  assert.deepEqual(p.calls, [['GET', 'status'], ['GET', 'board']]);
  assert.ok(p.get('ranked').visible && p.get('invite-host').visible);
  assert.equal(p.get('tab-bots')['aria-expanded'], 'true');
  assert.ok(p.get('bot-ladder').visible);
});

test('a budget refusal offers local Coach and stops the Arena queue', async t => {
  const p = await page(t, 'en', { home: 'arena', now: Date.parse('2026-12-22T12:00:00Z') });
  p.network.budget = { error: 'budget-day', until: Date.UTC(2026, 11, 23) };
  await p.press('ranked');
  await p.poll();
  assert.deepEqual(p.calls.at(-1), ['POST', 'join']);
  assert.equal(p.get('feedback').textContent, 'Tables are full for today. Come back tomorrow.');
  p.press('lobby-language');
  assert.equal(p.get('feedback').textContent, 'Bugün için tüm masalar dolu. Yarın tekrar gel.');
  assert.deepEqual(p.actions(), [tables.tr.solo]);
  p.press('solo');
  assert.equal(new URL(p.get('solo').href).searchParams.get('mode'), 'practice');
});

test('a closed Arena lobby polls once at UTC midnight and restores matching without a reload', async t => {
  const p = await page(t, 'en', { now: Date.parse('2026-12-22T23:59:55Z') });
  p.network.budget = { error: 'budget-day', until: Date.UTC(2026, 11, 23) };
  await p.press('ranked');
  const count = p.calls.length;
  t.mock.timers.tick(4999);
  await flush();
  assert.equal(p.calls.length, count);
  assert.equal(p.get('ranked').visible, false);
  p.network.budget = null;
  t.mock.timers.tick(1);
  await flush();
  await p.poll();
  assert.deepEqual(p.calls.slice(count), [['GET', 'status']]);
  assert.equal(p.get('feedback').textContent, '');
  assert.ok(p.get('ranked').visible);
  await p.press('ranked');
  assert.ok(p.get('cancel-queue').visible);
});

test('a month closure longer than the maximum browser timer refreshes once at the server expiry', async t => {
  const now = Date.UTC(2026, 11, 2), until = Date.UTC(2027, 0, 1);
  const p = await page(t, 'en', { now });
  p.network.budget = { error: 'budget-month', until };
  await p.press('ranked');
  const count = p.calls.length;
  for (const at of [Date.UTC(2026, 11, 3), now + 2_147_483_647, until - 1]) {
    t.mock.timers.tick(at - Date.now());
    await flush();
    assert.equal(p.calls.length, count);
    assert.equal(p.get('ranked').visible, false);
  }
  t.mock.timers.tick(1);
  await p.poll();
  assert.deepEqual(p.calls.slice(count), [['GET', 'status']]);
  assert.ok(p.get('ranked').visible);
});

test('a refusal arriving 50 ms after midnight asks for status once, even if the answer is stale too', async t => {
  const until = Date.UTC(2026, 11, 23);
  const p = await page(t, 'en', { now: until + 50 });
  p.network.budget = { error: 'budget-day', until };
  await p.press('new-guest');
  Object.assign(p.snap, { budgetReason: 'budget-day', until, queued: true });
  const count = p.calls.length;
  await p.press('ranked');
  await p.poll();
  await p.poll();
  assert.deepEqual(p.calls.slice(count), [['POST', 'join'], ['GET', 'status']]);
  assert.ok(p.get('ranked').visible);
  assert.equal(p.get('feedback').textContent, '');
});

test('the queue stops polling at closure and leaves the local game running', async t => {
  const p = await page(t, 'tr', { reloadQueue: true, now: Date.parse('2026-12-22T12:00:00Z') });
  p.press('queue-practice');
  const frame = p.get('queue-game').children[0];
  p.snap.budgetReason = 'budget-month';
  p.snap.until = Date.UTC(2027, 0, 1);
  await p.poll();
  const count = p.calls.length;
  await p.poll();
  assert.equal(p.calls.length, count);
  assert.equal(p.get('feedback').textContent, 'Şimdilik tüm masalar dolu. Başka bir gün tekrar gel.');
  assert.ok(frame.visible);
  p.press('queue-practice');
  assert.deepEqual(p.actions(), [tables.tr.solo]);
});

test('a refresh after the queue ticket expires preserves Coach until the player stops it', async t => {
  const until = Date.UTC(2027, 0, 1);
  const p = await page(t, 'en', { reloadQueue: true, now: until - 60_000 });
  p.press('queue-practice');
  const frame = p.get('queue-game').children[0];
  Object.assign(p.snap, { budgetReason: 'budget-month', until });
  await p.poll();
  Object.assign(p.snap, { budgetReason: null, until: null, queued: false });
  const count = p.calls.length;
  t.mock.timers.tick(until - Date.now());
  await p.poll();
  assert.deepEqual(p.calls.slice(count), [['GET', 'status']]);
  assert.equal(p.get('queue-game').children[0], frame);
  assert.ok(frame.visible);
  assert.equal(p.get('feedback').textContent, tables.en.leftQueue);
  assert.deepEqual(p.actions(), [tables.en.stop]);
  p.press('queue-practice');
  assert.ok(p.get('ranked').visible);
});

test('a budget close on a ranked socket is final', async t => {
  const p = await page(t, 'en', { match: { kind: 'ranked', id: crypto.randomUUID() } });
  await p.press('resume');
  p.sockets[0].onclose({ code: 4030, reason: JSON.stringify({ reason: 'budget-month', until: Date.now() + 60000 }) });
  await p.poll();
  assert.equal(p.sockets.length, 1);
  assert.equal(p.get('match-state').textContent, 'Tables are full for now. Check back another day.');
  assert.ok(p.get('back').visible);
});

test('a stale socket refusal retries the reserved seat once', t => {
  const { sockets, faults } = transport(t);
  const refusal = { code: 4030, reason: JSON.stringify({ reason: 'budget-day', until: Date.now() - 50 }) };
  sockets[0].onclose(refusal);
  assert.equal(sockets.length, 2);
  sockets[1].onclose(refusal);
  t.mock.timers.tick(30_000);
  assert.equal(sockets.length, 2);
  assert.deepEqual(faults, [4030]);
});

test('a refused bot rematch keeps the result and refreshes the offer once at expiry', async t => {
  const match = { kind: 'bot', botId: 'tug', botElo: 1400, rated: true, id: crypto.randomUUID() };
  const p = await page(t, 'en', { match });
  await p.press('resume');
  const ws = p.sockets[0];
  ws.onmessage({ data: JSON.stringify({ kind: 'welcome', seat: 0, mode: 'practice' }) });
  p.snap.match = null;
  p.snap.recent = [{ matchId: match.id, botId: 'tug', result: 'win', rated: true, delta: 11 }];
  ws.onmessage({ data: JSON.stringify({ kind: 'result', reason: 'horn', winner: 0 }) });
  await p.poll();
  p.network.budget = { error: 'budget-day', until: Date.now() + 60_000 };
  await p.press('bot-rematch');
  assert.equal(p.get('settled-rating').textContent, '+11 Elo');
  assert.equal(p.get('rematch-terms').textContent, tables.en['budget-day']);
  assert.equal(p.get('bot-rematch').hidden, true);
  const count = p.calls.length;
  t.mock.timers.tick(59_999);
  await flush();
  assert.equal(p.calls.length, count);
  p.network.budget = null;
  t.mock.timers.tick(1);
  await flush();
  assert.deepEqual(p.calls.slice(count), [['GET', 'status']]);
  assert.equal(p.get('settled-rating').textContent, '+11 Elo');
  assert.equal(p.get('bot-rematch').hidden, false);
  assert.equal(p.get('bot-rematch').disabled, false);
  assert.equal(p.get('bot-rematch').textContent, tables.en.rematch);
  assert.equal(p.sockets.length, 1);
});

test('Arena Play accepts one rated fallback using the current offer terms', async t => {
  const p = await page(t, 'en', { home: 'arena' });
  await p.press('ranked');
  p.snap.waitMs = 14000;
  await p.poll();
  assert.equal(p.calls.some(([, action]) => action === 'fallback'), false);
  p.press('queue-practice');
  p.snap.waitMs = 15000;
  p.snap.offer = p.snap.bots[3];
  await p.poll();
  assert.equal(p.calls.some(([, action]) => action === 'fallback'), false);
  p.press('queue-practice');
  await p.poll();
  const { id, version, elo, rated, k, day } = p.snap.offer;
  assert.deepEqual(p.bodies.filter(([action]) => action === 'fallback'), [
    ['fallback', { id, version, elo, rated, k, day }],
  ]);
});

test('a restored Arena queue waits for the player to accept its offer', async t => {
  const p = await page(t, 'en', { home: 'arena', reloadQueue: true });
  p.snap.offer = p.snap.bots[3];
  p.snap.waitMs = 15000;
  await p.poll();
  assert.ok(p.get('fallback').visible);
  assert.equal(p.calls.some(([, action]) => action === 'fallback'), false);
});

test('the solo Coach link starts practice, and a guest\'s Coach ladder button still reserves its match', async t => {
  const p = await page(t, 'tr', { bots: BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { day: 20785 })) });
  await p.press('solo');
  assert.equal(new URL(p.get('solo').href).pathname, '/haul/play/');
  assert.equal(new URL(p.get('solo').href).searchParams.get('mode'), 'practice');
  assert.deepEqual(p.bodies, []);
  const coach = p.botRows().find(row => row.dataset.bot === 'practice');
  await coach.querySelector('button').onclick();
  assert.deepEqual(p.bodies.at(-1), ['challenge', {
    id: 'practice', version: BOT_ANCHORS.version, elo: p.snap.bots[0].elo, rated: false, k: 0, day: 20785,
  }]);
});

test('changing the home setting updates the page, saved preference and screenshot URL', async t => {
  const saved = {};
  const p = await page(t, 'tr', { home: 'doors', saved });
  p.press('tab-options');
  const homeRow = p.get('lobby-settings').children.find(row => row.dataset.setting === 'home');
  const arena = homeRow.children.find(button => button.dataset.value === 'arena');
  assert.ok(arena.visible);
  arena.onclick();
  assert.equal(saved['haul:set:home'], 'arena');
  assert.equal(location.searchParams.get('home'), 'arena');
  assert.equal(p.get('duels').dataset.home, 'arena');
  assert.ok(p.get('preview').visible);
  assert.equal(sessionStorage.getItem('haul:pending-home'), 'climb');
});

test('an invalid screenshot parameter preserves the saved home choice', async t => {
  const p = await page(t, 'en', { home: 'wrong', saved: { 'haul:set:home': 'doors' } });
  assert.equal(p.get('duels').dataset.home, 'doors');
  assert.ok(p.get('pick-bot').visible);
});

test('the recommended challenge advances on wins and offers the strongest unlocked rematch', async t => {
  const p = await page(t, 'en');
  p.snap.profile.finishedGames = 1; // one Coach game: past the fresh-guest Coach button
  const rating = p.snap.bots.find(bot => bot.id === 'rival').unlockElo;
  p.snap.profile.rating = rating;
  for (const [wins, marshalUnlocked, expected] of [
    [0, false, 'pollen'], [1, false, 'tug'], [2, false, 'tempo'], [3, false, 'rival'],
    [4, false, 'rival'], [4, true, 'marshal'], [5, true, 'marshal'],
  ]) {
    p.snap.bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, {
      rating, won: i > 0 && i <= wins, earned: marshalUnlocked && i === 5, used: 3, day: 20785,
    }));
    p.network.guest = true;
    await p.press('reload');
    assert.equal(p.botRows().find(row => row.className === 'next').dataset.bot, expected);
    assert.ok(p.get('next-bot').textContent.includes(tables.en['name-' + expected]));
    await p.press('next-bot');
    const [action, terms] = p.bodies.at(-1);
    assert.deepEqual([action, terms.id, terms.rated], ['challenge', expected, false]);
  }
});

test('the ladder and result history reveal exactly the defeated bot', async t => {
  const bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { won: i === 2 }));
  const p = await page(t, 'en', { bots });
  p.snap.recent = ['pollen', 'tug'].map(botId => ({ kind: 'bot', botId, result: 'loss', reason: 'horn', rated: false }));
  await p.press('reload');
  const [coach, pollen, tug] = p.botRows();
  assert.ok(coach.querySelector('p').textContent.includes(tables.en['line-practice']));
  assert.equal(pollen.querySelector('p').textContent, tables.en.hiddenHabit);
  assert.equal(tug.querySelector('p').textContent, tables.en['line-tug']);
  assert.ok(tug.querySelector('strong').textContent.includes(tables.en.passed));
  const history = p.get('results').children;
  assert.ok(!history[0].textContent.includes(tables.en['cue-pollen']));
  assert.ok(history[1].textContent.includes(tables.en['cue-tug']));
});

for (const lang of ['en', 'tr']) {
  test(lang + ' a brand-new guest sees one button that starts the Coach match; skip or one game shows the home', async t => {
    const saved = {};
    const p = await page(t, lang, { first: '', saved });
    assert.ok(p.get('first-play').visible);
    assert.equal(p.get('first-play').textContent, tables[lang].firstPlay);
    assert.ok(p.get('first-goal').visible);
    assert.ok(p.get('first-skip').visible);
    for (const id of ['next-bot', 'ranked', 'pick-bot', 'solo']) assert.equal(p.get(id).visible, false, id);
    await p.press('first-play');
    assert.equal(location.pathname, '/haul/play/');
    assert.equal(location.searchParams.get('mode'), 'practice');
    assert.equal(location.searchParams.get('lang'), lang);
    assert.deepEqual(p.bodies, []);
    location.pathname = '/haul/';
    saved['haul:finished-casual'] = '1';
    await p.press('reload');
    assert.equal(p.get('first-play').visible, false);
    assert.ok(p.get('next-bot').visible);
  });
  test(lang + ' a brand-new guest can skip the first-visit button to the full home', async t => {
    const q = await page(t, lang, { first: '' });
    await q.press('first-skip');
    assert.equal(q.get('first-play').visible, false);
    assert.ok(q.get('ranked').visible);
  });
  test(lang + ' a brand-new guest who arrives by an invite sees the invite, not the first-visit button', async t => {
    const p = await page(t, lang, { first: '', incoming: true });
    assert.equal(p.get('first-play').visible, false);
  });
}

test('a fresh guest\'s main button is the unrated Coach match; one finished game moves it to Pollen', async t => {
  const p = await page(t, 'en');
  assert.ok(p.get('next-bot').visible);
  assert.ok(p.get('next-bot').textContent.includes(tables.en['name-practice']));
  assert.equal(p.get('solo').visible, false);
  p.network.guest = true;
  await p.press('reload');
  await p.press('next-bot');
  const [action, terms] = p.bodies.at(-1);
  assert.deepEqual([action, terms.id, terms.rated], ['challenge', 'practice', false]);
  p.snap.match = null;
  p.snap.profile.finishedGames = 1;
  p.snap.recent = [{ kind: 'bot', botId: 'practice', result: 'win', reason: 'horn', rated: false }];
  await p.press('reload');
  assert.ok(p.get('next-bot').textContent.includes(tables.en['name-pollen']));
  assert.ok(p.get('solo').visible);
});

test('a provisional label never claims the full count while the server says provisional', async t => {
  const p = await page(t, 'en');
  Object.assign(p.snap.profile, { games: 2, botGames: 4, provisional: true });
  p.network.guest = true;
  await p.press('reload');
  assert.equal(p.get('rank-label').textContent, tables.en.provisionalCount.replace('{n}', '4').replace('{total}', '5'));
  Object.assign(p.snap.profile, { horns: 0 }); // F13: four forfeits and no horn
  await p.press('reload');
  assert.equal(p.get('rank-label').textContent, tables.en.provisionalCount.replace('{n}', '0').replace('{total}', '5'));
  p.snap.profile.provisional = false;
  await p.press('reload');
  assert.equal(p.get('rank-label').textContent, tables.en.established);
});

test('a Rival loss shows the counter for its table: far sugar or near sugar', async t => {
  const bots = BOT_ANCHORS.bots.map((_, i) => botListing(BOT_ANCHORS, i, { won: i === 4, testerUnlock: i === 4 }));
  const p = await page(t, 'en', { bots });
  p.snap.recent = ['short-haul', 'short-sugar'].map(layout => ({ kind: 'bot', botId: 'rival', layout, result: 'loss', reason: 'horn', rated: false }));
  await p.press('reload');
  const [far, near] = p.get('results').children;
  assert.ok(far.textContent.includes(tables.en['cue-rival']));
  assert.ok(near.textContent.includes(tables.en['cue-rival-short-sugar']));
  assert.ok(!near.textContent.includes(tables.en['cue-rival'] ));
});
// Turnstile at guest creation: a stand-in for Cloudflare's widget answers with a fixed token or an error.
function fakeTurnstile(answer) {
  const rendered = [];
  return { rendered, render(container, options) {
    rendered.push({ container, options });
    queueMicrotask(() => answer === 'error' ? options['error-callback']('300030') : options.callback(answer));
    return 'widget-' + rendered.length;
  }, remove() {} };
}

test('a new guest passes the human check once, with the sitekey the Arena sent', async t => {
  const turnstile = fakeTurnstile('pass');
  const p = await page(t, 'en', { turnstile });
  await p.press('new-guest');
  await flush();
  assert.deepEqual(p.network.tokens, [null, 'pass']);
  assert.equal(turnstile.rendered.length, 1);
  const { container, options } = turnstile.rendered[0];
  assert.equal(container, p.get('human-check'));
  assert.deepEqual([options.sitekey, options.action, options.appearance], ['site-key', 'haul-guest', 'interaction-only']);
  assert.equal(container.hidden, true, 'the widget box closes after the check');
  assert.equal(p.get('new-guest').hidden, true);
  await p.press('ranked');
  assert.equal(turnstile.rendered.length, 1, 'an existing guest is not checked again');
});

for (const [answer, key] of [['error', 'humanCheck'], ['wrong', 'humanCheck']]) {
  test(`a human check that ends in ${answer} shows a message and leaves the guest button ready`, async t => {
    const turnstile = fakeTurnstile(answer);
    const p = await page(t, 'en', { turnstile });
    await p.press('new-guest');
    await flush();
    assert.equal(p.get('feedback').textContent, tables.en[key]);
    assert.equal(p.network.guest, false);
    assert.equal(p.get('new-guest').hidden, false);
    assert.equal(p.get('new-guest').disabled, false);
    await p.press('new-guest');
    await flush();
    assert.equal(turnstile.rendered.length, 2, 'a retry renders a fresh widget for a fresh token');
  });
}

// A widget that never answers: it asks for a hand, or draws nothing at all.
function silentTurnstile(asks) {
  const rendered = [], removed = [];
  return { rendered, removed, render(container, options) {
    rendered.push(options);
    if (asks) queueMicrotask(() => options['before-interactive-callback']());
    return rendered.length;
  }, remove(id) { removed.push(id); } };
}
const guestCalls = p => p.calls.filter(([, action]) => action === 'guest').length;

for (const [lang, words] of Object.entries(tables)) {
  test(lang + ' Coach needs no guest and no human check, from the ladder and from the main button', async t => {
    const turnstile = silentTurnstile(true);
    const p = await page(t, lang, { turnstile });
    const coach = p.botRows()[0].querySelector('button');
    for (const press of [() => coach.onclick(), () => p.press('next-bot')]) {
      globalThis.location.href = 'https://example.org/haul/';
      await press();
      await flush();
      const url = new URL(globalThis.location.href);
      assert.equal(url.pathname + '?mode=' + url.searchParams.get('mode'), '/haul/play/?mode=practice');
    }
    assert.equal(guestCalls(p), 0);
    assert.equal(turnstile.rendered.length, 0);
    const line = () => p.botRows()[0].querySelector('p').textContent;
    assert.equal(line(), words['line-practice']);
    localStorage.setItem('haul:coach-beaten', '1');
    await p.press('reload');
    assert.equal(line(), words['line-practice-2'], 'a beaten Coach names the second lesson');
    p.network.guest = true;
    await p.press('reload');
    assert.equal(line(), words['line-practice'], "a guest's row opens the Arena's Coach");
  });

  for (const asks of [true, false]) {
    test(`${lang} a check that ${asks ? 'waits for a hand' : 'stays empty'} offers Coach, a fresh check and Cancel`, async t => {
      const turnstile = silentTurnstile(asks);
      const p = await page(t, lang, { turnstile });
      assert.equal(p.get('human-ways').visible, false);
      const pressed = p.press('ranked');
      await flush();
      if (!asks) { t.mock.timers.tick(4000); await flush(); }
      assert.equal(p.get('human-ways').visible, true);
      assert.equal(p.get('feedback').textContent, words[asks ? 'humanCheckPrompt' : 'humanCheckSlow']);
      for (const id of ['human-coach', 'human-again', 'human-cancel']) assert.equal(p.get(id).disabled, false, id);
      assert.equal(p.get('ranked').disabled, true);

      await p.press('human-again');
      await flush();
      assert.equal(turnstile.rendered.length, 2);
      assert.deepEqual(turnstile.removed, [1]);
      p.press('lobby-language'); p.press('lobby-language');
      assert.equal(p.get('human-ways').visible, true, 'a redraw keeps the choices during a fresh check');

      await p.press('human-cancel');
      await pressed;
      await flush();
      assert.deepEqual(turnstile.removed, [1, 2]);
      assert.equal(p.get('human-check').hidden, true);
      assert.equal(p.get('human-ways').visible, false);
      assert.equal(p.get('feedback').textContent, words.humanCheckCancelled);
      assert.equal(p.get('ranked').disabled, false);
      assert.equal(p.network.guest, false);
      assert.ok(!p.calls.some(([, action]) => action === 'join'), 'no rated match without the check');
    });
  }
}

test('Coach stays reachable while the check waits', async t => {
  const p = await page(t, 'en', { turnstile: silentTurnstile(true) });
  const pressed = p.press('ranked');
  await flush();
  await p.press('human-coach');
  assert.equal(new URL(globalThis.location.href).searchParams.get('mode'), 'practice');
  await pressed;
  assert.equal(p.network.guest, false);
});

test('a check passed on the second try still leads to the rated queue', async t => {
  let tries = 0;
  const turnstile = { render(_, options) { if (++tries === 2) queueMicrotask(() => options.callback('pass')); return tries; }, remove() {} };
  const p = await page(t, 'en', { turnstile });
  const pressed = p.press('ranked');
  await flush();
  t.mock.timers.tick(4000); await flush();
  await p.press('human-again');
  await pressed;
  assert.equal(p.network.guest, true);
  assert.ok(p.calls.some(([, action]) => action === 'join'));
  assert.equal(p.get('human-ways').visible, false);
});

test('Cancel frees the lobby at once while a request hangs, and a late press cannot restart the check', async t => {
  const turnstile = silentTurnstile(true);
  const p = await page(t, 'en', { turnstile });
  const answer = globalThis.fetch;
  globalThis.fetch = (path, opts) => path.endsWith('/guest')
    ? new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(opts.signal.reason))) : answer(path, opts);
  const pressed = p.press('ranked');
  await flush();
  t.mock.timers.tick(4000); await flush();
  assert.equal(p.get('human-ways').visible, true);
  p.press('human-cancel');
  p.press('human-again');
  await pressed;
  assert.equal(turnstile.rendered.length, 0);
  assert.equal(p.get('human-ways').visible, false);
  assert.equal(p.get('ranked').disabled, false);
  assert.equal(p.network.guest, false);
});

test('Cancel leaves the line when another tab holds the guest lock', { skip: !globalThis.navigator?.locks }, async t => {
  const p = await page(t, 'en', { turnstile: silentTurnstile(true) });
  let release;
  const held = navigator.locks.request('haul:guest', () => new Promise(resolve => { release = resolve; }));
  await flush();
  const pressed = p.press('ranked');
  await flush();
  t.mock.timers.tick(4000); await flush();
  p.press('human-cancel');
  await pressed;
  assert.equal(p.get('ranked').disabled, false);
  assert.equal(guestCalls(p), 0);
  release(); await held; await flush();
  assert.equal(guestCalls(p), 0, 'the cancelled request never runs');
});

test('a browser without AbortSignal.any still gets a guest', async t => {
  const any = AbortSignal.any;
  delete AbortSignal.any;
  t.after(() => { AbortSignal.any = any; });
  const p = await page(t, 'en');
  await p.press('ranked');
  assert.equal(guestCalls(p), 1);
  assert.equal(p.network.guest, true);
});
