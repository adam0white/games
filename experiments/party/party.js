// /party/, the Party room: what is current on the site, on one screen (owner, 2026-12-16: "Change the News to be a better
// hub or something to host current things we have", "friend groups, news, and what else"). The week's shared river, four
// tiles that say how things stand (friends' clubs, today's tables, the sticker book, games for two) and the newest news. A
// tile opens its part in a sheet with an address (/party/#clubs), so Back closes it and a link can open it.
// The parts are the ones /today/ had (today/clubs.js, pulse.js, river.js, news.js) and the root page had (all/extras.js).
import { words } from '/kit/i18n.js';
import { read, readJson, writeJson } from '/kit/save.js';
import { TABLES } from '/today/words.js';
import { PARTY, tablesWords } from './words.js';
import { utcDay, myBests, withLang } from '/today/dailies.js';
import { model, fetchPulse, scoreRefresh, onScoreReturn, renderBoard, renderFeed, el } from '/today/pulse.js';
import { NEWS } from '/today/news.js';
import { startClubs } from '/today/clubs.js';
import { artFrame, fillArt } from '/today/art.js';
import { renderFollow } from '/today/follow.js';
import { stickerGames, openedNext, OPENED } from '/all/played.js';
import { drawStickers, pressSticker, shownStickers, stickerPic, stickerSaves } from './stickers.js';
import { FACTS } from '/all/facts.js';
import { iconUrl } from '/all/icons.js';
import { MAIN, slugOf } from '/experiments/catalog.js';
import { SMALL, playersOf } from '/small/catalog.js';
import { pocketProgress } from '/small/marks.js';
import { rooms } from '/all/rooms.js';
import { rememberBadges } from '/all/badge-store.js';
import { privacyHref, siteName } from '/all/site.js';

const { t, lang, setLang, apply } = words({ en: { ...TABLES.en, ...PARTY.en }, tr: { ...TABLES.tr, ...PARTY.tr } });
const $ = id => document.getElementById(id);
const store = { json: k => readJson(k, null), text: k => read(k) };
const num = n => new Intl.NumberFormat(lang()).format(n);
const link = href => withLang(href, lang());
const boardName = game => t('b_' + game);
let pulse = null, pulseState = 'waiting', mine = {}, clubs = null;

// ---------- what is new ----------
const said = words => words[lang()] ?? words.en;
// The picture an entry leads with: its own `pic`, else the game it links to, else Lantern's.
const main = MAIN.map(([href, title, line, more = {}]) => { const slug = slugOf(href); return { slug, href, title, name: more.trTitle, line, players: more.players ?? [], play: FACTS[slug]?.play }; });
const picOf = n => iconUrl(n.pic) ?? iconUrl(n.href.split('/').filter(Boolean).at(-1)) ?? iconUrl('lantern');
const picture = (slug, cls) => {
  if (!main.some(g => g.slug === slug)) return artFrame(document, slug, cls);
  const box = el(document, 'span', cls); box.setAttribute('aria-hidden', 'true'); box.style.backgroundImage = `url(/all/previews/${slug}.webp)`; box.style.backgroundPosition = `50% ${FACTS[slug]?.focus ?? 50}%`; return box;
};
const dateOf = n => new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(n.at));
const rowOf = n => {
  const li = el(document, 'li'), a = el(document, 'a', 'just-row'), text = el(document, 'span', 'just-text'); a.setAttribute('href', link(n.href));
  const when = el(document, 'time', null, dateOf(n)); when.setAttribute('datetime', n.at);
  text.append(el(document, 'b', null, said(n.title)), el(document, 'span', 'just-line', said(n.text)), when);
  const pic = el(document, 'span', 'just-pic'); pic.setAttribute('aria-hidden', 'true'); pic.style.backgroundImage = `url(${picOf(n)})`;
  a.append(pic, text); li.append(a); return li;
};
// On the page: the newest entries, as many as the screen has room for (party.css). Every one is in the sheet.
function drawNews() {
  $('justIn').replaceChildren(...NEWS.slice(0, 6).map(rowOf));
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
  const list = clubs?.state().clubs ?? [];
  if (list.length) rememberBadges(['club']);
  // Friends can belong to several clubs. Only show participation within one club.
  const club = list[0];
  $('clubsLine').textContent = !club ? t('clubsNone') : list.length > 1 ? t('clubsMany', { n: num(list.length) })
    : club.name + (club.rows ? ' · ' + t('clubsToday', { n: num(club.rows) }) : '');
}

