// Know Each Other: the end screen's links to the site's other games for two, and a light "picked for you two". The lists
// come from the site's own catalogs (experiments/small/catalog.js for small games, experiments/experiments/catalog.js
// for the main ones), loaded only when the end screen opens; if they fail to load, the end screen simply has no links.
import { t, lang } from './words.js';
import { withSrc } from '../kit/friend.js';

const TWO = ['same-phone', 'friend-link'];
const forTwo = players => [].concat(players ?? []).some(p => TWO.includes(p));

// [{ slug, href, en, tr }] for every game but this one that two people can play together (one phone or a link).
export async function gamesForTwo() {
  const out = [];
  try {
    const [{ SMALL }, { MAIN, slugOf }] = await Promise.all([import('../small/catalog.js'), import('../experiments/catalog.js')]);
    for (const [href, title, , o = {}] of MAIN) if (slugOf(href) !== 'pair' && forTwo(o.players)) out.push({ slug: slugOf(href), href, en: title, tr: o.trTitle ?? title });
    for (const s of SMALL) if (s.slug !== 'pair' && forTwo(s.players)) out.push({ slug: s.slug, href: s.href, en: s.name.en, tr: s.name.tr ?? s.name.en });
  } catch { return []; }
  return out;
}

// The pick for this pair: by the pair's strongest trait, a game that suits it, else the first one. The reason is a playful
// line (rec_<trait>), not a measured fit.
const SUITS = { cosy: 'lantern', calm: 'lantern', bold: 'duel', playful: 'duel', social: 'pitch', curious: 'pitch', maker: 'cinderhill', foodie: 'haul' };
export function recommend(games, trait) {
  if (!games.length) return null;
  const game = games.find(x => x.slug === SUITS[trait]) ?? games[0];
  return { game, why: t('rec_' + (SUITS[trait] ? trait : 'playful')) };
}

// Draw the end screen's box (round 6: "more enticing ... and recommend less"): the pick for this pair as one card, and at
// most two more. A card is a small picture, the game's name and a hook of about five words. The pictures are the site's
// own: a small game's still (experiments/small/art.js, an inline drawing) or a main game's smallest preview (about 4 KB,
// /all/previews/<slug>-s.webp); a game with neither gets its first letter. Nothing is loaded until the end screen opens.
const PREVIEWS = ['lantern', 'cinderhill', 'haul'];
// In this order: Paper Pitch first, since it is the one both phones land in together at one table (FOLLOW, room).
const HOOKS = ['pitch', 'lantern', 'duel', 'cinderhill'];
export const OTHERS = 2;
export function nextGames(games, trait) {
  const pick = recommend(games, trait); if (!pick) return [];
  const rest = games.filter(x => x !== pick.game), hooked = rest.filter(x => HOOKS.includes(x.slug)).sort((a, b) => HOOKS.indexOf(a.slug) - HOOKS.indexOf(b.slug));
  return [pick.game, ...[...hooked, ...rest.filter(x => !hooked.includes(x))].slice(0, OTHERS)];
}
export async function drawGames(box, trait, onTap, labels = true) {
  const games = await gamesForTwo(), shown = nextGames(games, trait);
  box.hidden = !shown.length;
  if (!shown.length) return [];
  let artOf = null; try { ({ artOf } = await import('../small/art.js')); } catch {}
  const name = x => x[lang()] ?? x.en, pick = recommend(games, trait);
  const h = document.createElement('h3'); h.textContent = t('gamesTitle');
  const row = document.createElement('div'); row.className = 'gameCards';
  row.append(...shown.map((x, k) => {
    const a = document.createElement('a'); a.href = x.href; a.className = 'gameCard' + (k ? '' : ' pick'); a.dataset.slug = x.slug;
    const pic = document.createElement('span'); pic.className = 'thumb'; pic.setAttribute('aria-hidden', 'true');
    const art = artOf?.(x.slug) ?? '';
    if (PREVIEWS.includes(x.slug)) pic.style.backgroundImage = `url(/all/previews/${x.slug}-s.webp)`;
    else if (art.includes('<rect') || art.includes('<path')) pic.innerHTML = art;
    else pic.textContent = name(x).slice(0, 1);
    const words = document.createElement('span'); words.className = 'gameWords';
    const b = document.createElement('b'); b.textContent = name(x);
    const hook = document.createElement('span'); hook.className = 'hook'; hook.textContent = k || !labels ? (HOOKS.includes(x.slug) ? t('hook_' + x.slug) : '') : pick.why;
    words.append(b, hook);
    if (!k) { const tag = document.createElement('span'); tag.className = 'pickTag'; tag.textContent = t('recTitle'); words.prepend(tag); }
    a.append(pic, words); a.addEventListener('click', e => onTap?.(e, x));
    return a;
  }));
  box.replaceChildren(h, row);
  return shown.map(x => x.slug);
}

