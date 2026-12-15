// The all-games page (served at the site root by src/worker.mjs; its files are in experiments/all/). The main games,
// each with a still and a short loop (previews/), then the small games and story games. The lists are
// experiments/experiments/catalog.js and experiments/small/catalog.js;
// nothing here counts by hand.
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
import { MAIN, STORY, SMALL_HOME } from '/experiments/catalog.js';
import { SMALL } from '/small/catalog.js';
import { settings } from '/kit/settings.js';
import { words } from '/kit/i18n.js';
import { topBar } from '/all/top.js';
import { read, readJson, writeJson } from '/kit/save.js';
import { NEWS } from '/today/news.js';
import { artFrame, fillArt } from '/today/art.js';
import { siteName } from './site.js';
import { playedGames, playedAll, openedNext, seenNext, streakNext, localDay, newsSince, OPENED, SEEN, STREAK } from './played.js';

// Games that have files in previews/. A main game added to the catalog before it is captured gets a plain card.
const PREVIEWS = new Set(['lantern', 'ant-promotion', 'kitchen', 'cinderhill', 'exile', 'haul', 'crumbwar', 'defence', 'fox',
  'murmur', 'stairwell', 'watch', 'pass', 'glance', 'rope']);
// Games with a 960 px still (previews/<slug>-l.webp, written by capture.mjs only where the capture is that sharp). It is
// offered to the large pictures only: the lead card and the Trailer slides.
const LARGE = new Set(['lantern']);
// Per game: the Turkish of the catalog's line (the game's own Turkish name is the catalog's trTitle), and one tag
// that sets the game apart (lines, tags and order chosen 2026-11-29 by blind judging, experiments/all/NOTES.md). `focus`: how far down the picture (in %) the play is, so the
// Trailer's wide cut of a 4:5 picture keeps it. `key` tags show on every card in both looks.
// `enOnly`: the Turkish card says "English only" (Exile; Cinderhill, owner 2026-12-02, lab-094: most of its campaign is
// English until lab-5w7.79). `play`: where the card's Play goes when that is not the catalog address (Crumbwar's picture
// shows Feast, so Play opens Feast; owner 2026-12-02, lab-1dlc). The catalog address still names the game everywhere else.
// `keys`: the game plays without a pointer, and its card says "Keyboard" (2026-12-15: only the three whose arrow keys
// were read in their code; add a game when its keys are checked).
const FACTS = {
  lantern: { focus: 72, start: true, facts: ['endless'], tr: 'Küçük bir tekneyi karanlık nehirde yönet, alevini şafağa kadar yanık tut.' },
  'ant-promotion': { focus: 50, facts: ['animals52', 'quick'], tr: 'Karınca olarak başla, senden zayıf hayvanları ye ve sırada ne olacağını seç.' },
  kitchen: { focus: 45, facts: ['cart', 'thumb'], keys: true, tr: 'Düşen yiyecekleri tepsiyle yakala ve misafirlerin siparişleri için pişir.' },
  cinderhill: { focus: 50, facts: ['rts', 'campaign'], enOnly: true, tr: 'Yuva kaz, yiyeceğe koku izleri çiz ve rakip karınca kolonisinden uzun yaşa.' },
  exile: { focus: 45, facts: ['computer', 'adventure3d'], key: true, keys: true, enOnly: true, tr: 'Ormanda bir kamp kur, baskını püskürt, sonra kardeşinin kalesine yürü.' },
  haul: { focus: 40, facts: ['duel45', 'ranked'], bot: true, tr: '20 karıncayı krakeri eve çekmekle şeker toplamak arasında böl.' },
  crumbwar: { focus: 50, facts: ['bots', 'modes3'], play: '/crumbwar/feast/', tr: 'Kalabalık bir odada bir koloni yönet: yiyeceği eve taşı, rakipleri ısır, büyü.' },
  defence: { focus: 42, facts: ['towerDefense', 'storyCampaign'], tr: 'Küçük bir bedende beş yeri koru: bağışıklık hücresi havuzları aç, hücreleri büyüt ve onlara sinyal ver.' },
  fox: { focus: 45, facts: ['idle', 'paperTheatre'], keys: true, enOnly: true, tr: 'Kâğıttan bir ayla bir masal anlat, masalı bir arkadaşına öğret ve kendi ellerinle bir tiyatro kurup büyüt.' },
};
const W = words({
  en: {
    title: 'Pick a game', sub: 'Browser games for a phone or a computer. Nothing to install: pick one and play.', skip: 'Skip to the games', main: 'Main games', more: 'More to play',
    list: 'List', motion: 'Motion', motionLess: 'Still because your device asks for less motion or less data. Press to play.',
    whoLabel: 'Show games by who plays', 'who.all': 'All', 'who.solo': 'Solo', 'who.friend': 'With a friend', 'who.online': 'Online', 'who.story': 'Story',
    countAll: 'All {n} games', countBoth: '{n} games + {s} story games', countSome: '{n} of {all} games', countStory: '{n} story games', storyNote: 'The people in these games are simulated. They can say no.',
    pSolo: 'Solo', pBot: 'vs bot', pPhone: '2 on one phone', pFriends: 'Friends by link', pOnline: 'Online',
    alsoSmall: 'Two-player small games too: {names}.', alsoSmallPlain: 'The small games have two-player games too.',
    trailerLabel: 'The main games, one at a time', prev: 'Previous game', next: 'Next game',
    play: 'Play', show: 'Show {name}', showing: 'Showing {name}', others: 'Choose a game to show', start: 'Start here',
    small: 'Small games', smallLine: '{n} short games, a few minutes each.', smallOne: 'One short game, a few minutes long.',
    story: 'Story games',
    endless: 'Endless river', animals52: 'About 52 animals', cart: 'Cart to restaurant', rts: 'Real-time strategy', computer: 'Best on a computer', duel45: '45-second duel', bots: 'Bots fill the room', towerDefense: 'Tower defense', storyCampaign: 'Story campaign', idle: 'Idle game', paperTheatre: 'Paper theatre', quick: 'Quick runs', thumb: 'One thumb', campaign: 'Campaign', adventure3d: '3D adventure', ranked: 'Ranked ladder', modes3: 'Three modes', enOnly: 'English only',
    about: 'About', privacy: 'Privacy', follow: 'Follow (feed)',
    cont: 'Continue', contAria: 'Games played on this device', inARow: '{n} days in a row', newSince: 'New:', newMore: '+{n} more',
    keysOk: 'Keyboard', played: 'Played', shelf: 'Your shelf', shelfLine: '{n} of {all} games played',
    quickQ: 'Have 2 minutes?', quickGo: 'Pick one for me', quickAgain: 'Another',
    settings: 'Settings', close: 'Close', setLang: 'Language', setMotion: 'Moving previews', setMotionNote: 'The short loops on this page.',
    setMusic: 'Music', setMusicNote: 'In most games with music. Lantern keeps its own switch.', setSound: 'Small games home sounds', setSoundNote: 'Each game has its own Sound switch.',
    setOffline: 'Keep copies for offline play', setOfflineNote: 'Pages and games you have opened open again without a connection.',
  },
  tr: {
    title: 'Bir oyun seç', sub: 'Telefonda ya da bilgisayarda oynanan tarayıcı oyunları. Kurulum yok: birini seç ve oyna.', skip: 'Oyunlara geç', main: 'Ana oyunlar', more: 'Oynanacak başka şeyler',
    list: 'Liste', motion: 'Hareket', motionLess: 'Cihazın daha az hareket ya da daha az veri istediği için sabit. Oynatmak için bas.',
    whoLabel: 'Oyunları kimin oynadığına göre göster', 'who.all': 'Hepsi', 'who.solo': 'Tek', 'who.friend': 'Arkadaşla', 'who.online': 'Çevrim içi', 'who.story': 'Hikâye',
    countAll: '{n} oyunun hepsi', countBoth: '{n} oyun + {s} hikâye oyunu', countSome: '{all} oyundan {n} tanesi', countStory: '{n} hikâye oyunu', storyNote: 'Bu oyunlardaki insanlar simüle edilir. Hayır diyebilirler.',
    pSolo: 'Tek kişilik', pBot: 'Bota karşı', pPhone: 'Tek telefonda 2 kişi', pFriends: 'Davet bağlantısıyla', pOnline: 'Çevrim içi',
    alsoSmall: 'Küçük oyunlarda da iki kişilik oyunlar var: {names}.', alsoSmallPlain: 'Küçük oyunlarda da iki kişilik oyunlar var.',
    trailerLabel: 'Ana oyunlar, sırayla', prev: 'Önceki oyun', next: 'Sonraki oyun',
    play: 'Oyna', show: '{name} oyununu göster', showing: 'Gösterilen: {name}', others: 'Gösterilecek oyunu seç', start: 'Buradan başla',
    small: 'Küçük oyunlar', smallLine: '{n} kısa oyun, her biri birkaç dakika.', smallOne: 'Birkaç dakikalık bir kısa oyun.',
    story: 'Hikâye oyunları',
    endless: 'Sonsuz nehir', animals52: 'Yaklaşık 52 hayvan', cart: 'Tezgâhtan restorana', rts: 'Gerçek zamanlı strateji', computer: 'Bilgisayarda daha iyi', duel45: '45 saniyelik düello', bots: 'Odayı botlar doldurur', towerDefense: 'Kule savunması', storyCampaign: 'Hikâyeli bölümler', idle: 'Artımlı oyun', paperTheatre: 'Kâğıt tiyatrosu', quick: 'Kısa turlar', thumb: 'Tek başparmak', campaign: 'Bölümlü harekât', adventure3d: '3B macera', ranked: 'Dereceli sıralama', modes3: 'Üç mod', enOnly: 'Yalnızca İngilizce',
    about: 'Hakkında', privacy: 'Gizlilik', follow: 'Takip et (akış)',
    // The Continue row and the line about what is new (2026-12-09): this Turkish has not been read by a native speaker.
    cont: 'Devam et', contAria: 'Bu cihazda oynanan oyunlar', inARow: '{n} gün üst üste', newSince: 'Yeni:', newMore: '+{n} daha',
    // The shelf, the picker and the Settings sheet (2026-12-15): this Turkish has not been read by a native speaker.
    keysOk: 'Klavye', played: 'Oynandı', shelf: 'Rafın', shelfLine: '{all} oyundan {n} tanesi oynandı',
    quickQ: '2 dakikan var mı?', quickGo: 'Benim için seç', quickAgain: 'Başka biri',
    settings: 'Ayarlar', close: 'Kapat', setLang: 'Dil', setMotion: 'Hareketli önizlemeler', setMotionNote: 'Bu sayfadaki kısa döngüler.',
    setMusic: 'Müzik', setMusicNote: 'Müziği olan çoğu oyunda. Fener kendi anahtarını kullanır.', setSound: 'Küçük oyunlar sayfasının sesleri', setSoundNote: 'Her oyunun kendi Ses anahtarı vardır.',
    setOffline: 'Çevrimdışı oynamak için kopya tut', setOfflineNote: 'Açtığın sayfalar ve oyunlar bağlantı olmadan yeniden açılır.',
  },
});
const t = W.t, $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const slugOf = href => href.replace(/^\/|\/$/g, '');

