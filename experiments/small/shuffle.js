import { bag } from '../kit/econ.js';

// Deal one slug from the saved bag. A card reached by hand can also finish a round.
export function surpriseDraw(slugs, saved, current, random = Math.random) {
  let remaining = Array.isArray(saved) ? [...new Set(saved.filter(slug => slugs.includes(slug)))] : [];
  if (!remaining.some(slug => slug !== current)) remaining = Array.from(slugs, bag(slugs, random));
  const index = remaining.findIndex(slug => slug !== current);
  if (index < 0) return { slug: null, remaining };
  const [slug] = remaining.splice(index, 1);
  return { slug, remaining };
}