// ---------------------------------------------------------------- follow your partner
// The games one player can take the other to. The index is what goes over the table ([GO, index, room]): never reorder,
// only add at the end. room: the game opens a shared table from ?room=CODE (kit/room.js), so both land at one table;
// link-check.mjs sends two phones to each such game with the same fresh code. The others just open on both phones.
export const FOLLOW = [
  { slug: 'lantern', href: '/lantern/', en: 'Lantern', tr: 'Fener' },
  { slug: 'haul', href: '/haul/', en: 'Haul', tr: 'Haul' },
  { slug: 'cinderhill', href: '/cinderhill/', en: 'Cinderhill', tr: 'Cinderhill' },
  { slug: 'pitch', href: '/small/pitch/', en: 'Paper Pitch', tr: 'Kâğıt Futbolu', room: true },
  // Left the site on 2026-12-23. Its place stays, since the index goes over the table; no page offers it.
  { slug: 'fixit', href: '/fixit/', en: 'Fix-It Stall', tr: 'Tamir Tezgâhı' },
  { slug: 'duel', href: '/duel/', en: 'Thumb Duel', tr: 'Thumb Duel' },
  { slug: 'crumbwar', href: '/crumbwar/', en: 'Crumbwar', tr: 'Crumbwar' }, // joined the friend filter 2026-12-22; no shared table code, both phones open the game
  // Exile invites use #party from a hosted world. Both phones start at the game menu.
  { slug: 'exile', href: '/exile/', en: 'Exile', tr: 'Exile' },
];
export const followIndex = slug => FOLLOW.findIndex(x => x.slug === slug);
export const followName = i => (FOLLOW[i] ? FOLLOW[i][lang()] ?? FOLLOW[i].en : '');
// Where a follow goes: the game, with the room code when it has rooms. Marked as a friend's link (kit/friend.js).
export function followHref(i, room = '', where = globalThis.location) {
  const f = FOLLOW[i]; if (!f) return '';
  const u = new URL(f.href, where?.href ?? 'https://x/');
  if (room && f.room) u.searchParams.set('room', room);
  return withSrc(u.pathname + u.search);
}

// ---------------------------------------------------------------- other games, a little more each round
// The more a pair plays, the stronger the pointer to other games for two. k: sets finished in this game plus games
// finished on this phone (at most 2). 0 nothing, 1 one line, 2 a small card of links, 3 and up a pick with a big button.
// Shown on the keep-going card, once per set; never in the way of Keep going or See how we did.
export const PROMO_STEPS = ['none', 'line', 'card', 'pick'];
export const promoStep = k => PROMO_STEPS[Math.max(0, Math.min(3, Math.floor(Number(k) || 0)))];
// The lab: the step, the games shown, and the one tapped, all as slugs (or null).
export const promoLab = (step, shown, tap = null) => ({ step, shown: shown.slice(0, 8), tap });
// A club for this pair: offered at the end of their second game together on two phones (or later), until they have one.
export const clubOffer = (games, has) => !has && Number(games) >= 2;

const nameOf = x => x[lang()] ?? x.en;
const linkFor = (x, onTap) => { const a = document.createElement('a'); a.href = x.href; a.textContent = nameOf(x); a.addEventListener('click', e => onTap?.(e, x)); return a; };
// Draw the step into box; returns the slugs shown. onTap(event, game) lets the page record the tap and take the partner.
export async function drawPromo(box, step, trait, k, onTap) {
  box.replaceChildren(); box.hidden = true;
  if (step === 'none') return [];
  const games = await gamesForTwo();
  if (!games.length) return [];
  let shown;
  if (step === 'line') {
    const x = games[k % games.length]; shown = [x];
    const p = document.createElement('p'); p.className = 'small promoLine';
    const [before, after = ''] = t('promoLine', { game: '\u0000' }).split('\u0000');
    p.append(before, linkFor(x, onTap), after); box.append(p);
  } else if (step === 'card') {
    shown = games.slice(0, 3);
    const h = document.createElement('h3'); h.textContent = t('moreGames');
    const ul = document.createElement('ul'); ul.className = 'gameLinks';
    ul.append(...shown.map(x => { const li = document.createElement('li'); li.append(linkFor(x, onTap)); return li; }));
    box.append(h, ul); box.classList.add('promoCard');
  } else {
    const pick = recommend(games, trait); shown = [pick.game];
    const h = document.createElement('h3'); h.textContent = t('recTitle');
    const why = document.createElement('p'); why.className = 'small promoWhy'; why.textContent = pick.why;
    const go = linkFor(pick.game, onTap); go.className = 'pickLink'; go.textContent = t('recPlay', { game: nameOf(pick.game) });
    box.append(h, why, go);
  }
  box.hidden = false;
  return shown.map(x => x.slug);
}
