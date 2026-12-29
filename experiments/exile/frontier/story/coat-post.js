// A loan transfers two ordinary wool. The work can fail even after the
// player gives it back. Account entries never transfer a person's prices.
import { FULL_REVISION } from '../simulation.js';
import { canSpare } from '../economy.js';
import { onDuty } from '../attendance.js';
import { clockAt } from '../mechanics.js';
import { siteAt } from '../valley.js';
import { noteMarket } from './inquest.js';
import { balance, coatTitle, shiftLine, split, workSite } from './coat.js';

export const refuse = message => ({ ok: false, message: message || 'The offer changed. Check it again.' });
export function quote(w, p, npc, key, terms, label, detail, extra = {}) {
  const s = p.story;
  return { id: ['coat', s.seed, s.household, s.generation, s.turn, w.day, npc, ...terms, key].join('.'),
    key, label, detail, xp: 0, cost: {}, reward: {}, ...extra };
}

export function receipt(w, p, npc, offer, message) {
  const s = p.story;
  s.day = w.day;
  s.turn++;
  s.history.unshift({ day: w.day, generation: s.generation, npc, title: coatTitle, text: message, speaker: 'Household' });
  s.history.length = Math.min(24, s.history.length);
  return { ok: true, title: coatTitle, message, topic: 'coat', receipt: true, xp: 0, cost: offer.cost, reward: offer.reward };
}

// Prepare all grant and aid marks before moving even one item.
export function stock(w, site, changes) {
  const m = { ...w.market[site] };
  const draft = { day: w.day, market: { [site]: m }, inquest: w.inquest && { ...w.inquest } };
  for (const [key, delta] of changes) {
    m[key] += delta;
    if (!noteMarket(draft, site, key, delta, 'aid')) return false;
  }
  Object.assign(w.market[site], m);
  w.inquest = draft.inquest;
  return true;
}

export function offerAt(w, p, site) {
  const current = onDuty(w, 'dena');
  const until = current?.site === site && current.task === 'haul' && current.until > w.tick ? current.until : 0;
  const n = w.market[site].wool, packed = p.bag.wool, bought = p.bought[site + '/wool'] ?? 0;
  const details = [site, n, until, packed, bought];
  const choices = [];
  const enough = n >= 4;
  if (enough) {
    const room = [packed + 2, bought + 2, (w.inquest?.serial ?? 0) + 1].every(Number.isSafeInteger);
    const shift = until ? ' Dena needs 3 wool here, including 2 in reserve. ' +
      (n === 4 ? 'This loan may stop her work before ' : 'If stock drops below 3, she may stop before ') +
      clockAt(w, until) + '.' : '';
    choices.push(quote(w, p, 'dena', 'borrow', details, 'Borrow 2 wool',
      'Shelf ' + n + ' → ' + (n - 2) + '.' + shift +
      ' Return 2 wool to this stall. At handover, your successor inherits what you still owe. Until repaid, the crew cannot supply wool for the 3-rope project.',
      { reward: { wool: 2 }, disabled: room ? '' : 'There’s no room for more wool.', until }));
  }
  choices.push(quote(w, p, 'dena', 'leave', details, enough ? 'Leave the wool here' : 'Go without a loan',
    'No debt. Close the offer for good.'));
  return { text: enough ? '“I can lend you two rolls of wool with no fee. You can return them to this stall.”' :
    '“I can lend wool when there are at least four rolls on the shelf. I need to leave two here.” There are ' + n + ' here.', choices };
}

export function take(w, p, site, item) {
  const r = p.story.coat;
  if (item.key === 'leave') {
    r.refused = true;
    return receipt(w, p, 'dena', item, 'The wool stays where it is. Your house owes nothing.');
  }
  const before = w.market[site].wool;
  if (!stock(w, site, [['wool', -2]])) return refuse();
  r.loan = { day: w.day, before, site, paid: [], ...(item.until ? { until: item.until } : {}) };
  // The host credits the pack once. A stall cannot pay a delivery bounty
  // for goods it has just lent this player.
  const key = site + '/wool';
  p.bought[key] = (p.bought[key] ?? 0) + 2;
  return receipt(w, p, 'dena', item, 'Two warm rolls under your arm. Return 2 wool in Market at ' + workSite(site) +
    '. The stall takes returns even if Dena moves. Your house still owes 2 if you hand over first.');
}

export function deposits(w, p) {
  const r = p.story.coat, n = balance(r);
  if (w.version !== FULL_REVISION || !n || w.day < p.story.day || siteAt(p) !== r.loan.site) return [];
  const site = r.loan.site, shelf = w.market[site].wool;
  return (n === 2 && split(w, p) ? [2, 1] : [n]).map(count => {
    const left = n - count;
    const lock = p.bag.wool < count ? 'You have ' + p.bag.wool + ' wool.' :
      !canSpare(p, 'wool', count) ? 'Keep the wool you promised for work or trade.' :
      ![shelf + count, (w.inquest?.serial ?? 0) + count].every(Number.isSafeInteger) ? 'The shelf is full.' : '';
    const item = quote(w, p, 'stall', 'return' + count, [site, n, shelf, p.bag.wool], 'Return ' + count + ' wool',
      workSite(site) + ' · Shelf ' + shelf + ' → ' + (shelf + count) + '. ' + (left ? 'Still owe 1.' : 'Debt paid.'),
      { disabled: lock, cost: { wool: count } });
    return { ...item, action: { kind: 'coat', choice: item.id } };
  });
}

export function deposit(w, p, a) {
  const item = deposits(w, p).find(q => q.id === a.choice);
  if (!item || item.disabled) return refuse(item?.disabled);
  const r = p.story.coat, site = r.loan.site, count = item.cost.wool;
  if (!stock(w, site, Array(count).fill(['wool', 1]))) return refuse();
  p.bag.wool -= count;
  const key = site + '/wool';
  if (p.bought[key] > count) p.bought[key] -= count;
  else delete p.bought[key];
  r.loan.paid.push({ day: w.day, generation: p.story.generation, count });
  const left = balance(r);
  return receipt(w, p, 'home', item, 'You return ' + count + ' wool at ' + workSite(site) + '. ' +
    (left ? 'Your house still owes 1.' : 'Your house owes nothing.') + (r.loan.result ? ' ' + shiftLine(w, r.loan) : ''));
}
