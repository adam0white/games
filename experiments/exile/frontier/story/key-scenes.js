// Recommendations and drafts bind nobody. A distinct signature binds
// only this household. A closed post keeps its book and cannot speak.
import { gone, unavailable } from '../absence.js';
import { wakeAt } from '../attendance.js';
import { canSpare } from '../economy.js';
import { person } from './people.js';
import { keyOpen, keyTitle, keyRule, millNotice } from './second-key.js';

const topic = 'secondKey';
const wishes = {
  ferry: '“Leave a key at the ferry. Let them come in.”',
  house: '“Keep both keys. We’ll answer the door.”',
};
const closed = (w, p, npc) => gone(w, npc) || !!p.story.memorial?.[npc];
const method = (w, p) => p.skills.includes('angler') ? 'keeper' : w.marks.falls?.cm ? 'ford' : '';
const hint = w => 'To save 1 timber, ' + (w.marks.falls ? 'learn River keeper.' :
  'read the flood notch at King’s Ford or learn River keeper.');
const waiting = 'After handover your successor can take the spare to Bell Ferry.';

function work(w, p) {
  if (!w.tech.includes('waterwheel')) return 'In Inventions, learn ' + (w.tech.includes('garden') ? '' : 'Kitchen garden, then ') +
    'Waterwheel. Then leave barley at Barley Mill.';
  if (p.milling?.bread) return 'Collect your flatbread at Barley Mill. Open Town → Mill sluice.';
  if (p.milling) return 'Check Mill sluice at Barley Mill. The wheel needs fuel and water at dawn.';
  return 'At Barley Mill, open Town → Mill sluice. Leave barley and collect the bread after the wheel turns at dawn.';
}

export function keyEntry(w, p) {
  const s = p.story, r = s.secondKey;
  if (!keyOpen(w, s)) return;
  const base = { id: topic, title: keyTitle, campaign: 'Household', optional: true };
  function post(npc, site, text) {
    return { ...base, npc, site, text, done: false, ...(closed(w, p, npc) ? { record: true } : {}) };
  }
  if (!r) return post('sefa', 'fort', 'Someone wrote on the back of the bill for two keys. Look in the toll book at Toll Fort.');
  if (r.deed) return { ...base, npc: null, site: 'mill', stall: true, done: !!r.last,
    text: keyRule(r.deed.keeper) + ' ' + (r.last ? millNotice(w, r) : work(w, p)) };
  if ((r.chest || r).generation === s.generation) return { ...base, done: true, site: 'camp', npc: 'home',
    text: r.chest ? 'The chest has two keys. ' + waiting : wishes[r.wish] + ' After handover, take the note to Barley Mill.' };
  if (!r.chest) return post('nell', 'mill', 'Build a bread chest at Barley Mill. Bring 1 iron and ' + (method(w, p) ?
    '1 timber.' : '2 timber. ' + hint(w)));
  return post('ivo', 'crossing', 'Bring the second key to Bell Ferry. ' +
    (r.draft ? 'Review the terms before signing.' : 'Who can take bread without asking?'));
}

