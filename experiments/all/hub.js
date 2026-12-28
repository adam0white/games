// The Games room, the site root (served by src/worker.mjs; its files are in experiments/all/): the main games, each with a
// still and a short loop (previews/), on one screen that does not scroll (the List look is a list and does). The other
// three rooms are /small/, /today/ and /party/; the bars they share are all/rooms.js. The lists are
// experiments/experiments/catalog.js and experiments/small/catalog.js; nothing here counts by hand.
//
// Two settings (kit/settings.js): the look (key all:set:look), Trailer (the default) or List, switched by the List
// button beside Motion, and previews (all:set:previews), which turns the loops off. The lab takes no records under the name `all`
// (LAB_PROTOTYPES in human-framework apps/site/src/lab/games.ts), so both stay on this device and the page shows no
// recording notice.
//
// Loops: at most one plays at a time. It is the card under the pointer or with focus, else the first card on screen
// (a mouse) or the card nearest the middle of the screen (a finger). A loop is asked for only after its still has
// drawn and the card has stayed the pick for 200 ms (pointer, keyboard) or, on a touch screen, the page has rested for
// 700 ms; the List look on
// a phone plays none. A visitor who asks for less motion or less data (prefers-reduced-motion, Save-Data, prefers-reduced-data)
// gets stills by default and no loop is fetched, but Motion still works: a press plays the loops, and the choice is kept.
import { MAIN, slugOf } from '/experiments/catalog.js';
import { SMALL, playersOf as pocketPlayers } from '/small/catalog.js';
import { settings } from '/kit/settings.js';
import { words } from '/kit/i18n.js';
import { rooms, ROOMS } from '/all/rooms.js';
import { rememberLanguage, unsavedLanguage, withLang } from '../today/dailies.js';
import { PREVIEWS, LARGE, FACTS } from '/all/facts.js';
import { read, readJson, writeJson } from '/kit/save.js';
import { iconUrl } from './icons.js';
import { badgeChip, rememberVisits } from './badge-chip.js';
import { picnicSelection, siteName, visitRead, visitWrite } from './site.js';
import { picnicStore, ROW, playedAll, openedNext, seenNext, streakNext, localDay, OPENED, SEEN, STREAK } from './played.js';

const W = words({
  en: {
    title: 'Pick a game', sub: 'Browser games for a phone or a computer. Nothing to install: pick one and play.', skip: 'Skip to the games',
    list: 'List', cards: 'Cards', motion: 'Motion', motionLess: 'Still because your device asks for less motion or less data. Press to play.',
    whoLabel: 'Show games by who plays', 'who.all': 'All', 'who.solo': 'Solo', 'who.friend': 'With a friend', 'who.online': 'Online', 'who.story': 'Story', gamesLabel: 'Games',
    countAll: 'All {n} games', countSome: '{n} of {all} games',
    pSolo: 'Solo', pBot: 'vs bot', pPhone: '2 on one phone', pFriends: 'Friends by link', pOnline: 'Online',
    alsoSmall: 'Pocket games:', alsoSmallLabel: 'Two-player pocket games',
    trailerLabel: 'The games, one at a time', prev: 'Previous game', next: 'Next game',
    play: 'Play', show: 'Show {name}', showing: 'Showing {name}', others: 'Choose a game to show', start: 'Start here',
    needs3d: 'Needs 3D graphics, which are off in this browser',
    nights5: 'Five nights at a dam', innerVoice: 'A voice in a head', winVote: 'Win the vote', nightRounds: 'Night watch rounds', kitchenDebt: 'A kitchen in debt', climbers5: 'Five on the mountain', endless: 'Endless river', animals52: 'About 52 animals', cart: 'Cart to restaurant', rts: 'Real-time strategy', computer: 'Best on a computer', duel45: '45-second duel', bots: 'Bots fill the room', towerDefense: 'Tower defense', storyCampaign: 'Story campaign', idle: 'Idle game', paperTheatre: 'Paper theatre', quick: 'Quick runs', thumb: 'One thumb', campaign: 'Campaign', adventure3d: '3D adventure', ranked: 'Ranked ladder', modes3: 'Three modes', season16: '16-day season', hardChoices: 'Hard choices', questions8: 'Eight questions', guessEach: 'Guess each other', minuteDay: 'A minute a day', flowerDiary: 'Flower diary', enOnly: 'English only',
    cont: 'Continue', contAria: 'Games played on this device', inARow: '{n} days in a row',
    keysOk: 'Keyboard', played: 'Played',
    badges: 'Badges', close: 'Close', earned: 'Earned', progress: '{n} of {goal}',
  },
  tr: {
    title: 'Bir oyun seç', sub: 'Telefonda ya da bilgisayarda oynanan tarayıcı oyunları. Kurulum yok: birini seç ve oyna.', skip: 'Oyunlara geç',
    list: 'Liste', cards: 'Kartlar', motion: 'Hareket', motionLess: 'Cihazın daha az hareket ya da daha az veri istediği için sabit. Oynatmak için bas.',
    whoLabel: 'Oyunları kimin oynadığına göre göster', 'who.all': 'Hepsi', 'who.solo': 'Tek', 'who.friend': 'Arkadaşla', 'who.online': 'Çevrim içi', 'who.story': 'Hikâye', gamesLabel: 'Oyunlar',
    countAll: '{n} oyunun hepsi', countSome: '{all} oyundan {n} tanesi',
    pSolo: 'Tek kişilik', pBot: 'Bota karşı', pPhone: 'Tek telefonda 2 kişi', pFriends: 'Davet bağlantısıyla', pOnline: 'Çevrim içi',
    alsoSmall: 'Cep oyunları:', alsoSmallLabel: 'İki kişilik cep oyunları',
    trailerLabel: 'Oyunlar, sırayla', prev: 'Önceki oyun', next: 'Sonraki oyun',
    play: 'Oyna', show: '{name} oyununu göster', showing: 'Gösterilen: {name}', others: 'Gösterilecek oyunu seç', start: 'Buradan başla',
    needs3d: '3B grafik gerekiyor, bu tarayıcıda kapalı',
    nights5: 'Barajda beş gece', innerVoice: 'Zihindeki ses', winVote: 'Oylamayı kazan', nightRounds: 'Gece nöbeti', kitchenDebt: 'Borçlu bir mutfak', climbers5: 'Dağda beş kişi', endless: 'Sonsuz nehir', animals52: 'Yaklaşık 52 hayvan', cart: 'Tezgâhtan restorana', rts: 'Gerçek zamanlı strateji', computer: 'Bilgisayarda daha iyi', duel45: '45 saniyelik düello', bots: 'Odayı botlar doldurur', towerDefense: 'Kule savunması', storyCampaign: 'Hikâyeli bölümler', idle: 'Artımlı oyun', paperTheatre: 'Kâğıt tiyatrosu', quick: 'Kısa turlar', thumb: 'Tek başparmak', campaign: 'Bölümlü harekât', adventure3d: '3B macera', ranked: 'Dereceli sıralama', modes3: 'Üç mod', season16: '16 günlük mevsim', hardChoices: 'Zor seçimler', questions8: 'Sekiz soru', guessEach: 'Birbirini tahmin et', minuteDay: 'Günde bir dakika', flowerDiary: 'Çiçek günlüğü', enOnly: 'Yalnızca İngilizce',
    // The Continue row (2026-12-09): this Turkish has not been read by a native speaker.
    cont: 'Devam et', contAria: 'Bu cihazda oynanan oyunlar', inARow: '{n} gün üst üste',
    keysOk: 'Klavye', played: 'Oynandı',
    badges: 'Rozetler', close: 'Kapat', earned: 'Kazanıldı', progress: '{n} / {goal}',
  },
});
const t = W.t, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