// The owner's pick (2026-11-29): "Delete Wall. Default to trailer." Trailer is the default and List the other look.
// A stored 'stage' (the look before Trailer) or 'wall' (deleted) is read as 'trailer'. index.html does the same before
// it preloads the first picture.
try { if (['stage', 'wall'].includes(localStorage.getItem('all:set:look'))) localStorage.setItem('all:set:look', 'trailer'); } catch { /* storage blocked: the default holds */ }
const set = settings('all', { look: { values: ['trailer', 'list'], def: 'trailer' }, previews: { values: ['moving', 'still'], def: 'moving' } });
const val = id => set.get(id), pick = (id, v) => set.set(id, v); // the kit holds a choice for the visit where storage is blocked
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
const games = MAIN.map(([href, title, line, more]) => { const slug = slugOf(href); return { href, title, line, slug, has: PREVIEWS.has(slug), players: WAYS.filter(w => (more?.players || []).includes(w)), name: more?.trTitle, ...(FACTS[slug] || {}) }; });
// The story games' pictures: how far down (in %) the part is that the phone's wide cut keeps (`focus` in FACTS).
const STORY_FOCUS = { murmur: 58, stairwell: 42, watch: 40, pass: 34, glance: 25, rope: 26 };
const stories = STORY.map(([href, title, line, tr]) => { const slug = slugOf(href); return { href, title, line, tr, slug, has: PREVIEWS.has(slug), focus: STORY_FOCUS[slug], story: true, players: ['solo'], initial: title.replace(/^The /, '').slice(0, 1) }; });
// Where the story games stand while All or Solo shows (owner, 2026-12-15: "I don't like that we're basically hiding the
// story games from the main list"). Three layouts for the owner to pick from, chosen by the address (?stories=) and kept
// nowhere; the two not picked are then deleted, with their rules in hub.css.
//   shelf  a section of its own under the Today row: all six, each with its picture and name
//   mixed  (the default) in the main list after the nine, with a Story tag; the Trailer's strip has a second row for them
//   card   one story game large under the Today row, with a small picture of each to change it
// None moves a main game, and MAIN is as it was: the other pages that read it see nine games.
const STORIES = ['mixed', 'shelf', 'card'];
const storiesAs = (v => STORIES.includes(v) ? v : STORIES[0])(new URLSearchParams(location.search).get('stories'));
const mixed = storiesAs === 'mixed', withStories = list => mixed ? [...list, ...stories] : list;
// Keep each filter in the address so it survives Play and Back. Story has its own list.
const WHO = {
  all: withStories(games),
  solo: withStories(games.filter(g => g.players.includes('solo'))),
  friend: games.filter(g => g.players.some(p => p === 'same-phone' || p === 'friend-link')),
  online: games.filter(g => g.players.includes('online')),
  story: stories,
};
// The filter's values before round 2 (Single player, Multiplayer) still open the nearest filter; the address is rewritten below.
const OLD_WHO = { single: 'solo', multi: 'friend' };
const asked = new URLSearchParams(location.search).get('who') || 'all';
let who = (w => Object.hasOwn(WHO, w) ? w : 'all')(OLD_WHO[asked] || asked);
const shown = () => WHO[who];
const tr = () => W.lang() === 'tr';
// A game reads the language from its address, so a Turkish visitor gets Turkish there even where storage is blocked.
const langQuery = () => W.lang() === 'en' ? '' : `?lang=${W.lang()}`;
// The address follows the language and the filter, so a reload or Back brings the same page back.
function address() {
  try { const u = new URL(location.href); if (W.lang() === 'en') u.searchParams.delete('lang'); else u.searchParams.set('lang', W.lang()); if (who === 'all') u.searchParams.delete('who'); else u.searchParams.set('who', who); history.replaceState(history.state, '', u); } catch { /* the choice still holds for this visit */ }
}
// ?who=single opens Solo, and the address says so. An address that names a language is written in this page's form
// (none for English): Back to a ?lang=tr address after English was chosen on another page shows English (kit/i18n.js).
if (Object.hasOwn(OLD_WHO, asked) || new URLSearchParams(location.search).has('lang')) address();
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
  if (game.keys) parts.push(t('keysOk'));
  if (tr() && game.enOnly) parts.push(t('enOnly'));
  return parts;
};
// The game showing in the Trailer look. It is kept in the history entry, so a reload or Back returns to the same game.
// `wanted` is the game the visitor last saw turn up; a filter without it shows its own first game but keeps `wanted`.
const savedFeatured = history.state?.featured;
let featured = [...games, ...stories].some(g => g.slug === savedFeatured) ? savedFeatured : shown()[0]?.slug;
let wanted = featured;
const keepFeatured = () => { wanted = featured; try { history.replaceState({ ...history.state, featured }, ''); } catch { /* the game still shows for this visit */ } };

