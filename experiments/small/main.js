// The Pocket room (/small/; "Small games" until 2026-12-16): the swipe deck of every small game with a pick for each under it, on one screen. Three
// views: all of them, the ones to play with someone, and tonight's three. The bars are the site's (all/rooms.js).
// What it saves is in marks.js; what it shows is in catalog.js, art.js and words.js.
import { words } from '../kit/i18n.js';
import { shareLink } from '../kit/room.js';
import { shareText } from '../kit/share.js';
import { withSrc } from '../kit/friend.js';
import { lab } from '../kit/lab.js';
import { sound, musicSwitch, musicOn } from '../kit/audio.js';
import { read, readJson, write } from '../kit/save.js';
import { SMALL, playersOf } from './catalog.js';
import { surpriseDraw } from './shuffle.js';
import { WORDS } from './words.js';
import { artOf, svgOf, liveOf, groundOf } from './art.js';
import { today, dayAsked, pickFor, tonightFor, keepTonight, KINDS, mark, markOpened, openStop, status, SIGN, signs, streak, night, batch, pocketProgress } from './marks.js';
import { rooms } from '/all/rooms.js';
import { withLang } from '/today/dailies.js';
import { stickerGames } from '/all/played.js';
import { siteName, visitRead, visitWrite } from '/all/site.js';
import { iconUrl } from '/all/icons.js';

const W = words(WORDS), t = W.t;
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const L = o => (o && typeof o === 'object' ? o[W.lang()] ?? o.en : o);
const nameOf = game => L(game.name), lineOf = game => L(game.line);
const timeOf = game => t(game.time[0], { n: game.time[1] });
// How a game is played, in the order its catalogue entry gives (the first is the main way).
const playersText = game => playersOf(game).map(p => t('players:' + p)).join(' · ');
const together = game => playersOf(game).some(p => p !== 'solo');
const englishOnly = game => W.lang() !== 'en' && !game.tr;
// " · Keyboard" for a game that plays without a pointer (catalog.js `keys`).
const keysText = game => (game.keys && !matchMedia('(pointer: coarse)').matches ? ' · ' + t('keys') : ''); // a phone has none to press
const hrefOf = game => withLang(`${game.href}?from=small`, W.lang()); // a game without its own saved language opens in the page's
const dayLabel = day => new Date(day + 'T12:00:00Z').toLocaleDateString(W.lang(), { day: 'numeric', month: 'short', timeZone: 'UTC' });
const LABEL = { quick: 'warm', think: 'think', calm: 'calm' };
const DOTS = 12;
// A preview that moves: the drawing, a canvas the loop below paints over it once it runs, and the game's hook.
const livePic = game => `${artOf(game.slug)}<canvas class="live" data-live="${game.slug}" aria-hidden="true"></canvas><span class="hook">${esc(t('hook:' + game.slug))}</span>`;
const homeUrl = () => { const u = new URL(location.href); u.search = ''; u.hash = ''; if (W.lang() !== 'en') u.searchParams.set('lang', W.lang()); return u.href; };
function toast(key, vars) { const el = $('toast'); el.textContent = t(key, vars); el.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => { el.classList.remove('on'); el.textContent = ''; }, 1600); }

