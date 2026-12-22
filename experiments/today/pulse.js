// The live pulse of the shared boards: GET /lab-api/pulse (workers/lab-ai), shaped here for /today/ and /party/.
// The contract (2026-11-30):
//   { day: 'YYYY-MM-DD', people?, boards: [{ game, daily?, today, rows: [{ n, s, b? }] }], feed: [{ game, n, s, t, b? }] }
// rows: best first, at most 5 people plus the bots; b: 1 marks a bot (a computer player, never shown as a person);
// people and today: distinct people (not bots) who posted a score today, across the boards and on one board, sent only
// from 3 up (workers/lab-ai PEOPLE); feed: newest first, at most 20. A failing board is left out.
// A pulse from before 2026-12-01 has no people and counts bests in today: the page then shows no count.
// Names are cleaned by the server and still go into the page as text only: nothing here sets innerHTML.
// model() never throws on a bad shape; render functions take the document, so a check can pass a stand-in.
import { utcDay } from './dailies.js';

export const PULSE_URL = '/lab-api/pulse';
// The boards this site shows, in this order, and where each one is played. Other ids (retired boards) are left out.
// Sling's board is its daily one since 2026-11-30 (sling-daily); the old all-time 'sling' board is no longer in the pulse.
export const BOARDS = { 'lantern-daily': '/lantern/?daily=1', 'sling-daily': '/sling/?daily=1', lantern: '/lantern/' };
export const TOP = 5, FEED = 8, PEOPLE_MIN = 3;

const str = v => (typeof v === 'string' ? v : '');
const row = r => (r && typeof r === 'object' && str(r.n) && Number.isFinite(r.s) ? { n: str(r.n).slice(0, 32), s: Math.floor(r.s), bot: r.b === 1 } : null);

export function model(pulse, now = Date.now()) {
  const p = pulse && typeof pulse === 'object' ? pulse : {};
  const order = Object.keys(BOARDS);
  const botRows = [];
  const boards = (Array.isArray(p.boards) ? p.boards : [])
    .filter((b, i, list) => b && Object.hasOwn(BOARDS, b.game) && list.findIndex(x => x?.game === b.game) === i) // one per game
    .map(b => {
      const rows = (Array.isArray(b.rows) ? b.rows : []).map(row).filter(Boolean).sort((a, z) => z.s - a.s);
      // Rooms can use every labelled bot, including those below par.
      for (const r of rows) if (r.bot) botRows.push({ game: b.game, ...r });
      // The best TOP people, and the best bot apart as the par to beat: the bots never take a person's row.
      const par = rows.find(r => r.bot) ?? null;
      return { game: b.game, href: BOARDS[b.game], daily: b.daily === true, today: counted(b.today) && counted(p.people) ? b.today : 0, rows: rows.filter(r => !r.bot).slice(0, TOP), par };
    })
    .sort((a, z) => order.indexOf(a.game) - order.indexOf(z.game));
  const feed = (Array.isArray(p.feed) ? p.feed : [])
    .filter(f => f && Object.hasOwn(BOARDS, f.game) && Number.isFinite(f.t))
    .map(f => ({ ...row(f), game: f.game, t: f.t })).filter(f => f.n)
    .sort((a, z) => z.t - a.t).slice(0, FEED);
  const people = counted(p.people) ? p.people : 0;
  // What the root page says about Today's river, with no name in it: the best person's score, else the bots' par.
  const river = boards.find(b => b.game === 'lantern-daily') ?? null;
  const top = river && (river.rows[0] ? { game: river.game, s: river.rows[0].s, bot: false } : river.par ? { game: river.game, s: river.par.s, bot: true } : null);
  return { day: /^\d{4}-\d{2}-\d{2}$/.test(str(p.day)) ? p.day : null, boards, botRows, river, feed, people, top, now };
}
// A people count is shown only from PEOPLE_MIN up; a pulse without the server's people line shows none.
const counted = n => Number.isInteger(n) && n >= PEOPLE_MIN;

