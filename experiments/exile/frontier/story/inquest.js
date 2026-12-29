// Two halves of a tally. Each mark comes from one completed transaction, never a
// guessed daily balance. A household keeps its copy when the public board turns.
import { fnv1a } from '../../../kit/seed.js';
import { GOODS, goods } from '../progress.js';
import { choose, dialogue, journal } from './index.js';
import { CAST, SITES, person } from './people.js';
import { storyText } from './flood.js';

const title = 'The split tally';
const desk = 'mara';
const ports = { ...SITES, harbour: 'Long Quay' };
const residents = Object.fromEntries(CAST.map(c => [c.site, c.id]));
const placeOf = id => CAST.find(c => c.id === id).site;
const name = (p, id) => person(p.story, id).name;
const crop = f => GOODS[f.key].name.toLowerCase();
// Keep the original item name in the household's verified finding.
const writtenEntry = f => 'Day ' + f.day + ' · ' + ports[f.site] + ' · ' +
  (f.key === 'salve' ? 'Salve' : GOODS[f.key].name) + ' #' + f.id;
const entry = f => storyText(writtenEntry(f));
const nat = n => Number.isSafeInteger(n) && n >= 0;
const owns = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const ticket = ['id', 'day', 'kind', 'site', 'key', 'before', 'delta', 'private'];
const freight = ['load', 'arrival', 'recall'];
const isWagon = f => freight.includes(f.kind);
const publicCount = f => Math.abs(f.delta) - (f.kind === 'arrival' ? f.private : 0);

function validTicket(f, today, serial) {
  if (!exact(f, ticket) || !nat(f.id) || !f.id || f.id > serial || !nat(f.day) || !f.day || f.day > today ||
      !owns(ports, f.site) || !goods.includes(f.key) || !nat(f.before) || !Number.isSafeInteger(f.delta) ||
      !nat(f.before + f.delta) || !nat(f.private) || f.private > 6) return false;
  if (isWagon(f)) {
    const west = f.day % 2 === 1;
    return f.site === (west !== (f.kind === 'arrival') ? 'hill' : 'mill') &&
      f.key === (west ? 'wool' : 'grain') && publicCount(f) >= 0 && publicCount(f) <= 5 &&
      (f.kind === 'load' ? f.delta < 0 && f.private === 0 : f.delta >= 0 && f.delta + f.private > 0);
  }
  if (f.private !== 0) return false;
  switch (f.kind) {
    case 'sale': return f.delta === -1;
    case 'purchase': case 'aid': return f.delta === 1;
    case 'order': return f.delta === (f.day % 3 === 0 ? 3 : 2);
    // A resident quotes two or three units when the traveller reads the
    // offer. Neither a new day nor a new stock level changes that quantity.
    case 'agreement': return owns(residents, f.site) && (f.delta === 2 || f.delta === 3);
    case 'grant': return f.delta === -1 || f.delta === -2;
    case 'storm':
      return ['mill', 'crossing', 'marsh'].includes(f.site) && ['grain', 'wood'].includes(f.key) &&
        f.delta === -Math.min(f.before, f.key === 'grain' ? 2 : 1) && f.delta < 0;
    default: return false;
  }
}

function board(w) {
  return w.inquest ??= { serial: 0, departed: 0, arrived: 0, records: [] };
}
function record(w, kind, site, key, delta, parcels = 0) {
  const after = w.market[site]?.[key], id = (w.inquest?.serial ?? 0) + 1;
  if (!nat(after)) return false;
  const f = { id, day: w.day, kind, site, key, before: after - delta, delta, private: parcels };
  if (!validTicket(f, w.day, id)) return false;
  const b = board(w);
  b.serial = id;
  // A flurry of shop purchases cannot bury a lost shipment or the only storm mark.
  b.records = b.records.filter(r => r.kind !== f.kind);
  b.records.push(f);
  return true;
}

