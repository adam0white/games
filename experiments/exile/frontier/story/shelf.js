// A household's test in the barn. The shepherd's handful of seed is never
// inventory. The frame prevents one actual storm loss or dries one traveller.
import { learningRules } from '../rules.js';
import { gone, unavailable } from '../absence.js';
import { wakeAt } from '../attendance.js';
import { weatherFor } from '../survey.js';
import { person, SITES } from './people.js';

const title = 'The dry shelf';
const stops = ['mill', 'marsh'];
const eligible = (w, p) => learningRules(w) && p.story.opening;
const record = (w, p) => gone(w, 'oda') || !!p.story.memorial?.oda;
const lastDay = (p, start) => start + (p.skills.includes('glean') ? 2 : 1);
const board = w => w.built.levee ? 'The levee crew lends a plank.' : 'Bring 1 timber you can spare.';
function dates(w, p, start) {
  if (w.day > start + 2) return 'The lambs got the seed. You can still hang the fleece for free.';
  const deadline = w.day < start + 2 ? 'Save the seed on day ' + (start + 1) + '. Gleaner adds day ' + (start + 2) + '.' :
    w.day > lastDay(p, start) ? 'Only a Gleaner can save the seed today.' : 'Gleaner · Last day to save the seed.';
  return deadline + ' ' + board(w) + ' Hang the fleece for free ' + (w.day === start ? 'from day ' + (start + 1) : 'any time') + '.';
}
export const needsDrying = p => p.wetness > 0 || Math.ceil(p.warmth) < 100;
const blanket = 'Come back wet or below 100 warmth. The blanket dries you and restores full warmth once.';
const queue = w => Object.keys(w.players).length > 1 ? ' One frame per stall each storm. Earliest day first, then lowest seat.' : '';
const waiting = (w, r) => 'On a stormy dawn the hill crew can save up to 2 barley at ' + SITES[r.site] +
  '. If the stall is empty after breakfast, they wait.' + queue(w) + ' You can call them back for the blanket.';
const result = r => r.saved ? 'The hill crew saved ' + r.saved + ' barley at ' + SITES[r.site] +
  '. The water reached the bottom slat.' : 'You left the blanket on its peg and walked out dry.';

export function shelfEntry(w, p) {
  if (!eligible(w, p)) return;
  const r = p.story.shelf, paper = record(w, p);
  const where = paper ? 'Read the barn book at Lambing Hill.' : 'Ask ' + person(p.story, 'oda').name + ' at Lambing Hill.';
  let text;
  if (!r) text = 'One wet sack in a dry barn. ' + where + ' Start the test when you like.';
  else if (r.used) text = 'Day ' + r.used + ' · ' + result(r);
  else if (!r.hung) text = where + ' ' + dates(w, p, r.start);
  else if (w.day === r.hung) text = where + ' Check the ' + (r.frame ? 'seed' : 'fleece') + ' on day ' + (r.hung + 1) + ' or later.';
  else if (r.site && !w.built.levee) text = waiting(w, r);
  else text = where + ' ' + (r.frame && !w.built.levee ? 'Choose a stall to protect or use the blanket.' :
    (r.frame ? 'The levee protects the stalls. ' : '') + blanket);
  return { id: 'shelf', title, text, npc: 'oda', site: 'hill', campaign: 'Household', optional: true,
    done: !!r?.used, ...(paper && !r?.used ? { record: true } : {}) };
}