// Back can fire both pageshow and visibilitychange. Share the read, including its retry,
// but never let an older day or club list overwrite a newer one.
export function scoreRefresh(read, show) {
  let pending;
  return (codes = []) => {
    const day = utcDay(), key = [day, ...codes].join(':');
    if (pending?.key === key) return pending.promise;
    const promise = read(codes).then(result => {
      if (pending?.promise === promise && day === utcDay()) show(result);
    }).finally(() => { if (pending?.promise === promise) pending = null; });
    pending = { key, promise };
    return promise;
  };
}

export function onScoreReturn(doc, refresh) {
  doc.defaultView.addEventListener('pageshow', e => { if (e.persisted) refresh(); });
  doc.addEventListener('visibilitychange', () => { if (doc.visibilityState === 'visible') refresh(); });
  doc.defaultView.addEventListener('online', () => refresh());
}

export async function fetchPulse(fetcher = globalThis.fetch, ms = 4000) {
  for (let attempt = 0; attempt < 2; attempt++) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
    try {
      const res = await fetcher(PULSE_URL, { signal: stop.signal, headers: { accept: 'application/json' } });
      if (res.ok) return await res.json();
      if (res.status < 500) return null;
    } catch { /* retry a failed read once */ } finally { clearTimeout(timer); }
  }
  return null;
}

// "3 min ago", in the page's language.
export function ago(t, now, lang = 'en') {
  const s = Math.max(0, Math.round((now - t) / 1000)), f = new Intl.RelativeTimeFormat(lang, { numeric: 'auto', style: 'short' });
  if (s < 60) return f.format(0, 'second');
  if (s < 3600) return f.format(-Math.floor(s / 60), 'minute');
  if (s < 86400) return f.format(-Math.floor(s / 3600), 'hour');
  return f.format(-Math.floor(s / 86400), 'day');
}

// A small element maker: text only.
export function el(doc, tag, cls, text) {
  const e = doc.createElement(tag); if (cls) e.className = cls; if (text !== undefined && text !== null) e.textContent = String(text); return e;
}
export const botChip = (doc, t) => el(doc, 'span', 'bot', t('bot'));
// A score as its game says it. Seed Sling's board score is 1,000,000 - seeds x 1,000 - seconds (sling/sim.js score(),
// fewer seeds first, then time), so 994,996 is "5 seeds, 4s", in the words of the game's own result line. Any other game,
// or a Sling number that does not decode, is the plain number.
export const SEEDS = new Set(['sling', 'sling-daily']);
export function scoreText(game, s, { t, num }) {
  const rest = 1_000_000 - s, seeds = Math.floor(rest / 1000), secs = rest % 1000;
  if (!SEEDS.has(game) || !Number.isInteger(s) || s < 1 || s > 1_000_000 || seeds < 1) return num(s);
  return t(seeds === 1 ? 'seedsTimeOne' : 'seedsTime', { s: num(seeds), t: num(secs) });
}
// A bot's name in the page's language: the five names the server sends (workers/lab-ai BOT_NAMES) have a word key each;
// any other name is shown as sent. Only ever called for a row the server marked as a bot, never for a person's name.
export const BOT_KEYS = { 'Drift bot': 'botn_drift', 'Careful bot': 'botn_careful', 'Greedy bot': 'botn_greedy', 'Quick bot': 'botn_quick', 'Shaky bot': 'botn_shaky' };
export const botLabel = (name, t) => (Object.hasOwn(BOT_KEYS, name) ? t(BOT_KEYS[name]) : name);

