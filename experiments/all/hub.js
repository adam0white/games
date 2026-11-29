// The all-games page (served at the site root by src/worker.mjs; its files are in experiments/all/). The main games,
// each with a still and a short loop of real play (previews/, made by capture.mjs), then the small games, the
// experiments and the story games. The lists are experiments/experiments/catalog.js and experiments/small/catalog.js;
// nothing here counts by hand.
//
// Two settings (kit/settings.js): the look (key all:set:look), three layouts of the same games for the owner to pick
// from, and previews (all:set:previews), which turns the loops off. The lab takes no records under the name `all`
// (LAB_PROTOTYPES in human-framework apps/site/src/lab/games.ts), so both stay on this device and the page shows no
// recording notice.
//
// Loops: at most one plays at a time. It is the card under the pointer or with focus, else the first card on screen
// (a mouse) or the card nearest the middle of the screen (a finger). A loop is asked for only after its still has
// drawn and the card has stayed the pick for 200 ms (pointer, keyboard) or, on a touch screen, the page has rested for
// 700 ms; the List look on
// a phone plays none. A visitor who asks for less motion or less data (prefers-reduced-motion, Save-Data, prefers-reduced-data)
// gets stills only and no loop is ever fetched.
import { MAIN, EXPERIMENTS, TRIALS, SMALL_HOME, EXPERIMENTS_HOME, STORY_HOME } from '/experiments/catalog.js';
import { SMALL } from '/small/catalog.js';
import { settings } from '/kit/settings.js';
import { words } from '/kit/i18n.js';

