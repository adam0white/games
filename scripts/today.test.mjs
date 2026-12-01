// The /today/ page and the root page's Today row (experiments/today/): reading the dailies, the device's days, the live
// pulse (bots marked, names as text only), the community switches, and the Atom feed at /feed.xml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import registry from '../games.json' with { type: 'json' };
import { createHandler } from '../src/worker.mjs';
import { DAILIES, today, mergeDays, streak, weekCount, myBests, knownDays, dayBefore, utcDay } from '../experiments/today/dailies.js';
import { model, renderBoard, renderFeedItem, ago, BOARDS } from '../experiments/today/pulse.js';
import { renderFollow } from '../experiments/today/follow.js';
import { pickChips, stripLine } from '../experiments/today/strip.js';
import { atom, FEED_TYPE } from '../experiments/today/feed.js';
import { NEWS } from '../experiments/today/news.js';
import { TABLES } from '../experiments/today/words.js';
import { COMMUNITY } from '../experiments/kit/community.js';
import { gameName } from '../experiments/today/names.js';

// ---------- a stand-in document: enough for the render functions, and innerHTML throws ----------
class Text { constructor(s) { this.nodeType = 3; this.textContent = String(s); } }
class El {
  constructor(tag) { this.tagName = tag.toUpperCase(); this.childNodes = []; this.attrs = {}; this.className = ''; }
  set innerHTML(v) { throw new Error('innerHTML was set: ' + v); }
  get innerHTML() { throw new Error('innerHTML was read'); }
  set textContent(v) { this.childNodes = [new Text(v)]; }
  get textContent() { return this.childNodes.map(n => n.textContent).join(''); }
  append(...nodes) { for (const n of nodes) this.childNodes.push(typeof n === 'string' ? new Text(n) : n); }
  replaceChildren(...nodes) { this.childNodes = []; this.append(...nodes); }
  setAttribute(k, v) { this.attrs[k] = String(v); }
  getAttribute(k) { return this.attrs[k] ?? null; }
}
const doc = { createElement: tag => new El(tag), createTextNode: s => new Text(s) };
const all = node => [node, ...(node.childNodes ?? []).flatMap(all)];
const byClass = (node, cls) => all(node).filter(n => n.className?.split(' ').includes(cls));
const t = (key, vars) => { const s = TABLES.en[key] ?? key; return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s; };
const num = n => new Intl.NumberFormat('en').format(n);
const ctx = { t, num, name: game => t('b_' + game), lang: 'en', now: Date.parse('2026-11-30T12:00:00Z') };

const NASTY = '<img src=x onerror=alert(1)>';
const PULSE = {
  day: '2026-11-30',
  boards: [
    { game: 'lantern', today: 2, rows: [{ n: 'Rio', s: 300 }, { n: 'Drift bot', s: 900, b: 1 }, { n: 'Ana', s: 500 }, { n: 'B', s: 1 }, { n: 'C', s: 2 }, { n: 'D', s: 3 }] },
    { game: 'breath', today: 1, rows: [{ n: 'Old', s: 5 }] }, // a retired board: not shown
    { game: 'lantern-daily', daily: true, today: 3, rows: [{ n: 'Greedy bot', s: 2000, b: 1 }, { n: 'Mira', s: 1240 }, { n: NASTY, s: 40 }] },
    { game: 'sling', today: 4, rows: [{ n: 'Old', s: 990_000 }] }, // Sling's all-time board before 2026-11-30: not shown
    { game: 'sling-daily', daily: true, today: 0, rows: [] },
    null, { game: 'lantern', rows: 'nope' },
  ],
  feed: [
    { game: 'lantern-daily', n: 'Mira', s: 1240, t: Date.parse('2026-11-30T11:57:00Z') },
    { game: 'lantern-daily', n: 'Greedy bot', s: 2000, t: Date.parse('2026-11-30T11:58:00Z'), b: 1 },
    { game: 'matchmaker', n: 'X', s: 1, t: 1 }, { game: 'lantern', n: 7, s: 1, t: 2 }, 'junk',
  ],
};

test('the pulse model: known boards only, best first, five rows, bots flagged, the top named row is a person', () => {
  const m = model(PULSE);
  assert.deepEqual(m.boards.map(b => b.game), ['lantern-daily', 'sling-daily', 'lantern'], 'retired boards and repeats are left out, the dailies first');
  const lantern = m.boards.find(b => b.game === 'lantern');
  assert.deepEqual(lantern.rows.map(r => r.s), [900, 500, 300, 3, 2], 'sorted and cut to five');
  assert.deepEqual(lantern.rows.map(r => r.bot), [true, false, false, false, false], 'b: 1 and only b: 1 is a bot');
  assert.equal(m.people, 5, 'people today: the sum of each board’s count');
  assert.deepEqual(m.top, { game: 'lantern-daily', n: 'Mira', s: 1240, bot: false }, 'the named leader skips the bot above her');
  assert.deepEqual(m.feed.map(f => [f.n, f.bot]), [['Greedy bot', true], ['Mira', false]], 'newest first; unknown games and bad items dropped');
  for (const bad of [null, undefined, 'x', 7, [], { boards: 'x', feed: {} }]) assert.doesNotThrow(() => model(bad));
  assert.deepEqual(model(null).boards, []);
});

