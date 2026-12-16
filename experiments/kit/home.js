// The way back to the small games' home (/small/), the way on to the other games (/, the all-games page), and a finished
// run reported to the small games' home. One line in a small game:
//   const rec = home(lab('night-bells'), { back: ['#menu .card', '#end .card'] });
// in place of `const rec = lab('night-bells')`. Everything else in the game stays as it is: `rec` is the same
// recorder, and its end(outcome, summary) also tells the home how the run ended.
//
// - back: cards (selectors or elements) that get a link. Opened from the small games' home (?from=small on the address,
//   remembered for this tab so a reload or a level change keeps it), it is "‹ Small games" to /small/. Opened any other
//   way (a shared link, a search), it is "More games" to the all-games page at /, so a player who came straight to a game
//   can find the others (2026-11-30, before the public launch).
// - A main game that is not a small game calls hubLink(where, { lang }) on its menu and end cards: always "More games" to /.
//   Neither link writes anything.
// - Links use history when the named page is the referrer, unless the game adds a history entry and passes back: false.
// - Every run that ends is written to the home's own key `hub:results`: { <slug>: { runs, wins, last, at, wonAt } }.
//   A run counts as a win when its outcome is 'won' (the word the lab pages use). The home shows a win on tonight's
//   three only when it came after the player opened that stop.
// - slug: the folder name, taken from the address (/small/night-bells/ → night-bells); pass { slug } to override.
// - lang: optional, the page's own language (`lang` from kit/i18n.js words()). The link then follows it and changes
//   when the page switches language. Without it the link uses ?lang=, then the player's saved choice, then the browser,
//   so an English-only page passes { lang: () => 'en' }.
// Never throws; a page without storage still plays. The game's own keys are never read or written.
import { read, readJson } from './save.js';

const HOME = '/small/', HUB = '/', FROM = 'small', RESULTS = 'hub:results', OPENED = 'hub:opened', TAB = 'kit-home:from';
// The Turkish has not been read by a native speaker.
const WORDS = { small: { en: '‹ Pocket', tr: '‹ Cep' }, hub: { en: 'More games', tr: 'Diğer oyunlar' } };
const WINS = new Set(['won', 'win']);
const ABANDONED = new Set(['left', 'restart', 'quit']);

let pageLang = null, watching = false;
// The page's own language function, and a watch on <html lang> so every link follows a language switch.
function follow(given) {
  if (typeof given !== 'function') return;
  pageLang = given;
  if (watching) return;
  try { new MutationObserver(relabel).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] }); watching = true; } catch {}
}
function lang() {
  try { if (pageLang) return String(pageLang() || '').slice(0, 2).toLowerCase() === 'tr' ? 'tr' : 'en'; } catch {}
  try { const q = new URLSearchParams(location.search).get('lang'); if (q) return q.slice(0, 2).toLowerCase() === 'tr' ? 'tr' : 'en'; } catch {}
  try { const s = localStorage.getItem('kit:lang'); if (s) return s === 'tr' ? 'tr' : 'en'; } catch {}
  try { return (navigator.languages?.[0] || navigator.language || '').toLowerCase().startsWith('tr') ? 'tr' : 'en'; } catch { return 'en'; }
}
// True when this page was opened from the home, now or earlier in this tab.
export function fromHome() {
  try {
    if (new URLSearchParams(location.search).get('from') === FROM) { sessionStorage.setItem(TAB, location.pathname); return true; }
    return sessionStorage.getItem(TAB) === location.pathname;
  } catch { return false; }
}
const slugHere = () => { try { return location.pathname.split('/').filter(Boolean).pop() || ''; } catch { return ''; } };

// One link: 'small' goes to the small games' home, 'hub' to the all-games page.
const hrefOf = to => (to === 'small' ? HOME : HUB) + (lang() === 'tr' ? '?lang=tr' : '');
function addLink(where, to, back = true) {
  try {
    const parent = typeof where === 'string' ? document.querySelector(where) : where;
    if (!parent || parent.querySelector(':scope > .kit-home')) return null;
    const a = document.createElement('a');
    a.className = `kit-home kit-home-${to}`; a.dataset.to = to; a.href = hrefOf(to); a.textContent = WORDS[to][lang()];
    Object.assign(a.style, { display: 'inline-flex', alignItems: 'center', minHeight: '44px', padding: '0 .4em', color: 'inherit', opacity: '.85', fontSize: '15px', pointerEvents: 'auto', textUnderlineOffset: '3px' });
    // Going back keeps that page's scroll (and the small games' swipe deck) where the player left it.
    if (back) a.addEventListener('click', e => {
      try {
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        const ref = document.referrer ? new URL(document.referrer) : null;
        if (ref && ref.origin === location.origin && ref.pathname === (to === 'small' ? HOME : HUB) && history.length > 1) { e.preventDefault(); history.back(); }
      } catch {}
    });
    parent.append(a); return a;
  } catch { return null; }
}

// A small game's link: back to the small games when the page was opened from there, else on to the other games.
export function backLink(where) { return addLink(where, fromHome() ? 'small' : 'hub'); }