/** The authority calls this once after it has applied the signed change in market stock. */
export function noteMarket(w, site, key, delta, cause) {
  if (!Number.isSafeInteger(delta) || !delta || !goods.includes(key) || !owns(ports, site)) return false;
  let kind;
  if (cause === 'trade') kind = delta < 0 ? 'sale' : 'purchase';
  else if (cause === 'gift' || cause === 'aid') kind = delta < 0 ? 'grant' : 'aid';
  else if (cause === 'order' || cause === 'agreement') kind = cause;
  else if (cause === 'storm' && w.weather === 'storm' && !w.built.levee) kind = cause;
  else return false;
  return record(w, kind, site, key, delta);
}

/** After loading at dawn. Again on settlement, before the list of private consignments is cleared. */
export function noteWagon(w) {
  const c = w.caravan, b = board(w);
  if (c.arrived) {
    if (b.arrived === w.day) return false;
    b.arrived = w.day;
    const parcels = c.consignments.length;
    return c.recalled
      ? record(w, 'recall', c.route[0], c.key, c.count, parcels)
      : record(w, 'arrival', c.route.at(-1), c.key, c.count + parcels, parcels);
  }
  if (b.departed === w.day) return false;
  b.departed = w.day;
  return record(w, 'load', c.route[0], c.key, -c.count);
}

const stages = ['search', 'finding', 'posted', 'fee', 'reserve'];
const finished = q => q && ['posted', 'fee', 'reserve'].includes(q.stage);
function exact(o, keys) {
  return o && typeof o === 'object' && !Array.isArray(o) && Object.keys(o).length === keys.length &&
    keys.every(k => owns(o, k));
}
// The household copy can be older than the board. An unrotated copy must agree in every field.
export function validInquest(w) {
  const b = w.inquest;
  if (b !== undefined) {
    if (!exact(b, ['serial', 'departed', 'arrived', 'records']) || !nat(b.serial) || !nat(b.departed) ||
        !nat(b.arrived) || b.departed > w.day || b.arrived > w.day ||
        !Array.isArray(b.records) || b.records.length > markLimit || Boolean(b.serial) !== Boolean(b.records.length)) return false;
    const kinds = new Set();
    let last = 0, day = 0;
    for (const f of b.records) {
      if (!validTicket(f, w.day, b.serial) || f.id <= last || f.day < day || kinds.has(f.kind)) return false;
      last = f.id;
      day = f.day;
      kinds.add(f.kind);
    }
    if (last !== b.serial) return false;
  }
  for (const p of Object.values(w.players)) {
    const q = p.inquest;
    if (q === undefined) continue;
    if (!b || !exact(q, ['file', 'stage', 'seen', 'hint', 'last', 'solved']) ||
        !validTicket(q.file, w.day, b.serial) || !stages.includes(q.stage) || !nat(q.seen) || q.seen > 3 ||
        typeof q.hint !== 'boolean' || (q.seen !== 3 && (q.stage !== 'search' || q.hint)) ||
        !nat(q.last) || !nat(q.solved) || q.last > w.day || q.solved > q.last ||
        Boolean(q.solved) !== Boolean(q.last) || (finished(q) ? q.last < q.file.day : q.last === w.day)) return false;
    const r = b.records.find(t => t.kind === q.file.kind);
    if (!r || r.id < q.file.id || b.records.some(t => t.id === q.file.id && ticket.some(k => t[k] !== q.file[k]))) return false;
  }
  return true;
}

function openFiles(w, p) {
  const q = p.inquest;
  if (!w.inquest || q?.last === w.day || (q && !finished(q))) return [];
  const recent = w.inquest.records.filter(r => r.id > (q?.file.id || 0));
  // Prefer settlement records to loading notes. Keep one other kind of work on offer.
  const latest = recent.reverse();
  const route = latest.find(r => r.kind === 'arrival' || r.kind === 'recall');
  const local = latest.find(r => !isWagon(r));
  return [...new Set([route, local, ...latest].filter(Boolean))].slice(0, 3);
}

