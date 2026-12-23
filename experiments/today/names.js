// A game's name in the player's language, from the two catalogs (the one place that names games).
import { MAIN, slugOf } from '../experiments/catalog.js';
import { SMALL, LEFT } from '../small/catalog.js';

export function gameName(slug, lang = 'en') {
  const main = MAIN.find(([href]) => slugOf(href) === slug);
  // A main game's Turkish title where the game itself shows one (Lantern is Fener), from the catalog's trTitle.
  if (main) return (lang === 'tr' && main[3]?.trTitle) || main[1];
  const small = [...SMALL, ...LEFT].find(g => g.slug === slug);
  return small ? small.name[lang] ?? small.name.en : slug;
}