// ---------- the sticker book and the games for two ----------
const smallOnly = SMALL.filter(g => !main.some(m => m.slug === g.slug));
const known = [...main, ...smallOnly].map(g => ({ slug: g.slug }));
// The book's pages, in the catalogs' order, so a sticker never moves: the main and story games, then Pocket's.
const book = [...main.map(g => ({ ...g, play: g.play || g.href, tr: g.name })), ...smallOnly.map(g => ({ slug: g.slug, title: g.name.en, tr: g.name.tr, play: g.href }))];
const bookName = g => (lang() === 'tr' && g.tr) || g.title;
const pals = [...main.map(g => ({ ...g, play: g.play || g.href, tr: g.name, trLine: FACTS[g.slug]?.tr })),
  ...smallOnly.map(g => ({ slug: g.slug, title: g.name.en, tr: g.name.tr, line: g.line.en, trLine: g.line.tr, play: g.href, players: playersOf(g) }))]
  .filter(g => g.players.includes('same-phone') || g.players.includes('friend-link'));
let played = [], storySaves = [];
function drawBook() {
  $('shelfBadges').href = link('/') + '#badges';
  played = stickerGames(store, known, [...shownStickers(), ...storySaves, ...pocketProgress()]);
  const got = new Set(played.map(g => g.slug)), n = got.size, all = book.length;
  drawStickers({ list: $('stickers'), book, got, nameOf: bookName, href: link, lang: lang(), t });
  $('shelfLine').textContent = n === all ? t('stickersAll') : t('stickersLine', { n: num(n), all: num(all) });
  $('shelfTileLine').textContent = n ? t('stickersCount', { n: num(n), all: num(all) }) : t('stickersNone');
  // The tile wears the last three stickers earned.
  $('tileStickers').replaceChildren(...played.slice(0, 3).reverse().map(({ slug }) => stickerPic(slug)));
  if ($('shelfSheet').open) pressSticker($('stickers'), played);
}

// A game opened from here joins the Continue row, as on the Games page (all/played.js openedNext).
document.addEventListener('click', e => {
  const a = e.target.closest?.('#stickers a, .pals a'); if (!a) return;
  try { const next = openedNext(readJson(OPENED, null), a.dataset.slug, { now: Date.now(), slugs: known.map(g => g.slug) }); if (next) writeJson(OPENED, next); } catch { /* storage blocked: nothing kept */ }
});

// A small picture behind each tile: what the tile is about.
function drawTiles() {
  for (const [id, slug] of Object.entries({ clubs: 'pair', tables: 'lantern', shelf: 'night-sand', together: 'duel' })) document.querySelector(`#t-${id} .tile-art`).replaceChildren(picture(slug, 'tile-pic'));
  fillArt(document.querySelector('.tiles'));
  $('togetherLine').textContent = t('togetherLine', { n: num(pals.length) });
  // Every game two friends can play, main and small, in the catalogs' order (playtest, 2026-12-23: no page said which they are).
  for (const [id, way] of [['phoneGames', 'same-phone'], ['linkGames', 'friend-link']]) $(id).replaceChildren(...pals.filter(g => g.players.includes(way)).map(g => {
    const li = el(document, 'li'), a = el(document, 'a', 'just-row'), text = el(document, 'span', 'just-text'); a.setAttribute('href', link(g.play)); a.dataset.slug = g.slug;
    const pic = el(document, 'span', 'just-pic'); pic.setAttribute('aria-hidden', 'true'); pic.style.backgroundImage = `url(${iconUrl(g.slug)})`;
    text.append(el(document, 'b', null, bookName(g)), el(document, 'span', 'just-line', (lang() === 'tr' && g.trLine) || g.line));
    a.append(pic, text); li.append(a); return li;
  }));
}