const rec = lab('small', { lang: W.lang, afterNotice: true, trace: false });
let mus = null;
const set = tonightFor(today);
const pick = pickFor(today);
// The deck starts on today's pick, then the games this player has not tried yet, then the rest, each in catalogue order
// from the pick. Kept for the session (hub:small:order), so the deck does not reshuffle when a game is tried mid-visit.
// A day before a game left Pocket (?day=, catalog.js LEFT) can have that game as its pick: it leads the deck that day.
const all = SMALL.includes(pick) ? SMALL : [pick, ...SMALL];
const ring = all.map((_, i) => all[(all.indexOf(pick) + i) % all.length]);
const knownToDeck = game => mark(game.slug).cls !== 'new';
const store = { text: read, json: readJson };
let stickers = new Set();
const tried = game => stickers.has(game.slug);
const VIEW = 'hub:small:view', VIEWS = ['all', 'together', 'tonight'];
const gameKey = view => `hub:small:game:${view}`;
let orderKept = false; // the deck is the one this tab already had today, so its saved position still names the same card
function deckOrder() {
  try {
    const o = JSON.parse(sessionStorage.getItem('hub:small:order'));
    // A new order starts a new day of card positions for every view.
    if (o?.day !== today) {
      for (const v of VIEWS) sessionStorage.removeItem(gameKey(v));
      sessionStorage.removeItem('hub:small:at');
    }
    // The games still in the catalogue keep their places; a game added since goes at the end, so a card the player
    // was on does not move.
    const kept = o?.day === today && Array.isArray(o.slugs) ? o.slugs.map(slug => all.find(game => game.slug === slug)).filter(Boolean) : [];
    if (kept[0] === pick && new Set(kept).size === kept.length) {
      orderKept = true;
      if (kept.length === all.length) return kept;
      return keepOrder([...kept, ...built().filter(game => !kept.includes(game))]);
    }
  } catch {}
  return keepOrder(built());
}
function built() {
  const fresh = ring.slice(1).filter(game => !knownToDeck(game));
  return [pick, ...fresh, ...ring.slice(1).filter(game => !fresh.includes(game))];
}
function keepOrder(games) {
  try { sessionStorage.setItem('hub:small:order', JSON.stringify({ day: today, slugs: games.map(game => game.slug) })); } catch {}
  return games;
}
const order = deckOrder();

// ---------- sound and touch ----------
// Short notes on the page's own moves: a card coming to the middle, a game opened, Surprise me, a new game tried.
// One switch (hub:small:sound, '0' is off) covers the notes, the music and the phone's buzz where the browser has one.
// Music (2026-11-29): a quiet bell bed from kit/music.js under the page, from the first touch. Until then the ♪ alone
// promised music the page did not have (owner: "made me think there's something there I can't hear"). The switch now
// says what it does in words: "♪ Music: on". Since 2026-12-07 (beads lab-13r) that ♪ switch is the device-wide Music switch
// (kit/audio.js musicSwitch, shared by every game with a bed), and the switch beside it is Sound, the master, as the
// 'hub:small:sound' key always was: a player who switched the old ♪ off stays silent.
const SOUND = 'hub:small:sound';
// The switch's state lives in the page and is saved when it can be: with storage blocked a press still turns sound off
// (reading the failed write back said "on", and the press played a note). A shown page takes the saved one again (draw).
let soundPref = read(SOUND) !== '0';
const soundOn = () => soundPref;
const soundSaved = () => { const v = read(SOUND); if (v !== null) soundPref = v !== '0'; };
const snd = sound({ on: soundOn, music: { preset: 'bell', bpm: 60, volume: 0.45 } });
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
// Only after the player has touched the page: Chromium logs a warning for a buzz before that.
const buzz = ms => { try { if (soundOn() && (navigator.userActivation?.hasBeenActive ?? true)) navigator.vibrate?.(ms); } catch {} };
const notes = (list, gap, dur, vol, type = 'triangle') => list.forEach((f, k) => setTimeout(() => snd.tone(f, dur, vol, type), k * gap));
const sfx = {
  card: i => { snd.tone(SCALE[i % SCALE.length], 0.12, 0.045, 'triangle'); buzz(6); },
  play: () => { notes([659.25, 987.77], 70, 0.16, 0.07); buzz(12); },
  surprise: () => { notes([523.25, 659.25, 783.99, 1046.5], 60, 0.12, 0.05); buzz([8, 40, 8]); },
  tried: () => { notes([783.99, 1046.5, 1318.5], 90, 0.35, 0.05, 'sine'); buzz([10, 50, 10]); },
};
function drawSound() { const b = $('sound'); b.classList.toggle('off', !soundOn()); b.setAttribute('aria-pressed', String(soundOn())); b.textContent = t(soundOn() ? 'soundOn' : 'soundOff'); b.setAttribute('aria-label', b.textContent); mus?.draw(); }
mus = musicSwitch({ rec, buttons: ['music'], words: on => t(on ? 'musicOn' : 'musicOff') });
$('sound').onclick = () => { soundPref = !soundPref; write(SOUND, soundPref ? '1' : '0'); drawSound(); if (soundOn()) { snd.unlock(); sfx.card(at); } };

