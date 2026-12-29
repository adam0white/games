import { FULL_REVISION } from '../simulation.js';
import { blockedSupply, reserve as keep } from '../shifts.js';
import { onDuty } from '../attendance.js';
import { canSpare } from '../economy.js';
import { RECIPES, debit, formatGoods, knows } from '../progress.js';
import { balance, coda, coatTitle, dated, workSite } from './coat.js';
import { deposit, quote, receipt, refuse, stock } from './coat-post.js';

function reserve(p, cost) {
  for (const [key, n] of Object.entries(cost)) {
    if (p.bag[key] < n) return 'Need ' + formatGoods({ [key]: n }) + '.';
    if (!canSpare(p, key, n)) return 'Keep what you promised for work or trade.';
  }
  return '';
}

// The household twists the rope here and now. A supervisor can cover one
// ingredient directly. That wool never passes through a traveller's pack.
export function lineOffer(w, p, npc, site) {
  const recipe = RECIPES.rope;
  if (npc !== 'dena' && !knows(w, recipe.tech)) return;
  const m = w.market[site], duty = npc === 'dena' && onDuty(w, npc);
  const need = keep('wool') + (duty?.task === 'haul' ? recipe.cost.wool : 0);
  const crew = !!duty && !balance(p.story.coat) && m.wool - recipe.cost.wool >= need;
  const cost = { ...recipe.cost }, count = recipe.yield.rope;
  if (crew) delete cost.wool;
  const room = [m.rope + count, (w.inquest?.serial ?? 0) + count + Number(crew)].every(Number.isSafeInteger);
  const terms = [site, m.rope, m.wool, Number(crew), p.bag.grain, p.bag.wool, duty?.until || 0];
  const aid = crew ? 'The crew supplies 1 wool. Shelf ' + m.wool + ' → ' + (m.wool - 1) + '. ' : '';
  const warning = duty?.task === 'haul' && blockedSupply({ ...m, rope: m.rope + count }, 'dena') === 'full' ?
    ' A full shelf may stop Dena’s shift.' : '';
  const detail = 'End this chapter. ' + aid + 'Rope ' + m.rope + ' → ' + (m.rope + count) + ' now. Anyone can buy it.' + warning;
  return quote(w, p, npc, 'bundle', terms, 'Make ' + count + ' rope for ' + workSite(site), detail,
    { cost, crew, disabled: room ? reserve(p, cost) : 'The shelf is full.' });
}

export function finishLine(w, p, npc, site, item) {
  const r = p.story.coat, count = RECIPES.rope.yield.rope;
  const changes = Array(count).fill(['rope', 1]);
  if (item.crew) changes.unshift(['wool', -1]);
  if (!stock(w, site, changes)) return refuse();
  delete r.plan;
  r.end = { ...dated(w, p), kind: 'bundle', site, crew: item.crew };
  return { ...receipt(w, p, npc, item, coda(p.story) + ' Family story complete.'), practice: 'bundle' };
}

// A peaceful valley has no blows to wear out a coat. At full condition
// the same materials buy one increase in Warmth, never a permanent buff.
export const canLine = p => p.warmth < 34 && p.health > 0 && !p.swimming && !p.recovering && !p.cart;
const heat = 25;

// A broken coat stays in its slot until removed. The usual equipped()
// intentionally hides it from combat, but a needle can still reach it.
export function mends(w, p) {
  const s = p.story, r = s.coat;
  if (w.version !== FULL_REVISION || w.day < s.day) return [];
  const wool = w.custom === 'seam' || r?.end?.kind === 'seam';
  const rope = !!r?.visits?.light;
  if (!wool && !rope) return [];
  const item = p.gear.find(g => g.id === p.worn.body);
  if (!item || !['coat', 'leather', 'reedCoat'].includes(item.type)) return [];
  const lining = item.wear === 100;
  if (lining && !canLine(p)) return [];
  const choices = [];
  function add(key, cost) {
    const terms = [item.id, item.type, item.wear, ...Object.keys(cost).map(k => p.bag[k])];
    const q = quote(w, p, 'needle', key, terms, (lining ? 'Line coat · ' : 'Mend · ') + formatGoods(cost),
      lining ? 'Warmth +' + heat : item.wear + '% → 100%', { cost, lining, disabled: reserve(p, cost) });
    choices.push({ ...q, action: { kind: 'coat', choice: q.id } });
  }
  if (wool) add('wool', { wool: 1, herb: 1 });
  if (rope) add('rope', { rope: 1 });
  return choices;
}

export const linings = (w, p) => canLine(p) ? mends(w, p).filter(q => q.lining && !q.disabled) : [];

export function handleCoat(w, p, a) {
  const work = mends(w, p).find(q => q.id === a.choice);
  if (!work) return deposit(w, p, a);
  if (work.disabled) return refuse(work.disabled);
  const item = p.gear.find(g => g.id === p.worn.body);
  debit(p.bag, work.cost);
  if (work.lining) p.warmth = Math.min(100, p.warmth + heat);
  else item.wear = 100;
  // Stale offers expire even after another trip with exactly the same wear.
  // An ordinary repair takes no space in the family book.
  p.story.turn++;
  p.story.day = w.day;
  return { ok: true, title: coatTitle, topic: 'coat', practice: 'seam', xp: 0, cost: work.cost,
    message: work.lining ? 'You line your coat. Warmth +' + heat + '.' : 'You mend the coat. Condition 100%.' };
}