function scene(w, p, npc, ctx) {
  if (!['sefa','nell','ivo'].includes(npc)) return;
  const q = keyEntry(w, p);
  if (!q || q.done || npc !== q.npc || ctx.site !== q.site || w.day !== ctx.day || w.day < p.story.day) return;
  if (!q.record && (w.postTraffic?.[npc]?.point || unavailable(w, npc) || wakeAt(w, npc))) return;
  const s = p.story, r = s.secondKey, choices = [];
  const stamp = [topic, s.seed, s.household, s.generation, s.turn, r?.wish || '', r?.chest?.method || '',
    w.day, npc, q.record ? 'book' : 'visit'];
  function offer(key, label, detail, cost = {}, lock = '') {
    for (const [k, n] of Object.entries(cost)) {
      if (lock) break;
      if (p.bag[k] < n) lock = 'Need ' + n + (k === 'iron' ? ' iron.' : ' timber.');
      else if (!canSpare(p, k, n + (s.pledge?.goods?.[k] || 0))) lock = 'Keep the materials you promised for work or trade.';
    }
    choices.push({ key, id: [...stamp, key, r?.draft || ''].join('.'), label, detail, cost, disabled: lock, xp: 0, reward: {} });
  }
  const page = text => ({ topic, title: keyTitle, speaker: q.record ? 'Valley record' : person(s, npc).name, text, choices });
  if (!r) {
    for (const key of ['house','ferry']) offer(key, wishes[key], 'Leave advice for your successor. No promise.');
    const lead = s.generation === 1 && !q.record ? 'Your father ordered the gate opened. Your brother had the spare key.' :
      'The king ordered the gate opened. Varric had the spare key.';
    return page(lead + ' On the back of the bill a child wrote, “We knocked. We could smell the bread.” ' +
      'If your house put out a bread chest, who would hold the spare?');
  }
  if (!r.chest) {
    const how = method(w, p);
    offer(how || 'ford', 'Hang it above the flood line', (how === 'keeper' ? 'River keeper' :
      how ? 'King’s Ford survey · ' + w.marks.falls.cm + ' cm' : hint(w)) +
      (how ? ' · Use the marks on the gate to set the height.' : ''), { wood: 1, iron: 1 }, how ? '' : 'Need a reading or skill.');
    offer('steps', 'Build steps to the upper landing', 'Keep the chest high. Make the bottom step low enough for a child.',
      { wood: 2, iron: 1 });
    return page((q.record ? 'A note in the mill book. ' : 'I found the answer in the mill book. ') +
      '“The bread was safe upstairs. The miller had gone to get his children.” Your house wrote, ' + wishes[r.wish] +
      ' How can we keep the bread dry outside the gate?');
  }
  if (!r.draft) {
    offer('house', 'Review keeping both keys', keyRule('house'));
    offer('ferry', 'Review giving the spare to Bell Ferry', keyRule('ferry'));
    const line = r.chest.method === 'steps' ? 'A child can reach the lock from the first step.' :
      'The flood line passes just under the chest.';
    return page(line + ' Your house wrote, ' + wishes[r.wish] + ' ' + (q.record ?
      'A ferry ticket lies inside the book. On the back, “How many times should I knock?”' :
      'My mother used to send me to ask for bread. I’d get as far as the door and turn back. She never asked why.'));
  }
  offer('sign', r.draft === 'ferry' ? 'Sign over the spare key' : 'Sign for both keys',
    'Permanent for this household and its heirs. Includes bread already waiting.');
  offer('change', 'Choose again', 'Tear up the draft.');
  return page(keyRule(r.draft) + ' Only your bread from Barley Mill is at stake. One pickup a day. The sluice is still shared.');
}

export function keyVisit(w, p, npc, ctx, selected, ordinary) {
  const q = scene(w, p, npc, ctx);
  if (!q) return ordinary;
  const topics = [...(ordinary?.topics || []), { id: topic, label: keyTitle }];
  return { ...(!ordinary || selected === topic ? q : ordinary), topics };
}

export function keyChoice(w, p, npc, choice, ctx) {
  const item = scene(w, p, npc, ctx)?.choices.find(o => o.id === choice);
  if (!item || item.disabled) return { ok: false, message: item?.disabled || 'Read the terms again. Nothing changed.' };
  const s = p.story, r = s.secondKey, key = item.key, when = { day: w.day, generation: s.generation };
  let message;
  if (!r) {
    s.secondKey = { ...when, wish: key };
    message = 'Below the child’s handwriting you write, ' + wishes[key] + ' Your successor can take the note to Barley Mill.';
  } else if (!r.chest) {
    r.chest = { ...when, method: key };
    message = 'You try both keys in the lock. On the smaller one you file a hollow for a child’s thumb. ' + waiting;
  } else if (key === 'change') {
    delete r.draft;
    message = 'You put the keys back together. Nothing signed.';
  } else if (key === 'sign') {
    r.deed = { ...when, keeper: r.draft };
    delete r.draft;
    const line = r.wish === r.deed.keeper ? '' : 'You sign below the old advice without crossing it out. ';
    message = line + (r.deed.keeper === 'ferry' ? 'You hang the little key beside the ferry bell.' :
      'You take both keys home and hang a bell pull on the gate.') + ' ' + work(w, p);
  } else {
    r.draft = key;
    message = 'Nothing signed yet. ' + keyRule(key) +
      (closed(w, p, npc) ? ' Read the record again to sign.' : ' Keep talking to review the deed.');
  }
  s.day = w.day;
  s.turn++;
  if (key !== 'change' && !s.secondKey.draft) {
    s.history.unshift({ ...when, npc, title: keyTitle, text: message, speaker: closed(w, p, npc) ? 'Valley record' : 'Household' });
    if (s.history.length > 24) s.history.length = 24;
  }
  return { ok: true, topic, title: keyTitle, message, receipt: true, cost: item.cost, reward: {}, xp: 0 };
}