// ---------- tonight ----------
let picture = null; // the share picture for tonight, made when the result card first shows
function drawTonight() {
  $('date').textContent = dayLabel(today);
  const st = set.map(game => status(game.slug));
  // The legend explains the signs on the stops, so it shows once a stop carries one (playtest, 2026-12-15).
  { const legend = document.querySelector('#tonight .legend'); if (legend) legend.hidden = !st.some(Boolean); }
  const now = st.findIndex(s => !s), done = now === -1, s = streak(set);
  if (s.completed) { rec.start({ day: today, ...mus.snapshot() }); rec.end('night-done', { signs: signs(set), run: s.run }); }
  $('stops').innerHTML = set.map((game, i) => {
    const cls = st[i] || (i === now ? 'now' : '');
    const state = st[i] ? ` · <em>${esc(t(st[i]))}</em>` : '';
    return `<li class="${cls}"><span class="lamp" aria-hidden="true">${st[i] ? SIGN[st[i]] : i + 1}</span>
      <a class="stop ${game.slug}" href="${hrefOf(game)}" data-slug="${game.slug}" data-where="tonight">
      <div class="pic">${i === now ? livePic(game) : artOf(game.slug)}</div>
      <div class="txt"><span class="kind">${esc(t('stop', { n: i + 1 }))} · ${esc(t(LABEL[game.kind]))}${state}</span><b>${esc(nameOf(game))}</b>
      ${i === now ? `<span class="line">${esc(lineOf(game))}</span>` : ''}
      <small>${esc(timeOf(game))} · ${esc(playersText(game))}${esc(keysText(game))}${englishOnly(game) ? ' · ' + esc(t('english')) : ''}</small>
      ${i === now ? `<span class="go">${esc(t('play'))} ›</span>` : ''}</div></a></li>`;
  }).join('');
  if (!done) { $('result').innerHTML = ''; return; }
  const won = st.filter(x => x === 'won').length, moved = st.filter(x => x !== 'opened').length;
  const how = won ? t('doneWon', { n: won }) : moved ? t('doneMoved', { n: moved }) : t('doneOpened');
  $('result').innerHTML = `<div class="result"><h2>${esc(t('done'))}</h2>
    <div class="signs">${set.map((game, i) => `<span title="${esc(nameOf(game))} · ${esc(t(st[i]))}">${artOf(game.slug)}<b>${SIGN[st[i]]}</b></span>`).join('')}</div>
    <p class="big">${esc(how)}</p>
    <button type="button" id="share">${esc(t('share'))}</button></div>`;
  const text = t('shareText', { day: dayLabel(today), marks: signs(set) });
  const key = `${W.lang()} ${signs(set)}`;
  if (picture?.key !== key) { picture = { key, file: null }; makePicture(st, how).then(file => { if (picture.key === key) picture.file = file; }); }
  $('share').onclick = () => shareTonight(text);
}

