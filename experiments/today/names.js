// A game's name in the player's language, from the two catalogs (the one place that names games).
import { MAIN } from '../experiments/catalog.js';
import { SMALL } from '../small/catalog.js';

export function gameName(slug, lang = 'en') {
  const main = MAIN.find(([href]) => href === `/${slug}/`);
  if (main) return main[1];
  const small = SMALL.find(g => g.slug === slug);
  return small ? small.name[lang] ?? small.name.en : slug;
}
