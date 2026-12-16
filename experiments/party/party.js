// /party/, the Party room: what is current on the site, on one screen (owner, 2026-12-16: "Change the News to be a better
// hub or something to host current things we have"). The newest change with its picture, the week's shared river, and four
// tiles that say how things stand: friends' clubs, today's tables, this browser's shelf and a two-minute pick. A tile
// opens its part in a sheet with an address (/party/#clubs), so Back closes it and a link can open it.
// The parts are the ones /today/ had (today/clubs.js, pulse.js, river.js, news.js) and the root page had (all/extras.js).
import { words } from '/kit/i18n.js';
import { read, readJson, writeJson } from '/kit/save.js';
import { TABLES } from '/today/words.js';
import { PARTY, tablesWords } from './words.js';
import { utcDay, myBests, withLang } from '/today/dailies.js';
import { model, fetchPulse, renderBoard, renderFeed, el } from '/today/pulse.js';
import { NEWS } from '/today/news.js';
import { startClubs } from '/today/clubs.js';
import { artFrame, fillArt } from '/today/art.js';
import { renderFollow } from '/today/follow.js';
import { playedAll, openedNext, OPENED } from '/all/played.js';
import { drawShelf, drawQuick, quickPick, quickPool } from '/all/extras.js';
import { PREVIEWS, FACTS } from '/all/facts.js';
import { MAIN } from '/experiments/catalog.js';
import { SMALL } from '/small/catalog.js';
import { rooms } from '/all/rooms.js';
import { siteName } from '/all/site.js';

const { t, lang, setLang, apply } = words({ en: { ...TABLES.en, ...PARTY.en }, tr: { ...TABLES.tr, ...PARTY.tr } });
const $ = id => document.getElementById(id);
const store = { json: k => readJson(k, null), text: k => read(k) };
const num = n => new Intl.NumberFormat(lang()).format(n);
const link = href => withLang(href, lang()), langQuery = () => (lang() === 'tr' ? '?lang=tr' : '');
const boardName = game => t('b_' + game);
let pulse = null, pulseState = 'waiting', mine = {}, clubs = null;

// ---------- what is new ----------
const said = words => words[lang()] ?? words.en;
// The picture an entry leads with: its own `pic`, else the game it links to, else Lantern's.
const main = MAIN.map(([href, title, , more = {}]) => { const slug = href.split('/')[1]; return { slug, href, title, name: more.trTitle, play: FACTS[slug]?.play, has: PREVIEWS.has(slug) }; });
const slugs = new Set([...main.filter(g => g.has).map(g => g.slug), ...SMALL.map(g => g.slug)]);
const picOf = n => [n.pic, n.href.split('/').filter(Boolean).at(-1)].find(s => slugs.has(s)) ?? 'lantern';
const picture = (slug, cls) => {
  if (!main.some(g => g.slug === slug)) return artFrame(document, slug, cls);
  const box = el(document, 'span', cls); box.setAttribute('aria-hidden', 'true'); box.style.backgroundImage = `url(/all/previews/${slug}.webp)`; box.style.backgroundPosition = `50% ${FACTS[slug]?.focus ?? 50}%`; return box;
};
const dateOf = n => new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(n.at));
function drawNews() {
  const n = NEWS[0], hero = $('hero'); hero.setAttribute('href', link(n.href));
  const text = el(document, 'span', 'hero-text');
  text.append(el(document, 'span', 'hero-tag', t('just') + ' · ' + dateOf(n)), el(document, 'b', 'hero-title', said(n.title)), el(document, 'span', 'hero-line', said(n.text)));
  hero.replaceChildren(picture(picOf(n), 'hero-pic'), text); fillArt(hero);
  $('t-news').textContent = t('newsAll', { n: num(NEWS.length) });
  $('newsList').replaceChildren(...NEWS.map(n => {
    const li = el(document, 'li'), a = el(document, 'a', null, said(n.title)); a.setAttribute('href', link(n.href));
    const when = el(document, 'time', null, dateOf(n)); when.setAttribute('datetime', n.at);
    li.append(a, el(document, 'span', 'line', said(n.text)), when); return li;
  }));
}