// ---------- the pictures ----------
// A still that holds its place before it loads (width and height set, a fixed box in the stylesheet). The loop is added
// over it only while the card is the one playing. `sizes` lets a small picture take the small file.
const srcsetOf = (slug, big) => `/all/previews/${slug}-s.webp 200w, /all/previews/${slug}-m.webp 320w, /all/previews/${slug}.webp 640w${big && LARGE.has(slug) ? `, /all/previews/${slug}-l.webp 960w` : ''}`;
// The sizes of the first picture in each look: the same words as the preload script in index.html (the check compares them).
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
  if (!game.story || (mixed && who !== 'story')) s.append(meta(game)); // in a group of story games the tag says nothing new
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
const band = matchMedia('(max-width: 699px) and (min-height: 650px) and (max-height: 840px)'); // as in hub.css and today/strip.css
let ask = null; // the loop being fetched: { box, abort }
function play(box) {
  if (box === live) return;
  if (ask) { ask.abort(); ask = null; } // a loop on its way for a card that is no longer the pick is cancelled
  if (live) { live.classList.remove('live'); const old = live.querySelector('.loop'); if (old) { URL.revokeObjectURL(old.src); old.remove(); } }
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
    const on = [...seen].filter(s => s.isConnected && s.closest('#main')); // a story card's loop plays only under the pointer or focus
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
function card(game, i, sizes, opts) {
  const a = el('a', 'card game'); a.href = (game.play || game.href) + langQuery(); a.dataset.slug = game.slug;
  const pic = shot(game, { eager: i === 0, sizes, big: !!opts?.lead });
  if (game.focus != null) pic.style.setProperty('--focus', `${game.focus}%`);
  a.append(pic, words3(game, opts)); heat(a); return a;
}
// TRAILER_SIZES: also in index.html. From 700 px the picture is whole beside the words, at most 512 px wide.
// SLIDE: how long a game shows when its loop's length cannot be read. A loop under TWICE ms plays twice.
const TRAILER_SIZES = '(min-width: 700px) 512px, 94vw', SLIDE = 5200, TWICE = 4500, AHEAD = 1400;
const OVER = 64; // on a phone, the height of the Trailer's name and Play row over the bottom of the picture (hub.css)
let endTrailer = null; // stops the Trailer look's timer and listeners when the page is drawn again
let autoTurn = true;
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
    featured = list[at].slug; // a filter without the wanted game starts at its first, and remembers the wanted one
    const wrap = el('div', 'trailer'); wrap.setAttribute('role', 'group'); wrap.setAttribute('aria-roledescription', 'carousel'); wrap.setAttribute('aria-label', t(who === 'story' ? 'story' : 'trailerLabel'));
    const slide = g => { const a = card(g, 0, TRAILER_SIZES, { big: true, lead: true }); a.classList.add('slide'); a.draggable = false; return a; };
    const stage = el('div', 'slidebox'); stage.append(slide(list[at]));
    const said = el('p', 'said'); said.setAttribute('role', 'status');
    const dots = el('div', 'dots'); dots.setAttribute('role', 'group'); dots.setAttribute('aria-label', t('others'));
    // The picks share the screen's width (hub.css .dots). Only a list too long for that scrolls sideways: the pick of the game showing is kept inside it.
    const reveal = () => { const d = dots.querySelectorAll('.dot')[at]; if (!d || dots.scrollWidth <= dots.clientWidth) return; const left = d.offsetLeft - dots.offsetLeft; if (left < dots.scrollLeft) dots.scrollLeft = left; else if (left + d.offsetWidth > dots.scrollLeft + dots.clientWidth) dots.scrollLeft = left + d.offsetWidth - dots.clientWidth; };
    const mark = () => { dots.querySelectorAll('.dot').forEach((d, i) => { d.setAttribute('aria-pressed', String(i === at)); d.tabIndex = i === at ? 0 : -1; }); reveal(); };
    const show = (i, manual) => {
      i = (i + list.length) % list.length; clearTimeout(timer); if (manual) { autoTurn = false; dropEarly(); }
      if (i === at) return;
      const inCard = stage.contains(document.activeElement), inDots = dots.contains(document.activeElement);
      at = i; featured = list[at].slug; keepFeatured(); const next = slide(list[at]), old = stage.firstChild.querySelector('.shot');
      if (old === live) play(null); watch.unobserve(old); seen.delete(old); stage.firstChild.replaceWith(next);
      const s = next.querySelector('.shot[data-loop]'); if (s) watch.observe(s);
      mark(); markPlayed(); if (inCard) next.focus(); else if (inDots) dots.querySelector('[tabindex="0"]').focus();
      if (manual) said.textContent = t('showing', { name: nameOf(list[at]) });
      choose();
    };
    // The strip: a small picture of each game the filter shows (the game's initial where it has none), so a filter
    // changes what is on the screen even when the game showing is in it.
    // Mixed: the story games have a row of their own in the strip, so no phone needs a sideways scroll for fifteen.
    const two = mixed && who !== 'story' && list.some(g => g.story); if (two) dots.classList.add('two');
    list.forEach((g, i) => {
      if (two && g.story && !list[i - 1]?.story) { const h = el('span', 'dots-h', t('who.story')); h.setAttribute('aria-hidden', 'true'); dots.append(h); }
      const d = el('button', 'dot'); d.type = 'button'; d.dataset.slug = g.slug; d.setAttribute('aria-label', t('show', { name: nameOf(g) }));
      const th = el('span', 'thumb'); th.setAttribute('aria-hidden', 'true');
      if (g.has) th.style.backgroundImage = `url(/all/previews/${g.slug}-s.webp)`; else th.textContent = initialOf(g);
      d.append(th); d.addEventListener('click', () => show(i, true)); dots.append(d);
    });
    mark();
    const arrow = (cls, key, step) => { const b = el('button', `turn ${cls}`); b.type = 'button'; b.setAttribute('aria-label', t(key)); b.addEventListener('click', () => show(at + step, true)); return b; };
    // The loop has loaded: let it play to its end (twice when it is short), fetch the next game's loop AHEAD ms before,
    // then turn. After a hold the turn waits for the next end of the loop, so the game never changes mid-loop.
    const turn = () => {
      clearTimeout(timer); if (!autoTurn || held || list.length < 2 || still()) return;
      // The loop element itself marks this playing: a loop stopped and started again is a new element, so an old timer lapses.
      const loopNow = stage.querySelector('img.loop'), nextGame = list[(at + 1) % list.length], playing = () => autoTurn && !held && !still() && loopNow?.isConnected;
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
      const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: list.length - 1 }[e.key]; if (to == null || e.altKey || e.ctrlKey || e.metaKey) return;
      e.preventDefault(); show(to, true);
    });
    // A sideways swipe on a touch screen turns the game; the tap that would follow it does not open the game.
    let down = null, swiped = false;
    stage.addEventListener('pointerdown', e => {
      down = e.pointerType !== 'mouse' && e.isPrimary && !down ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
      swiped = false;
    });
    stage.addEventListener('pointerup', e => {
      if (!down || e.pointerId !== down.id) return;
      const dx = e.clientX - down.x, dy = e.clientY - down.y; down = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { swiped = true; setTimeout(() => { swiped = false; }, 500); show(at + (dx < 0 ? 1 : -1), true); } // only the click that follows the swipe is cancelled
    });
    stage.addEventListener('pointercancel', () => { down = null; });
    stage.addEventListener('click', e => { if (swiped) { e.preventDefault(); swiped = false; } }, true);
    // The picture is as tall as the screen has room for under the page's head, so Play is on the first screen. On a
    // phone the words under the picture get the room of the tallest game's words (measured once per drawing), so the
    // dots do not move when the game turns, and the picture gets the rest, never less than 232 px (150 px on a phone held sideways).
    const fit = () => {
      const top = wrap.getBoundingClientRect().top + scrollY; let below = 0;
      wrap.style.removeProperty('--text');
      if (!roomy.matches) {
        const probe = el('div', 'card slide probe'); probe.setAttribute('aria-hidden', 'true');
        for (const g of list) probe.append(words3(g, { big: true, lead: true }));
        wrap.append(probe); const tallest = Math.max(...[...probe.children].map(t => t.offsetHeight)); probe.remove();
        wrap.style.setProperty('--text', `${tallest}px`); below = tallest - OVER;
      }
      // From 700 px the Today row under the Trailer (today/strip.js) is on the first screen too: the picture gives up its height.
      const today = document.getElementById('today'); // on a phone too since 2026-12-04, so the dailies start on the first screen
      const todayRoom = today ? today.offsetHeight + parseFloat(getComputedStyle(today).marginTop) + 4 : 0;
      const stripRoom = dots.offsetHeight + parseFloat(getComputedStyle(dots).marginTop) + 4;
      // A phone with its browser bars showing (the band where the Today row is one line, today/strip.css) that also shows
      // the Continue row: a lower floor, 186 px, so the Today row stays on the first screen too (at 375 by 667 the row
      // needs 43 px of the picture's 232, measured 2026-12-15).
      const floor = innerHeight < 500 ? 150 : mixed && who !== 'story' && innerHeight >= 650 ? (document.getElementById('since')?.hidden === false ? 150 : 196) : band.matches && document.getElementById('since')?.hidden === false ? 186 : 232;
      wrap.style.setProperty('--h', `${Math.round(Math.min(640, Math.max(floor, innerHeight - top - stripRoom - below - todayRoom)))}px`); // a phone on its side: a lower floor, so Play stays on the first screen
    };
    // Measured again a frame after a resize too: a phone that turns, or a resized window, can report the new height late.
    let refit = 0; const resized = () => { fit(); cancelAnimationFrame(refit); refit = requestAnimationFrame(fit); };
    addEventListener('resize', resized);
    // The Today row fills in after the page draws (today/strip.js): the picture gives up the row's height when it does.
    const todayBox = document.getElementById('today'), todaySize = todayBox && 'ResizeObserver' in window ? new ResizeObserver(() => fit()) : null; todaySize?.observe(todayBox);
    // The Continue row above the Trailer comes or goes on a return from a game (drawSince): the picture follows, so Play stays on the first screen.
    const sinceBox = document.getElementById('since'); if (sinceBox) todaySize?.observe(sinceBox);
    // The Today row can grow a line when its pulse arrives or the language changes; the picture follows.
    let todayH = 0; const rowSeen = new ResizeObserver(([e]) => { const h = Math.round(e.contentRect.height); if (h !== todayH) { todayH = h; if (roomy.matches) fit(); } });
    const todayRow = document.getElementById('today'); if (todayRow) rowSeen.observe(todayRow);
    endTrailer = () => { clearTimeout(timer); dropEarly(); cancelAnimationFrame(refit); removeEventListener('resize', resized); todaySize?.disconnect(); rowSeen.disconnect(); };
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
      if (who === w) return; who = w; address();
      for (const o of box.querySelectorAll('button')) o.setAttribute('aria-pressed', String(o === b));
      draw(); flash();
    });
    box.append(b);
  }
}
// The count under the filter, on the screen in every look. With Lantern in every filter
// the Trailer's first game does not change, so the count and the strip of games are what show the filter worked.
function drawCount() {
  const n = shown().length;
  const key = who === 'story' ? 'countStory' : who === 'all' ? (mixed ? 'countAll' : 'countBoth') : 'countSome';
  $('count').textContent = t(key, { n, s: stories.length, all: WHO.all.length });
}
// A short fade of the count and the games after a filter press (none where the device asks for less motion: hub.css).
function flash() { for (const e of [$('count'), $('main')]) { e.classList.remove('fresh'); void e.offsetWidth; e.classList.add('fresh'); } }
// Under "With a friend": the small games have two-player games too. They are named when the small games' list says
// who plays each (a `players` field); without that the line is a plain link.
function drawAlso() {
  const a = $('also'); a.hidden = who !== 'friend' || !SMALL.length; if (a.hidden) return;
  const two = SMALL.filter(g => [].concat(g.players ?? []).some(p => p === 'same-phone' || p === 'friend-link')).slice(0, 3).map(g => (tr() && g.name?.tr) || g.name?.en).filter(Boolean);
  a.href = SMALL_HOME + langQuery(); a.textContent = two.length ? t('alsoSmall', { names: two.join(', ') }) : t('alsoSmallPlain');
}

