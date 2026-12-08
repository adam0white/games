// The /today/ page and the root page's Today row (experiments/today/): reading the dailies (no streak, no day count), the live
// pulse (bots marked, names as text only), the community switches, and the Atom feed at /feed.xml.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import registry from '../games.json' with { type: 'json' };
import { createHandler } from '../src/worker.mjs';
import { DAILIES, today, myBests, dayBefore, utcDay, listDailies, utcDate, withLang } from '../experiments/today/dailies.js';
import { model, renderBoard, renderFeedItem, renderFeed, ago, BOARDS, botLabel, BOT_KEYS, parLine, scoreText } from '../experiments/today/pulse.js';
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
const tTr = (key, vars) => { const s = TABLES.tr[key] ?? TABLES.en[key] ?? key; return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s; };

const NASTY = '<img src=x onerror=alert(1)>';
const PULSE = {
  day: '2026-11-30', people: 5,
  boards: [
    { game: 'lantern', today: 2, rows: [{ n: 'Rio', s: 300 }, { n: 'Drift bot', s: 900, b: 1 }, { n: 'Ana', s: 500 }, { n: 'Bea', s: 1 }, { n: 'Cem', s: 2 }, { n: 'Deniz', s: 3 }] },
    { game: 'breath', today: 1, rows: [{ n: 'Old', s: 5 }] }, // a retired board: not shown
    { game: 'lantern-daily', daily: true, today: 3, rows: [{ n: 'Greedy bot', s: 2000, b: 1 }, { n: 'Mira', s: 1240 }, { n: NASTY, s: 40 }] },
    { game: 'sling', today: 4, rows: [{ n: 'Old', s: 990_000 }] }, // Sling's all-time board before 2026-11-30: not shown
    { game: 'sling-daily', daily: true, today: 0, rows: [] },
    null, { game: 'lantern', rows: 'nope' },
  ],
  feed: [
    { game: 'lantern-daily', n: 'Mira', s: 1240, t: Date.parse('2026-11-30T11:57:00Z') },
    { game: 'lantern-daily', n: 'Greedy bot', s: 2000, t: Date.parse('2026-11-30T11:58:00Z'), b: 1 },
    { game: 'matchmaker', n: 'Xan', s: 1, t: 1 }, { game: 'lantern', n: 7, s: 1, t: 2 }, 'junk',
  ],
};

test('the pulse model: known boards only, best first, five people, the bots apart as the par, the count from the server', () => {
  const m = model(PULSE);
  assert.deepEqual(m.boards.map(b => b.game), ['lantern-daily', 'sling-daily', 'lantern'], 'retired boards and repeats are left out, the dailies first');
  const lantern = m.boards.find(b => b.game === 'lantern');
  assert.deepEqual(lantern.rows.map(r => r.s), [500, 300, 3, 2, 1], 'five people, best first: the bot above them takes no row');
  assert.ok(lantern.rows.every(r => !r.bot)); assert.deepEqual(lantern.par, { n: 'Drift bot', s: 900, bot: true }, 'b: 1 marks the bot, kept as the par');
  assert.equal(m.people, 5, 'people today: the server’s distinct count, never a sum of boards');
  assert.deepEqual(m.boards.map(b => b.today), [3, 0, 0], 'a board’s count shows from 3 up');
  assert.deepEqual(m.top, { game: 'lantern-daily', s: 1240, bot: false }, 'the root page’s line: Today’s river’s best person, by score only');
  // A pulse from the old server (no people line, today counting bests): no count anywhere, rather than a wrong one.
  const old = model({ boards: [{ game: 'lantern', today: 4, rows: [] }, { game: 'sling-daily', today: 3, rows: [] }] });
  assert.equal(old.people, 0); assert.deepEqual(old.boards.map(b => b.today), [0, 0]);
  assert.equal(model({ ...PULSE, people: 2 }).people, 0, 'under 3: no count');
  assert.deepEqual(m.feed.map(f => [f.n, f.bot]), [['Greedy bot', true], ['Mira', false]], 'newest first; unknown games and bad items dropped');
  for (const bad of [null, undefined, 'x', 7, [], { boards: 'x', feed: {} }]) assert.doesNotThrow(() => model(bad));
  assert.deepEqual(model(null).boards, []);
});