// Games that have files in previews/. A main game added to the catalog before it is captured gets a plain card.
const PREVIEWS = new Set(['lantern', 'ant-promotion', 'kitchen', 'cinderhill', 'exile', 'haul', 'crumbwar']);
// Games with a 960 px still (previews/<slug>-l.webp, written by capture.mjs only where the capture is that sharp). It is
// offered to the large pictures only: the lead card and the Trailer slides.
const LARGE = new Set(['lantern']);
// Per game: a short line for the small cards (the long line is the catalog's, used by the lead card, List and Trailer),
// the Turkish of both, and at most one fact that sets the game apart. `focus`: how far down the picture (in %) the play
// is, so the Trailer's wide cut of a 4:5 picture keeps it. `key` facts show on every card in every look.
const FACTS = {
  lantern: { focus: 72, start: true, short: 'Carry the light down the river to dawn.',
    tr: 'Işığı nehir boyunca şafağa taşı. Kıvılcım, Gelgit, Düet ve Yarış modları, bir de bağlantıyla bayrak yarışı: Alevi Devret.', trShort: 'Işığı nehir boyunca şafağa taşı.' },
  'ant-promotion': { focus: 50, fact: 'animals52', short: 'Eat what is weaker than you and choose what you become.',
    tr: 'Karınca olarak başla, senden zayıf olanı ye ve sırada ne olacağını seç.', trShort: 'Senden zayıf olanı ye, ne olacağını seç.' },
  kitchen: { focus: 45, fact: 'cook', short: 'Catch falling food, cook it and serve the guests.',
    tr: 'Gökten düşen malzemeleri yakala, pişir, misafirlere servis et ve seyyar tezgâhı restorana büyüt.', trShort: 'Düşen malzemeyi yakala, pişir, misafire servis et.' },
  cinderhill: { focus: 50, fact: 'rts', short: 'Dig a nest, raise castes and outlast a rival ant colony.',
    tr: 'Karınca kolonisi stratejisi: yuva kaz, kastlar yetiştir, yolları tut ve rakip koloniden uzun yaşa. Görevler, büyüyen bir soy ağacı, arkadaşla odalar.', trShort: 'Yuva kaz, kastlar yetiştir, rakip koloniden uzun yaşa.' },
  exile: { focus: 45, fact: 'computer', key: true, enOnly: true, short: 'A banished heir builds a kingdom from a forest camp.',
    tr: 'Sürgün edilen bir veliaht, orman kampında kendi krallığını kurar. Üçüncü şahıs, Unity ile yapıldı, bilgisayarda daha iyi.', trShort: 'Sürgün bir veliaht orman kampından krallık kurar.' },
  haul: { focus: 40, fact: 'duel45', bot: true, short: 'Split twenty ants between a cracker and the sugar.',
    tr: 'Yirmi karıncayı kraker çekmekle şeker biriktirmek arasında böl, rakibinden çok puan topla.', trShort: 'Yirmi karıncayı kraker ile şeker arasında böl.' },
  crumbwar: { focus: 50, fact: 'room', short: 'Join a room of rival ant colonies and gather crumbs.',
    tr: 'Karınca kolonileriyle dolu bir odaya katıl: Klasik, Ziyafet veya Koşu.', trShort: 'Rakip karınca kolonileriyle dolu bir odaya katıl.' },
};
const W = words({
  en: {
    title: 'All games', sub: 'Browser games for a phone or a computer. Nothing to install: pick one and play.', skip: 'Skip to the games', main: 'Main games', more: 'More to play',
    look: 'Page look', 'look.wall': 'Wall', 'look.trailer': 'Trailer', 'look.list': 'List', motion: 'Motion', motionForced: 'Previews are still: your device asks for less motion or less data',
    whoLabel: 'Show games by who plays', 'who.all': 'All', 'who.solo': 'Solo', 'who.friend': 'With a friend', 'who.online': 'Online', count: '{n} games: {who}', count1: '1 game: {who}',
    pSolo: 'Solo', pBot: 'vs bot', pPhone: '2 on one phone', pFriends: 'Friends by link', pOnline: 'Online',
    alsoSmall: 'Two-player small games too: {names}.', alsoSmallPlain: 'The small games have two-player games too.',
    trailerLabel: 'The main games, one at a time', prev: 'Previous game', next: 'Next game',
    play: 'Play', show: 'Show {name}', showing: 'Showing {name}', others: 'Choose a game to show', start: 'Start here', startWhy: 'the quickest to learn: one thumb steers the boat',
    small: 'Small games', smallLine: '{n} short games, a few minutes each.', smallOne: 'One short game, a few minutes long.',
    experiments: 'Experiments', expLine: '{n} unfinished ideas you can try.', expLine1: 'One unfinished idea you can try.',
    story: 'Story games', storyLine: 'Interactive stories on our other site, Human Framework. The link leaves this site.',
    animals52: '52 animals', cook: 'Cook and serve', rts: 'Real-time strategy', computer: 'Best on a computer', duel45: '45-second duel', room: 'Many-player room', enOnly: 'English only',
    langTo: 'Türkçe', langAria: 'Türkçe: sayfayı Türkçe göster',
  },
  tr: {
    title: 'Bütün oyunlar', sub: 'Telefonda ya da bilgisayarda oynanan tarayıcı oyunları. Kurulum yok: birini seç ve oyna.', skip: 'Oyunlara geç', main: 'Ana oyunlar', more: 'Oynanacak başka şeyler',
    look: 'Sayfa görünümü', 'look.wall': 'Duvar', 'look.trailer': 'Fragman', 'look.list': 'Liste', motion: 'Hareket', motionForced: 'Önizlemeler sabit: cihazın daha az hareket ya da daha az veri istiyor',
    whoLabel: 'Oyunları kimin oynadığına göre göster', 'who.all': 'Hepsi', 'who.solo': 'Tek', 'who.friend': 'Arkadaşla', 'who.online': 'Çevrim içi', count: '{n} oyun: {who}', count1: '1 oyun: {who}',
    pSolo: 'Tek başına', pBot: 'Bota karşı', pPhone: 'Tek telefonda 2 kişi', pFriends: 'Bağlantıyla arkadaş', pOnline: 'Çevrim içi',
    alsoSmall: 'Küçük oyunlarda da iki kişilik oyunlar var: {names}.', alsoSmallPlain: 'Küçük oyunlarda da iki kişilik oyunlar var.',
    trailerLabel: 'Ana oyunlar, sırayla', prev: 'Önceki oyun', next: 'Sonraki oyun',
    play: 'Oyna', show: '{name} oyununu göster', showing: 'Gösterilen: {name}', others: 'Gösterilecek oyunu seç', start: 'Buradan başla', startWhy: 'en çabuk öğrenilen: tekneyi tek başparmak yönetir',
    small: 'Küçük oyunlar', smallLine: '{n} kısa oyun, her biri birkaç dakika.', smallOne: 'Birkaç dakikalık bir kısa oyun.',
    experiments: 'Denemeler', expLine: 'Deneyebileceğin {n} bitmemiş fikir.', expLine1: 'Deneyebileceğin bir bitmemiş fikir.',
    story: 'Hikâye oyunları', storyLine: 'Diğer sitemiz Human Framework’teki etkileşimli hikâyeler. Bağlantı bu siteden çıkar.',
    animals52: '52 hayvan', cook: 'Pişir ve servis et', rts: 'Gerçek zamanlı strateji', computer: 'Bilgisayarda daha iyi', duel45: '45 saniyelik düello', room: 'Çok oyunculu oda', enOnly: 'Yalnızca İngilizce',
    langTo: 'English', langAria: 'English: show the page in English',
  },
});
const t = W.t, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const slugOf = href => href.replace(/^\/|\/$/g, '');