// The share picture: tonight's three drawn with their signs and the address, 1080 × 1350 (a phone's
// portrait post). Made ahead so the share sheet opens straight from the tap.
function pictureSvg(st, how) {
  const rows = set.map((game, i) => {
    const y = 330 + i * 270;
    return `<clipPath id="c${i}"><rect x="90" y="${y}" width="320" height="240" rx="28"/></clipPath>
      <g clip-path="url(#c${i})"><svg x="90" y="${y}" width="320" height="240" viewBox="0 0 160 120" preserveAspectRatio="xMidYMid slice">${svgOf(game.slug)}</svg></g>
      <rect x="90" y="${y}" width="320" height="240" rx="28" fill="none" stroke="#ffd9a044" stroke-width="2"/>
      <text x="450" y="${y + 92}" font-family="-apple-system, system-ui, sans-serif" font-size="26" letter-spacing="3" fill="#efe8da99">${esc(t(LABEL[game.kind]).toLocaleUpperCase(W.lang()))}</text>
      <text x="450" y="${y + 148}" font-size="${Math.min(50, Math.floor(860 / nameOf(game).length))}" fill="#ffd9a0">${esc(nameOf(game))}</text>
      <text x="450" y="${y + 196}" font-family="-apple-system, system-ui, sans-serif" font-size="28" fill="#a8e0a0">${esc(t(st[i]))}</text>
      <text x="990" y="${y + 150}" font-size="96" text-anchor="end" fill="#ffd9a0">${SIGN[st[i]]}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1080" height="1350" viewBox="0 0 1080 1350" font-family="Georgia, 'Times New Roman', serif">
    <defs><radialGradient id="glow" cx="50%" cy="0%" r="80%"><stop offset="0" stop-color="#ffd9a0" stop-opacity=".18"/><stop offset="1" stop-color="#ffd9a0" stop-opacity="0"/></radialGradient></defs>
    <rect width="1080" height="1350" fill="#0b0d14"/><rect width="1080" height="700" fill="url(#glow)"/>
    <text x="90" y="170" font-size="96" fill="#ffd9a0">${esc(t('pictureTitle'))}</text>
    <text x="92" y="240" font-family="-apple-system, system-ui, sans-serif" font-size="30" letter-spacing="4" fill="#efe8da99">${esc(dayLabel(today).toLocaleUpperCase(W.lang()))}</text>
    ${rows}
    <path d="M90 1172h900" stroke="#ffd9a033" stroke-width="2"/>
    <text x="90" y="1236" font-size="40" fill="#efe8da">${esc(how)}</text>
    <text x="990" y="1290" font-family="-apple-system, system-ui, sans-serif" font-size="28" text-anchor="end" fill="#efe8da99">${esc(t('pictureUrl'))}</text>
  </svg>`;
}
async function makePicture(st, how) {
  try {
    const img = new Image(), svg = pictureSvg(st, how);
    img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
    await img.decode();
    const c = document.createElement('canvas'); c.width = 1080; c.height = 1350;
    c.getContext('2d').drawImage(img, 0, 0);
    const blob = await new Promise(ok => c.toBlob(ok, 'image/png'));
    return blob ? new File([blob], `three-tonight-${today}.png`, { type: 'image/png' }) : null;
  } catch { return null; }
}
async function shareTonight(text) {
  rec.event('share', { what: 'tonight', picture: !!picture?.file });
  const file = picture?.file;
  try {
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text: `${text}\n${withSrc(homeUrl())}#tonight` }); return; }
  } catch (e) { if (e?.name === 'AbortError') return; }
  // Text with the link inside it, so a copy keeps the date and the marks (shareLink copied the bare address).
  const card = `${text}\n${withSrc(homeUrl())}#tonight`, how = await shareText(card);
  if (how === 'copied') toast('copied');
  // No share sheet and no clipboard: the same text on the card, selectable, so it can still be copied by hand.
  else if (how === 'failed') { const box = $('result').querySelector('.result'); if (box && !box.querySelector('.copyText')) box.insertAdjacentHTML('beforeend', `<p class="copyText">${esc(card)}</p>`); }
}