function witnesses(f) {
  if (isWagon(f)) return f.site === 'hill' ? ['oda', 'nell'] : ['nell', 'oda'];
  // The smith reads the marks on the camp weights. The ferry keeps the quay receipt.
  const here = f.site === 'camp' ? 'tam' : f.site === 'harbour' ? 'ivo' : residents[f.site];
  return [here, here === 'sefa' ? 'varric' : 'sefa'];
}
const voices = {
  mara: 'The tally is cut into wood. The chalk can rub off, so read the cut.',
  ivo: 'I can read you my half of the tally. The cut is still clear.',
  nell: 'The flour gets into everything. Let me find my half of the tally.',
  tam: 'The weights are true. Here’s my half of the tally.',
  sefa: 'A boy wanted me to sign a blank one once. I sent him home with it.',
  varric: 'The fort sent a second copy. I thought you might ask.',
  oda: 'Mind the burrs. I keep these under the fleeces.',
  ren: 'I keep my copy on a high shelf. The reeds are too damp for paper.',
};
function evidence(f) {
  const first = 'The count at ' + ports[f.site] + ' stood at ' + f.before + ' just before this mark.';
  const after = 'The next cut reads ' + (f.before + f.delta) + '. ';
  const parcels = f.private === 1 ? '1 private parcel' : f.private + ' private parcels';
  const second = {
    sale: 'The stall took crowns across the counter.',
    purchase: 'The trader left with crowns from the till. No commission seal.',
    order: 'The payment carries the buyer’s commission seal.',
    agreement: 'Two people signed for a purse. The stall set it aside and paid on delivery.',
    grant: 'A neighbour accepted help here. No crowns changed hands.',
    aid: 'Someone left a contribution on the shelves. No payment.',
    storm: 'The cut runs through a water stain. The mark beside it means spoilage.',
    load: 'The driver signed at the scales before setting off.',
    arrival: 'Both ends signed. The count includes ' + parcels + '.',
    recall: 'Only the starting post signed. ' + (f.private
      ? ports[f.site] + ' returned ' + parcels + ' directly to ' + (f.private === 1 ? 'its owner' : 'their owners') + ', outside this count.'
      : 'All returned goods went back on the shelves at ' + ports[f.site] + '.'),
  }[f.kind];
  return [first, after + second];
}

const labels = {
  sale: 'Counter sale', purchase: 'Counter purchase', order: 'Commission filled', agreement: 'Agreement kept',
  grant: 'Supplies given out', aid: 'Supplies donated', storm: 'Storm loss',
  load: 'Loaded for the road', arrival: 'Delivered to market', recall: 'Back from the road',
};
const markLimit = Object.keys(labels).length;
const increase = ['purchase', 'order', 'agreement', 'aid', 'arrival', 'recall'];
const quantity = (kind, n) => n + (increase.includes(kind) ? ' in' : ' out');
function finding(f) {
  const n = isWagon(f) ? publicCount(f) : Math.abs(f.delta);
  return labels[f.kind] + ' · ' + quantity(f.kind, n);
}
function hypotheses(f, seed) {
  const n = isWagon(f) ? publicCount(f) : Math.abs(f.delta);
  const other = {
    sale: 'grant', purchase: 'aid', order: 'purchase', agreement: 'order', grant: 'sale', aid: 'purchase', storm: 'grant',
    load: 'sale', arrival: 'recall', recall: 'arrival',
  }[f.kind];
  const key = seed + ':tally:' + f.id;
  const wrong = f.private ? n + f.private : n > 1 && fnv1a(key) % 2 ? n - 1 : n + 1;
  // Reading only one statement should still leave two possible findings.
  const choices = [f.kind, other].flatMap(kind => [n, wrong].map(count => ({ kind, count })));
  for (let i = choices.length - 1; i; i--) {
    const other = fnv1a(key + ':' + i) % (i + 1);
    [choices[i], choices[other]] = [choices[other], choices[i]];
  }
  return choices;
}

const nextWitness = q => q.seen === 3 ? desk : witnesses(q.file)[q.seen & 1];
const lead = (p, q, lost = []) => {
  const npc = nextWitness(q);
  if (lost.includes(npc)) return (q.seen === 3 ? 'File the count' : 'Copy the mark') + ' in the tally book at ' + ports[placeOf(npc)] + '.';
  return (q.stage === 'finding' ? 'Settle the account with ' : npc === desk ? 'File the finding with ' : 'Copy the mark with ') + name(p, npc) +
    ' at ' + ports[placeOf(npc)] + '.';
};
const summary = q => {
  const action = q.stage === 'fee' ? 'Paid for the inquiry.' :
    q.stage === 'reserve' ? 'One extra unit placed in reserve.' : 'Posted free for all to read.';
  return finding(q.file) + '. ' + action;
};
const unlocked = p => p.stats.charters > 0;