// ---------- today's tables ----------
function drawPulse() {
  const boards = $('boards'), feed = $('feed');
  boards.replaceChildren(); feed.replaceChildren();
  const off = pulseState === 'off';
  // Lately only when a person did something: a list of the bots alone reads as an empty site.
  $('boardsOff').hidden = !off; $('lately').hidden = off || !pulse?.feed.some(f => !f.bot); $('botNote').hidden = true;
  $('boards').setAttribute('aria-busy', String(pulseState === 'waiting'));
  // A short status line for screen readers, not the whole tables read out again on every redraw.
  $('boardsStatus').textContent = pulseState === 'on' ? t('boardsReady') : '';
  $('peopleToday').textContent = pulse?.people ? t('people', { n: num(pulse.people) }) : '';
  if (!pulse) return;
  const ctx = { t, num, name: boardName, lang: lang(), now: Date.now(), mine, link: href => withLang(href, lang()) };
  // Each table with its game's drawing across the top (today/art.js; Lantern's still as a background, so no <img>).
  for (const b of pulse.boards) { const box = renderBoard(document, b, ctx); box.prepend(artFrame(document, b.game, 'head-art')); boards.append(box); }
  fillArt(boards);
  if (!pulse.boards.length) boards.append(el(document, 'p', 'empty', t('noBoards')));
  $('botNote').hidden = !pulse.boards.some(b => b.par) && !pulse.feed.some(f => f.bot);
  feed.append(...renderFeed(document, pulse.feed, ctx));
  if (!pulse.feed.length) feed.append(el(document, 'li', 'empty', t('none')));
}

const tablesLine = () => { $('tablesLine').textContent = tablesWords(pulse, pulseState, t, num); };

// ---------- clubs ----------
function clubsLine() {
  const list = clubs?.state().clubs ?? [], n = list.length, played = list.reduce((sum, c) => sum + (c.rows ?? 0), 0);
  $('clubsLine').textContent = !n ? t('clubsNone') : (n > 1 ? t('clubsMany', { n: num(n) }) : list[0].name) + (played ? ' · ' + t('clubsToday', { n: num(played) }) : '');
}

// ---------- the shelf and the two-minute pick ----------
const smallOnly = SMALL.filter(g => !main.some(m => m.slug === g.slug));
const known = [...main, ...smallOnly].map(g => ({ slug: g.slug }));
let played = [], quick = null;
function drawShelfAndQuick() {
  try { played = playedAll(store, known); } catch { played = []; }
  const ctx = { lang: lang(), langQuery: langQuery(), t };
  drawShelf({ box: $('shelfList'), list: $('shelfList'), line: $('shelfLine'), played, main, total: known.length, nameOf: g => (lang() === 'tr' && g.name) || g.title, ...ctx });
  $('shelfNone').hidden = !!played.length; $('shelfLine').hidden = !played.length;
  $('shelfTileLine').textContent = played.length ? t('shelfLine', { n: num(played.length), all: num(known.length) }) : t('shelfNone');
  if (quick && !quickPool(lang()).includes(quick)) quick = null; // a pick that does not play in this language
  drawQuick({ out: $('quickPick'), game: quick, ...ctx });
  $('quickLine').textContent = t('quickTile');
}
const another = () => { quick = quickPick(lang(), new Set(played.map(g => g.slug)), quick?.slug ?? null); drawShelfAndQuick(); };
$('quickGo').addEventListener('click', another);

// A game opened from here joins the Continue row, as on the Games page (all/played.js openedNext).
document.addEventListener('click', e => {
  const a = e.target.closest?.('#shelfList a, #quickPick a'); if (!a) return;
  try { const next = openedNext(readJson(OPENED, null), a.dataset.slug, { now: Date.now(), slugs: known.map(g => g.slug) }); if (next) writeJson(OPENED, next); } catch { /* storage blocked: nothing kept */ }
});