// ---------- the deck ----------
const deck = $('deck');
let at = 0, lastAt = null;
const askedView = () => VIEWS.find(v => v !== 'all' && location.hash === '#' + v);
const viewOf = () => {
  const saved = history.state?.pocket?.view ?? visitRead(VIEW);
  return askedView() ?? (VIEWS.includes(saved) ? saved : 'all');
};
const askedGame = () => new URLSearchParams(location.search).get('g');
const listOf = v => (v === 'together' ? order.filter(together) : order);
function initialView() {
  const v = viewOf(), slug = askedGame();
  return !askedView() && order.some(g => g.slug === slug) && (v === 'tonight' || !listOf(v).some(g => g.slug === slug)) ? 'all' : v;
}
let view = initialView();
let list = listOf(view);
function restoreCard(games, view, asked = null, entry = null) {
  const stored = entry?.view === view ? (entry.day === today ? entry.slug : null) : visitRead(gameKey(view));
  const i = games.findIndex(g => g.slug === (asked ?? stored));
  if (i >= 0) return i;
  if (asked && stored) return Math.max(0, games.findIndex(g => g.slug === stored));
  const old = Number(visitRead('hub:small:at'));
  return !entry && !stored && orderKept && view === 'all' && Number.isInteger(old) && old >= 0 && old < games.length ? old : 0;
}
function keepView() {
  visitWrite(VIEW, view);
  const slug = view === 'tonight' ? null : list[at].slug;
  if (slug) visitWrite(gameKey(view), slug);
  if (view === 'all') visitWrite('hub:small:at', String(at));
  const url = new URL(location.href);
  if (slug && url.searchParams.has('g')) url.searchParams.set('g', slug);
  const old = history.state?.pocket;
  if (old?.day === today && old.view === view && old.slug === slug && url.href === location.href) return;
  try { history.replaceState({ ...history.state, pocket: { day: today, view, slug } }, '', url); } catch { /* the view still shows */ }
}
function drawViews() {
  for (const b of $('views').children) { const v = b.dataset.view; b.setAttribute('aria-pressed', String(v === view)); b.textContent = t({ all: 'viewAll', together: 'viewTogether', tonight: 'viewTonight' }[v], { n: order.length }); }
  $('all').hidden = view === 'tonight'; $('tonight').hidden = view !== 'tonight'; document.body.dataset.view = view;
}
function setView(v, restore = false) {
  if (v === view && !restore) return;
  view = v;
  list = listOf(v); at = restoreCard(list, v, restore ? askedGame() : null, restore ? history.state?.pocket : null); lastAt = null; target = null;
  if (!restore) {
    const url = new URL(location.href); url.searchParams.delete('g'); url.hash = '';
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }
  drawViews(); if (v === 'tonight') { keepView(); scrollTo(0, 0); } else drawDeck();
}
$('views').addEventListener('click', e => { const b = e.target.closest('button'); if (b) setView(b.dataset.view); });
addEventListener('hashchange', () => setView(initialView(), true));
const cards = () => [...deck.children];
function drawDeck() {
  deck.innerHTML = list.map((game, i) => {
    const m = mark(game.slug, tried(game));
    return `<article class="card ${game.slug}" data-i="${i}" aria-label="${esc(t('nOf', { n: i + 1, of: list.length }))}">
      <div class="pic">${livePic(game)}<div class="badge">${game === pick ? `<span class="pickTag">${esc(t('pick'))}</span>` : ''}<span class="mark ${m.cls}">${esc(t(m.key, m))}</span></div></div>
      <div class="body"><b>${esc(nameOf(game))}</b><a class="play" href="${hrefOf(game)}" data-slug="${game.slug}" data-where="deck">${esc(t('play'))} ›</a><span class="line">${esc(lineOf(game))}</span><small class="who${together(game) ? ' with' : ''}">${esc(timeOf(game))} · ${esc(playersText(game))}${esc(keysText(game))}${englishOnly(game) ? ' · ' + esc(t('english')) : ''}</small></div></article>`;
  }).join('');
  // Up to twelve cards a dot each; more than that do not fit a 320 px phone beside the arrows, so a count says where the deck is.
  $('dots').innerHTML = list.length > DOTS ? '<span class="count"></span>' : list.map(game => `<i class="${game === pick ? 'pk' : ''}"></i>`).join('');
  // The picks: a small picture of every game in the deck, in its order, with a ✓ once tried. A press brings its card to the middle.
  const n = list.filter(tried).length, of = list.length;
  $('triedText').textContent = n === of ? t('triedAll', { of }) : n ? t('tried', { n, of }) : t('triedNone', { of });
  $('tiles').style.setProperty('--cols', list.length > 8 ? Math.ceil(list.length / Math.ceil(list.length / 8)) : 8);
  $('tiles').innerHTML = list.map((game, i) => {
    const icon = iconUrl(game.slug), name = esc(nameOf(game)), lit = tried(game);
    return `<button type="button" class="tile${lit ? ' lit' : ''}" data-i="${i}" data-slug="${game.slug}" title="${name}" aria-label="${name} · ${esc(t(mark(game.slug, lit).cls))}"><span class="pic" aria-hidden="true">${icon ? `<img alt="" src="${icon}">` : ''}</span><span class="tname" aria-hidden="true">${name}</span></button>`;
  }).join('');
  show(at, false);
}
// A card the page is scrolling to (arrows, Surprise me, a side card's tap). While it is set, the deck's position does
// not change `at`: the cards the glide passes are not the current one. When the deck comes to rest it must be on that
// card; if it is not (WebKit can drop a smooth scroll asked for while another is still running), it jumps there.
let target = null, rest = 0;
const leftOf = card => card.offsetLeft - deck.offsetLeft - (deck.clientWidth - card.offsetWidth) / 2; // both are measured from .show
function settle() {
  clearTimeout(rest);
  rest = setTimeout(() => {
    const card = target === null ? null : cards()[target];
    target = null;
    if (card && Math.abs(deck.scrollLeft - leftOf(card)) > 2) deck.scrollTo({ left: leftOf(card), behavior: 'auto' });
  }, 160);
}
const places = () => { const last = cards().at(-1); return last ? `${deck.clientWidth} ${leftOf(last)}` : ''; };
let placed = ''; // where the cards lay when one was last placed
function show(i, smooth = true) {
  if (view === 'tonight') return; // the deck is out of sight and has no size
  placed = places();
  at = Math.max(0, Math.min(list.length - 1, i));
  const card = cards()[at], glide = smooth && !reduced();
  if (card) deck.scrollTo({ left: leftOf(card), behavior: glide ? 'smooth' : 'auto' });
  target = card && glide ? at : null;
  if (target !== null) settle();
  sync();
}
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function sync() {
  cards().forEach((c, i) => { c.classList.toggle('away', i !== at); c.setAttribute('aria-hidden', String(i !== at)); c.querySelector('.play').tabIndex = i === at ? 0 : -1; });
  [...$('dots').querySelectorAll('i')].forEach((d, i) => d.classList.toggle('on', i === at));
  const count = $('dots').querySelector('.count'); if (count) count.textContent = `${t('of', { n: at + 1, of: list.length })} · ${t(LABEL[list[at].kind])}`;
  $('tiles').querySelectorAll('.tile').forEach(d => d.classList.toggle('on', Number(d.dataset.i) === at));
  if (lastAt !== null && lastAt !== at) sfx.card(at);
  lastAt = at;
  $('prev').disabled = at === 0; $('next').disabled = at === list.length - 1;
  keepView();
}
// Follow the thumb: the card nearest the middle is the current one, checked once a frame while the deck moves.
let frame = 0;
deck.addEventListener('scroll', () => {
  if (target !== null) { settle(); return; }
  if (frame) return;
  frame = requestAnimationFrame(() => {
    frame = 0; if (target !== null) return;
    const mid = deck.offsetLeft + deck.scrollLeft + deck.clientWidth / 2;
    let best = at, gap = Infinity;
    cards().forEach((c, i) => { const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid); if (d < gap) { gap = d; best = i; } });
    if (best !== at) { at = best; sync(); }
  });
}, { passive: true });
$('prev').onclick = () => show(at - 1);
$('next').onclick = () => show(at + 1);
$('tiles').addEventListener('click', e => {
  const b = e.target.closest('.tile'); if (!b) return; show(Number(b.dataset.i));
  cards()[Number(b.dataset.i)]?.querySelector('a.play')?.focus({ preventScroll: true }); // keyboard focus follows the chosen card
});
deck.addEventListener('keydown', e => {
  if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
  e.preventDefault(); show(at + (e.key === 'ArrowRight' ? 1 : -1));
  cards()[at]?.querySelector('a.play')?.focus({ preventScroll: true }); // focus follows the card in view: the old link is now hidden and inert
});
// Each deck keeps its own bag in this tab, including across reloads and trips into a game.
const SHUFFLE = 'pocket:shuffle';
let bags = {};
try { bags = JSON.parse(sessionStorage.getItem(SHUFFLE)) || {}; } catch {}
$('surprise').onclick = () => {
  if (view === 'tonight') setView('all');
  const { slug, remaining } = surpriseDraw(list.map(game => game.slug), bags[view], list[at]?.slug);
  if (!slug) return;
  bags = { ...bags, [view]: remaining };
  try { sessionStorage.setItem(SHUFFLE, JSON.stringify(bags)); } catch {}
  const i = list.findIndex(game => game.slug === slug);
  // The deck is shuffled (style.css .riffle) and settles on the pick; the pick itself is there at once, so a second press is not waited for.
  show(i, false); for (const [node, cls] of [[deck, 'riffle'], [$('surprise'), 'roll']]) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  rec.event('surprise', { slug }); sfx.surprise();
  const card = cards()[i]; card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash');
};
$('shareAll').onclick = async () => { rec.event('share', { what: 'all' }); if (await shareLink(homeUrl(), t('shareAllText')) === 'copied') toast('copied'); };