// ---------- the sheets ----------
const SHEETS = { news: 'newsSheet', clubs: 'clubsSheet', tables: 'tablesSheet', shelf: 'shelfSheet', together: 'togetherSheet' };
let pushed = false; // the open sheet's address was added by a press here, so closing it goes back
for (const id of Object.keys(SHEETS)) $('t-' + id).addEventListener('click', () => { pushed = true; });
// The address #clubs also names the list inside that sheet, and a browser scrolls to it: a sheet opens at its top.
const toTop = d => { d.scrollTop = 0; const body = d.querySelector('.sheet-body'); if (body) body.scrollTop = 0; };
function sync() {
  const id = location.hash.slice(1);
  for (const [key, sheet] of Object.entries(SHEETS)) {
    const d = $(sheet);
    if (key === id && !d.open) {
      d.showModal(); toTop(d);
      requestAnimationFrame(() => {
        if (!d.open) return;
        toTop(d);
        if (key === 'shelf') pressSticker($('stickers'), played);
      });
    }
    else if (key !== id && d.open) d.close();
  }
}
for (const [key, id] of Object.entries(SHEETS)) {
  const d = $(id);
  d.querySelector('.sheet-x').addEventListener('click', () => d.close());
  d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientY < r.top || e.clientY > r.bottom || e.clientX < r.left || e.clientX > r.right) d.close(); } });
  d.addEventListener('close', () => {
    if (key === 'shelf') d.querySelector('.press-sticker')?.classList.remove('press-sticker');
    if (location.hash !== '#' + key) { pushed = false; return; }
    if (pushed) { pushed = false; history.back(); } else history.replaceState(history.state, '', location.pathname + location.search);
    $('t-' + key).focus({ preventScroll: true });
  });
}
addEventListener('hashchange', sync);

function draw() {
  document.title = `${t('party')} · ${siteName(lang())}`;
  apply(); $('privacy').href = privacyHref(lang()); $('notes').href = link('/party/notes/');
  room.draw(); drawNews(); drawPulse(); tablesLine(); drawBook(); drawTiles();
  $('followMore').replaceChildren(...renderFollow(document, t));
  const discord = $('followMore').querySelector('.discord');
  if (discord) { discord.setAttribute('aria-label', discord.textContent); discord.textContent = t('discordShort'); }
  clubs?.draw(); clubsLine();
}
const jar = $('fireflyJar');
jar.addEventListener('click', async () => {
  try { const { fireflies } = await import('/kit/fireflies.js'); fireflies(lang(), document, jar); }
  catch (err) { console.error(err); }
});
// The top bar, the tabs and Settings (all/rooms.js).
const room = rooms({ room: 'party', lang, pick: code => {
  setLang(code);
  const url = new URL(location.href); if (url.searchParams.has('lang')) { url.searchParams.delete('lang'); history.replaceState(history.state, '', url); }
  draw();
} });
const loadPulse = scoreRefresh(() => fetchPulse(), p => {
  // A failed read keeps the tables already shown, if they are today's.
  pulse = p ? model(p) : pulse?.day === utcDay() ? pulse : null; pulseState = pulse ? 'on' : 'off';
  drawPulse(); tablesLine(); clubs?.setPulse?.(pulse);
});
const readDevice = () => {
  mine = myBests(store, utcDay());
  stickerSaves().then(saves => {
    if (saves.join() !== storySaves.join()) { storySaves = saves; drawBook(); }
  });
};
// Back from a game, the page shown again or the connection back: the saves and today's tables may have changed, and past
// midnight UTC the tables are a new day's.
function refresh() {
  readDevice(); draw();
  if (pulse?.day && pulse.day !== utcDay()) { pulse = null; pulseState = 'waiting'; drawPulse(); tablesLine(); }
  loadPulse();
}
onScoreReturn(document, refresh);
document.addEventListener('hub:played', () => refresh());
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
window.partyState = () => ({ lang: lang(), pulse: pulseState, mine, news: NEWS.length, open: Object.keys(SHEETS).find(k => $(SHEETS[k]).open) ?? null,
  stickers: played.map(g => g.slug), boards: pulse ? pulse.boards.map(b => b.game) : [], feed: pulse ? pulse.feed.length : 0, clubs: clubs ? clubs.state() : null });