test('a board lists people, and its bots as one marked par line; names as text', () => {
  const m = model(PULSE), daily = m.boards[0];
  const box = renderBoard(doc, daily, { ...ctx, mine: { 'lantern-daily': 640 } });
  const rows = byClass(box, 'row');
  assert.equal(rows.length, 2, 'the people only');
  assert.ok(rows.every(r => !byClass(r, 'bot').length), 'no bot in a person’s row');
  const par = byClass(box, 'par')[0];
  assert.equal(par.textContent, 'Par to beat: 2,000 · Greedy bot bot'); assert.equal(byClass(par, 'bot').length, 1, 'the par is marked as a bot');
  assert.deepEqual(rows.map(r => byClass(r, 'place')[0].textContent), ['1', '2'], 'people are numbered among people');
  const nasty = byClass(rows[1], 'nm')[0];
  assert.equal(nasty.childNodes.length, 1); assert.equal(nasty.childNodes[0].nodeType, 3, 'a hostile name is one text node');
  assert.equal(nasty.textContent, NASTY);
  assert.equal(all(box).filter(n => n.tagName === 'IMG').length, 0, 'no element came from a name');
  assert.equal(byClass(box, 'mine')[0].textContent, 'Yours today: 640', 'this device’s own best sits beside the table');
  assert.equal(byClass(box, 'people')[0].textContent, '3 people shared a score today');
  const empty = renderBoard(doc, { ...m.boards.find(b => b.game === 'lantern'), rows: [] }, ctx);
  assert.equal(byClass(empty, 'empty')[0].textContent, 'Open: share a score to put your name here.');
  // Sling's daily board: its bots are the marked par line, and the person below them is number 1.
  const gm = model({ boards: [{ game: 'sling-daily', daily: true, today: 0, rows: [{ n: 'Quick bot', s: 994_996, b: 1 }, { n: 'Fern', s: 994_980 }] }] });
  const garden = renderBoard(doc, gm.boards[0], ctx);
  assert.deepEqual(byClass(garden, 'row').map(r => [byClass(r, 'place')[0].textContent, byClass(r, 'bot').length]), [['1', 0]]);
  assert.equal(byClass(byClass(garden, 'par')[0], 'bot').length, 1, 'the Sling bot is the marked par');
  const emptyDaily = renderBoard(doc, { ...daily, rows: [], today: 0 }, ctx);
  assert.equal(byClass(emptyDaily, 'empty')[0].textContent, 'Open today: share a score to put your name here.', 'an empty table is open, not a count of nobody');
});

test('a feed line says who set what where; a board’s bots are one marked line', () => {
  const [bot, mira] = model(PULSE).feed;
  const a = renderFeedItem(doc, mira, ctx), b = renderFeedItem(doc, bot, ctx);
  assert.equal(a.textContent, "Mira set 1,240 on Lantern · Today's river · 3 min. ago");
  assert.equal(byClass(a, 'bot').length, 0);
  assert.equal(byClass(b, 'bot').length, 1); assert.ok(b.className.includes('is-bot'));
  const t0 = Date.parse('2026-11-30T11:00:00Z'), bots = ['Drift bot', 'Careful bot', 'Greedy bot'].map((n, i) => ({ game: 'lantern-daily', n, s: 10 + i, t: t0 - i, b: 1 }));
  const lines = renderFeed(doc, model({ ...PULSE, feed: [...PULSE.feed.slice(0, 1), ...bots] }).feed, ctx);
  assert.deepEqual(lines.map(l => l.textContent), ["Mira set 1,240 on Lantern · Today's river · 3 min. ago", "Bots set today’s par on Lantern · Today's river bot · 1 hr. ago"]);
  assert.equal(byClass(lines[1], 'bot').length, 1, 'the bots’ line is marked');
  assert.equal(ago(ctx.now - 30e3, ctx.now), 'now');
  assert.match(ago(ctx.now - 2 * 3600e3, ctx.now), /2 hr/);
});