// A main game's link to the all-games page, shown however the page was opened. lang: the page's own language function.
export function hubLink(where, { lang: given = null, back = true } = {}) { follow(given); return addLink(where, 'hub', back); }

function writeResult(slug, outcome, { started = false, now = Date.now() } = {}) {
  try {
    if (!/^[a-z0-9-]{1,40}$/.test(slug)) return false;
    const saved = readJson(RESULTS);
    const all = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    const was = all[slug] && typeof all[slug] === 'object' ? all[slug] : {};
    const won = WINS.has(outcome);
    if (started && (was.at ?? 0) >= now) return false;
    all[slug] = {
      runs: (Number(was.runs) || 0) + (started ? 0 : 1),
      wins: (Number(was.wins) || 0) + (won ? 1 : 0),
      last: outcome, at: now, wonAt: won ? now : Number(was.wonAt) || 0,
    };
    localStorage.setItem(RESULTS, JSON.stringify(all)); return true;
  } catch { return false; }
}

// Write one finished run to the home's key. Usable without a recorder: homeResult('night-bells', 'won').
export function homeResult(slug, outcome) { return writeResult(slug, String(outcome ?? 'end').slice(0, 40)); }

// A game confirmed that play started. Keep the finished-run and win counts.
export function homePlay(slug, now) { return writeResult(slug, 'started', { started: true, now }); }

const OUTGOING = 'hub:room:outgoing';
const serverGame = slug => slug === 'haul' || slug === 'crumbwar';
export function homeDeparture(event, from = location, now = Date.now()) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return null;
  const link = event.target?.closest?.('a[href]');
  if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self')) return null;
  const to = new URL(link.href, from.href), slug = to.pathname.split('/')[1];
  if (!serverGame(slug) || (to.origin !== from.origin && to.origin !== 'https://play.adamwhite.work')) return null;
  return { slug, from: from.pathname, at: now };
}

export function homeDeparted(outgoing, now = Date.now()) {
  try {
    if (outgoing && now - outgoing.at <= 15_000) sessionStorage.setItem(OUTGOING, JSON.stringify(outgoing));
  } catch {}
}

// A room consumes this tab's outgoing navigation once, even when the next visit isn't a return.
export function homeReturned({ back, fromOld, path = location.pathname }, now = Date.now()) {
  try {
    const raw = sessionStorage.getItem(OUTGOING);
    if (!raw) return false;
    sessionStorage.removeItem(OUTGOING);
    const { slug, from, at } = JSON.parse(raw);
    if (!serverGame(slug) || !Number.isFinite(at) || now - at < 60_000 || !(fromOld || (back && from === path))) return false;
    // Haul's local result comes from a completed casual match.
    if (slug !== 'haul' || !(Number(read('haul:finished-casual')) > 0)) return false;
    return homePlay(slug, at);
  } catch { return false; }
}

// A run started on this page is kept in the home's key `hub:opened` ({ <slug>: 'YYYY-MM-DD' | ms }, the form
// small/marks.js markOpened writes: the UTC day). An entry already there is left as it is.
export function homeStarted(slug, now = Date.now()) {
  try {
    if (!/^[a-z0-9-]{1,40}$/.test(slug)) return false;
    const saved = readJson(OPENED), all = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    if (Object.hasOwn(all, slug)) return false;
    all[slug] = new Date(now).toISOString().slice(0, 10);
    localStorage.setItem(OPENED, JSON.stringify(all)); return true;
  } catch { return false; }
}

// Every link on the page in the language in use now.
function relabel() { try { for (const a of document.querySelectorAll('a.kit-home')) { const to = a.dataset.to === 'hub' ? 'hub' : 'small'; a.textContent = WORDS[to][lang()]; a.href = hrefOf(to); } } catch {} }

export function home(rec, { back = [], slug = slugHere(), lang: given = null } = {}) {
  follow(given);
  for (const where of back) backLink(where);
  const base = rec && typeof rec === 'object' ? rec : { notice() {}, toggle() {}, retext() {}, start() {}, event() {}, end() {}, on: false, sent: 0 };
  const self = Object.create(base);
  self.end = (outcome, summary) => {
    if (!ABANDONED.has(outcome)) homeResult(slug, outcome);
    return base.end(outcome, summary);
  };
  // A run that starts counts as the game opened, however the player got here (a link, a bookmark, /today/): the homes
  // showed "New" for a game played without a finished run unless it was opened from them (playtest, 2026-12-15).
  let started = false; // once a page load: the key is read and written at most once
  const once = () => { if (!started) { started = true; homeStarted(slug); } };
  self.start = (...args) => { once(); return base.start(...args); };
  // A first press or key in the game counts too: a game picked up mid-plate or mid-level begins no new run, and the
  // homes still said "New" (Carbon Cabinet, Night Bells: playtest, 2026-12-15). Not on Lantern, frozen for its playtest.
  if (slug !== 'lantern' && typeof addEventListener === 'function') {
    const touched = e => { if (!e.isTrusted) return; removeEventListener('pointerdown', touched, true); removeEventListener('keydown', touched, true); once(); };
    addEventListener('pointerdown', touched, true); addEventListener('keydown', touched, true);
  }
  return self;
}