// The owner's pick (2026-11-29): "Delete Wall. Default to trailer." Trailer is the default and List the other look.
// A stored 'stage' (the look before Trailer) or 'wall' (deleted) is read as 'trailer'. site.js preloads the Trailer still.
try { if (['stage', 'wall'].includes(localStorage.getItem('all:set:look'))) localStorage.setItem('all:set:look', 'trailer'); } catch { /* storage blocked: the default holds */ }
const set = settings('all', { look: { values: ['trailer', 'list'], def: 'trailer' }, previews: { values: ['moving', 'still'], def: 'moving' } });
const selection = picnicSelection(location.search, history.state);
let visitLook = selection.explicitGame ? 'trailer' : (history.state?.picnicLook && selection.look) || set.get('look');
const val = id => id === 'look' ? visitLook : set.get(id);
const pick = (id, v) => {
  if (id === 'look') { visitLook = v; visitWrite('hub:picnic:look', v); }
  set.set(id, v);
};
const less = [matchMedia('(prefers-reduced-motion: reduce)'), matchMedia('(prefers-reduced-data: reduce)')];
const forced = () => less.some(q => q.matches) || navigator.connection?.saveData === true; // the device asks for stills
// Motion: the visitor's own press wins, on this visit and later ones. Without one, the loops play unless the device asks
// for less motion or less data (owner, 2026-11-29: "when reduce motion is on, default to off of course, but still give
// the option"). The kit's get() cannot tell a stored 'moving' from the default, so the press is read from its key: the
// kit writes the key only on set(). `pressed` holds a press made on this visit where storage is blocked.
let pressed = null;
const choice = () => { if (pressed) return pressed; try { const v = localStorage.getItem('all:set:previews'); return v === 'moving' || v === 'still' ? v : null; } catch { return null; } };
const still = () => { const c = choice(); return c ? c === 'still' : forced(); };
const fine = matchMedia('(hover: hover) and (pointer: fine)');

// How a game is played: the catalog's words (MAIN entries, fourth item, `players`).
const WAYS = ['solo', 'same-phone', 'friend-link', 'online'];
const games = MAIN.map(([href, title, line, more]) => { const slug = slugOf(href); return { href, title, line, slug, has: PREVIEWS.has(slug), players: WAYS.filter(w => (more?.players || []).includes(w)), story: !!more?.story, name: more?.trTitle, ...(FACTS[slug] || {}) }; });
const withFriend = ways => ways.some(way => way === 'same-phone' || way === 'friend-link');
// Keep each filter in the address so it survives Play and Back.
const WHO = {
  all: games,
  solo: games.filter(g => g.players.includes('solo')),
  friend: games.filter(g => withFriend(g.players)),
  online: games.filter(g => g.players.includes('online')),
  story: games.filter(g => g.story),
};
// The filter's values before round 2 (Single player, Multiplayer) still open the nearest filter; the address is rewritten below.
const OLD_WHO = { single: 'solo', multi: 'friend' };
const asked = selection.who;
const allows = (filter, slug) => WHO[filter].some(g => g.slug === slug);
const explicitGame = selection.explicitGame && games.some(g => g.slug === selection.slug);
let who = Object.hasOwn(WHO, OLD_WHO[asked] ?? asked) ? OLD_WHO[asked] ?? asked : 'all';
if (!WHO[who].length || (explicitGame && !allows(who, selection.slug))) who = 'all';
const shown = () => WHO[who];
const tr = () => W.lang() === 'tr';
rememberLanguage(W.lang());
// The address follows the language and the filter, so a reload or Back brings the same page back.
function address() {
  try {
    const u = new URL(location.href);
    if (tr() || unsavedLanguage()) u.searchParams.set('lang', W.lang());
    else u.searchParams.delete('lang');
    if (who === 'all') u.searchParams.delete('who'); else u.searchParams.set('who', who);
    history.replaceState(history.state, '', u);
  } catch { /* the choice still holds for this visit */ }
}
if (who !== asked || (who !== 'all' && !selection.explicitWho) || new URLSearchParams(location.search).has('lang')) address();
const lineOf = game => (tr() && game.tr) || game.line;
// The name the game itself shows in this language (Lantern is Fener in Turkish), so the card and the game agree.
const nameOf = game => (tr() && game.name) || game.title;
const initialOf = game => game.initial || nameOf(game).slice(0, 1);
// Who plays, one piece per way the catalog lists: "Solo", "2 on one phone", "Friends by link", "Online". A duel
// played alone is against a bot and says so.
const playersOf = game => {
  const p = game.players, parts = [];
  if (p.includes('solo')) parts.push(t(game.bot ? 'pBot' : 'pSolo'));
  if (p.includes('same-phone')) parts.push(t('pPhone'));
  if (p.includes('friend-link')) parts.push(t('pFriends'));
  if (p.includes('online')) parts.push(t('pOnline'));
  if (game.keys && fine.matches) parts.push(t('keysOk'));
  if (tr() && game.enOnly) parts.push(t('enOnly'));
  return parts;
};
// The game showing in the Trailer look. It is kept in the history entry, so a reload or Back returns to the same game.
// `wanted` is the game the visitor last saw turn up; a filter without it shows its own first game but keeps `wanted`.
const savedFeatured = selection.slug;
let wanted = games.some(g => g.slug === savedFeatured) ? savedFeatured : shown()[0]?.slug;
let featured = wanted;
const keepView = () => {
  visitWrite('hub:picnic:who', who); visitWrite('hub:picnic:game', featured);
  try {
    const url = new URL(location.href);
    if (url.searchParams.has('g')) url.searchParams.set('g', featured);
    history.replaceState({ ...history.state, featured, picnicWho: who, picnicLook: val('look') }, '', url);
  } catch { /* the game still shows for this visit */ }
};
const keepFeatured = () => { wanted = featured; keepView(); };