// One board: its name (a link to play it), today's people, and its top rows. ctx: { t, num, name(game), link?(href) }.
export function renderBoard(doc, board, { t, num, name, mine: mineOf = null, link = h => h }) {
  const box = el(doc, 'section', 'board' + (board.daily ? ' daily' : ''));
  const head = el(doc, 'h3'); const a = el(doc, 'a', null, name(board.game)); a.setAttribute('href', link(board.href)); head.append(a); box.append(head);
  if (board.today) box.append(el(doc, 'p', 'people', t('people', { n: num(board.today) })));
  // This device's own best beside the table, where its game keeps one (dailies.js myBests).
  const mine = mineOf?.[board.game];
  if (mine > 0) box.append(el(doc, 'p', 'mine', t(board.daily ? 'mineToday' : 'mine', { v: scoreText(board.game, mine, { t, num }) })));
  // The bots are one line, the par to beat, with the bot named and marked as one.
  if (board.par) box.append(parLine(doc, board.par, { t, num, game: board.game }));
  if (!board.rows.length) { box.append(el(doc, 'p', 'empty', board.daily ? t('first') : t('firstBoard'))); return box; }
  // The rows are people: said once above them, so a lone name and score is not read as a bot or a game.
  box.append(el(doc, 'p', 'rows-head', t('rowsPeople')));
  const list = el(doc, 'ol', 'rows');
  // People only, numbered among people (Lantern's own board numbers people only too).
  board.rows.forEach((r, i) => {
    const li = el(doc, 'li', 'row');
    li.append(el(doc, 'span', 'place', i + 1));
    const who = el(doc, 'span', 'pw'); who.append(el(doc, 'span', 'nm', r.n));
    li.append(who, el(doc, 'span', 'score', scoreText(board.game, r.s, { t, num })));
    list.append(li);
  });
  box.append(list);
  return box;
}
// "Par to beat: 738 · Careful bot [bot]" ("Par to beat: 5 seeds, 4s · Quick bot [bot]" on Seed Sling). The name and its tag never break apart (.who-bot is nowrap).
export function parLine(doc, par, { t, num, game = null }) {
  const p = el(doc, 'p', 'par'), who = el(doc, 'span', 'who-bot');
  who.append(el(doc, 'span', 'nm', botLabel(par.n, t)), doc.createTextNode(' '), botChip(doc, t));
  p.append(doc.createTextNode(t('par') + ' '), el(doc, 'b', 'score', scoreText(game, par.s, { t, num })), doc.createTextNode(' · '), who);
  return p;
}
// Lately: each person's new best as its own line, and each board's bots as one line ("Bots set today's par on ...").
export function renderFeed(doc, feed, ctx) {
  const out = [], botsDone = new Set();
  for (const item of feed) {
    if (!item.bot) { out.push(renderFeedItem(doc, item, ctx)); continue; }
    if (botsDone.has(item.game)) continue;
    botsDone.add(item.game);
    const li = el(doc, 'li', 'item is-bot');
    const tail = el(doc, 'span', 'who-bot'); tail.append(botChip(doc, ctx.t), el(doc, 'span', 'ago', ' · ' + ago(item.t, ctx.now, ctx.lang)));
    li.append(el(doc, 'span', null, ctx.t('botsSet', { game: ctx.name(item.game) })), doc.createTextNode(' '), tail);
    out.push(li);
  }
  return out;
}

// One line of the activity feed: "Mira set 1,240 on Today's river · 3 min ago", a bot marked as one.
export function renderFeedItem(doc, item, { t, num, name, lang, now }) {
  const li = el(doc, 'li', item.bot ? 'item is-bot' : 'item');
  // The sentence's word order comes from the language's table; each part is its own text node.
  const parts = t('setOn').split(/(\{n\}|\{s\}|\{game\})/);
  for (const part of parts) {
    if (part === '{n}') { const who = el(doc, 'b', 'nm', item.bot ? botLabel(item.n, t) : item.n); li.append(who); if (item.bot) li.append(doc.createTextNode(' '), botChip(doc, t)); }
    else if (part === '{s}') li.append(el(doc, 'span', 'score', scoreText(item.game, item.s, { t, num })));
    else if (part === '{game}') li.append(el(doc, 'span', 'game', name(item.game)));
    else if (part) li.append(doc.createTextNode(part));
  }
  li.append(el(doc, 'span', 'ago', ' · ' + ago(item.t, now, lang)));
  return li;
}