// ---------- live previews ----------
// One loop paints the previews a player is looking at: the card in the middle of the deck and tonight's next stop.
// Each starts from its beginning when it comes into view. The canvas shows only after its first frame, so a browser
// that never runs a frame keeps the drawing. Nothing on the page waits for a frame. Under reduced motion nothing runs.
const lives = new WeakMap();
let looping = false;
const onScreen = el => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
function liveNow() {
  const list = [];
  const deckOne = cards()[at]?.querySelector('canvas.live'); if (deckOne) list.push(deckOne);
  const stop = $('stops').querySelector('li.now canvas.live'); if (stop) list.push(stop);
  return list.filter(onScreen).slice(0, 8);
}
function paint(c, now) {
  let l = lives.get(c);
  if (!l) { l = { draw: liveOf(c.dataset.live), t0: now }; lives.set(c, l); }
  if (!l.draw) return;
  const w = c.clientWidth, h = c.clientHeight; if (!w || !h) return;
  const d = Math.min(2, devicePixelRatio || 1), W2 = Math.round(w * d), H2 = Math.round(h * d);
  if (c.width !== W2 || c.height !== H2) { c.width = W2; c.height = H2; }
  // The whole scene fits above the hook (nothing the gesture does is cut off); the margin is the scene's ground.
  const g = c.getContext('2d'), band = (c.nextElementSibling?.offsetHeight || 0) * d * 0.7, room = H2 - band, s = Math.min(W2 / 160, room / 120);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = l.ground ||= groundOf(c.dataset.live); g.fillRect(0, 0, W2, H2);
  g.setTransform(s, 0, 0, s, (W2 - 160 * s) / 2, Math.max(0, (room - 120 * s) / 2));
  g.save(); g.beginPath(); g.rect(0, 0, 160, 120); g.clip();
  try { l.draw(g, (now - l.t0) / 1000); } catch { l.draw = null; return; } finally { g.restore(); }
  if (!c.classList.contains('on')) c.classList.add('on');
}
const seen = new Set();
function frameLoop(now) {
  if (document.visibilityState !== 'visible' || reduced()) { looping = false; return; }
  const list = liveNow();
  // A preview that went out of view starts again from the beginning when it comes back.
  for (const c of seen) if (!list.includes(c)) { lives.delete(c); seen.delete(c); }
  for (const c of list) { seen.add(c); paint(c, now); }
  requestAnimationFrame(frameLoop);
}
function startLive() { if (looping || reduced() || typeof requestAnimationFrame !== 'function') return; looping = true; requestAnimationFrame(frameLoop); }