// ---------- the pictures ----------
// A still that holds its place before it loads (width and height set, a fixed box in the stylesheet). The loop is added
// over it only while the card is the one playing. `sizes` lets a small picture take the small file.
const srcsetOf = (slug, big) => `/all/previews/${slug}-s.webp 200w, /all/previews/${slug}-m.webp 320w, /all/previews/${slug}.webp 640w${big && LARGE.has(slug) ? `, /all/previews/${slug}-l.webp 960w` : ''}`;
// The sizes of the first picture in each look: the same words as the preload in site.js (the check compares them).
const LIST_SIZES = '(min-width: 700px) 120px, 84px';
function shot(game, { eager = false, sizes, big = false }) {
  const box = el('span', 'shot');
  box.setAttribute('aria-hidden', 'true');
  if (!game.has) { box.classList.add('bare'); box.append(el('span', 'initial', initialOf(game))); return box; }
  box.dataset.loop = `/all/previews/${game.slug}-loop.webp`;
  box.style.setProperty('--small', `url(/all/previews/${game.slug}-s.webp)`);
  const img = el('img'); img.alt = ''; img.width = 640; img.height = 800; img.decoding = 'async'; img.sizes = sizes;
  if (eager) img.fetchPriority = 'high'; else img.loading = 'lazy';
  img.srcset = srcsetOf(game.slug, big); img.src = `/all/previews/${game.slug}.webp`;
  // A still that does not arrive: the card stands without a picture, with the game's initial.
  img.addEventListener('error', () => { delete box.dataset.loop; watch.unobserve(box); seen.delete(box); if (live === box) play(null); box.classList.add('bare'); img.replaceWith(el('span', 'initial', initialOf(game))); }, { once: true });
  box.append(img); return box;
}
const PERSON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="5" r="3" fill="currentColor"/><path d="M2 15c0-3.6 2.6-5.6 6-5.6s6 2 6 5.6z" fill="currentColor"/></svg>';
const PEOPLE = '<svg viewBox="0 0 22 16" width="19" height="14" aria-hidden="true"><circle cx="7" cy="5" r="3" fill="currentColor"/><path d="M1 15c0-3.6 2.6-5.6 6-5.6s6 2 6 5.6z" fill="currentColor"/><circle cx="15.5" cy="5.5" r="2.6" fill="currentColor" opacity=".7"/><path d="M14.6 15c0-2.2-.8-4-2-5.1.9-.4 1.9-.5 2.9-.5 3.1 0 5.5 1.9 5.5 5.6z" fill="currentColor" opacity=".7"/></svg>';
// Under the line: two facts (for the game to start with, "Start here" and one fact), then who plays on a row of its
// own (a quiet line with a small figure, not a button), so every game's words take the same room (owner, 2026-12-04).
const meta = game => {
  const p = el('span', 'meta');
  if (game.start) p.append(el('span', 'fact key', t('start')));
  if (game.story) p.append(el('span', 'fact key', t('who.story')));
  (game.facts || []).forEach((fact, i) => p.append(el('span', game.key && i === 0 ? 'fact key' : 'fact', t(fact))));
  // Each piece stays whole when the line wraps.
  const how = el('span', 'how'), parts = playersOf(game), list = el('span', 'ways'); how.innerHTML = game.players.some(w => w !== 'solo') ? PEOPLE : PERSON;
  parts.forEach((part, i) => list.append(el('span', '', part + (i < parts.length - 1 ? ' ·' : '')), ' ')); how.append(list); p.append(how);
  return p;
};
const words3 = (game, { big = false, lead = false } = {}) => {
  const s = el('span', 'text');
  s.append(el('b', 'name', nameOf(game)));
  s.append(el('span', 'line', lineOf(game)));
  s.append(meta(game));
  if (big) s.append(el('span', 'go', t('play')));
  return s;
};

