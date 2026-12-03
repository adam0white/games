// Know Each Other: the end screen's links to the site's other games for two, and a light "picked for you two". The lists
// come from the site's own catalogs (experiments/small/catalog.js for small games, experiments/experiments/catalog.js
// for the main ones), loaded only when the end screen opens; if they fail to load, the end screen simply has no links.
import { t, lang } from './words.js';

const TWO = ['same-phone', 'friend-link'];
const forTwo = players => [].concat(players ?? []).some(p => TWO.includes(p));

// [{ slug, href, en, tr }] for every game but this one that two people can play together (one phone or a link).
export async function gamesForTwo() {
  const out = [];
  try {
    const [{ SMALL }, { MAIN }] = await Promise.all([import('../small/catalog.js'), import('../experiments/catalog.js')]);
    for (const [href, title, , o = {}] of MAIN) if (forTwo(o.players)) out.push({ slug: href.replace(/\//g, ''), href, en: title, tr: o.trTitle ?? title });
    for (const s of SMALL) if (s.slug !== 'pair' && forTwo(s.players)) out.push({ slug: s.slug, href: s.href, en: s.name.en, tr: s.name.tr ?? s.name.en });
  } catch { return []; }
  return out;
}

// The pick for this pair: by the pair's strongest trait, a game that suits it, else the first one. The reason is a playful
// line (rec_<trait>), not a measured fit.
const SUITS = { cosy: 'lantern', calm: 'lantern', bold: 'duel', playful: 'duel', social: 'pitch', curious: 'pitch', maker: 'fixit', foodie: 'fixit' };
export function recommend(games, trait) {
  if (!games.length) return null;
  const game = games.find(x => x.slug === SUITS[trait]) ?? games[0];
  return { game, why: t('rec_' + (SUITS[trait] ? trait : 'playful')) };
}

// Draw the end screen's box: the pick first, then the rest as plain links.
export async function drawGames(box, trait) {
  const games = await gamesForTwo();
  box.hidden = !games.length;
  if (!games.length) return;
  const name = x => x[lang()] ?? x.en, pick = recommend(games, trait);
  const h = document.createElement('h3'); h.textContent = t('recTitle');
  const why = document.createElement('p'); why.className = 'small'; why.textContent = pick.why;
  const go = document.createElement('a'); go.className = 'button main'; go.href = pick.game.href; go.textContent = t('recPlay', { game: name(pick.game) });
  const more = document.createElement('h3'); more.textContent = t('moreGames');
  const ul = document.createElement('ul'); ul.className = 'gameLinks';
  ul.append(...games.filter(x => x !== pick.game).map(x => { const li = document.createElement('li'), a = document.createElement('a'); a.href = x.href; a.textContent = name(x); li.append(a); return li; }));
  box.replaceChildren(h, why, go, more, ul);
}