// ---------- taps ----------
// A tap opens a game only when it is a tap: not the end of a drag (the finger or the deck moved between touch and
// release), and on the deck only the card in the middle. A side card's tap brings it to the middle. A tap that stops
// the deck mid-glide fires no click in phone browsers.
let down = null;
addEventListener('pointerdown', e => { down = { x: e.clientX, y: e.clientY, left: deck.scrollLeft }; }, { passive: true, capture: true });
deck.addEventListener('touchstart', () => { target = null; clearTimeout(rest); }, { passive: true }); // the finger takes over from the scripted glide
// A side card is brought in on the finger's release, not on click: WebKit sent no click for a tap on the sliver of
// the next card in the phone check. The click that may follow is then swallowed, so it cannot open the game.
let broughtIn = -Infinity; // none yet: 0 would swallow every tap in the first half second after the page loads
deck.addEventListener('pointerup', e => {
  const card = e.target.closest('.card'), i = Number(card?.dataset.i);
  if (!card || i === at || !down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12 || Math.abs(deck.scrollLeft - down.left) > 4) return;
  broughtIn = performance.now(); show(i);
});
document.addEventListener('click', e => {
  const card = e.target.closest('.card');
  if (card && (Number(card.dataset.i) !== at || performance.now() - broughtIn < 500)) { e.preventDefault(); return; }
  const a = e.target.closest('a[data-slug]'); if (!a) return;
  if (stale()) { e.preventDefault(); location.reload(); return; }
  const pointer = e.detail > 0 && down;
  if (pointer && (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 12 || (card && Math.abs(deck.scrollLeft - down.left) > 4))) { e.preventDefault(); return; }
  const slug = a.dataset.slug, where = a.dataset.where, fresh = !stickers.has(slug);
  sfx.play();
  if (where === 'tonight') { keepTonight(today, set); openStop(slug); } else markOpened(slug);
  // Recorded when the player comes back: a send started now would be cut off by the page leaving.
  try {
    sessionStorage.removeItem('hub:small:open-recording');
    sessionStorage.setItem('hub:small:open', JSON.stringify({ slug, where, i: where === 'deck' ? at : set.findIndex(game => game.slug === slug), fresh }));
    if (rec.recordingId) sessionStorage.setItem('hub:small:open-recording', rec.recordingId);
  } catch {}
}, true);