test('a board renders bots with a chip and other rows without, names as text', () => {
  const m = model(PULSE), daily = m.boards[0];
  const box = renderBoard(doc, daily, { ...ctx, mine: { 'lantern-daily': 640 } });
  const rows = byClass(box, 'row');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map(r => byClass(r, 'bot').length), [1, 0, 0], 'the bot chip is on the bot row only');
  assert.ok(rows[0].className.includes('is-bot') && !rows[1].className.includes('is-bot'), 'the bot row is styled apart');
  assert.equal(byClass(rows[0], 'bot')[0].textContent, 'bot');
  assert.deepEqual(rows.map(r => byClass(r, 'place')[0].textContent), ['', '1', '2'], 'people are numbered among people; a bot has no number');
  const nasty = byClass(rows[2], 'nm')[0];
  assert.equal(nasty.childNodes.length, 1); assert.equal(nasty.childNodes[0].nodeType, 3, 'a hostile name is one text node');
  assert.equal(nasty.textContent, NASTY);
  assert.equal(all(box).filter(n => n.tagName === 'IMG').length, 0, 'no element came from a name');
  assert.equal(byClass(box, 'mine')[0].textContent, 'Yours today: 640', 'this device’s own best sits beside the table');
  assert.equal(byClass(box, 'people')[0].textContent, '3 people today');
  const empty = renderBoard(doc, { ...m.boards.find(b => b.game === 'lantern'), rows: [] }, ctx);
  assert.equal(byClass(empty, 'empty')[0].textContent, 'Nobody here yet. Be the first.');
  // Sling's daily board: its bots carry the chip, and the person below them is number 1.
  const garden = renderBoard(doc, { ...m.boards.find(b => b.game === 'sling-daily'), rows: [{ n: 'Quick bot', s: 994_996, bot: true }, { n: 'Fern', s: 994_980, bot: false }] }, ctx);
  assert.deepEqual(byClass(garden, 'row').map(r => [byClass(r, 'place')[0].textContent, byClass(r, 'bot').length]), [['', 1], ['1', 0]]);
  const emptyDaily = renderBoard(doc, { ...daily, rows: [], today: 0 }, ctx);
  assert.match(byClass(emptyDaily, 'empty')[0].textContent, /Be the first today/);
});

test('a feed line says who set what where, and marks a bot', () => {
  const [bot, mira] = model(PULSE).feed;
  const a = renderFeedItem(doc, mira, ctx), b = renderFeedItem(doc, bot, ctx);
  assert.equal(a.textContent, "Mira set 1,240 on Lantern · Today's river · 3 min. ago");
  assert.equal(byClass(a, 'bot').length, 0);
  assert.equal(byClass(b, 'bot').length, 1); assert.ok(b.className.includes('is-bot'));
  assert.equal(ago(ctx.now - 30e3, ctx.now), 'now');
  assert.match(ago(ctx.now - 2 * 3600e3, ctx.now), /2 hr/);
});

test('the device days: kept, merged, counted', () => {
  const day = '2026-11-30';
  assert.equal(dayBefore(day), '2026-11-29'); assert.equal(dayBefore('2026-03-01'), '2026-02-28');
  assert.equal(streak([], day), 0);
  assert.equal(streak(['2026-11-30'], day), 1);
  assert.equal(streak(['2026-11-28', '2026-11-29'], day), 2, 'today still open: the run ending yesterday stands');
  assert.equal(streak(['2026-11-27', '2026-11-29', '2026-11-30'], day), 2, 'a gap ends the run');
  assert.equal(streak(['2026-12-01'], day), 1, 'a day ahead of the clock counts as today');
  assert.equal(weekCount(['2026-11-24', '2026-11-23', '2026-11-30', '2026-11-26'], day), 3, 'the last seven days only');
  assert.deepEqual(knownDays({ v: 1, days: ['2026-11-01', 'x', 3] }), ['2026-11-01']); assert.deepEqual(knownDays('junk'), []);
  const state = [{ zone: 'utc', days: ['2026-11-20', '2026-12-05'], done: false }, { zone: 'local', days: ['2026-11-21'], done: true }];
  assert.deepEqual(mergeDays(['2026-11-02'], state, day), ['2026-11-02', '2026-11-20', '2026-11-30'], 'UTC days from the games, today when done; local days and future days are not copied');
  assert.equal(mergeDays(Array.from({ length: 80 }, (_, i) => `2026-0${1 + (i % 9)}-${String(1 + (i % 28)).padStart(2, '0')}`), [], day).length <= 60, true);
});

