// Only this household's finished loaves come under the deed. The mill
// gate, the order of the queue and the work of the ovens stay public.
import { learningRules } from '../rules.js';

export const keyTitle = 'The second key';
export const keyOpen = (w, s) => learningRules(w) && s.opening &&
  (s.generation === 1 ? s.endings.crown : s.legacy?.endings.crown);

export function keyRule(keeper) {
  return (keeper === 'ferry' ? 'The ferry families hold the spare. When you collect bread, they send' :
    'Your house holds both keys. When you collect bread, you can send') +
    ' 1 flatbread to the road kitchens. If the kitchens are full, you keep it all.';
}

export function keyNotice(s) {
  const r = s.secondKey;
  if (!r) return '';
  if (r.deed) return ' ' + keyRule(r.deed.keeper);
  if (r.chest) return (r.draft ? ' The unsigned draft lapses.' : '') + ' Your successor can take the spare key to Bell Ferry.';
  return ' Your successor can build a bread chest at Barley Mill.';
}

export function millNotice(w, r) {
  const q = r.last;
  const answer = r.deed.keeper === 'house' ? 'Two knocks on the mill door. You put down your basket and go to answer.' :
    q.total ? 'In the mill book, under “We knocked,” a child has written “I let myself in.”' :
      'The spare still hangs beside the ferry bell.';
  const n = (w.kitchens?.served || 0) - q.served;
  const sent = 'Day ' + q.day + ' · Kept ' + (q.bread - Number(q.gave)) + ' flatbread. ' +
    (q.gave ? 'Gave 1 to the road kitchens.' : 'Gave none.') + ' Your house has given ' + q.total + ' from the mill.';
  return answer + ' ' + sent + (n ? ' The kitchens have served ' + n + (n === 1 ? ' portion' : ' portions') + ' since that pickup.' : '');
}

const keeper = k => k === 'house' || k === 'ferry';
const pos = n => Number.isSafeInteger(n) && n > 0;
const fields = (q, keys) => !!q && typeof q === 'object' && !Array.isArray(q) &&
  Object.keys(q).every(k => keys.includes(k));
const later = (s, a, b) => pos(b.generation) && b.generation > a.generation && b.generation <= s.generation &&
  pos(b.day) && b.day >= a.day && b.day <= s.day;

export function validKey(s, p, w) {
  const r = s.secondKey;
  if (r === undefined) return true;
  if (!fields(r, ['generation','day','wish','chest','draft','deed','last']) || !s.opening ||
      w && !keyOpen(w, s) || s.generation === 1 && !s.endings.crown ||
      !keeper(r.wish) || !later(s, { generation: 0, day: 1 }, r)) return false;
  const { chest, draft, deed, last } = r;
  if (p?.stats && p.stats.charters !== (s.generation - 1) * 3 + Object.keys(s.endings).length) return false;
  if (chest === undefined) return draft === undefined && deed === undefined && last === undefined;
  if (!fields(chest, ['generation','day','method']) || !later(s, r, chest) ||
      !['ford','keeper','steps'].includes(chest.method) ||
      chest.method === 'keeper' && p && !p.skills?.includes('angler') ||
      chest.method === 'ford' && w && !(pos(w.marks?.falls?.cm) && w.marks.falls.at < chest.day * w.dayLength)) return false;
  if (deed === undefined) return last === undefined &&
    (draft === undefined || keeper(draft) && s.generation > chest.generation);
  if (draft !== undefined || !fields(deed, ['generation','day','keeper']) || !keeper(deed.keeper) || !later(s, chest, deed)) return false;
  if (last === undefined) return true;
  return fields(last, ['day','bread','gave','served','total','stock']) && pos(last.day) && last.day >= deed.day && last.day >= 2 &&
    Number.isSafeInteger(last.stock) && last.stock >= 0 && [2,4,6].includes(last.bread) &&
    typeof last.gave === 'boolean' && Number.isSafeInteger(last.served) && last.served >= 0 &&
    Number.isSafeInteger(last.total) && last.total >= Number(last.gave) &&
    last.total <= last.day - Math.max(2, deed.day) + Number(last.gave) &&
    (!p || pos(p.practice?.milling) && p.practice.milling >= last.total + Number(!last.gave)) &&
    (!w || w.tech.includes('waterwheel') && w.race?.last && last.day <= w.day && last.served <= (w.kitchens?.served || 0) &&
      last.total <= (w.kitchens?.gifts || 0));
}