// How long an animated WebP runs once, in ms: the sum of its frames' durations (24 bits at byte 12 of each ANMF
// chunk). 0 when the bytes are not an animated WebP.
function loopMs(buffer) {
  const v = new DataView(buffer), tag = p => String.fromCharCode(v.getUint8(p), v.getUint8(p + 1), v.getUint8(p + 2), v.getUint8(p + 3));
  if (v.byteLength < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return 0;
  let ms = 0;
  for (let p = 12; p + 8 <= v.byteLength;) {
    const len = v.getUint32(p + 4, true);
    if (tag(p) === 'ANMF' && p + 23 <= v.byteLength) ms += v.getUint8(p + 20) | v.getUint8(p + 21) << 8 | v.getUint8(p + 22) << 16;
    p += 8 + len + (len & 1);
  }
  return ms;
}
// A loop fetched ahead of its turn (the Trailer's next game): { url, ctrl, done }. play() takes it instead of fetching again.
let early = null;
function fetchEarly(url) {
  if (early?.url === url) return;
  early?.ctrl.abort(); const ctrl = new AbortController();
  early = { url, ctrl, done: fetch(url, { signal: ctrl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); }) };
  early.done.catch(() => {});
}
const dropEarly = () => { early?.ctrl.abort(); early = null; };