// The look is the owner's to pick (2026-11-29). Wall is the default: every main game is on screen with its picture
// and is one tap away. See NOTES.md for the reasons and for what the other two trade.
// The Trailer look replaced the Stage look (2026-11-29): a stored 'stage' is read as 'trailer'. index.html does the same
// before it preloads the first picture.
try { if (localStorage.getItem('all:set:look') === 'stage') localStorage.setItem('all:set:look', 'trailer'); } catch { /* storage blocked: the default holds */ }
const set = settings('all', { look: { values: ['wall', 'trailer', 'list'], def: 'wall' }, previews: { values: ['moving', 'still'], def: 'moving' } });
const val = id => set.get(id), pick = (id, v) => set.set(id, v); // the kit holds a choice for the visit where storage is blocked
const less = [matchMedia('(prefers-reduced-motion: reduce)'), matchMedia('(prefers-reduced-data: reduce)')];
const forced = () => less.some(q => q.matches) || navigator.connection?.saveData === true; // the device asks for stills
const still = () => val('previews') === 'still' || forced();
const fine = matchMedia('(hover: hover) and (pointer: fine)');

// How a game is played: the catalog's words (MAIN entries, fourth item, `players`).
const WAYS = ['solo', 'same-phone', 'friend-link', 'online'];
const games = MAIN.map(([href, title, line, more]) => { const slug = slugOf(href); return { href, title, line, slug, has: PREVIEWS.has(slug), players: WAYS.filter(w => (more?.players || []).includes(w)), ...(FACTS[slug] || {}) }; });
// The filter: all, the games one person can play alone, the games for two who know each other (on one phone or by a
// link), and the games against strangers online. It is a view of the list, not a taste setting; it is kept in the
// address (?who=friend) so it survives Play and Back.
const WHO = { all: () => true, solo: g => g.players.includes('solo'), friend: g => g.players.some(p => p === 'same-phone' || p === 'friend-link'), online: g => g.players.includes('online') };
let who = (w => Object.hasOwn(WHO, w) ? w : 'all')(new URLSearchParams(location.search).get('who') || 'all');
const shown = () => games.filter(WHO[who]);
const tr = () => W.lang() === 'tr';
// A game reads the language from its address, so a Turkish visitor gets Turkish there even where storage is blocked.
const langQuery = () => W.lang() === 'en' ? '' : `?lang=${W.lang()}`;
// The address follows the language and the filter, so a reload or Back brings the same page back.
function address() {
  try { const u = new URL(location.href); if (W.lang() === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', W.lang()); if (who === 'all') u.searchParams.delete('who'); else u.searchParams.set('who', who); history.replaceState(history.state, '', u); } catch { /* the choice still holds for this visit */ }
}
const lineOf = (game, short) => short ? (tr() && game.trShort) || (!tr() && game.short) || lineOf(game) : (tr() && game.tr) || game.line;
// Who plays, one piece per way the catalog lists: "Solo", "2 on one phone", "Friends by link", "Online". A duel
// played alone is against a bot and says so.
const playersOf = game => {
  const p = game.players, parts = [];
  if (p.includes('solo')) parts.push(t(game.bot ? 'pBot' : 'pSolo'));
  if (p.includes('same-phone')) parts.push(t('pPhone'));
  if (p.includes('friend-link')) parts.push(t('pFriends'));
  if (p.includes('online')) parts.push(t('pOnline'));
  if (tr() && game.enOnly) parts.push(t('enOnly'));
  return parts;
};
let featured = games[0]?.slug; // the game showing in the Trailer look

// ---------- the pictures ----------
// A still that holds its place before it loads (width and height set, a fixed box in the stylesheet). The loop is added
// over it only while the card is the one playing. `sizes` lets a small picture take the small file.
const srcsetOf = (slug, big) => `/all/previews/${slug}-s.webp 200w, /all/previews/${slug}-m.webp 320w, /all/previews/${slug}.webp 640w${big && LARGE.has(slug) ? `, /all/previews/${slug}-l.webp 960w` : ''}`;
// The sizes of the first picture in each look: the same words as the preload script in index.html (the check compares them).
const LEAD_SIZES = '(min-width: 700px) 300px, 94vw', LIST_SIZES = '(min-width: 700px) 120px, 84px';
function shot(game, { eager = false, sizes, big = false }) {
  const box = el('span', 'shot');
  if (!game.has) { box.classList.add('bare'); box.append(el('span', 'initial', game.title.slice(0, 1))); return box; }
  box.dataset.loop = `/all/previews/${game.slug}-loop.webp`;
  box.style.setProperty('--small', `url(/all/previews/${game.slug}-s.webp)`);
  const img = el('img'); img.alt = ''; img.width = 640; img.height = 800; img.decoding = 'async'; img.sizes = sizes;
  if (eager) img.fetchPriority = 'high'; else img.loading = 'lazy';
  img.srcset = srcsetOf(game.slug, big); img.src = `/all/previews/${game.slug}.webp`;
  // A still that does not arrive: the card stands without a picture, with the game's initial.
  img.addEventListener('error', () => { delete box.dataset.loop; watch.unobserve(box); seen.delete(box); if (live === box) play(null); box.classList.add('bare'); img.replaceWith(el('span', 'initial', game.title.slice(0, 1))); }, { once: true });
  box.append(img); return box;
}
const PERSON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="currentColor"/><path d="M2 15c0-3.6 2.6-5.6 6-5.6s6 2 6 5.6z" fill="currentColor"/></svg>';
const PEOPLE = '<svg viewBox="0 0 22 16" width="19" height="14" aria-hidden="true"><circle cx="7" cy="5" r="3" fill="currentColor"/><path d="M1 15c0-3.6 2.6-5.6 6-5.6s6 2 6 5.6z" fill="currentColor"/><circle cx="15.5" cy="5.5" r="2.6" fill="currentColor" opacity=".7"/><path d="M14.6 15c0-2.2-.8-4-2-5.1.9-.4 1.9-.5 2.9-.5 3.1 0 5.5 1.9 5.5 5.6z" fill="currentColor" opacity=".7"/></svg>';
// Under the line: the one fact, then who plays (a quiet line with a small figure, not a button).
const meta = game => {
  const p = el('span', 'meta');
  if (game.fact) p.append(el('span', game.key ? 'fact key' : 'fact', t(game.fact)));
  // Each piece stays whole when the line wraps.
  const how = el('span', 'how'), parts = playersOf(game), list = el('span', 'ways'); how.innerHTML = game.players.some(w => w !== 'solo') ? PEOPLE : PERSON;
  parts.forEach((part, i) => list.append(el('span', '', part + (i < parts.length - 1 ? ' ·' : '')), ' ')); how.append(list); p.append(how);
  return p;
};
const words3 = (game, { big = false, short = false, lead = false } = {}) => {
  const s = el('span', 'text');
  // The name comes first, so a screen reader names the link by the game; the stylesheet moves "Start here" above it.
  s.append(el('b', 'name', game.title));
  if (lead && game.start) { const b = el('span', 'startHere'); b.append(el('b', '', t('start')), el('span', '', ` · ${t('startWhy')}`)); s.append(b); }
  s.append(el('span', 'line', lineOf(game, short)), meta(game));
  if (big) s.append(el('span', 'go', t('play')));
  return s;
};

let live = null, hot = null, hotBy = null; const seen = new Set();
// How long a card must stay the pick before its loop is asked for: under the keyboard 200 ms; under a mouse 200 ms and
// on a touch screen 400 ms, both counted only from when the page has stopped scrolling for REST ms. So a slow scroll
// past the cards, with the finger or with a mouse wheel under a still pointer, fetches nothing.
const KEYS = 200, MOUSE = 200, DWELL = 400, REST = 300;
const roomy = matchMedia('(min-width: 700px)');
let ask = null; // the loop being fetched: { box, abort }
function play(box) {
  if (box === live) return;
  if (ask) { ask.abort(); ask = null; } // a loop on its way for a card that is no longer the pick is cancelled
  if (live) { live.classList.remove('live'); const old = live.querySelector('.loop'); if (old) { URL.revokeObjectURL(old.src); old.remove(); } }
  live = box || null;
  if (!box) return;
  const keyed = box.closest('.card') === hot && hotBy === 'key', wait = keyed || box.closest('.trailer') ? KEYS : box.closest('.card') === hot ? MOUSE : DWELL;
  const ctrl = new AbortController(); let timer = 0;
  const mine = { box, abort: () => { clearTimeout(timer); ctrl.abort(); } }; ask = mine;
  const go = (ms = wait) => { timer = setTimeout(() => {
    if (ask !== mine || live !== box || !box.dataset.loop) return;
    const rest = keyed ? 0 : REST + wait - (performance.now() - scrolled); if (rest > 20) return go(rest);
    // fetch, not img.src: a fetch can be cancelled when the card stops being the pick.
    fetch(box.dataset.loop, { signal: ctrl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }).then(blob => {
      if (ask === mine) ask = null;
      if (live !== box) return;
      const img = el('img', 'loop'); img.alt = ''; img.width = 480; img.height = 600; img.decoding = 'async';
      img.addEventListener('load', () => { if (live === box && img.isConnected) { box.classList.add('live'); box.dispatchEvent(new CustomEvent('looping', { bubbles: true })); } }, { once: true });
      // Bytes that arrive but do not decode: the same as a loop that does not arrive.
      img.addEventListener('error', () => { URL.revokeObjectURL(img.src); img.remove(); delete box.dataset.loop; watch.unobserve(box); seen.delete(box); if (live === box) { live = null; choose(); } }, { once: true });
      img.src = URL.createObjectURL(blob); box.append(img);
    }).catch(error => {
      if (error?.name === 'AbortError') return;
      // A loop that does not arrive: the still stays, and the card is not asked again.
      if (ask === mine) ask = null;
      delete box.dataset.loop; watch.unobserve(box); seen.delete(box); if (live === box) { live = null; choose(); }
    });
  }, ms); };
  // The still comes first: the loop is asked for once the still has drawn.
  const first = box.querySelector('img'); if (!first) return; if (first.complete) go(); else first.addEventListener('load', () => go(), { once: true });
}
function choose() {
  let box = null;
  // The List look on a phone has pictures 84 px wide: a loop there costs data and shows little.
  if (!still() && !document.hidden && !(val('look') === 'list' && !roomy.matches)) {
    // The card under the pointer or with focus plays only while it is on screen (a focused card scrolled away does not).
    if (hot?.isConnected) { const s = hot.querySelector('.shot[data-loop]'); if (s && seen.has(s)) box = s; }
    const on = [...seen].filter(s => s.isConnected);
    if (!box && on.length) {
      if (fine.matches) box = [...document.querySelectorAll('#main .shot[data-loop]')].find(s => seen.has(s));
      else { const mid = innerHeight / 2, far = s => { const r = s.getBoundingClientRect(); return Math.abs((r.top + r.bottom) / 2 - mid); }; box = on.sort((a, b) => far(a) - far(b))[0]; }
    }
  }
  play(box);
}
// A card counts as on screen when half its picture is. The trailer is one large picture, so a third of it is enough.
const watch = new IntersectionObserver(entries => { for (const e of entries) { if (e.isIntersecting && e.intersectionRatio >= (e.target.closest('.trailer') ? 0.3 : 0.5)) seen.add(e.target); else seen.delete(e.target); } choose(); }, { threshold: [0.3, 0.5] });
let queued = false, scrolled = -1e9; // when the page last scrolled
addEventListener('scroll', () => { scrolled = performance.now(); if (queued || fine.matches) return; queued = true; requestAnimationFrame(() => { queued = false; choose(); }); }, { passive: true });
document.addEventListener('visibilitychange', choose);
for (const q of [...less, fine, roomy]) q.addEventListener('change', choose);
function heat(card) {
  card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hot = card; hotBy = 'mouse'; choose(); } });
  card.addEventListener('pointerleave', () => { if (hot === card) { hot = null; choose(); } });
  card.addEventListener('focus', () => { hot = card; hotBy = card.matches(':focus-visible') ? 'key' : 'mouse'; choose(); });
  card.addEventListener('blur', () => { if (hot === card) { hot = null; choose(); } });
}

