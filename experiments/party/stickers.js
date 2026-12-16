// The sticker book (owner, 2026-12-16: "Gamify and make it more fun"): one round sticker for every game on the site. A game
// this browser has opened shows its sticker in colour, with how far it got where the game keeps that (small/marks.js); the
// others are pale outlines, and a press opens the game. Nothing to lose, nothing to buy, and it is read from saves the
// games already keep, so games played before the book existed have their stickers.
import { artFrame, fillArt } from '/today/art.js';
import { mark, batch } from '/small/marks.js';
import { WORDS } from '/small/words.js';
import { el } from '/today/pulse.js';

const two = lang => (lang === 'tr' ? 'tr' : 'en');
export function stickerPic(g) {
  if (!g.has) return artFrame(document, g.slug, 'sticker-pic');
  const pic = el(document, 'span', 'sticker-pic'); pic.setAttribute('aria-hidden', 'true'); pic.style.backgroundImage = `url(/all/previews/${g.slug}-s.webp)`; return pic;
}
export function drawStickers({ list, book, got, nameOf, href, lang, t }) {
  const word = (key, vars = {}) => (WORDS[two(lang)][key] ?? WORDS.en[key] ?? '').replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
  batch(() => list.replaceChildren(...book.map((g, i) => {
    const has = got.has(g.slug), li = el(document, 'li', 'sticker' + (has ? ' got' : '')), a = el(document, 'a'); a.dataset.slug = g.slug; a.setAttribute('href', href(g.play));
    li.style.setProperty('--turn', `${(i * 37) % 13 - 6}deg`);
    const k = has ? mark(g.slug) : null, how = !k ? '' : k.key === 'of' ? word('of', { n: k.n, of: k.of }) : k.cls === 'finished' ? word('finished') : '';
    a.append(stickerPic(g), el(document, 'span', 'sticker-name', nameOf(g)));
    if (how) a.append(el(document, 'span', 'sticker-how', how));
    if (!has) a.append(el(document, 'span', 'rsr', ', ' + t('stickerWaits')));
    li.append(a); return li;
  })));
  setTimeout(() => fillArt(list), 60);
}