test('no streak and no day count: the page reads the games and writes nothing (owner rule, 2026-11-30)', () => {
  assert.equal(dayBefore('2026-11-30'), '2026-11-29'); assert.equal(dayBefore('2026-03-01'), '2026-02-28');
  const dir = new URL('../experiments/today/', import.meta.url);
  for (const f of readdirSync(dir).filter(f => /\.(js|html)$/.test(f))) {
    const src = readFileSync(new URL(f, dir), 'utf8');
    assert.doesNotMatch(src, /writeJson|localStorage\.setItem|today:days'|id="streak"/, f);
  }
  for (const lang of ['en', 'tr']) assert.ok(!Object.keys(TABLES[lang]).some(k => /^week|streak/i.test(k)), lang);
});

test('every word is in English and Turkish', () => {
  assert.deepEqual(Object.keys(TABLES.tr).sort(), Object.keys(TABLES.en).sort());
});

test('the daily status describes a missing result even when the player has played', () => {
  assert.equal(TABLES.en.notYet, 'No result saved today');
  assert.equal(TABLES.tr.notYet, 'Bugün sonuç kaydedilmedi');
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
  assert.equal(empty.find(d => d.slug === 'harvest').locked, true, 'Harvest shows Today’s field once day 1 has a star');
  assert.equal(s.harvest.locked, false, 'a daily already played is open');
  assert.equal(today({ json: k => (k === 'harvest-save' ? { v: 1, stars: [2], daily: {} } : null) }, now).find(d => d.slug === 'harvest').locked, false);
  for (const d of DAILIES) assert.match(d.href, /^\/[a-z0-9/-]+\/\?daily=1$/, `${d.slug} opens its own daily`);
  const junk = today({ json: () => 'x' }, now); assert.ok(junk.every(d => !d.done));
  const thrower = today({ json: () => { throw new Error('blocked'); } }, now); assert.ok(thrower.every(d => !d.done));
  for (const d of DAILIES) { assert.ok(TABLES.en['d_' + d.slug] && TABLES.tr['d_' + d.slug], `${d.slug} has a name in both languages`); assert.notEqual(gameName(d.slug), d.slug, `${d.slug} is in a catalog`); }
  for (const game of Object.keys(BOARDS)) assert.ok(TABLES.en['b_' + game] && TABLES.tr['b_' + game], game);
});

test('a daily is done only with a result its game would read back (sweep 2026-12-02); a real zero counts', () => {
  const now = new Date('2026-11-30T12:00:00Z'), day = '2026-11-30';
  const read = (key, v) => Object.fromEntries(today({ json: k => (k === key ? v : null) }, now).map(d => [d.slug, d]));
  const cases = [
    ['harvest', 'harvest-save', { v: 1, daily: { [day]: null } }, { v: 1, daily: { [day]: 0 } }],
    ['sling', 'sling-save', { v: 1, days: { [day]: {} } }, { v: 1, days: { [day]: { seeds: 4, seconds: 0, score: 996_000 } } }],
    ['wild2-face-shift', 'wild2-face-shift:daily', { v: 1, day }, { v: 1, day, best: 0 }],
    ['wild-pour', 'wild-pour:daily', { v: 1, day }, { v: 1, day, off: 0, spilled: 0 }],
  ];
  for (const [slug, key, bad, good] of cases) {
    assert.equal(read(key, bad)[slug].done, false, `${slug}: an incomplete record is not done`);
    assert.equal(read(key, good)[slug].done, true, `${slug}: a whole record is done, zero included`);
  }
  assert.deepEqual(read('harvest-save', { v: 1, daily: { [day]: 0 } }).harvest.best, ['kept', 0]);
});

test('a daily board links to the same place as its daily card', () => {
  const card = Object.fromEntries(DAILIES.map(d => [d.slug, d.href]));
  for (const [game, href] of Object.entries(BOARDS)) if (game.endsWith('-daily')) assert.equal(href, card[game.slice(0, -'-daily'.length)], game);
});

test('the root page row: Lantern first, then played dailies, never a locked one; a line only with a pulse', () => {
  const st = [{ slug: 'lantern', days: [], locked: false }, { slug: 'grapevine', days: [], locked: true }, { slug: 'harvest', days: [], locked: false }, { slug: 'sling', days: ['2026-11-20'], locked: false }, { slug: 'flock', days: [], locked: false }];
  assert.deepEqual(pickChips(st).map(d => d.slug), ['lantern', 'sling', 'harvest']);
  assert.equal(stripLine(null, t, num), '');
  assert.equal(stripLine(model(PULSE), t, num), "5 people shared a score today · Today's river: best today 1,240");
  const parOnly = model({ boards: [{ game: 'lantern-daily', daily: true, today: 0, rows: [{ n: 'Greedy bot', s: 738, b: 1 }] }] });
  assert.equal(stripLine(parOnly, t, num), "Beat the bot's 738 on today's river", 'no person yet: the bots’ par, in plain words (2026-12-01)');
  assert.equal(stripLine(parOnly, tTr, num), 'Günün nehrinde botun 738 puanını geç');
  assert.equal(stripLine(model({ boards: [{ game: 'lantern', rows: [{ n: 'Rio', s: 5 }] }] }), t, num), '', 'the endless board is never quoted as Today’s river');
  // The root page is public: the line names no player, from either fixture, in either language (owner, 2026-11-30).
  const check = JSON.parse(readFileSync(new URL('../experiments/kit/check/pulse.json', import.meta.url), 'utf8'));
  for (const p of [PULSE, check]) {
    const names = [...p.boards.flatMap(b => (b && Array.isArray(b.rows) ? b.rows : [])), ...p.feed].map(r => r?.n).filter(n => typeof n === 'string' && n);
    for (const tr of [t, (key, vars) => { const s = TABLES.tr[key] ?? key; return vars ? s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m)) : s; }]) {
      const line = stripLine(model(p), tr, num);
      assert.ok(line, 'the fixture gives a line');
      for (const n of names) assert.ok(!line.includes(n), `"${line}" names ${n}`);
    }
  }
});