// ---------- the three looks ----------
function card(game, i, sizes, opts) {
  const a = el('a', 'card game'); a.href = game.href + langQuery(); a.dataset.slug = game.slug;
  const pic = shot(game, { eager: i === 0, sizes, big: !!opts?.lead }); if (opts?.wide) pic.classList.add('wide');
  if (game.focus != null) pic.style.setProperty('--focus', `${game.focus}%`);
  a.append(pic, words3(game, opts)); heat(a); return a;
}
const TRAILER_SIZES = '(min-width: 700px) 960px, 94vw', SLIDE = 5200; // TRAILER_SIZES: also in index.html
let endTrailer = null; // stops the Trailer look's timer and listeners when the page is drawn again
const LOOKS = {
  // A wall of posters. With every game showing, the first is the lead: wide, with Play. Under a filter the cards are
  // all one size, so the grid has no holes.
  wall(box) {
    const ul = el('ul', 'games'), list = shown(), lead = who === 'all' && list.length > 3; ul.setAttribute('role', 'list'); // Safari drops list semantics under list-style: none
    ul.classList.toggle('even', !lead);
    list.forEach((game, i) => {
      const first = lead && i === 0, li = el('li', first ? 'first' : '');
      li.append(card(game, i, first ? LEAD_SIZES : '(min-width: 1000px) 200px, (min-width: 700px) 31vw, (min-width: 360px) 46vw, 96px', { big: first, lead: first, wide: first, short: !first })); ul.append(li);
    });
    box.append(ul);
  },
  // A quiet list with a small picture beside each game and the full line.
  list(box) {
    const ul = el('ul', 'games'); ul.setAttribute('role', 'list');
    shown().forEach((game, i) => { const li = el('li'); li.append(card(game, i, LIST_SIZES)); ul.append(li); });
    box.append(ul);
  },
  // One game at a time, as large as the screen allows, with its name, line and Play over the picture. The loop plays,
  // and when it has run about five seconds the next game comes in. Any press, key or swipe that changes the game stops
  // the turns for good; a pointer over the picture or the keyboard inside it holds them. With stills only (less
  // motion, less data, the Motion switch) nothing turns by itself.
  trailer(box) {
    const list = shown(); if (!list.length) return;
    let at = Math.max(0, list.findIndex(g => g.slug === featured)), auto = true, timer = 0, held = false, ahead = null; // ahead: the next loop's fetch
    const wrap = el('div', 'trailer'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-roledescription', 'carousel'); wrap.setAttribute('aria-label', t('trailerLabel'));
    const slide = g => { const a = card(g, 0, TRAILER_SIZES, { big: true, lead: true, short: true }); a.classList.add('slide'); a.draggable = false; return a; };
    const stage = el('div', 'slidebox'); stage.append(slide(list[at]));
    const said = el('p', 'said'); said.setAttribute('role', 'status');
    const dots = el('div', 'dots'); dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', t('others'));
    const mark = () => dots.querySelectorAll('.dot').forEach((d, i) => { d.setAttribute('aria-pressed', String(i === at)); d.tabIndex = i === at ? 0 : -1; });
    const show = (i, manual) => {
      i = (i + list.length) % list.length; clearTimeout(timer); if (manual) { auto = false; ahead?.abort(); }
      if (i === at) return;
      const inCard = stage.contains(document.activeElement), inDots = dots.contains(document.activeElement);
      at = i; featured = list[at].slug; const next = slide(list[at]), old = stage.firstChild.querySelector('.shot');
      if (old === live) play(null); watch.unobserve(old); seen.delete(old); stage.firstChild.replaceWith(next);
      const s = next.querySelector('.shot[data-loop]'); if (s) watch.observe(s);
      mark(); if (inCard) next.focus(); else if (inDots) dots.querySelector('[tabindex="0"]').focus();
      if (manual) said.textContent = t('showing', { name: list[at].title });
      choose();
    };
    list.forEach((g, i) => {
      const d = el('button', 'dot'); d.type = 'button'; d.dataset.slug = g.slug; d.setAttribute('aria-label', t('show', { name: g.title }));
      d.addEventListener('click', () => show(i, true)); dots.append(d);
    });
    mark();
    const arrow = (cls, key, step) => { const b = el('button', `turn ${cls}`); b.type = 'button'; b.setAttribute('aria-label', t(key)); b.addEventListener('click', () => show(at + step, true)); return b; };
    // The loop has loaded: let it run, fetch the next game's loop near the end, then turn.
    const turn = () => {
      clearTimeout(timer); if (!auto || held || list.length < 2 || still()) return;
      // The loop element itself marks this playing: a loop stopped and started again is a new element, so an old timer lapses.
      const loopNow = stage.querySelector('img.loop'), nextGame = list[(at + 1) % list.length], playing = () => auto && !held && !still() && loopNow?.isConnected;
      timer = setTimeout(() => {
        if (!playing()) return;
        if (nextGame.has) { ahead?.abort(); ahead = new AbortController(); fetch(`/all/previews/${nextGame.slug}-loop.webp`, { signal: ahead.signal }).catch(() => {}); } // into the cache before its turn
        timer = setTimeout(() => { if (playing()) show(at + 1, false); }, 1400);
      }, SLIDE - 1400);
    };
    wrap.addEventListener('looping', turn);
    const hold = on => { held = on; if (on) { clearTimeout(timer); ahead?.abort(); } else if (live && stage.contains(live) && live.classList.contains('live')) turn(); };
    wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(true); });
    wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hold(wrap.contains(document.activeElement)); });
    wrap.addEventListener('focusin', () => hold(true));
    wrap.addEventListener('focusout', e => { if (!wrap.contains(e.relatedTarget)) hold(wrap.matches(':hover') && fine.matches); });
    wrap.addEventListener('keydown', e => {
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key]; if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); show(to, true);
    });
    // A sideways swipe on a touch screen turns the game; the tap that would follow it does not open the game.
    let down = null, swiped = false;
    stage.addEventListener('pointerdown', e => { down = e.pointerType === 'mouse' ? null : { x: e.clientX, y: e.clientY }; swiped = false; });
    stage.addEventListener('pointerup', e => {
      if (!down) return; const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; setTimeout(() => { swiped = false; }, 500); show(at + (dx < 0 ? 1 : -1), true); } // only the click that follows the swipe is cancelled
    });
    stage.addEventListener('pointercancel', () => { down = null; });
    stage.addEventListener('click', e => { if (swiped) { e.preventDefault(); swiped = false; } }, true);
    // The slide is as tall as the screen has room for under the page's head, so Play is on the first screen.
    const fit = () => { const top = wrap.getBoundingClientRect().top + scrollY; wrap.style.setProperty('--h', `${Math.round(Math.min(640, Math.max(232, innerHeight - top - 62)))}px`); };
    addEventListener('resize', fit);
    endTrailer = () => { clearTimeout(timer); auto = false; ahead?.abort(); removeEventListener('resize', fit); };
    wrap.append(stage, arrow('prev', 'prev', -1), arrow('next', 'next', 1), dots, said); box.append(wrap); fit();
  },
};