test('each daily reads its game’s own save format', () => {
  const now = new Date('2026-11-30T23:30:00Z'), utc = '2026-11-30';
  const local = (() => { const d = now; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; })();
  const saves = {
    'lantern-daily': { d: utc, s: 812 },
    'grapevine-save': { v: 1, opened: 30, daily: { [local]: 2, '2026-11-01': 3 }, dailyLate: {} },
    'harvest-save': { v: 1, daily: { [utc]: 75, '2026-11-20': 40 } },
    'night-flock-2:daily': { date: utc, stars: 5 },
    'night-vine:garden': { v: 1, daily: { date: '2026-11-02', stars: 3 } },
    'sling-save': { v: 1, days: { '2026-11-20': { seeds: 3, seconds: 19, score: 840 }, [utc]: { seeds: 5, seconds: 31, score: 994_969 } } },
    'night-bells:daily': { v: 1, day: utc, plays: 0, best: 0, won: false, rings: 0, together: 0, misses: 0, peal: [] },
    'wild2-face-shift:daily': { v: 1, day: utc, best: 31 },
    'wild-pour:daily': { v: 1, day: '2026-11-29', off: 0, spilled: 2 },
    'lantern-best-endless': 4321,
  };
  const store = { json: k => (k in saves ? JSON.parse(JSON.stringify(saves[k])) : null) };
  const s = Object.fromEntries(today(store, now).map(d => [d.slug, d]));
  assert.deepEqual(Object.keys(s), DAILIES.map(d => d.slug));
  assert.deepEqual([s.lantern.done, s.lantern.best], [true, ['points', 812]]);
  assert.deepEqual([s.grapevine.done, s.grapevine.best, s.grapevine.locked], [true, ['stars', 2], false]);
  assert.deepEqual([s.harvest.done, s.harvest.best, s.harvest.days.length], [true, ['kept', 75], 2]);
  assert.deepEqual(s.flock.best, ['stars', 2], 'flock keeps stars as a bit mask: 5 is two stars');
  assert.equal(s.vine.done, false);
  assert.deepEqual([s.sling.done, s.sling.days], [true, ['2026-11-20', utc]]);
  assert.equal(s['night-bells'].done, false, 'a peal opened but not played is not done');
  assert.deepEqual(s['wild2-face-shift'].best, ['points', 31]);
  assert.deepEqual([s['wild-pour'].done, s['wild-pour'].days], [false, ['2026-11-29']]);
  assert.deepEqual(myBests(store, utc), { lantern: 4321, 'lantern-daily': 812, 'sling-daily': 994_969 });
  // A new player: nothing done, Grapevine locked; broken saves never throw.
  const empty = today({ json: () => null }, now);
  assert.ok(empty.every(d => !d.done && d.days.length === 0));
  assert.equal(empty.find(d => d.slug === 'grapevine').locked, true);
  const junk = today({ json: () => 'x' }, now); assert.ok(junk.every(d => !d.done));
  const thrower = today({ json: () => { throw new Error('blocked'); } }, now); assert.ok(thrower.every(d => !d.done));
  for (const d of DAILIES) { assert.ok(TABLES.en['d_' + d.slug] && TABLES.tr['d_' + d.slug], `${d.slug} has a name in both languages`); assert.notEqual(gameName(d.slug), d.slug, `${d.slug} is in a catalog`); }
  for (const game of Object.keys(BOARDS)) assert.ok(TABLES.en['b_' + game] && TABLES.tr['b_' + game], game);
});

test('the root page row: Lantern first, then played dailies, never a locked one; a line only with a pulse', () => {
  const st = [{ slug: 'lantern', days: [], locked: false }, { slug: 'grapevine', days: [], locked: true }, { slug: 'harvest', days: [], locked: false }, { slug: 'sling', days: ['2026-11-20'], locked: false }, { slug: 'flock', days: [], locked: false }];
  assert.deepEqual(pickChips(st).map(d => d.slug), ['lantern', 'sling', 'harvest']);
  assert.equal(stripLine(null, t, num), '');
  assert.equal(stripLine(model(PULSE), t, num), '5 people played today · leading: Mira 1,240');
  assert.equal(stripLine(model({ boards: [{ game: 'lantern-daily', today: 0, rows: [{ n: 'Greedy bot', s: 9, b: 1 }] }] }), t, num), '', 'a bot is never named as the leader');
});