// ---------- the page ----------
// The top bar, the tabs and Settings (all/rooms.js). A switch in Settings can change this page's sounds and music.
const room = rooms({ room: 'small', lang: W.lang, pick: code => { W.setLang(code); langAddress(); draw(); }, closed: () => { soundSaved(); drawSound(); } });
// An address that names a language names the one on screen (after a switch, or Back to an address from before one).
function langAddress() { try { const u = new URL(location.href); if (u.searchParams.has('lang') && u.searchParams.get('lang') !== W.lang()) { u.searchParams.set('lang', W.lang()); history.replaceState(history.state, '', u); } } catch { /* the language still holds for this visit */ } }
function draw() {
  W.apply(); document.title = `${t('title')} · ${siteName(W.lang())}`;
  room.draw(); drawViews();
  if (view === 'tonight') keepView();
  soundSaved(); batch(() => {
    stickers = new Set(stickerGames(store, all, pocketProgress()).map(({ slug }) => slug));
    drawTonight(); drawDeck();
  }); drawSound(); startLive();
  let back = null;
  try {
    const raw = sessionStorage.getItem('hub:small:open'), recordingId = sessionStorage.getItem('hub:small:open-recording');
    sessionStorage.removeItem('hub:small:open-recording');
    sessionStorage.removeItem('hub:small:open');
    const open = JSON.parse(raw);
    if (open?.slug) {
      if (recordingId && recordingId === rec.recordingId) rec.event('open', open);
      back = open;
    }
  } catch {}
  // Back from a game tried for the first time: its tile lights up, with a note.
  if (back?.fresh) {
    const tile = $('tiles').querySelector(`.tile[data-slug="${back.slug}"]`);
    if (stickers.has(back.slug)) { tile?.classList.add('pop'); toast('triedOne', { n: stickers.size, of: order.length }); sfx.tried(); }
  }
}
// Coming back from a game with the back button can restore this page from the back-forward cache, and a game left
// open in another tab can change its save: read everything again whenever the page is shown.
// A language chosen meanwhile on another page (kit:lang) is shown too, as a fresh load would show it.
// A page from an earlier UTC day (a tab left open, or one restored from the back-forward cache) loads again for the new
// day before it shows or writes anything, so it cannot write the old night over the new one.
const stale = () => !dayAsked && new Date().toISOString().slice(0, 10) !== today;
const reloadIfStale = () => { if (!stale()) return false; location.reload(); return true; };
addEventListener('pageshow', e => { if (!e.persisted || reloadIfStale()) return; const saved = read('kit:lang'); if (saved && saved !== W.lang()) { W.setLang(saved); langAddress(); } draw(); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !reloadIfStale()) draw(); });
// Only when the cards themselves moved: a phone's address bar sliding away is a resize too, and it pulled a swipe back (2026-12-16).
addEventListener('resize', () => { if (places() !== placed) show(at, false); });
at = restoreCard(list, view, askedGame(), history.state?.pocket);
document.body.dataset.ready = ''; langAddress(); draw();

// For the page checks: the state on screen, and tonight's share picture as a data address.
window.smallPicture = () => new Promise(ok => { const f = picture?.file; if (!f) return ok(null); const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => ok(null); r.readAsDataURL(f); });
window.smallState = () => ({
  lang: W.lang(), view, today, pick: pick.slug, three: set.map(game => game.slug), kinds: KINDS, signs: signs(set), at,
  order: order.map(game => game.slug), tried: order.filter(tried).map(game => game.slug), sound: soundOn(), music: musicOn(),
  live: [...document.querySelectorAll('canvas.live.on')].map(c => c.dataset.live), result: !!$('result').firstElementChild, picture: !!picture?.file,
  links: [...document.querySelectorAll('a[data-slug]')].map(a => ({ slug: a.dataset.slug, where: a.dataset.where, href: a.getAttribute('href') })),
});