// The filter above the games. A kind no game offers is left out.
function drawWho() {
  const box = $('who'); box.replaceChildren();
  if (!games.some(WHO[who])) who = 'all';
  for (const w of Object.keys(WHO)) {
    const n = games.filter(WHO[w]).length; if (!n) continue;
    const b = el('button'); b.type = 'button'; b.dataset.who = w; b.setAttribute('aria-pressed', String(w === who));
    b.append(el('span', '', t(`who.${w}`)), el('span', 'n', String(n)));
    b.addEventListener('click', () => {
      if (who === w) return; who = w; address();
      for (const o of box.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
      draw(); $('count').textContent = t(n === 1 ? 'count1' : 'count', { n, who: t(`who.${w}`) });
    });
    box.append(b);
  }
}
// Under "With a friend": the small games have two-player games too. They are named when the small games' list says
// who plays each (a `players` field); without that the line is a plain link.
function drawAlso() {
  const a = $('also'); a.hidden = who !== 'friend' || !SMALL.length; if (a.hidden) return;
  const two = SMALL.filter(g => [].concat(g.players ?? []).some(p => p === 'same-phone' || p === 'friend-link')).slice(0, 3).map(g => (tr() && g.name?.tr) || g.name?.en).filter(Boolean);
  a.href = SMALL_HOME + langQuery(); a.textContent = two.length ? t('alsoSmall', { names: two.join(', ') }) : t('alsoSmallPlain');
}

function draw() {
  const box = $('main'), look = val('look');
  play(null); seen.clear(); watch.disconnect(); hot = null; endTrailer?.(); endTrailer = null;
  box.dataset.look = look; document.body.dataset.look = look; box.replaceChildren(); LOOKS[look](box);
  for (const s of box.querySelectorAll('.card .shot[data-loop]')) watch.observe(s);
  drawAlso();
}

// ---------- the other cards ----------
function more() {
  $('small').href = SMALL_HOME + langQuery(); $('story').href = STORY_HOME; $('experiments').href = EXPERIMENTS_HOME + langQuery();
  $('smallLine').textContent = SMALL.length === 1 ? t('smallOne') : t('smallLine', { n: SMALL.length });
  // With nothing waiting, the experiments card is left out; /experiments/ itself still answers and says so.
  const n = EXPERIMENTS.length + TRIALS.length;
  $('experiments').hidden = n === 0;
  $('experimentsLine').textContent = n === 1 ? t('expLine1') : t('expLine', { n });
  $('more').dataset.cards = String(n === 0 ? 2 : 3);
}
// A strip of the small games' own drawings. The drawings are 36 KB of SVG, so they are fetched once the card is near
// the screen; the strip's height is fixed, so nothing moves when they arrive.
let mosaicDone = false;
const mosaic = new IntersectionObserver(async entries => {
  if (mosaicDone || !entries.some(e => e.isIntersecting)) return;
  mosaicDone = true; mosaic.disconnect();
  try {
    const { artOf, groundOf } = await import('/small/art.js'), box = $('mosaic');
    for (const game of SMALL.slice(0, 12)) { const tile = el('span', 'tile'); tile.style.background = groundOf(game.slug); tile.innerHTML = artOf(game.slug); if (tile.firstChild) box.append(tile); }
    box.classList.add('on');
  } catch { /* the card reads fine without its drawings */ }
}, { rootMargin: '300px' });

// ---------- the controls ----------
// Drawn here, not by the kit's panel: a press changes the buttons in place, so the keyboard keeps its place.
function drawLooks() {
  const box = $('looks'), p = el('p', 'setting'); p.setAttribute('role', 'group'); p.setAttribute('aria-label', t('look'));
  p.append(el('b', '', t('look')));
  for (const v of ['wall', 'trailer', 'list']) {
    const b = el('button', v === val('look') ? 'on' : '', t(`look.${v}`)); b.type = 'button'; b.dataset.value = v; b.setAttribute('aria-pressed', String(v === val('look')));
    b.addEventListener('click', () => {
      if (val('look') === v) return; pick('look', v);
      for (const o of p.querySelectorAll('button')) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b)); }
      draw(); b.scrollIntoView({ block: 'nearest' });
    });
    p.append(b);
  }
  box.replaceChildren(p);
}
// One switch for the moving previews, above the pictures, with its word. Pressed means the previews move. Where the
// device asks for less motion or less data the previews are off, the switch is off, and its name says why.
function drawMotion() {
  // Forced: the switch stays in the Tab order (aria-disabled, not disabled), so a keyboard or screen-reader visitor
  // reaches it and hears why the pictures are still; a press does nothing.
  const b = $('motion'), off = still();
  b.hidden = false; b.classList.toggle('off', off); b.setAttribute('aria-pressed', String(!off));
  b.replaceChildren(el('span', 'ico'), el('span', '', t('motion')));
  if (forced()) { b.setAttribute('aria-disabled', 'true'); b.setAttribute('aria-label', `${t('motion')}: ${t('motionForced')}`); b.title = t('motionForced'); }
  else { b.removeAttribute('aria-disabled'); b.removeAttribute('aria-label'); b.removeAttribute('title'); }
}
$('motion').addEventListener('click', () => { if (forced()) return; pick('previews', val('previews') === 'still' ? 'moving' : 'still'); drawMotion(); choose(); });
for (const q of less) q.addEventListener('change', drawMotion);
function text() {
  document.documentElement.lang = W.lang(); W.apply(); document.title = t('title');
  const b = $('lang'); b.hidden = false; b.textContent = t('langTo'); b.setAttribute('aria-label', t('langAria')); b.lang = tr() ? 'en' : 'tr';
  $('who').setAttribute('aria-label', t('whoLabel')); $('count').textContent = '';
  drawLooks(); drawMotion(); drawWho(); more(); draw();
}
$('lang').addEventListener('click', () => {
  W.setLang(tr() ? 'en' : 'tr'); address(); text();
});
text(); mosaic.observe($('small'));
// For the checks: what the page is showing.
window.hubState = () => ({ look: val('look'), previews: val('previews'), forced: forced(), still: still(), lang: W.lang(), cards: document.querySelectorAll('#main a.card').length, playing: live ? live.closest('[data-slug]')?.dataset.slug ?? null : null, loops: document.querySelectorAll('img.loop').length, featured, who, shown: shown().map(g => g.slug), experiments: !$('experiments').hidden });
