// The sticker book (owner, 2026-12-16: "Gamify and make it more fun"): one round sticker for every game on the site. A game
// this browser has played shows its sticker in colour, with how far it got where the game keeps that (small/marks.js); the
// others are pale outlines, and a press opens the game. Nothing to lose, nothing to buy, and it is read from saves the
// games already keep, so games played before the book existed have their stickers.
import { iconUrl } from '/all/icons.js';
import { visitRead, visitWrite } from '/all/site.js';
import { storyProgress } from '/all/played.js';
import { mark, batch } from '/small/marks.js';
import { WORDS } from '/small/words.js';
import { el } from '/today/pulse.js';

const two = lang => (lang === 'tr' ? 'tr' : 'en');

const request = pending => new Promise((resolve, reject) => {
  pending.onsuccess = () => resolve(pending.result);
  pending.onerror = () => reject(pending.error);
});
const records = (db, name) => db.transaction(name, 'readonly').objectStore(name);
const read = (db, name, key) => request(records(db, name).get(key));
const parse = raw => { try { return JSON.parse(raw); } catch { return null; } };
async function unpack(raw) {
  if (typeof raw === 'string') return raw;
  const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}
async function watchProgress(db) {
  const info = await request(records(db, 'info').getAll());
  // The first dusk already has a save, while these pages follow a night or volume.
  if (info.some(p => p?.kind === 'volume' || p?.year > 1 || /^(winter, after the |the end$|the thaw$)/.test(p?.when))) return true;
  for (const page of info) {
    if (!page?.id) continue;
    try {
      const raw = await unpack(await read(db, 'data', page.id));
      const save = parse(raw.replace(/^night-watch-page\/\d+ [0-9a-f]{64}\n/, ''));
      if (Array.isArray(save?.log) && save.log.some(e => typeof e?.i?.k === 'string' && !['start', 'toDusk', 'unkept-night'].includes(e.i.k))) return true;
    } catch { /* another saved page may still show play */ }
  }
  return false;
}
const readKeys = async (db, store, keys, hasProgress) => {
  for (const key of keys) if (hasProgress(await read(db, store, key))) return true;
  return false;
};
const SAVE_READERS = [
  ['murmur', 'murmur-week', async db => {
    for (const copy of await request(records(db, 'week').getAll())) {
      try { if (storyProgress.murmur(parse(await unpack(copy)))) return true; } catch { /* another copy may be readable */ }
    }
    return false;
  }],
  ['pass', 'pass-journal', db => readKeys(db, 'head', ['kitchen', 'closing', 'current'], storyProgress.pass)],
  ['rope', 'games-rope-v1', db => readKeys(db, 'pages', ['games-rope.save.v3', 'games-rope.save.cast.v1'], record => storyProgress.rope(parse(record?.text ?? record)))],
  ['stairwell', 'stairwell-native-notebook', db => readKeys(db, 'notebook', ['week', 'current'], storyProgress.stairwell)],
  ['watch', 'night-watch-pages', watchProgress],
  ['watch', 'night-watch', watchProgress],
];

export async function stickerSaves() {
  try {
    const dbs = new Set((await indexedDB.databases()).map(db => db.name));
    const found = await Promise.all(SAVE_READERS.filter(([, db]) => dbs.has(db)).map(([slug, db, hasProgress]) => new Promise(resolve => {
      const open = indexedDB.open(db);
      open.onupgradeneeded = () => open.transaction.abort(); // another tab may have deleted it
      open.onerror = open.onblocked = () => resolve(null);
      open.onsuccess = async () => {
        const conn = open.result;
        try { resolve(await hasProgress(conn) ? slug : null); } catch { resolve(null); }
        finally { conn.close(); }
      };
    })));
    return [...new Set(found.filter(Boolean))];
  } catch { return []; }
}
export function stickerPic(slug) {
  const pic = el(document, 'span', 'sticker-pic'); pic.setAttribute('aria-hidden', 'true');
  const icon = iconUrl(slug); if (icon) pic.style.backgroundImage = `url(${icon})`;
  return pic;
}

const SEEN = 'hub:party:stickers';
export function shownStickers() {
  try {
    const saved = JSON.parse(visitRead(SEEN));
    if (Array.isArray(saved)) return saved;
  } catch { /* storage may be blocked */ }
  return [];
}
const seen = new Set(shownStickers());

export function pressSticker(list, earned) {
  for (const slug of shownStickers()) seen.add(slug);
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