test('the newsletter form and the Discord button are absent while off', () => {
  assert.deepEqual(COMMUNITY, { newsletter: false, discord: '' }, 'both off until the owner turns them on');
  assert.deepEqual(renderFollow(doc, t), [], 'off: nothing in the page at all');
  assert.deepEqual(renderFollow(doc, t, { newsletter: 'javascript:alert(1)', discord: 'http://x' }), [], 'only https addresses turn them on');
  const on = renderFollow(doc, t, { newsletter: 'https://example.com/join', discord: 'https://discord.gg/abc' });
  assert.deepEqual(on.map(n => n.tagName), ['FORM', 'A']);
  assert.equal(on[0].getAttribute('action'), 'https://example.com/join');
});

// A small well-formedness check (no XML library here): every tag closes in order, attributes are quoted, & is escaped.
function wellFormed(xml) {
  const body = xml.replace(/^<\?xml[^?]*\?>\s*/, '');
  const stack = [];
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:.-]*)((?:\s+[\w:.-]+="[^"<]*")*)\s*(\/?)>|<|&(?!(?:amp|lt|gt|quot|apos|#\d+);)/g)) {
    if (m[0] === '<') throw new Error('a stray <');
    if (m[0] === '&') throw new Error('an unescaped &');
    if (m[1]) { if (stack.pop() !== m[2]) throw new Error('closing ' + m[2] + ' out of order'); }
    else if (!m[4]) stack.push(m[2]);
  }
  if (stack.length) throw new Error('unclosed: ' + stack.join(', '));
  return true;
}

test('the feed is well-formed Atom with every news entry', () => {
  const xml = atom(NEWS);
  assert.ok(wellFormed(xml));
  assert.throws(() => wellFormed('<feed><a></feed>'), 'the checker catches a bad nesting');
  assert.throws(() => wellFormed('<feed>a & b</feed>'));
  assert.match(xml, /^<\?xml version="1.0" encoding="utf-8"\?>\n<feed xmlns="http:\/\/www.w3.org\/2005\/Atom"/);
  for (const tag of ['id', 'title', 'updated', 'author']) assert.match(xml, new RegExp(`\\n  <${tag}>`), `feed has <${tag}>`);
  const entries = [...xml.matchAll(/<entry>([\s\S]*?)<\/entry>/g)].map(m => m[1]);
  assert.equal(entries.length, NEWS.length);
  for (const e of entries) for (const tag of ['id', 'title', 'updated']) assert.match(e, new RegExp(`<${tag}>[^<]+</${tag}>`));
  assert.equal(new Set(NEWS.map(n => n.id)).size, NEWS.length, 'ids are unique');
  for (const n of NEWS) {
    assert.match(n.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/); assert.ok(n.at >= '2026-11-20', n.id);
    assert.match(n.href, /^\/[a-z0-9/?=&-]*$/); assert.ok(n.title.en && n.title.tr && n.text.en && n.text.tr, n.id);
  }
  assert.deepEqual(NEWS.map(n => n.at), [...NEWS.map(n => n.at)].sort().reverse(), 'news.js is newest first');
  assert.ok(wellFormed(atom([{ id: 'a&b', at: '2026-11-30T00:00:00Z', href: '/x/?a=1&b=2', title: { en: '<b> & "q"' }, text: { en: "it's" } }])), 'text is escaped');
});

test('/feed.xml is answered by the Worker as Atom, even though dist/ has no such file', async () => {
  const handler = createHandler(registry.games, [], ['all', 'today', 'lantern']);
  const env = { ASSETS: { fetch: () => new Response('asset', { status: 200 }) } };
  const res = await handler.fetch(new Request('https://play.adamwhite.work/feed.xml'), env);
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-type'), FEED_TYPE);
  assert.ok(wellFormed(await res.text()));
  assert.equal((await handler.fetch(new Request('https://play.adamwhite.work/feed.xml', { method: 'POST' }), env)).status, 405);
  assert.equal((await handler.fetch(new Request('https://play.adamwhite.work/other.xml'), env)).status, 404, 'other unknown top-level names still 404');
});

test('the today pages never write markup from data', () => {
  const dir = new URL('../experiments/today/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => f.endsWith('.js'))) assert.doesNotMatch(readFileSync(new URL(f, dir), 'utf8'), /\.(innerHTML|outerHTML)\s*=|insertAdjacentHTML|document\.write/, f);
  assert.equal(utcDay(new Date('2026-11-30T23:59:59Z')), '2026-11-30');
});