let live = null, hot = null, hotBy = null; const seen = new Set();
// How long a card must stay the pick before its loop is asked for: under the keyboard 200 ms; under a mouse 200 ms and
// on a touch screen 400 ms, both counted only from when the page has stopped scrolling for REST ms. So a slow scroll
// past the cards, with the finger or with a mouse wheel under a still pointer, fetches nothing.
const KEYS = 200, MOUSE = 200, DWELL = 400, REST = 300;
const roomy = matchMedia('(min-width: 700px)');
const band = matchMedia('(max-width: 699px) and (min-height: 650px) and (max-height: 840px)'); // as in hub.css
let ask = null; // the loop being fetched: { box, abort }
function play(box) {
  if (box === live) return;
  if (ask) { ask.abort(); ask = null; } // a loop on its way for a card that is no longer the pick is cancelled
  if (live) { live.classList.remove('live'); const old = live.querySelector('.loop'); if (old) { const url = old.src, free = () => URL.revokeObjectURL(url); old.remove(); if (old.complete) free(); else { old.addEventListener('load', free, { once: true }); old.addEventListener('error', free, { once: true }); } } } // freed once read: freeing it mid-load is an error in WebKit, and that game would never preview again
  live = box || null;
  if (!box) return;
  const keyed = box.closest('.card') === hot && hotBy === 'key', wait = keyed || box.closest('.trailer') ? KEYS : box.closest('.card') === hot ? MOUSE : DWELL;
  // A loop already fetched ahead for this card is used, not fetched again.
  const got = early?.url === box.dataset.loop ? early : null; if (got) early = null;
  const ctrl = got?.ctrl || new AbortController(); let timer = 0;
  const mine = { box, abort: () => { clearTimeout(timer); ctrl.abort(); } }; ask = mine;
  const go = (ms = wait) => { timer = setTimeout(() => {
    if (ask !== mine || live !== box || !box.dataset.loop) return;
    const rest = keyed ? 0 : REST + wait - (performance.now() - scrolled); if (rest > 20) return go(rest);
    // fetch, not img.src: a fetch can be cancelled when the card stops being the pick.
    const fresh = () => fetch(box.dataset.loop, { signal: ctrl.signal }).then(r => { if (!r.ok) throw new Error(r.status); return r.blob(); });
    // A fetch ahead that failed is tried once more in the open, as any loop is.
    (got ? got.done.catch(error => { if (error?.name === 'AbortError') throw error; return fresh(); }) : fresh()).then(async blob => {
      const ms = loopMs(await blob.arrayBuffer());
      if (ctrl.signal.aborted) return; // stopped while the bytes were read: a later pick of the same card fetches its own
      if (ask === mine) ask = null;
      if (live !== box) return;
      const img = el('img', 'loop'); if (ms) img.dataset.ms = String(ms); img.alt = ''; img.width = 480; img.height = 600; img.decoding = 'async';
      img.addEventListener('load', () => { if (live === box && img.isConnected) { img.dataset.from = String(performance.now()); box.classList.add('live'); box.dispatchEvent(new CustomEvent('looping', { bubbles: true })); } }, { once: true });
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
  const stills = still();
  if (stills) dropEarly();
  // The List look on a phone has pictures 84 px wide: a loop there costs data and shows little.
  if (!stills && !document.hidden && !(val('look') === 'list' && !roomy.matches)) {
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
document.addEventListener('visibilitychange', () => { if (document.hidden) dropEarly(); choose(); });
// Leaving the page (Play, a link, Back): a loop still on its way is cancelled here, not cut off by the browser (WebKit
// logs a cut-off fetch as an error), and the page leaves with no request open, which suits the back-forward cache.
addEventListener('pagehide', () => { play(null); dropEarly(); });
for (const q of [...less, fine, roomy]) q.addEventListener('change', choose);
function heat(card) {
  card.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hot = card; hotBy = 'mouse'; choose(); } });
  card.addEventListener('pointerleave', () => { if (hot === card) { hot = null; choose(); } });
  card.addEventListener('focus', () => { hot = card; hotBy = card.matches(':focus-visible') ? 'key' : 'mouse'; choose(); });
  card.addEventListener('blur', () => { if (hot === card) { hot = null; choose(); } });
}

// ---------- the two looks ----------
// Exile can also play on its survey map without WebGL.
const NEEDS_3D = new Set(['kitchen', 'cinderhill']);
let graphics3D;
function canDraw3D() {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    try { return !gl.isContextLost(); }
    finally { gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  } catch { return false; }
}
function card(game, i, sizes, opts) {
  const a = el('a', 'card game'); a.href = withLang(game.play || game.href, W.lang()); a.dataset.slug = game.slug;
  const pic = shot(game, { eager: i === 0, sizes, big: !!opts?.lead });
  if (game.focus != null) pic.style.setProperty('--focus', `${game.focus}%`);
  a.append(pic, words3(game, opts));
  if (NEEDS_3D.has(game.slug) && typeof requestAnimationFrame === 'function') {
    // The first frame can paint the card before creating a graphics context.
    graphics3D ??= new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(canDraw3D()))));
    graphics3D.then(ok => { if (!ok && a.isConnected) a.prepend(el('span', 'needs-3d', t('needs3d'))); });
  }
  heat(a); return a;
}
// TRAILER_SIZES: also in index.html. From 700 px the picture is whole beside the words, at most 512 px wide.
// SLIDE: how long a game shows when its loop's length cannot be read. A loop under TWICE ms plays twice.
const TRAILER_SIZES = '(min-width: 700px) 512px, 94vw', SLIDE = 5200, TWICE = 4500, AHEAD = 1400;
const FLOOR = 140; // the Trailer picture's least height on a phone held upright
let endTrailer = null; // stops the Trailer look's timer and listeners when the page is drawn again
let autoTurn = !selection.explicitGame;
const LOOKS = {
  // A quiet list with a small picture beside each game and the full line.
  list(box) {
    const ul = el('ul', 'games'); ul.setAttribute('role', 'list');
    shown().forEach((game, i) => { const li = el('li'); li.append(card(game, i, LIST_SIZES)); ul.append(li); });
    box.append(ul);
  },
  // One game at a time, as large as the screen allows. From 700 px the 4:5 picture is whole on the right, over a
  // blurred copy of itself, and the name, line and Play are on the left; on a phone only the name and Play lie over the
  // bottom of the picture, and the line and who plays are under it. The loop plays to its end (twice when it is short),
  // then the next game comes in. Any press, key or swipe that changes the game stops the turns for good; a pointer over
  // the picture or the keyboard inside it holds them. With stills only (less motion, less data, the Motion switch)
  // nothing turns by itself.
  trailer(box) {
    const list = shown(); if (!list.length) return;
    let at = Math.max(0, list.findIndex(g => g.slug === wanted)), timer = 0, held = false;
    let down = null, swiped = false;
    const wrap = el('div', 'trailer'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-roledescription', 'carousel'); wrap.setAttribute('aria-label', t('trailerLabel'));
    const slide = g => { const a = card(g, 0, TRAILER_SIZES, { big: true, lead: true }); a.classList.add('slide'); a.draggable = false; return a; };
    const stage = el('div', 'slidebox'); stage.append(slide(list[at]));
    const said = el('p', 'said'); said.setAttribute('role', 'status');
    const dots = el('div', 'dots'); dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', t('others'));
    const mark = () => { dots.querySelectorAll('.dot').forEach((d, i) => { d.setAttribute('aria-pressed', String(i === at)); d.tabIndex = i === at ? 0 : -1; }); };
    const reveal = () => {
      if (dots.scrollWidth <= dots.clientWidth) return;
      const target = dots.querySelector('[aria-pressed=true]');
      if (!target) return;
      const strip = dots.getBoundingClientRect(), pick = target.getBoundingClientRect();
      if (pick.left < strip.left || pick.right > strip.right) {
        dots.scrollLeft += pick.left + pick.width / 2 - strip.left - strip.width / 2;
      }
    };
    const show = (i, manual) => {
      i = (i + list.length) % list.length; clearTimeout(timer); if (manual) { autoTurn = false; dropEarly(); }
      if (i === at) { if (manual) keepFeatured(); return; }
      const inCard = stage.contains(document.activeElement), inDots = dots.contains(document.activeElement);
      at = i; featured = list[at].slug; keepFeatured(); const next = slide(list[at]), old = stage.firstChild.querySelector('.shot');
      if (old === live) play(null); watch.unobserve(old); seen.delete(old); stage.firstChild.replaceWith(next);
      const s = next.querySelector('.shot[data-loop]'); if (s) watch.observe(s);
      mark(); markPlayed(); reveal();
      if (inCard) next.focus({ preventScroll: true });
      else if (inDots) dots.querySelector('[tabindex="0"]').focus({ preventScroll: true });
      if (manual) said.textContent = t('showing', { name: nameOf(list[at]) });
      choose();
    };
    // The strip: a small picture of each game the filter shows (the game's initial where it has none), so a filter
    // changes what is on the screen even when the game showing is in it.
    // Fill the first row from the catalogue, then the second. A short filter fits in one.
    const columns = list.length > 8 ? Math.ceil(list.length / 2) : list.length;
    dots.style.setProperty('--cols', columns);
    list.forEach((g, i) => {
      const d = el('button', 'dot'); d.type = 'button'; d.dataset.slug = g.slug; d.setAttribute('aria-label', t('show', { name: nameOf(g) }));
      const th = el('span', 'thumb'); th.setAttribute('aria-hidden', 'true');
      const icon = iconUrl(g.slug);
      if (icon) th.style.backgroundImage = `url(${icon})`; else th.textContent = initialOf(g);
      d.title = nameOf(g);
      d.append(th, el('span', 'pick-name', nameOf(g))); d.addEventListener('click', () => show(i, true)); dots.append(d);
    });
    mark();
    const arrow = (cls, key, step) => { const b = el('button', `turn ${cls}`); b.type = 'button'; b.setAttribute('aria-label', t(key)); b.addEventListener('click', () => show(at + step, true)); return b; };
    // The loop has loaded: let it play to its end (twice when it is short), fetch the next game's loop AHEAD ms before,
    // then turn. After a hold the turn waits for the next end of the loop, so the game never changes mid-loop.
    const turn = () => {
      clearTimeout(timer); if (!autoTurn || held || down || list.length < 2 || still()) return;
      // The loop element itself marks this playing: a loop stopped and started again is a new element, so an old timer lapses.
      const loopNow = stage.querySelector('img.loop'), nextGame = list[(at + 1) % list.length], playing = () => autoTurn && !held && !down && !still() && loopNow?.isConnected;
      if (!loopNow) return;
      const ms = Number(loopNow.dataset.ms) || SLIDE, ran = performance.now() - Number(loopNow.dataset.from || performance.now());
      const end = Math.max(ms < TWICE ? 2 * ms : ms, Math.ceil(ran / ms) * ms), due = performance.now() + end - ran; // the next end of the loop
      timer = setTimeout(() => {
        if (!playing()) return;
        if (nextGame.has) fetchEarly(`/all/previews/${nextGame.slug}-loop.webp`); // play() takes it at the turn
        timer = setTimeout(() => { if (playing()) show(at + 1, false); }, Math.max(0, due - performance.now()));
      }, Math.max(0, end - ran - AHEAD));
    };
    wrap.addEventListener('looping', turn);
    const hold = on => { held = on; if (on) { clearTimeout(timer); dropEarly(); } else if (live && stage.contains(live) && live.classList.contains('live')) turn(); };
    wrap.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') hold(true); });
    wrap.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hold(wrap.contains(document.activeElement)); });
    wrap.addEventListener('focusin', () => hold(true));
    wrap.addEventListener('focusout', e => { if (!wrap.contains(e.relatedTarget)) hold(wrap.matches(':hover') && fine.matches); });
    wrap.addEventListener('keydown', e => {
      const row = dots.contains(e.target) && columns < list.length;
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1,
        ArrowUp: row && at >= columns ? at - columns : null, ArrowDown: row && at + columns < list.length ? at + columns : null }[e.key];
      if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); show(to, true);
    });
    // A sideways swipe on a touch screen turns the game; the tap that would follow it does not open the game.
    stage.addEventListener('pointerdown', e => {
      if (e.pointerType === 'mouse') return;
      if (!e.isPrimary) { down = null; turn(); return; } // leave a pinch to the browser
      down = { id: e.pointerId, x: e.clientX, y: e.clientY };
      clearTimeout(timer); dropEarly();
      swiped = false;
    });
    stage.addEventListener('pointerup', e => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; setTimeout(() => { swiped = false; }, 500); show(at + (dx < 0 ? 1 : -1), true); } // only the click that follows the swipe is cancelled
      else turn();
    });
    stage.addEventListener('pointercancel', () => { down = null; turn(); });
    stage.addEventListener('click', e => { if (swiped) { e.preventDefault(); swiped = false; } }, true);
    // The picture is as tall as the screen has room for under the page's head, so Play is on the first screen. On a
    // phone the words under the picture get the room of the tallest game's words (measured once per drawing), so the
    // dots do not move when the game turns, and the picture gets the rest.
    const fit = () => {
      reveal();
      const top = wrap.getBoundingClientRect().top + scrollY; let below = 0;
      wrap.style.removeProperty('--text');
      if (!roomy.matches) {
        const probe = el('div', 'card slide probe'); probe.setAttribute('aria-hidden', 'true');
        for (const g of games) probe.append(words3(g, { big: true, lead: true }));
        wrap.append(probe);
        const tallest = Math.max(...[...probe.children].map(t => t.offsetHeight));
        below = tallest + parseFloat(getComputedStyle(probe.firstElementChild).marginTop);
        probe.remove(); wrap.style.setProperty('--text', `${tallest}px`);
      }
      // The line of small games under With a friend stands under the strip; the tab bar (all/rooms.css) is the room's bottom.
      const also = $('also'), alsoRoom = also && !also.hidden ? also.offsetHeight + parseFloat(getComputedStyle(also).marginTop) : 0;
      const stripRoom = dots.offsetHeight + parseFloat(getComputedStyle(dots).marginTop) + alsoRoom, bar = parseFloat(getComputedStyle(document.body).paddingBottom) || 0;
      // The room is one screen and does not scroll (owner, 2026-12-16): the picture takes what is left, whatever the filter.
      // A phone too short for a picture of FLOOR px scrolls instead; on its side the floor is lower, so Play stays in view.
      const floor = innerHeight < 500 ? 130 : FLOOR;
      wrap.style.setProperty('--h', `${Math.floor(Math.min(roomy.matches ? 720 : 640, Math.max(floor, innerHeight - top - stripRoom - below - bar - 12)))}px`);
    };
    // Measured again a frame after a resize too: a phone that turns, or a resized window, can report the new height late.
    let refit = 0; const resized = () => { fit(); cancelAnimationFrame(refit); refit = requestAnimationFrame(fit); };
    addEventListener('resize', resized);
    // The Continue row above the Trailer comes or goes on a return from a game (drawCont): the picture follows, so the room stays one screen.
    const contBox = document.getElementById('cont'), contSize = contBox && 'ResizeObserver' in window ? new ResizeObserver(() => fit()) : null; contSize?.observe(contBox);
    endTrailer = () => { clearTimeout(timer); dropEarly(); cancelAnimationFrame(refit); removeEventListener('resize', resized); contSize?.disconnect(); };
    wrap.append(stage, arrow('prev', 'prev', -1), arrow('next', 'next', 1), dots, said); box.append(wrap); fit();
  },
};