// A small picture in each tile's corner: what the tile is about.
function drawTiles() {
  const art = { clubs: 'duel', tables: 'sling', shelf: played.find(g => g.slug !== picOf(NEWS[0]))?.slug ?? 'kitchen', quick: 'night-sand' };
  for (const [id, slug] of Object.entries(art)) document.querySelector(`#t-${id} .tile-art`).replaceChildren(picture(slug, 'tile-pic'));
  fillArt(document.querySelector('.tiles'));
}

// ---------- the sheets ----------
const SHEETS = { news: 'newsSheet', clubs: 'clubsSheet', tables: 'tablesSheet', shelf: 'shelfSheet', quick: 'quickSheet' };
let pushed = false; // the open sheet's address was added by a press here, so closing it goes back
for (const id of Object.keys(SHEETS)) $('t-' + id).addEventListener('click', () => { pushed = true; });
// The address #clubs also names the list inside that sheet, and a browser scrolls to it: a sheet opens at its top.
const toTop = d => { d.scrollTop = 0; const body = d.querySelector('.sheet-body'); if (body) body.scrollTop = 0; };
function sync() {
  const id = location.hash.slice(1);
  for (const [key, sheet] of Object.entries(SHEETS)) {
    const d = $(sheet);
    if (key === id && !d.open) { if (key === 'quick' && !quick) another(); d.showModal(); toTop(d); requestAnimationFrame(() => toTop(d)); }
    else if (key !== id && d.open) d.close();
  }
}
for (const [key, id] of Object.entries(SHEETS)) {
  const d = $(id);
  d.querySelector('.sheet-x').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } });
  d.addEventListener('close', () => {
    if (location.hash !== '#' + key) { pushed = false; return; }
    if (pushed) { pushed = false; history.back(); } else history.replaceState(history.state, '', location.pathname + location.search);
    $('t-' + key).focus({ preventScroll: true });
  });
}
addEventListener('hashchange', sync);

function draw() {
  document.title = `${t('party')} · ${siteName(lang())}`;
  apply(); room.draw(); drawNews(); drawPulse(); tablesLine(); drawShelfAndQuick(); drawTiles();
  $('followMore').replaceChildren(...renderFollow(document, t)); clubs?.draw(); clubsLine();
}
// The top bar, the tabs and Settings (all/rooms.js).
const room = rooms({ room: 'party', lang, pick: code => {
  setLang(code);
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(history.state, '', url); }
  draw();
} });
const loadPulse = () => fetchPulse().then(p => { pulse = p ? model(p) : null; pulseState = pulse ? 'on' : 'off'; drawPulse(); tablesLine(); });
const readDevice = () => { mine = myBests(store, utcDay()); };
// Back from a game, or the page shown again: the saves may have changed, and past midnight UTC the tables are a new day's.
function refresh() {
  readDevice(); draw();
  if (pulse?.day && pulse.day !== utcDay()) { pulse = null; pulseState = 'waiting'; drawPulse(); tablesLine(); loadPulse(); }
}
addEventListener('pageshow', e => { if (e.persisted) refresh(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
// Left open past midnight UTC, the page moves to the new day by itself, as Today does.
let shownDay = utcDay();
setInterval(() => { if (utcDay() !== shownDay) { shownDay = utcDay(); refresh(); } }, 30e3);

readDevice(); draw();
// A club's link (/today/?club=CODE comes here) opens the clubs with its Join card.
if (new URLSearchParams(location.search).get('club') && location.hash !== '#clubs') history.replaceState(history.state, '', location.pathname + location.search + '#clubs');
clubs = startClubs({ t, num, onChange: clubsLine }); clubsLine();
sync();
loadPulse();

// For checks (experiments/kit/check/pages.mjs).
window.partyState = () => ({ lang: lang(), pulse: pulseState, mine, news: NEWS.length, open: Object.keys(SHEETS).find(k => $(SHEETS[k]).open) ?? null, quick: quick?.slug ?? null,
  shelf: [...document.querySelectorAll('#shelfList a')].map(a => a.dataset.slug), boards: pulse ? pulse.boards.map(b => b.game) : [], feed: pulse ? pulse.feed.length : 0, clubs: clubs ? clubs.state() : null });