// "Played" on the picture of each main game this browser has played (drawSince reads which), and a dot on its small
// picture in the Trailer's strip. Marks only: the cards keep their size and their order.
let playedSlugs = new Set();
function markPlayed() {
  for (const a of document.querySelectorAll('#main a.card[data-slug], #stories a.card[data-slug]')) {
    const was = playedSlugs.has(a.dataset.slug), old = a.querySelector('.was');
    if (was && !old) { const b = el('span', 'was'); b.append(el('span', 'was-tick', '✓'), ' ' + t('played')); b.firstChild.setAttribute('aria-hidden', 'true'); a.querySelector('.shot')?.append(b); }
    else if (old) { if (was) old.lastChild.data = ' ' + t('played'); else old.remove(); }
  }
  for (const d of document.querySelectorAll('#main .dot[data-slug], #stories .dot[data-slug]')) d.classList.toggle('was', playedSlugs.has(d.dataset.slug));
}

// The story games under the Today row (the shelf and card layouts), while the filter shows games for one player.
const STORY_SIZES = '(min-width: 700px) 170px, 30vw';
let storyShown = null; // the card layout: the story game on show, once the visitor has pressed one
function drawStories() {
  const section = $('stories'), box = $('storyList'); if (!section || !box) return;
  section.hidden = mixed || (who !== 'all' && who !== 'solo'); box.replaceChildren(); box.dataset.as = storiesAs;
  if (section.hidden) return;
  if (storiesAs === 'shelf') { for (const g of stories) box.append(card(g, -1, STORY_SIZES)); return; }
  const g = stories.find(s => s.slug === storyShown) || stories.find(s => !playedSlugs.has(s.slug)) || stories[0];
  const picks = el('div', 'dots'); picks.setAttribute('role', 'group'); picks.setAttribute('aria-label', t('others'));
  for (const s of stories) {
    const d = el('button', 'dot'); d.type = 'button'; d.dataset.slug = s.slug; d.setAttribute('aria-label', t('show', { name: nameOf(s) })); d.setAttribute('aria-pressed', String(s === g));
    const th = el('span', 'thumb'); th.setAttribute('aria-hidden', 'true'); th.style.backgroundImage = `url(/all/previews/${s.slug}-s.webp)`; d.append(th);
    d.addEventListener('click', () => { storyShown = s.slug; drawStories(); markPlayed(); for (const x of box.querySelectorAll('.shot[data-loop]')) watch.observe(x); box.querySelector(`.dot[data-slug="${s.slug}"]`)?.focus(); });
    picks.append(d);
  }
  box.append(card(g, -1, '(min-width: 700px) 300px, 94vw', { big: true }), picks);
}