/** Same journal shape as the campaigns. Only an accepted inquiry takes the lead. */
export function entries(w, p, ctx) {
  const list = journal(p.story, ctx);
  if (!unlocked(p)) return list;
  const q = p.inquest, active = q && !finished(q), available = ctx?.deceased?.includes(desk) ? [] : openFiles(w, p);
  if (!q && !available.length) return list;
  const npc = active ? nextWitness(q) : desk;
  const text = active ? entry(q.file) + '. ' + lead(p, q, ctx?.deceased) :
    available.length ? 'Ask ' + name(p, desk) + ' for a disputed count at Greywood Camp. One finding per household each day.' :
      entry(q.file) + '. ' + summary(q) + ' Your household has filed ' + q.solved + '.';
  const row = { id: 'inquest', title, text, npc, site: placeOf(npc), done: !active && !available.length,
    campaign: 'Travelling inquest', optional: !active };
  if (active) list.unshift(row);
  else list.push(row);
  return list;
}

const fee = 6;
function hearing(w, p, npc, ctx) {
  if (!unlocked(p)) return null;
  const s = p.story, q = p.inquest, offers = [];
  const record = ctx?.record;
  const next = () => lead(p, p.inquest, ctx?.deceased);
  const add = (key, label, detail, apply, { xp = 0, cost = {}, reward = {}, disabled = '' } = {}) => {
    // Reject an old spoken offer even if the next action on paper looks the same.
    const id = ['inquest', s.turn, npc, record ? 'file-' + key : key].join('.');
    offers.push({ id, key, label, detail, xp, cost, reward, disabled, apply });
  };
  const scene = text => ({ title, text, offers });
  if (!q || finished(q)) {
    // The ledger can close a case already assigned to this household.
    // Only a living clerk can give it another one.
    if (npc !== desk || record) return null;
    const available = openFiles(w, p);
    if (!available.length) return q ? scene(entry(q.file) + '. ' + summary(q) + ' Come back after the next cart leaves.') : null;
    for (const file of available) {
      const [a, b] = witnesses(file);
      add('take' + file.id, entry(file), 'Copy both marks. ' + [a, b].map(id => ctx?.deceased?.includes(id) ? 'Tally book at ' + ports[placeOf(id)] : name(p, id)).join(' · '), () => {
        p.inquest = { file: { ...file }, stage: 'search', seen: 0, hint: false,
          last: q?.last || 0, solved: q?.solved || 0 };
        return 'Keep my half in your coat. Rain takes the ink off. ' + next();
      });
    }
    return scene('Each count is recorded in two places. One mark can look like a sale or a loss. Choose a count and copy both halves, then come back and decide what happened. You can work on one count at a time and file one finding each day.');
  }
  const f = q.file, signs = evidence(f), people = witnesses(f);
  const index = people.indexOf(npc);
  if (index >= 0) {
    const bit = 1 << index;
    if (!(q.seen & bit)) {
      add('copy', 'Copy this half', 'Keep the figures in the household record.', () => {
        q.seen |= bit;
        return signs[index] + ' ' + next();
      }, { xp: 2 });
    }
    const heading = record ? 'Tally book at ' + ports[placeOf(npc)] + '.' : voices[npc];
    return scene(heading + ' ' + entry(f) + '. ' + signs[index] + (q.seen & bit ? ' ' + next() : ''));
  }
  if (npc !== desk) return null;
  if (q.seen !== 3) return scene(entry(f) + '. ' + next());
  if (q.stage === 'search') {
    const question = (isWagon(f) ? 'Which entry belongs to the public load alone?' :
      'Which entry explains the change in the stall’s stock?') + ' “In” means into the stall. “Out” means leaving it.';
    const hint = isWagon(f) && f.private ? 'A private parcel goes to its owner. Count only the goods that moved to or from the public shelves.' :
      'Compare the two counts, then check who got paid.';
    hypotheses(f, w.seed).forEach(({ kind, count }, i) => {
      add('answer' + i, labels[kind] + ' · ' + quantity(kind, count), GOODS[f.key].name + ' at ' + ports[f.site], () => {
        if (kind !== f.kind || count !== (isWagon(f) ? publicCount(f) : Math.abs(f.delta))) {
          q.hint = true;
          return (record ? 'That entry doesn’t fit. ' : 'Keep the chalk. We can rub that one out. ') + hint;
        }
        q.stage = 'finding';
        return 'That fits both cuts. ' + finding(f) + '. Decide how to settle the account.';
      });
    });
    return scene(entry(f) + '. ' + signs.join(' ') + ' ' + question + (q.hint ? ' ' + hint : ''));
  }

  const market = w.market[f.site];
  function settle(stage) {
    q.stage = stage;
    q.solved++;
    q.last = w.day;
    if (stage === 'fee') market.coin -= fee;
    if (stage === 'reserve') {
      market[f.key]++;
      noteMarket(w, f.site, f.key, 1, 'aid');
    }
    return writtenEntry(f) + '. ' + summary(q);
  }
  add('post', 'Post the account for free', 'Leave the market’s crowns in its till. +22 XP.', () => settle('posted'), { xp: 22 });
  if (!record) add('fee', 'Take the clerk’s fee', fee + ' crowns from ' + ports[f.site] + '. +12 XP.', () => settle('fee'), {
    xp: 12, reward: { coin: fee }, disabled: market.coin < fee ? 'The till is short of crowns.' : '',
  });
  add('reserve', 'Leave one for the next traveller', 'Give 1 of your ' + crop(f) + ' to the stall at ' + ports[f.site] + '. +25 XP.',
    () => settle('reserve'), { xp: 25, cost: { [f.key]: 1 },
      disabled: !p.bag[f.key] ? 'Bring one unit of ' + crop(f) + '.' :
        !nat(market[f.key] + 1) ? 'The stall is full.' : '' });
  return scene(entry(f) + '. ' + finding(f) + (record ? '. No clerk is here to pay a fee.' :
    '. The fee’s yours if you want it. Some leave a little extra.'));
}