test('the newsletter form stays off; the Discord button links the server invite', () => {
  assert.equal(COMMUNITY.newsletter, false, 'newsletter off until the owner picks a provider');
  assert.match(COMMUNITY.discord, /^https:\/\/discord\.gg\/\w+$/, 'Discord is a never-expiring invite');
  const live = renderFollow(doc, t);
  assert.deepEqual(live.map(n => n.tagName), ['A'], 'only the Discord button, no form');
  assert.equal(live[0].getAttribute('href'), COMMUNITY.discord);
  assert.deepEqual(renderFollow(doc, t, { newsletter: false, discord: '' }), [], 'off: nothing in the page at all');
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

test('the dailies /today/ lists: a first visit sees only dailies it can play, four in view, played ones first', () => {
  const now = new Date('2026-12-01T02:00:00Z');
  const fresh = listDailies(today({ json: () => null }, now));
  assert.ok(![...fresh.shown, ...fresh.more].some(d => d.locked), 'no locked daily for a device that never opened its game');
  assert.deepEqual(fresh.shown.map(d => d.slug), ['lantern', 'flock', 'vine', 'sling'], 'four in view, the river first');
  assert.deepEqual(fresh.more.map(d => d.slug), ['night-bells', 'wild2-face-shift', 'wild-pour'], 'the rest behind More dailies');
  // A returning player keeps a locked daily (it says when it opens), and a daily played on any day comes up front.
  const saves = { 'grapevine-save': { v: 1, opened: 3 }, 'wild-pour:daily': { v: 1, day: '2026-11-29', off: 0, spilled: 2 }, 'harvest-save': { v: 1, daily: { '2026-12-01': 40 } } };
  const back = listDailies(today({ json: k => saves[k] ?? null }, now));
  const all = [...back.shown, ...back.more];
  assert.equal(all.find(d => d.slug === 'grapevine')?.locked, true, 'a locked daily stays for a device with a save');
  assert.deepEqual(back.shown.map(d => d.slug), ['lantern', 'harvest', 'wild-pour', 'flock'], 'played first: done today, then played before');
  assert.equal(all.length, DAILIES.length);
  assert.equal(back.more.at(-1).slug, 'grapevine', 'a locked daily comes last');
});

test('the page’s day is the UTC day, whatever the phone’s zone', () => {
  const late = new Date('2026-12-01T02:00:00Z'); // 30 November in the Americas
  assert.equal(utcDate('en', { dateStyle: 'full' }, late), 'Tuesday, December 1, 2026');
  assert.notEqual(new Intl.DateTimeFormat('en', { dateStyle: 'full', timeZone: 'America/Chicago' }).format(late), utcDate('en', { dateStyle: 'full' }, late), 'a local formatter would show another day');
  assert.equal(utcDate('tr', { dateStyle: 'full' }, late), '1 Aralık 2026 Salı');
  assert.equal(t('dayUtc', { date: 'x' }), 'x (UTC)');
  assert.equal(t('newLocalMany', { names: 'a and b' }), 'a and b follow your phone’s midnight instead.');
});

test('Turkish links keep ?lang=tr; English links stay bare', () => {
  assert.equal(withLang('/lantern/?daily=1', 'tr'), '/lantern/?daily=1&lang=tr');
  assert.equal(withLang('/sling/', 'tr'), '/sling/?lang=tr');
  assert.equal(withLang('/lantern/?daily=1', 'en'), '/lantern/?daily=1');
  const m = model(PULSE), box = renderBoard(doc, m.boards[2], { ...ctx, link: h => withLang(h, 'tr') });
  assert.equal(all(box).find(n => n.tagName === 'A').getAttribute('href'), '/lantern/?lang=tr', 'a board heading links in the page’s language');
});

test('bot names in Turkish, the tag kept and never wrapped apart; a person’s name is never translated', () => {
  assert.deepEqual(Object.keys(BOT_KEYS).map(n => botLabel(n, tTr)), ['Akıntı botu', 'Dikkatli bot', 'Açgözlü bot', 'Hızlı bot', 'Titrek bot']);
  assert.equal(botLabel('Careful bot', t), 'Careful bot');
  assert.equal(botLabel('Some new bot', tTr), 'Some new bot', 'an unknown bot name is shown as sent');
  const par = parLine(doc, { n: 'Careful bot', s: 738, bot: true }, { t: tTr, num });
  assert.equal(par.textContent, 'Geçilecek puan: 738 · Dikkatli bot bot');
  const who = byClass(par, 'who-bot')[0];
  assert.deepEqual([byClass(who, 'nm').length, byClass(who, 'bot').length], [1, 1], 'the name and its tag sit in one nowrap span');
  const person = renderFeedItem(doc, { n: 'Careful bot', s: 5, game: 'lantern', t: ctx.now, bot: false }, { ...ctx, t: tTr, lang: 'tr' });
  assert.equal(byClass(person, 'nm')[0].textContent, 'Careful bot', 'a person who picked a bot’s name keeps it');
  const line = renderFeed(doc, [{ n: 'Greedy bot', s: 9, game: 'lantern-daily', t: ctx.now - 60e3, bot: true }], ctx)[0];
  assert.equal(byClass(byClass(line, 'who-bot')[0], 'bot').length, 1, 'in Lately the tag and the time stay together');
});

test('a board says its rows are people', () => {
  const box = renderBoard(doc, model(PULSE).boards.find(b => b.game === 'lantern'), ctx);
  assert.equal(byClass(box, 'rows-head')[0].textContent, 'People’s best');
  const empty = renderBoard(doc, { ...model(PULSE).boards[0], rows: [] }, ctx);
  assert.equal(byClass(empty, 'rows-head').length, 0, 'no heading over no rows');
});

// Third visitor review (2026-12-01): Turkish names, Sling's score in its own words.
test('a game is called by its own Turkish title where the game has one, else its English one', () => {
  assert.equal(gameName('lantern', 'tr'), 'Fener'); assert.equal(gameName('lantern', 'en'), 'Lantern');
  assert.equal(gameName('wild-pour', 'tr'), 'Pour', 'Pour shows its English title in Turkish too'); assert.equal(gameName('wild2-face-shift', 'tr'), 'Face Shift');
  assert.equal(gameName('sling', 'tr'), 'Tohum Sapanı');
  for (const k of ['b_lantern', 'b_lantern-daily', 'clubHow']) assert.doesNotMatch(TABLES.tr[k], /Lantern/, `${k}: Fener in Turkish`);
  for (const n of NEWS) assert.doesNotMatch(n.title.tr ?? '', /Lantern/, `news "${n.title.en}": Fener in Turkish`);
});

test('a Seed Sling score reads as seeds and seconds; other games keep the number', () => {
  const tr = (key, vars) => TABLES.tr[key].replace(/\{(\w+)\}/g, (m, k) => vars[k]);
  assert.equal(scoreText('sling-daily', 994_996, { t, num }), '5 seeds, 4s');
  assert.equal(scoreText('sling', 999_000, { t, num }), '1 seed, 0s');
  assert.equal(scoreText('sling-daily', 994_996, { t: tr, num: n => new Intl.NumberFormat('tr').format(n) }), '5 tohum, 4 sn');
  assert.equal(scoreText('lantern-daily', 994_996, { t, num }), '994,996', 'Lantern scores are points');
  assert.equal(scoreText('sling-daily', 1_000_000, { t, num }), '1,000,000', 'no seeds: the number as sent');
  assert.equal(scoreText('sling-daily', 12.5, { t, num }), '12.5');
  const gm = model({ boards: [{ game: 'sling-daily', daily: true, rows: [{ n: 'Quick bot', s: 994_996, b: 1 }, { n: 'Fern', s: 993_020 }] }] });
  const box = renderBoard(doc, gm.boards[0], { ...ctx, mine: { 'sling-daily': 992_100 } });
  assert.equal(byClass(byClass(box, 'par')[0], 'score')[0].textContent, '5 seeds, 4s');
  assert.equal(byClass(byClass(box, 'row')[0], 'score')[0].textContent, '6 seeds, 980s');
  assert.equal(byClass(box, 'mine')[0].textContent, 'Yours today: 7 seeds, 900s');
  const item = renderFeedItem(doc, { game: 'sling-daily', n: 'Fern', s: 993_020, t: ctx.now }, ctx);
  assert.equal(byClass(item, 'score')[0].textContent, '6 seeds, 980s');
});

// Owner, 2026-12-02 (lab-1ewu): the counts say what they count (people who shared a score), and Seed Sling's share
// notice says the throws are sent, replayed to check the score, and then discarded (workers/lab-ai/src/board.mjs).
test('the share wording says what is sent and what is counted', () => {
  for (const lang of ['en', 'tr']) for (const key of ['people', 'stripPeople']) assert.doesNotMatch(TABLES[lang][key], /played|oynadı/, `${lang}.${key} counts shares, not plays`);
  const sling = readFileSync(new URL('../experiments/sling/words.js', import.meta.url), 'utf8');
  const notes = [...sling.matchAll(/boardNote: '((?:[^'\\]|\\.)*)'/g)].map(m => m[1]);
  assert.equal(notes.length, 2, 'one notice per language');
  assert.match(notes[0], /throws.*check the score, then discards them/, 'English: the throws are sent, checked and discarded');
  assert.match(notes[1], /atışlarını.*doğrulamak için.*sonra siler/, 'Turkish: the same');
});