function draw() {
  const box = $('main'), look = val('look');
  play(null); seen.clear(); watch.disconnect(); hot = null; endTrailer?.(); endTrailer = null;
  $('games').dataset.who = who;
  // The heading names what the filter shows. The key goes on the element too, so a change of language keeps it.
  const head = $('h-main'); head.dataset.i18n = who === 'story' ? 'story' : 'main'; head.textContent = t(head.dataset.i18n);
  const note = $('storyNote');
  if (note) {
    note.hidden = who !== 'story';
    note.textContent = t('storyNote');
  }
  drawCount(); drawStories();
  box.dataset.look = look; document.body.dataset.look = look; box.replaceChildren(); LOOKS[look](box);
  for (const s of document.querySelectorAll('#main .card .shot[data-loop], #stories .card .shot[data-loop]')) watch.observe(s);
  drawAlso(); markPlayed();
}

// ---------- the other cards ----------
function more() {
  $('small').href = SMALL_HOME + langQuery();
  $('smallLine').textContent = SMALL.length === 1 ? t('smallOne') : t('smallLine', { n: SMALL.length });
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

// ---------- what this browser has played, and what is new since its last visit ----------
// played.js reads the saves; nothing leaves the browser and there is no account. A fresh browser, and one whose storage
// is blocked or unreadable, gets the page as it was: #since stays hidden and takes no room. No streak, no visit count
// and no list of days (owner, 2026-11-30): the page keeps hub:seen { at, prev } and hub:opened, nothing more.
const store = { text: k => read(k), json: k => readJson(k, null) };
// Every game the page can name: main games, small games, then story games (known only by a press on this page), in catalog order.
const smallOnly = new Set(SMALL.filter(s => !games.some(g => g.slug === s.slug)).map(s => s.slug));
const known = [...games.map(g => ({ slug: g.slug })), ...SMALL.filter(s => smallOnly.has(s.slug)).map(s => ({ slug: s.slug })), ...stories.map(g => ({ slug: g.slug }))];
const knownSlugs = known.map(g => g.slug);
let visit = {}; // this visit's hub:seen record: { at, prev? }
let everPlayed = []; // every game this browser has played, most recent first (played.js playedAll)
let run = 0; // days in a row this browser opened the page (hub:streak), 0 when unknown
function noteVisit() {
  try { const next = seenNext(readJson(SEEN, null), Date.now()); visit = next.record; if (next.write) writeJson(SEEN, next.record); } catch { visit = {}; }
  try { const next = streakNext(readJson(STREAK, null), localDay()); run = next.record.run; if (next.write) writeJson(STREAK, next.record); } catch { run = 0; }
}
// A link to a page that reads ?lang=, from the Turkish page: news hrefs can carry a query already (?daily=1).
const langHref = href => (tr() ? href + (href.includes('?') ? '&' : '?') + 'lang=tr' : href);
function drawSince() {
  const box = $('since'), list = $('contList'), row = $('cont'), news = $('news');
  if (!box || !list || !row || !news) return; // an index.html from before the row: the page as it was
  let picked = []; try { picked = playedGames(store, known); } catch { /* reads as a fresh browser */ }
  try { everPlayed = playedAll(store, known); } catch { everPlayed = []; }
  playedSlugs = new Set(everPlayed.map(g => g.slug)); markPlayed(); drawExtras();
  list.replaceChildren(); let art = false;
  for (const { slug } of picked) {
    const main = [...games, ...stories].find(g => g.slug === slug), small = main ? null : SMALL.find(s => s.slug === slug);
    if (!main && !small) continue;
    // The same address the game's card uses (Crumbwar's Feast), in the page's language.
    const a = el('a', 'cont-game'); a.dataset.slug = slug; a.href = (main ? main.play || main.href : small.href) + langQuery();
    let pic;
    if (main?.has) { pic = el('span', 'cont-pic'); pic.setAttribute('aria-hidden', 'true'); pic.style.backgroundImage = `url(/all/previews/${slug}-s.webp)`; }
    else { pic = artFrame(document, slug, 'cont-pic'); art = true; } // a small game's own drawing (small/art.js), after the first paint
    a.append(pic, el('span', 'cont-name', main ? nameOf(main) : (tr() && small.name?.tr) || small.name?.en || slug));
    list.append(a);
  }
  row.hidden = !list.children.length;
  // Under the row's label, from the second day in a row. Words only: no count-down and no warning that it may end.
  const day = $('contDay'); if (day) { day.textContent = run >= 2 ? t('inARow', { n: run }) : ''; day.hidden = run < 2; }
  // One quiet line when something on /today/'s "What changed lately" list is newer than the last visit.
  const fresh = newsSince(NEWS, visit.prev);
  news.replaceChildren();
  if (fresh) {
    const e = fresh.entry, a = el('a', 'news-link', (tr() && e.title?.tr) || e.title?.en || ''); a.href = langHref(e.href || '/today/');
    news.append(el('span', 'news-h', t('newSince')), ' ', a);
    if (fresh.more) { const m = el('a', 'news-more', t('newMore', { n: fresh.more })); m.href = langHref('/today/'); news.append(' · ', m); }
  }
  news.hidden = !fresh;
  box.hidden = row.hidden && news.hidden;
  if (art) setTimeout(() => fillArt(list), 300);
}
// A press on a game link (a card, a Trailer slide, the Continue row) keeps when it was pressed in hub:opened: the only
// evidence for the games served from another origin (Haul, Crumbwar) and for Exile. A swipe's cancelled click is not a press.
document.addEventListener('click', e => {
  if (e.defaultPrevented) return;
  const a = e.target?.closest?.('a[data-slug]'); if (!a) return;
  try { const next = openedNext(readJson(OPENED, null), a.dataset.slug, { now: Date.now(), slugs: knownSlugs }); if (next) writeJson(OPENED, next); } catch { /* storage blocked: nothing kept */ }
});
// Back from a game usually brings the page out of the back-forward cache without running this script again; the row and
// the visit are read again then, and when a tab kept in the background comes back into view.
const again = () => { noteVisit(); drawSince(); };
document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });

// ---------- the shelf, the two-minute pick and Settings (all/extras.js, after the first paint) ----------
let extras = null, quickLast = null, quickGame = null;
const loadExtras = () => (extras ??= import('/all/extras.js').catch(e => { extras = null; throw e; }));
let extrasReady = null;
function drawExtras() {
  if (!extrasReady) return; // not loaded yet: the load draws them
  const x = extrasReady;
  try { x.drawShelf({ box: $('shelf'), list: $('shelfList'), line: $('shelfLine'), played: everPlayed, main: [...games, ...stories], total: known.length, lang: W.lang(), langQuery: langQuery(), nameOf, t }); } catch { $('shelf').hidden = true; }
  const go = $('quickGo'); go.hidden = false; go.replaceChildren(el('span', '', t(quickGame ? 'quickAgain' : 'quickGo')));
  // A pick on show follows the language: the same game when it plays in it, else none.
  if (quickGame && !x.quickPool(W.lang()).includes(quickGame)) quickGame = null;
  x.drawQuick({ out: $('quickPick'), game: quickGame, lang: W.lang(), langQuery: langQuery(), t });
}
$('quickGo').addEventListener('click', async () => {
  const x = await loadExtras(); extrasReady = x;
  quickGame = x.quickPick(W.lang(), playedSlugs, quickLast); quickLast = quickGame?.slug ?? null; drawExtras();
});
// Settings: the gear top right, and any link to /#settings (the other site pages' footers).
// A cog: eight square teeth round a hub.
const GEAR = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"><circle cx="12" cy="12" r="3.1"/><path d="M10.2 4.7L10.6 1.9L13.4 1.9L13.8 4.7L15.9 5.6L18.1 3.9L20.1 5.9L18.4 8.1L19.3 10.2L22.1 10.6L22.1 13.4L19.3 13.8L18.4 15.9L20.1 18.1L18.1 20.1L15.9 18.4L13.8 19.3L13.4 22.1L10.6 22.1L10.2 19.3L8.1 18.4L5.9 20.1L3.9 18.1L5.6 15.9L4.7 13.8L1.9 13.4L1.9 10.6L4.7 10.2L5.6 8.1L3.9 5.9L5.9 3.9L8.1 5.6z"/></svg>';
async function settingsSheet() {
  const x = await loadExtras();
  return x.openSettings({ lang: W.lang, t, pickLang: code => { W.setLang(code); address(); text(); document.dispatchEvent(new Event('top:lang')); },
    motion: { on: () => !still(), toggle: () => $('motion').click() }, closed: () => { if (location.hash === '#settings') { try { history.replaceState(history.state, '', location.pathname + location.search); } catch {} } } });
}
$('gear').addEventListener('click', () => { settingsSheet().catch(() => {}); });
addEventListener('hashchange', () => { if (location.hash === '#settings') settingsSheet().catch(() => {}); });

