// The private family book has no effect until a traveller opens the lining.
// A handover leaves its dates alone. Only the public valley can finish work.
import { onDuty } from '../attendance.js';
import { SITES } from './people.js';

export const coatTitle = 'The Borrowed Coat';
export const workSite = id => id === 'harbour' ? 'Long Quay' : SITES[id];
export const witnessed = s => !!s.opening && (s.generation > 1 ? !!s.legacy?.endings?.crown :
  ['ring', 'crews', 'rescue'].includes(s.decisions?.midnight));
export const balance = r => r?.loan ? 2 - r.loan.paid.reduce((n, q) => n + q.count, 0) : 0;
export const split = (w, p) => w.custom === 'bundle' || !!p.story.coat?.visits?.green;
export const passenger = (w, p) => w.custom === 'tell' || !!p.story.coat?.visits?.arch;
export const dated = (w, p) => ({ day: w.day, generation: p.story.generation });

export function coda(s) {
  const e = s.coat?.end;
  if (!e) return '';
  if (e.kind === 'seam') return 'The seam stops two fingers short. You can mend a coat on the road.';
  if (e.kind === 'bundle') return 'Three coils hung low on a post. Your house made 3 rope for ' + workSite(e.site) + '.';
  return 'One side of the lining smells of flour. The other still smells of smoke.';
}

export function coatNotice(s) {
  const n = balance(s.coat);
  const line = s.coat?.end?.generation === s.generation ? ' ' + coda(s) : '';
  return line + (n ? ' Your house still owes ' + n + ' wool at ' + workSite(s.coat.loan.site) +
    '. Nothing leaves your pack at handover.' + (s.coat.end ? '' :
      ' Until the loan is repaid, the crew cannot provide the wool for the 3-rope project. You must bring 2 barley and 1 wool.') : '');
}

// The shift book confirms a result, never a motive, a person's health or
// which neighbour changed the stock. Another visitor may have intervened.
export function coatShift(w, site, day, until, result) {
  if (!['made', 'wool', 'grain', 'full'].includes(result)) return false;
  let changed = false;
  for (const p of Object.values(w.players)) {
    const a = p.story.coat?.loan;
    if (a && !a.result && a.site === site && a.day === day && a.until === until) {
      a.result = result;
      changed = true;
    }
  }
  return changed;
}

export function shiftLine(w, loan) {
  if (!loan?.until) return '';
  const result = {
    made: loan.before === 4 ? 'There was enough wool in time. Dena made 3 rope.' : 'Dena made 3 rope.',
    wool: 'Dena stopped. Too little wool to leave 2 in reserve.',
    grain: 'Dena stopped. Too little barley to leave 6 in reserve.',
    full: 'The stall had enough rope. Dena stopped.',
  }[loan.result];
  const label = 'Day ' + loan.day + ' · ' + workSite(loan.site) + ' · ';
  if (result) return label + result;
  // An interruption leaves no finish receipt. Dena can take a new job
  // at the same stall before the original shift was due to end.
  if (w.tick >= loan.until || loan.day !== w.day) return label + 'No finish recorded for this shift.';
  const work = onDuty(w, 'dena');
  const same = work?.site === loan.site && work.task === 'haul' && work.until === loan.until;
  return label + (same ? 'The shift is still open.' : 'This shift ended early.');
}

// Only paid work, reported by the authority. Reading, promises, declining,
// giving back goods and the handover itself earn no practice.
export function coatPractice(result) {
  return result?.ok === true && result.topic === 'coat' && ['seam', 'bundle'].includes(result.practice) ? result.practice : null;
}

const pos = n => Number.isSafeInteger(n) && n > 0;
const fields = (x, keys) => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  Object.keys(x).every(k => keys.includes(k));
const before = (a, b) => a.day <= b.day && a.generation <= b.generation;
const datedBetween = (a, q, b, extras = []) => fields(q, ['day', 'generation', ...extras]) &&
  pos(q.day) && pos(q.generation) && before(a, q) && before(q, b);
const sites = ['roads', 'light', 'green', 'salt', 'arch'];
const workshops = ['hill', 'camp', 'harbour'];