// The filter above the games. A kind no game offers is left out.
function drawWho() {
  const box = $('who'); box.replaceChildren();
  if (!shown().length) who = 'all';
  for (const [w, list] of Object.entries(WHO)) {
    const n = list.length; if (!n) continue;
    const b = el('button'); b.type = 'button'; b.dataset.who = w; b.setAttribute('aria-pressed', String(w === who));
    b.append(el('span', '', t(`who.${w}`)), el('span', 'n', String(n)));
    b.addEventListener('click', () => {
      // A tap on a filter is newer than the game in the address: draw() picks a card the filter has and writes it there.
      if (who === w) return; who = w; address();
      for (const o of box.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o.dataset.who === who));
      draw(); flash();
    });
    box.append(b);
  }
}
// The count under the filter, on the screen in every look. With Lantern in every filter
// the Trailer's first game does not change, so the count and the strip of games are what show the filter worked.
function drawCount() {
  const n = shown().length;
  $('count').textContent = t(who === 'all' ? 'countAll' : 'countSome', { n, all: games.length });
}
// A short fade of the count and the games after a filter press (none where the device asks for less motion: hub.css).
function flash() { for (const e of [$('count'), $('main')]) { e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); } }
// Under "With a friend": each Pocket game that supports a shared phone or an invite link.
function drawAlso() {
  const row = $('also'); row.replaceChildren();
  const two = who === 'friend' ? SMALL.filter(game => withFriend(pocketPlayers(game))) : [];
  row.hidden = !two.length; if (row.hidden) return;
  row.setAttribute('aria-label', t('alsoSmallLabel')); row.append(el('span', 'also-h', t('alsoSmall')));
  for (const g of two) { const a = el('a', 'also-game', (tr() && g.name?.tr) || g.name?.en || g.slug); a.dataset.slug = g.slug; a.href = withLang(g.href, W.lang()); row.append(a); }
}