export function conversation(w, p, npc, ctx, topic) {
  const ordinary = dialogue(p.story, npc, ctx, topic);
  // A tally may be the only public document left at this desk.
  if (!ordinary && (!ctx?.record || !CAST.some(c => c.id === npc && c.site === ctx.site))) return null;
  const h = hearing(w, p, npc, ctx);
  if (!h) return ordinary;
  const topics = (ordinary?.topics || []).concat({ id: 'inquest', label: 'Inquest' });
  if (ordinary && topic !== 'inquest' && (topic || !p.inquest || finished(p.inquest))) return { ...ordinary, topics };
  return { title: h.title, speaker: ordinary?.speaker || 'Tally book · Record', text: h.text, topic: 'inquest', topics,
    choices: h.offers.map(({ apply, ...offer }) => offer) };
}

/** The caller checks physical distance first, then applies the ordinary bag and XP receipt. */
export function decide(w, p, npc, choice, ctx) {
  if (typeof choice !== 'string' || !choice.startsWith('inquest.')) return choose(p.story, npc, choice, ctx);
  const s = p.story;
  if (ctx.day !== w.day || ctx.day < s.day || !CAST.some(c => c.id === npc && ctx.site === c.site))
    return { ok: false, message: 'Check the day and stand by the speaker.' };
  const offer = hearing(w, p, npc, ctx)?.offers.find(o => o.id === choice);
  if (!offer || offer.disabled) return { ok: false, message: offer?.disabled || 'Read the current tally.' };
  const { xp, cost, reward } = offer;
  const message = offer.apply();
  s.turn++;
  s.day = w.day;
  const result = { ok: true, title, message: storyText(message), xp, cost, reward, topic: 'inquest', campaign: null, ending: null };
  if (finished(p.inquest)) {
    s.history.unshift({ day: w.day, generation: s.generation, npc, title, text: message, speaker: ctx.record ? 'Valley record' : name(p, npc) });
    s.history.length = Math.min(24, s.history.length);
    result.signal = { site: ctx.site, kind: p.inquest.stage === 'reserve' ? 'cargo' : 'bell', text: title };
  }
  return result;
}
