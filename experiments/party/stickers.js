// The sticker book (owner, 2026-12-16: "Gamify and make it more fun"): one round sticker for every game on the site. A game
// this browser has played shows its sticker in colour, with how far it got where the game keeps that (small/marks.js); the
// others are pale outlines, and a press opens the game. Nothing to lose, nothing to buy, and it is read from saves the
// games already keep, so games played before the book existed have their stickers.
import { iconUrl } from '/all/icons.js';
import { visitRead, visitWrite } from '/all/site.js';
import { mark, batch } from '/small/marks.js';
import { WORDS } from '/small/words.js';
import { el } from '/today/pulse.js';

const two = lang => (lang === 'tr' ? 'tr' : 'en');

// These stories save runs in IndexedDB. Count only their actual save stores, without reading a saved run or creating a DB.
const SAVE_STORES = {
  murmur: ['murmur-week', 'week'],
  pass: ['pass-journal', 'head'],
  rope: ['games-rope-v1', 'pages'],
  stairwell: ['stairwell-native-notebook', 'notebook'],
  watch: ['night-watch-pages', 'info'],
};
export async function stickerSaves() {
  try {
    const dbs = new Set((await indexedDB.databases()).map(db => db.name));
    const found = await Promise.all(Object.entries(SAVE_STORES).filter(([, [db]]) => dbs.has(db)).map(([slug, [db, store]]) => new Promise(resolve => {
      const open = indexedDB.open(db);
      open.onupgradeneeded = () => open.transaction.abort(); // another tab may have deleted it
      open.onerror = open.onblocked = () => resolve(null);
      open.onsuccess = () => {
        const conn = open.result;
        try {
          const count = conn.transaction(store, 'readonly').objectStore(store).count();
          count.onsuccess = () => resolve(count.result > 0 ? slug : null);
          count.onerror = () => resolve(null);
        } catch { resolve(null); }
        finally { conn.close(); }
      };
    })));
    return found.filter(Boolean);
  } catch { return []; }
}
export function stickerPic(slug) {
  const pic = el(document, 'span', 'sticker-pic'); pic.setAttribute('aria-hidden', 'true');
  const icon = iconUrl(slug); if (icon) pic.style.backgroundImage = `url(${icon})`;
  return pic;
}

const SEEN = 'hub:party:stickers';
const seen = new Set();

export function pressSticker(list, earned) {
  try {
    const saved = JSON.parse(visitRead(SEEN));
    if (Array.isArray(saved)) for (const slug of saved) seen.add(slug);
  } catch { /* keep the stickers already shown on this page */ }
  const fresh = earned.find(({ slug }) => !seen.has(slug));
  if (!fresh) return;
  for (const { slug } of earned) seen.add(slug);
  visitWrite(SEEN, JSON.stringify([...seen]));
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const link = list.querySelector(`a[data-slug="${fresh.slug}"]`);
  link?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  link?.classList.add('press-sticker');
}

export function drawStickers({ list, book, got, nameOf, href, lang, t }) {
  const word = (key, vars = {}) => (WORDS[two(lang)][key] ?? WORDS.en[key] ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  batch(() => list.replaceChildren(...book.map((g, i) => {
    const has = got.has(g.slug), li = el(document, 'li', 'sticker' + (has ? ' got' : '')), a = el(document, 'a'); a.dataset.slug = g.slug; a.setAttribute('href', href(g.play));
    li.style.setProperty('--turn', `${(i * 37) % 13 - 6}deg`);
    const k = has ? mark(g.slug) : null, how = !k ? '' : k.key === 'of' ? word('of', { n: k.n, of: k.of }) : k.cls === 'finished' ? word('finished') : '';
    a.append(stickerPic(g.slug), el(document, 'span', 'sticker-name', nameOf(g)));
    if (how) a.append(el(document, 'span', 'sticker-how', how));
    if (!has) a.append(el(document, 'span', 'rsr', ', ' + t('stickerWaits')));
    li.append(a); return li;
  })));
}