function validPages(s, r) {
  const { read, held, fire, plan, end, visits } = r;
  if (visits !== undefined && (!fields(visits, sites) || !Object.keys(visits).length ||
      !Object.values(visits).every(v => datedBetween(r, v, s)))) return false;
  if (read === undefined) return r.generation === 1 && [held, fire, plan, end].every(q => q === undefined);
  if (!datedBetween(r, read, s) || read.generation < 2) return false;
  if (held === undefined) return [fire, plan, end].every(q => q === undefined);
  if (!datedBetween(read, held, s, ['method']) || !['hand', 'watch', 'peg'].includes(held.method)) return false;
  if (fire === undefined) return plan === undefined && end === undefined;
  if (!datedBetween(held, fire, s, ['side']) || fire.generation < 3 || !['wear', 'follow', 'peg'].includes(fire.side)) return false;
  if (plan !== undefined && (plan !== true || end !== undefined)) return false;
  if (end === undefined) return true;
  if (!end) return false;
  if (end.kind !== 'bundle') return datedBetween(fire, end, s, ['kind']) && ['seam', 'tell'].includes(end.kind);
  if (!datedBetween(fire, end, s, ['kind', 'site', 'crew']) || ![...workshops, 'mill'].includes(end.site) ||
      typeof end.crew !== 'boolean') return false;
  return !end.crew || workshops.includes(end.site) &&
    (!r.loan || !balance(r) && before(r.loan.paid.at(-1), end));
}

export function validCoat(s) {
  const r = s.coat;
  if (r === undefined) return true;
  if (!witnessed(s) || !fields(r, ['day', 'generation', 'refused', 'loan', 'read', 'held', 'fire', 'plan', 'end', 'visits']) ||
      !pos(r.generation) || r.generation > s.generation || !pos(r.day) || r.day > s.day) return false;
  if (r.refused !== undefined && (r.refused !== true || r.generation !== 1 || r.loan !== undefined)) return false;
  const a = r.loan;
  if (a === undefined) return validPages(s, r);
  if (r.generation !== 1 || !fields(a, ['day', 'site', 'before', 'until', 'result', 'paid']) ||
      !pos(a.day) || a.day < r.day || a.day > s.day || !workshops.includes(a.site) ||
      !pos(a.before) || a.before < 4 || !Array.isArray(a.paid) || a.paid.length > 2 ||
      a.until !== undefined && !pos(a.until) ||
      a.result !== undefined && (!a.until || !['made', 'grain', 'wool', 'full'].includes(a.result))) return false;
  let last = { day: a.day, generation: 1 };
  for (const q of a.paid) {
    if (!datedBetween(last, q, s, ['count']) || ![1, 2].includes(q.count)) return false;
    last = q;
  }
  return balance(r) >= 0 && validPages(s, r) && !(r.read && r.read.day < a.day);
}

function sources(w, p) {
  const r = p.story.coat;
  if (!Object.keys(r.visits ?? {}).every(site => Array.isArray(p.coasts) && p.coasts.includes(site))) return false;
  const a = r.loan;
  if (!a) return true;
  if (a.until && (a.until <= (a.day - 1) * w.dayLength || a.until > a.day * w.dayLength ||
      a.result && a.until > w.tick)) return false;
  if (a.paid[0]?.count !== 1 || w.custom === 'bundle') return true;
  return !!r.visits?.green && before(r.visits.green, a.paid[0]);
}

const marketChanges = r => (r.end?.kind === 'bundle' ? 3 + Number(r.end.crew) : 0) +
  (r.loan ? 1 + (2 - balance(r)) : 0);

export function validCoatAccounts(w, full) {
  let changes = 0;
  for (const p of Object.values(w.players)) {
    const r = p.story.coat;
    if (!r) continue;
    if (!full || !sources(w, p)) return false;
    changes += marketChanges(r);
  }
  return changes <= (w.inquest?.serial ?? 0);
}

// Call only on a verified household. No object in the old world crosses
// into the new one, and a custom at the start earns no repeat entitlement.
export function customs(w, p) {
  const s = p?.story, r = s?.coat;
  if (!r?.end || w?.players?.[p.id] !== p || !pos(s.day) || s.day > w.day || !pos(s.generation) ||
      !validCoat(s) || !sources(w, p) || marketChanges(r) > (w.inquest?.serial ?? 0)) return [];
  const choices = [];
  if (r.end.kind === 'seam' || r.visits?.light) choices.push('seam');
  if (r.end.kind === 'bundle' || r.visits?.green) choices.push('bundle');
  choices.push('tell');
  return choices;
}