// ---------- the controls ----------
// Two controls side by side above the games: List, a button that is pressed while the list shows (not pressed: the
// Trailer), and Motion, an on/off switch (role switch, a knob in a track) for the moving previews. Until 2026-12-15 both
// were pressed-state pills, which read as one two-way view switch with both sides pressed. They are changed in place, so
// the keyboard keeps its place.
function drawView() {
  const b = $('view'), on = val('look') === 'list';
  b.hidden = false; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('off', !on);
  b.replaceChildren(el('span', 'ico'), el('span', '', t('list')));
}
$('view').addEventListener('click', () => { pick('look', val('look') === 'list' ? 'trailer' : 'list'); drawView(); draw(); });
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
  // The site's name (site.js) above the heading and after it in the tab.
  $('brand').textContent = siteName(W.lang()); document.title = `${t('title')} · ${siteName(W.lang())}`;
  // Top right: Account and the language menu (all/top.js).
  header.draw();
  $('who').setAttribute('aria-label', t('whoLabel'));
  { const g = $('gear'); g.hidden = false; g.innerHTML = GEAR; g.setAttribute('aria-label', t('settings')); g.title = t('settings'); g.setAttribute('aria-haspopup', 'dialog'); }
  // The Continue row before the games: the Trailer's picture is sized from where the Trailer starts (fit()).
  drawView(); drawMotion(); drawWho(); more(); drawSince(); draw();
}
// The globe opens a small menu: the languages and "Request another language" (all/top.js).
const header = topBar({ lang: W.lang, pick: code => { W.setLang(code); address(); text(); } });
noteVisit(); text(); mosaic.observe($('small'));
// The later parts once the first screen has drawn; a link to /#settings opens the sheet.
setTimeout(() => loadExtras().then(x => { extrasReady = x; drawExtras(); if (location.hash === '#settings') settingsSheet().catch(() => {}); }).catch(() => {}), 350);
// Back from a game can bring this page out of the browser's back-forward cache without running the script again. A
// language chosen meanwhile on another page (kit:lang) is shown, as a fresh load would show it.
addEventListener('pageshow', e => {
  if (!e.persisted) return;
  again();
  let saved = null; try { saved = localStorage.getItem('kit:lang'); } catch { /* storage blocked: the language holds */ }
  if (saved && saved !== W.lang() && W.setLang(saved) === saved) { address(); text(); }
});
// For the checks: what the page is showing.
window.hubState = () => ({ look: val('look'), previews: choice(), forced: forced(), still: still(), lang: W.lang(), cards: document.querySelectorAll('#main a.card').length, playing: live ? live.closest('[data-slug]')?.dataset.slug ?? null : null, loopMs: Number(live?.querySelector('img.loop')?.dataset.ms) || null, loops: document.querySelectorAll('img.loop').length, featured, who, shown: shown().map(g => g.slug), cont: [...document.querySelectorAll('#cont a')].map(a => a.dataset.slug), played: [...playedSlugs], shelf: [...document.querySelectorAll('#shelfList a')].map(a => a.dataset.slug), quick: quickGame?.slug ?? null, news: $('news')?.hidden === false ? $('news').textContent : null, visit: { ...visit } });

// The optional account (games bead lab-72tc). Only a browser that signed in on /you/ has hub:acct; a guest loads nothing
// more and makes no request. A signed-in browser sends its changed saves on load and when the page is put away; it never
// writes the account's copy here (a game tab left open would write its old state back over it): when the account has
// newer saves, or a game needs the player to pick, the Account entry top right says so (a dot, and its name) and /you/ does it. Failures are silent here
// (the account page shows them). The send on the way out is best effort: the next load finishes it.
let accountSync = null;
try {
  if (localStorage.getItem('hub:acct') !== null && location.hostname === 'pocketpicnic.party') {
    const waiting = result => { if (result?.choices?.length) header.account('choice'); else if (result?.waiting?.length) header.account('waiting'); };
    const quiet = away => { accountSync ??= import('/kit/account.js').then(a => a.syncAccount({ keepalive: away, sendOnly: true })).then(r => { if (!away) waiting(r); }).catch(() => {}).finally(() => { accountSync = null; }); };
    quiet(false);
    addEventListener('pagehide', () => quiet(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) quiet(true); });
  }
} catch { /* storage blocked: no account here */ }