// Entry points are the shepherd's Personal conversation and the Journal.
// Rebuild every term at the desk. A closed post has a book, never a voice.
function scene(w, p, npc, ctx, canSpare) {
  const s = p.story, r = s.shelf, day = w.day;
  if (npc !== 'oda' || ctx.site !== 'hill' || ctx.day !== day || day < s.day || !eligible(w, p)) return;
  const paper = record(w, p);
  if (!paper && (w.postTraffic?.oda?.point || unavailable(w, npc) || wakeAt(w, npc))) return;
  const stamp = ['shelf', s.seed, s.household, s.generation, s.turn, day, paper ? 'book' : 'oda', w.built.levee, r?.site || 'hill'];
  const choices = [];
  function offer(key, label, detail, cost = {}, disabled = '') {
    choices.push({ id: [...stamp, key, cost.wood || 0].join('.'), key, label, detail, cost, disabled, xp: 0, reward: {} });
  }
  const page = text => ({ topic: 'shelf', title, text, choices, speaker: paper ? 'Barn book' : person(s, npc).name });
  if (!r) {
    offer('thread', 'Tie a thread across the shelf', 'Free. ' + dates(w, p, day));
    return page(paper ? 'The barn book lists a wet sack of seed over a dry fleece. A loose thread marks the page.' :
      'A wet patch on my seed sack. Feel the fleece underneath. Bone dry. How did I manage that?');
  }
  if (r.used) return page(paper || !r.saved ? result(r) :
    'See the mark on that bottom slat? That’s how high the water got at ' + SITES[r.site] + '. ' +
      (r.saved === 1 ? 'One sack' : 'Two sacks') + ' above it. Bone dry.');
  if (!r.hung) {
    if (day === r.start) return page(dates(w, p, r.start));
    const late = day > lastDay(p, r.start), missed = day > r.start + 2;
    if (!late) {
      const promised = s.pledge?.goods?.wood || 0;
      const lock = !p.bag.wood ? 'Need 1 timber.' : canSpare(p, 'wood', 1 + promised) ? '' :
        'Keep the timber you promised for work or trade.';
      if (w.built.levee) offer('frame', 'Lift the seed onto slats', 'Free. ' + board(w) +
        ' From day ' + (day + 1) + ', dry off here once and reach 100 warmth.');
      else offer('frame', 'Lift the seed onto slats', 'From day ' + (day + 1) +
        ', save up to 2 barley in one storm or dry off once. With a levee, blanket only.', { wood: 1 }, lock);
    }
    offer('fleece', 'Hang the fleece by the fire', 'Free. ' + (missed ? '' : 'The lambs get the seed. ') +
      'From day ' + (day + 1) + ', dry off here once and reach 100 warmth.');
    const clue = paper ? 'One wet stitch where the thread crossed a cold nail.' :
      'One wet stitch. Feel that cold nail? Another drop.';
    return page(clue + ' ' + (missed ? 'The lambs ate the last of the seed.' : late ?
      'Only a Gleaner can sort out the dry kernels today.' : day === r.start + 2 ?
        'Gleaner · Last day to sort the dry kernels.' : 'Save it today. Gleaner adds a day.'));
  }
  if (day === r.hung) return page('Leave it overnight. Come back on day ' + (day + 1) + ' or later.');
  const frame = r.frame && !w.built.levee;
  if (frame && !r.site) for (const site of stops) offer(site, 'Send it to ' + SITES[site],
    'Save up to 2 barley in one storm. ' + (site === 'mill' ? 'The mill has its own harvest.' : 'The marsh depends on deliveries.'));
  offer('dry', frame && r.site ? 'Call them back and dry off' : 'Use the blanket now',
    (frame ? 'Give up storm protection. ' : 'Free. ') + 'Dry off once. Warmth rises to 100.', {},
    needsDrying(p) ? '' : 'Come back wet or below 100 warmth.');
  if (frame && r.site) return page(waiting(w, r));
  const roots = 'The dry seed rattles. The wet grains put roots right through the seam! ';
  return page(frame ? roots + 'Which stall needs the slats on stormy mornings? If it’s empty after breakfast, the crew waits.' + queue(w) :
    (r.frame ? roots + 'The levee keeps the stalls dry. ' : 'The fleece is dry. ') + 'There’s a warm blanket on the lowest peg.');
}

export function shelfVisit(w, p, npc, ctx, topic, ordinary, canSpare) {
  if (npc !== 'oda' || !eligible(w, p)) return ordinary;
  if (topic === 'shelf' || !ordinary && record(w, p)) {
    const q = scene(w, p, npc, ctx, canSpare);
    if (q) return { ...q, topics: ordinary?.topics || [] };
  }
  if (ordinary?.topic !== 'personal') return ordinary;
  const r = p.story.shelf;
  if (r?.used) return r.saved && w.day <= r.used + 1 ? { ...ordinary, shelfLink: 'Ask about the flood mark' } : ordinary;
  return { ...ordinary, shelfLink: r ? 'Check the dry shelf' : 'Ask about the wet sack' };
}

