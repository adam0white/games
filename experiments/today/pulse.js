// The live pulse of the shared boards: GET /lab-api/pulse (workers/lab-ai), shaped here for /today/ and the root page's
// Today row. The contract (2026-11-30):
//   { day: 'YYYY-MM-DD', boards: [{ game, daily?, today, rows: [{ n, s, b? }] }], feed: [{ game, n, s, t, b? }] }
// rows: best first, at most 5; b: 1 marks a bot (a computer player, never shown as a person); today: people (not bots)
// whose best on that board was set this UTC day; feed: newest first, at most 20. A failing board is left out.
// Names are cleaned by the server and still go into the page as text only: nothing here sets innerHTML.
// model() never throws on a bad shape; render functions take the document, so a check can pass a stand-in.
export const PULSE_URL = '/lab-api/pulse';
// The boards this site shows, in this order, and where each one is played. Other ids (retired boards) are left out.
// Sling's board is its daily one since 2026-11-30 (sling-daily); the old all-time 'sling' board is no longer in the pulse.
export const BOARDS = { 'lantern-daily': '/lantern/?daily=1', 'sling-daily': '/sling/', lantern: '/lantern/' };
export const TOP = 5, FEED = 8;

const str = v => (typeof v === 'string' ? v : '');
const row = r => (r && typeof r === 'object' && str(r.n) && Number.isFinite(r.s) ? { n: str(r.n).slice(0, 32), s: Math.floor(r.s), bot: r.b === 1 } : null);

export function model(pulse, now = Date.now()) {
  const p = pulse && typeof pulse === 'object' ? pulse : {};
  const order = Object.keys(BOARDS);
  const boards = (Array.isArray(p.boards) ? p.boards : [])
    .filter((b, i, list) => b && Object.hasOwn(BOARDS, b.game) && list.findIndex(x => x?.game === b.game) === i) // one per game
    .map(b => ({ game: b.game, href: BOARDS[b.game], daily: b.daily === true, today: Number.isInteger(b.today) && b.today > 0 ? b.today : 0,
      rows: (Array.isArray(b.rows) ? b.rows : []).map(row).filter(Boolean).sort((a, z) => z.s - a.s).slice(0, TOP) }))
    .sort((a, z) => order.indexOf(a.game) - order.indexOf(z.game));
  const feed = (Array.isArray(p.feed) ? p.feed : [])
    .filter(f => f && Object.hasOwn(BOARDS, f.game) && Number.isFinite(f.t))
    .map(f => ({ ...row(f), game: f.game, t: f.t })).filter(f => f.n)
    .sort((a, z) => z.t - a.t).slice(0, FEED);
  const people = boards.reduce((n, b) => n + b.today, 0);
  // The row the root page names: the first person on the first board (Today's river), never a bot.
  const top = boards.map(b => ({ game: b.game, r: b.rows.find(r => !r.bot) })).find(x => x.r) ?? null;
  return { day: /^\d{4}-\d{2}-\d{2}$/.test(str(p.day)) ? p.day : null, boards, feed, people, top: top && { game: top.game, ...top.r }, now };
}

export async function fetchPulse(fetcher = globalThis.fetch, ms = 4000) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), ms);
  try { const res = await fetcher(PULSE_URL, { signal: stop.signal, headers: { accept: 'application/json' } }); return res.ok ? await res.json() : null; }
  catch { return null; } finally { clearTimeout(timer); }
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
const botChip = (doc, t) => el(doc, 'span', 'bot', t('bot'));

// One board: its name (a link to play it), today's people, and its top rows. ctx: { t, num, name(game) }.
export function renderBoard(doc, board, { t, num, name, mine: mineOf = null }) {
  const box = el(doc, 'section', 'board' + (board.daily ? ' daily' : ''));
  const head = el(doc, 'h3'); const a = el(doc, 'a', null, name(board.game)); a.setAttribute('href', board.href); head.append(a); box.append(head);
  if (board.today) box.append(el(doc, 'p', 'people', board.today === 1 ? t('peopleOne') : t('people', { n: num(board.today) })));
  // This device's own best beside the table, where its game keeps one (dailies.js myBests).
  const mine = mineOf?.[board.game];
  if (mine > 0) box.append(el(doc, 'p', 'mine', t(board.daily ? 'mineToday' : 'mine', { v: num(mine) })));
  if (!board.rows.length) { box.append(el(doc, 'p', 'empty', board.daily ? t('first') : t('firstBoard'))); return box; }
  const list = el(doc, 'ol', 'rows');
  // People are numbered among people only; a bot row has no number (Lantern's own board does the same).
  let place = 0;
  board.rows.forEach(r => {
    const li = el(doc, 'li', r.bot ? 'row is-bot' : 'row');
    li.append(el(doc, 'span', 'place', r.bot ? '' : ++place));
    const who = el(doc, 'span', 'pw'); who.append(el(doc, 'span', 'nm', r.n)); if (r.bot) who.append(botChip(doc, t));
    li.append(who, el(doc, 'span', 'score', num(r.s)));
    list.append(li);
  });
  box.append(list);
  return box;
}

// One line of the activity feed: "Mira set 1,240 on Today's river · 3 min ago", a bot marked as one.
export function renderFeedItem(doc, item, { t, num, name, lang, now }) {
  const li = el(doc, 'li', item.bot ? 'item is-bot' : 'item');
  // The sentence's word order comes from the language's table; each part is its own text node.
  const parts = t('setOn').split(/(\{n\}|\{s\}|\{game\})/);
  for (const part of parts) {
    if (part === '{n}') { const who = el(doc, 'b', 'nm', item.n); li.append(who); if (item.bot) li.append(doc.createTextNode(' '), botChip(doc, t)); }
    else if (part === '{s}') li.append(el(doc, 'span', 'score', num(item.s)));
    else if (part === '{game}') li.append(el(doc, 'span', 'game', name(item.game)));
    else if (part) li.append(doc.createTextNode(part));
  }
  li.append(el(doc, 'span', 'ago', ' · ' + ago(item.t, now, lang)));
  return li;
}