// "Played" on the picture of each main game this browser has played (drawCont reads which), and a dot on its small
// picture in the Trailer's strip. Marks only: the cards keep their size and their order.
let playedSlugs = new Set();
function markPlayed() {
  for (const a of document.querySelectorAll('#main a.card[data-slug]')) {
    const was = playedSlugs.has(a.dataset.slug), old = a.querySelector('.was');
    if (was && !old) { const b = el('span', 'was'); b.append(el('span', 'was-tick', '✓'), ' ' + t('played')); b.firstChild.setAttribute('aria-hidden', 'true'); a.querySelector('.shot')?.append(b); }
    else if (old) { if (was) old.lastChild.data = ' ' + t('played'); else old.remove(); }
  }
  for (const d of document.querySelectorAll('#main .dot[data-slug]')) d.classList.toggle('was', playedSlugs.has(d.dataset.slug));
}

function draw() {
  const box = $('main'), look = val('look');
  featured = allows(who, wanted) ? wanted : shown()[0].slug;
  keepView();
  play(null); seen.clear(); watch.disconnect(); hot = null; endTrailer?.(); endTrailer = null;
  $('games').dataset.who = who;
  drawCount(); drawAlso(); // before the Trailer measures the room it has
 
  box.dataset.look = look; document.body.dataset.look = look; box.replaceChildren(); LOOKS[look](box);
  for (const s of box.querySelectorAll('.card .shot[data-loop]')) watch.observe(s);
  markPlayed();
}

// ---------- what this browser has played ----------
// played.js reads the saves; nothing leaves the browser and there is no account. A fresh browser, and one whose storage
// is blocked or unreadable, gets the page as it was: #cont stays hidden and takes no room.
const store = picnicStore(read, readJson);
const book = badgeChip({ store, lang: W.lang, t });
// Keep one control and its accessible badge count across rotations.
const compact = matchMedia('(max-width: 899px)');
function placeBadges() {
  const chip = $('badgeChip'), focused = document.activeElement === chip;
  if (compact.matches) $('acct').before(chip);
  else $('cont').after(chip);
  if (focused) chip.focus({ preventScroll: true });
}
placeBadges();
compact.addEventListener('change', placeBadges);
// Every game the page can name, main games first, then the small games, in catalog order.
const smallOnly = new Set(SMALL.filter(s => !games.some(g => g.slug === s.slug)).map(s => s.slug));
const known = [...games.map(g => ({ slug: g.slug })), ...SMALL.filter(s => smallOnly.has(s.slug)).map(s => ({ slug: s.slug }))];
const knownSlugs = known.map(g => g.slug);
let visit = {}; // this visit's hub:seen record: { at, prev? }
let storiesPlayed = []; // story games with a save only IndexedDB holds, told by the badge reader a moment after the page draws
let everPlayed = []; // every game this browser has played, most recent first (played.js playedAll)
let run = 0; // days in a row this browser opened the page (hub:streak), 0 when unknown
function noteVisit() {
  try { const next = seenNext(readJson(SEEN, null), Date.now()); visit = next.record; if (next.write) writeJson(SEEN, next.record); } catch { visit = {}; }
  const before = readJson(STREAK, null);
  try {
    const next = streakNext(before, localDay());
    run = next.record.run;
    rememberVisits(before, run);
    if (next.write) writeJson(STREAK, next.record);
  } catch { run = 0; }
  book.refresh();
}
function drawCont() {
  const list = $('contList'), row = $('cont');
  if (!list || !row) return;
  try { everPlayed = playedAll(store, known, Date.now(), storiesPlayed); } catch { everPlayed = []; }
  playedSlugs = new Set(everPlayed.map(g => g.slug)); markPlayed();
  const left = list.scrollLeft;
  list.replaceChildren();
  for (const { slug } of everPlayed.slice(0, ROW)) {
    const main = games.find(g => g.slug === slug), small = main ? null : SMALL.find(s => s.slug === slug);
    if (!main && !small) continue;
    // The same address the game's card uses (Crumbwar's Feast), in the page's language.
    const a = el('a', 'cont-game'); a.dataset.slug = slug; a.href = withLang(main ? main.play || main.href : small.href, W.lang());
    const pic = el('span', 'cont-pic'); pic.setAttribute('aria-hidden', 'true');
    const icon = iconUrl(slug); if (icon) pic.style.backgroundImage = `url(${icon})`;
    a.append(pic, el('span', 'cont-name', main ? nameOf(main) : (tr() && small.name?.tr) || small.name?.en || slug));
    list.append(a);
  }
  row.hidden = !list.children.length;
  list.scrollLeft = left;
  contMore();
  const day = $('contDay'); if (day) { day.textContent = run >= 2 ? t('inARow', { n: run }) : ''; day.hidden = run < 2; }
}
// More games to the side: the row's end fades instead of cutting a name. A chip that only loses its padding is left as it is.
function contMore() {
  const list = $('contList'); if (!list) return;
  list.classList.toggle('more', list.scrollWidth - list.clientWidth - list.scrollLeft > 20);
}
$('contList')?.addEventListener('scroll', contMore, { passive: true });
addEventListener('resize', contMore);
document.addEventListener('hub:stories', e => { if (e.detail.join() === storiesPlayed.join()) return; storiesPlayed = e.detail; drawCont(); });
// A press on a game link (a card, a Trailer slide, the Continue row) keeps when it was pressed in hub:opened: the only
// evidence for the games served from another origin (Haul, Crumbwar) and for Exile. A swipe's cancelled click is not a press.
document.addEventListener('click', e => {
  if (e.defaultPrevented) return;
  const a = e.target?.closest?.('a[data-slug]'); if (!a) return;
  try { const next = openedNext(readJson(OPENED, null), a.dataset.slug, { now: Date.now(), slugs: knownSlugs }); if (next) writeJson(OPENED, next); } catch { /* storage blocked: nothing kept */ }
});
// Back from a game usually brings the page out of the back-forward cache without running this script again; the row and
// the visit are read again then, and when a tab kept in the background comes back into view.
const again = () => { noteVisit(); drawCont(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });

// ---------- the controls ----------
// Two controls side by side above the games: List, a button that is pressed while the list shows (not pressed: the
// Trailer), and Motion, an on/off switch (role switch, a knob in a track) for the moving previews. Until 2026-12-15 both
// were pressed-state pills, which read as one two-way view switch with both sides pressed. They are changed in place, so
// the keyboard keeps its place.
function drawView() {
  const b = $('view'), on = val('look') === 'list';
  b.hidden = false; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on);
  b.setAttribute('aria-label', t('list'));
  const picture = el('span', 'ico'); picture.setAttribute('aria-hidden', 'true');
  b.replaceChildren(picture, el('span', '', t(on ? 'cards' : 'list')));
}
$('view').addEventListener('click', () => {
  const look = val('look') === 'list' ? 'trailer' : 'list';
  if (look === 'list') {
    const url = new URL(location.href);
    if (url.searchParams.has('g')) { url.searchParams.delete('g'); history.replaceState({ ...history.state, featured: wanted }, '', url); }
  }
  pick('look', look); drawView(); draw();
});
// Where the device asks for less motion or less data and the visitor has not pressed Motion, the switch is off and its
// tooltip says why; a press plays the loops all the same.
function drawMotion() {
  const b = $('motion'), off = still(), why = off && !choice() && forced();
  b.hidden = false; b.classList.toggle('off', off); b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(!off));
  b.replaceChildren(el('span', 'ico'), el('span', '', t('motion')));
  if (why) b.title = t('motionLess'); else b.removeAttribute('title');
}
$('motion').addEventListener('click', () => { pressed = still() ? 'moving' : 'still'; pick('previews', pressed); drawMotion(); choose(); });
for (const q of less) q.addEventListener('change', drawMotion);
navigator.connection?.addEventListener?.('change', () => { drawMotion(); choose(); }); // Save-Data turned on or off
function text() {
  document.documentElement.lang = W.lang(); W.apply();
  // The room's name, then the site's (site.js), in the tab. The top bar, the tabs and Settings: all/rooms.js.
  document.title = `${t('title')} · ${siteName(W.lang())}`;
  room.draw(); book.draw();
  $('who').setAttribute('aria-label', t('whoLabel')); $('games').setAttribute('aria-label', t('gamesLabel'));
  // The Continue row before the games: the Trailer's picture is sized from where the Trailer starts (fit()).
  drawView(); drawMotion(); drawWho(); drawCont(); draw();
}
const room = rooms({ room: 'games', lang: W.lang, pick: code => {
  rememberLanguage(W.setLang(code), true);
  address(); text();
}, motion: { on: () => !still(), toggle: () => $('motion').click() } });
noteVisit(); text();
// A fresh visit from another tab in the room bar should resume the List. Leave explicit links, reloads and Back
// to the browser. Only the scroll offset for this filter lives in sessionStorage, alongside the remembered game.
const listPosition = () => 'hub:picnic:scroll:' + who;
addEventListener('pagehide', () => { if (val('look') === 'list') visitWrite(listPosition(), scrollY); });
if (val('look') === 'list' && !selection.explicitWho && !selection.explicitGame && !location.hash && document.referrer
  && performance.getEntriesByType?.('navigation')[0]?.type === 'navigate') {
  const from = new URL(document.referrer), y = Number(visitRead(listPosition()));
  if (from.origin === location.origin && Object.values(ROOMS).includes(from.pathname) && y > 0) scrollTo(0, y);
}
// rooms.js handles language changes on Back.
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  keepView();
  again();
});
// For the checks: what the page is showing.
window.hubState = () => ({ look: val('look'), previews: choice(), forced: forced(), still: still(), lang: W.lang(), cards: document.querySelectorAll('#main a.card').length, playing: live ? live.closest('[data-slug]')?.dataset.slug ?? null : null, loopMs: Number(live?.querySelector('img.loop')?.dataset.ms) || null, loops: document.querySelectorAll('img.loop').length, featured, who, shown: shown().map(g => g.slug), cont: [...document.querySelectorAll('#cont a')].map(a => a.dataset.slug), played: [...playedSlugs], visit: { ...visit } });

// The optional account (games bead lab-72tc). Only a browser that signed in on /you/ has hub:acct; a guest loads nothing
// more and makes no request. A signed-in browser sends its changed saves on load and when the page is put away; it never
// writes the account's copy here (a game tab left open would write its old state back over it): when the account has
// newer saves, or a game needs the player to pick, the Account entry top right says so (a dot, and its name) and /you/ does it. Failures are silent here
// (the account page shows them). The send on the way out is best effort: the next load finishes it.
let accountSync = null;
try {
  if (localStorage.getItem('hub:acct') !== null && location.hostname === 'pocketpicnic.party') {
    const waiting = result => { if (result?.choices?.length) room.account('choice'); else if (result?.waiting?.length) room.account('waiting'); };
    const quiet = away => { accountSync ??= import('/kit/account.js').then(a => a.syncAccount({ keepalive: away, sendOnly: true })).then(r => { if (!away) waiting(r); }).catch(() => {}).finally(() => { accountSync = null; }); };
    quiet(false);
    addEventListener('pagehide', () => quiet(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(true); });
  }
} catch { /* storage blocked: no account here */ }