function note(s, day, text) {
  s.day = day;
  s.turn++;
  s.history.unshift({ day, generation: s.generation, npc: 'oda', title, text, speaker: 'Lambing Hill' });
  if (s.history.length > 24) s.history.length = 24;
}

export function shelfChoice(w, p, npc, choice, ctx, canSpare) {
  const q = scene(w, p, npc, ctx, canSpare)?.choices.find(o => o.id === choice);
  if (!q || q.disabled) return { ok: false, message: q?.disabled || 'Check the shelf again. Nothing spent.' };
  const s = p.story, r = s.shelf, day = w.day;
  let message;
  if (q.key === 'thread') {
    s.shelf = { start: day, generation: s.generation };
    message = 'You stretch a white thread across the plank. ' + dates(w, p, day);
  } else if (q.key === 'frame' || q.key === 'fleece') {
    r.hung = day;
    r.frame = q.key === 'frame';
    const slats = q.cost.wood ? 'You split 1 timber into slats.' : board(w);
    message = (r.frame ? slats + ' Air blows through the barley.' : 'You hang the fleece by the fire, clear of the drip.') +
      ' Return to Lambing Hill on day ' + (day + 1) + ' or later.';
  } else if (q.key === 'dry') {
    r.used = day;
    p.wetness = 0;
    p.warmth = 100;
    message = 'The blanket smells faintly of sheep. Dry clothes. Warmth 100. You hang it back on the peg.';
  } else {
    r.site = q.key;
    r.sent = day;
    message = waiting(w, r);
  }
  note(s, day, message);
  return { ok: true, title, message, topic: 'shelf', receipt: true, cost: q.cost, reward: {}, xp: 0 };
}

// Called after breakfast, before actual storm damage. The earliest order
// wins a tie by seat. Other crews wait. No one deposits or receives grain.
export function shelterBarley(w, site, atRisk) {
  if (!atRisk || !learningRules(w) || !stops.includes(site)) return false;
  const [first] = Object.values(w.players).filter(({ story: { shelf: r } }) => r?.site === site && !r.used && r.sent < w.day)
    .sort((a, b) => a.story.shelf.sent - b.story.shelf.sent || a.story.household - b.story.household);
  if (!first) return false;
  const s = first.story;
  Object.assign(s.shelf, { used: w.day, saved: atRisk });
  note(s, w.day, result(s.shelf));
  return true;
}

export function validShelf(s, p, w) {
  const r = s.shelf;
  if (r === undefined) return true;
  const date = d => Number.isSafeInteger(d) && d > 0 && d <= s.day;
  if (!r || typeof r !== 'object' || Array.isArray(r) || !s.opening || w && !learningRules(w) ||
      !date(r.start) || !Number.isSafeInteger(r.generation) || r.generation < 1 || r.generation > s.generation) return false;
  let count = 2, turns = 2;
  if (r.hung !== undefined) {
    if (!date(r.hung) || r.hung <= r.start || typeof r.frame !== 'boolean' ||
        r.frame && r.hung > (p?.skills ? lastDay(p, r.start) : r.start + 2)) return false;
    count += 2; turns++;
  }
  if (r.sent !== undefined) {
    if (!r.frame || !r.hung || !date(r.sent) || r.sent <= r.hung || !stops.includes(r.site)) return false;
    count += 2; turns++;
  }
  if (r.used !== undefined) {
    if (!r.hung || !date(r.used) || r.used <= r.hung) return false;
    if (r.saved !== undefined) {
      if (!r.sent || r.used <= r.sent || ![1, 2].includes(r.saved) || w && weatherFor(w, r.used).weather !== 'storm') return false;
      if (w && Object.values(w.players || {}).some(q => {
        const other = q.story?.shelf;
        return q.story?.household !== s.household && other?.saved && other.site === r.site && other.used === r.used;
      })) return false;
      count++;
    } else if (r.sent && r.used < r.sent) return false;
    count++; turns++;
  }
  return Object.keys(r).length === count && s.turn >= turns;
}
