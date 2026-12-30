// Check the household when opening a file or waking up a room. A nameplate is
// not evidence of a relationship. Check the two decisions and the family line.
import { legacyRank } from './letters.js';
import { validInvitations } from './invitations.js';
import { validKey } from './second-key.js';
import { validShelf } from './shelf.js';
import { validDucks } from './ducks.js';
import { validFieldwork } from './legacy.js';
import { CAST, person } from './people.js';
import { kin, visitFor } from './friends.js';
import { candidates, YEARS } from './house.js';
import { validAssembly } from './assembly.js';
import { validTrail } from './trail.js';
import { validTable } from './table.js';
import { validWork } from './keepsake.js';
import { validCoat } from './coat.js';
import { validBowl } from './bowl.js';

const record = x => x !== null && typeof x === 'object' && !Array.isArray(x);
const text = x => typeof x === 'string' && x.length > 0;
const nat = x => Number.isSafeInteger(x) && x >= 0;
const bool = x => typeof x === 'boolean';
const reply = x => x === 0 || x === 1;
const laws = { bread: ['commons','seed','scales'], river: ['ferries','spans','reeds'], crown: ['assembly','compact','reign'] };
const charters = x => record(x) && Object.entries(x).every(([k, v]) => Object.hasOwn(laws, k) && laws[k].includes(v));
const posts = new Set(CAST.map(p => p.id));

function ties(s) {
  if (!record(s.ties) || (s.partner && s.court)) return false;
  let court = null, partner = null;
  for (const [id, t] of Object.entries(s.ties)) {
    if (!posts.has(id) || !record(t) || !reply(t.first) || !nat(t.day) || !t.day || t.day > s.day) return false;
    if (t.state === 'known') {
      if (t.answer !== undefined || t.help !== undefined) return false;
      continue;
    }
    // Friendship takes a second visit. Marriage takes another day after that.
    if (t.day < 2 || !reply(t.answer) || !(t.help === undefined || t.help === true)) return false;
    if (t.state === 'friend') continue;
    if (!['declined', 'closed', 'courting', 'married', 'widowed', 'parted'].includes(t.state)) return false;
    if (['married', 'widowed', 'parted'].includes(t.state) && t.day < 3) return false;
    const v = visitFor(s, id);
    if (!v.proposal || kin(s, id) || person(s, id).age < 18) return false;
    const willing = t.answer === (v.answer ?? 0);
    if (t.state !== 'closed' && willing === (t.state === 'declined')) return false;
    if (t.state === 'courting') {
      if (court) return false;
      court = id;
    }
    if (t.state === 'married') {
      if (partner) return false;
      partner = id;
    }
  }
  return court === s.court && partner === s.partner;
}

// The fort scribe signed older letters as Sefa. Keep both the exact post
// and the generation check. A successor cannot claim her letters or ties.
function signedBy(prev, id, name) {
  return person(prev, id).name === name || prev.generation === 1 && id === 'sefa' && name === 'Sefa';
}

function transfers(s, holder) {
  if (!Array.isArray(s.kin) || !Array.isArray(s.lineage) || s.lineage.length !== Math.min(s.generation - 1, 6)) return false;
  if (s.generation === 1) return s.age === 25 && s.legacy === null && !s.kin.length;
  const spouses = [];
  let heir = s.name, age = s.age;
  for (const [i, g] of s.lineage.entries()) {
    if (!record(g) || g.generation !== s.generation - i - 1 || g.heir !== heir || !text(g.name) ||
        g.name === heir || !bool(g.family) || !nat(g.age) || ![44,47,64,67].includes(g.age) ||
        !(g.family ? age === 22 : age === 42 || age === 45)) return false;
    const prev = { ...s, generation: g.generation };
    if (g.late !== undefined && (g.late !== true || !g.family)) return false;
    if (g.partner) {
      const spouse = CAST.find(({ id }) => visitFor(prev, id).proposal && signedBy(prev, id, g.partner));
      if (!spouse || g.partnerAge !== person(prev, spouse.id).age + (g.late ? 0 : YEARS)) return false;
      spouses[i] = spouse.id;
    } else if (g.partner !== '' || g.partnerAge !== null || g.family) return false;
    heir = g.name;
    age = g.age - YEARS;
    if (g.generation === 1 && age !== 25) return false;
  }
  // Check each marriage against that person's own family, including the
  // last spouse before an unrelated tenant or apprentice takes over.
  const familyPosts = [];
  for (let i = s.lineage.length - 1; i >= 0; i--) {
    if (familyPosts.includes(spouses[i])) return false;
    if (s.lineage[i].family) familyPosts.push(spouses[i]);
    else familyPosts.length = 0;
  }
  if (s.kin.length !== familyPosts.length ||
      !familyPosts.every((id, i) => id === s.kin[i])) return false;

  const prior = s.legacy, latest = s.lineage[0];
  if (!record(prior) || prior.from !== latest.name || prior.partner !== latest.partner || prior.family !== latest.family ||
      !charters(prior.endings) || Object.keys(prior.endings).length !== 3 || !text(prior.text)) return false;
  const rank = s.age === 22 ? 'rest' : s.age === 42 ? (latest.generation % 2 ? 'craft' : 'trade') :
    (latest.generation % 2 ? 'harvest' : 'guard');
  if (prior.rank !== rank) return false;
  const l = prior.letter;
  if (!record(l) || !posts.has(l.npc) || !Object.values(prior.endings).includes(l.law) ||
      !bool(l.friend) || !bool(l.open) || !bool(l.carry) || !['','work','supply','reply','file','learn'].includes(l.answer) ||
      (l.answer === 'learn' && (holder && !holder.training || legacyRank(prior) === rank)) ||
      (l.filed !== undefined && (l.filed !== true || l.carry || l.answer && l.answer !== 'file')) ||
      (l.filed && !s.memorial?.[l.npc]) || (latest.late && !l.filed) || (l.carry && l.answer) || (s.handover && (l.open || l.carry))) return false;
  const prev = { ...s, generation: latest.generation };
  return signedBy(prev, l.npc, l.from) && person(prev, l.npc).age + (l.filed ? 0 : YEARS) === l.age && (!prior.partner || l.from === prior.partner);
}

function validNotch(s) {
  const r = s.notch;
  if (r === undefined) return !['lateBread', 'tallyDoor'].includes(s.decisions.hands);
  if (!record(r) || !nat(r.day) || !r.day || r.day > s.day || !nat(r.generation) ||
      r.generation < 2 || r.generation > s.generation || !CAST.some(c => c.site === r.site) || !nat(r.before)) return false;
  const a = r.practice, current = r.generation === s.generation, next = r.generation + 1 === s.generation;
  if (a !== undefined) {
    if (!record(a) || !['bake', 'tally'].includes(a.kind) || !nat(a.day) || a.day <= r.day || a.day > s.day) return false;
    const price = current && a.kind === 'tally';
    if (Object.keys(a).length !== 2 + Number(price) || price && !(nat(a.price) && a.price >= 2 && a.price <= 9)) return false;
  }
  if (r.note !== undefined && (!a || !['figures', 'words'].includes(r.note) ||
      current && Object.keys(s.endings).length !== 3)) return false;
  if (r.used !== undefined && (!r.note || r.used !== true || current)) return false;
  const hands = s.decisions.hands;
  if (['lateBread', 'tallyDoor'].includes(hands) &&
      !(next && r.used && s.decisions.mill === 'pool' && hands === (r.note === 'words' ? 'lateBread' : 'tallyDoor'))) return false;
  if (next && r.used && !['lateBread', 'tallyDoor'].includes(hands)) return false;
  const fields = Object.keys(r).length - Number(!!a) - Number(!!r.note) - Number(!!r.used);
  if (r.kind === 'kitchens') return fields === 6 && nat(r.served);
  return r.kind === 'stall' && fields === 7 && nat(r.before + 7) &&
    nat(r.ask) && nat(r.after) && r.ask <= 9 && r.after >= 2 && r.after <= r.ask;
}

export function validHousehold(s, holder, world) {
  if (s?.memorial !== undefined && (!record(s.memorial) || Object.entries(s.memorial).some(([id, last]) =>
    !posts.has(id) || !nat(last) || !last || last >= s.generation || s.ties?.[id]))) return false;
  if (!record(s) || !nat(s.household) || s.household > 5 || !text(s.name) || !nat(s.day) || !nat(s.turn) ||
      !nat(s.generation) || !s.generation || !Number.isSafeInteger(s.generation * YEARS) ||
      !nat(s.age) || s.age < 18 || !record(s.decisions) || !validFieldwork(s,holder?.stats) || !charters(s.endings) || !bool(s.handover) ||
      !Array.isArray(s.history) || s.history.length > 24 || !transfers(s, holder) || !ties(s) || !validInvitations(s)) return false;
  if (![null,'grain','case','cart'].includes(s.opening) || !validAssembly(s,holder?.stats,holder?.story?!!holder.training:undefined) || !validTrail(s,holder?.finds)) return false;
  if (!validTable(s, holder?.stats) || !validBowl(s, holder) || !validNotch(s) || !validCoat(s) || !validWork(s, holder) ||
      !validDucks(s, world) || !validShelf(s, holder, world) || !validKey(s, holder, world)) return false;
  if (s.heir?.parent !== undefined && (!s.heir.family || s.partner || !posts.has(s.heir.parent) ||
      s.ties[s.heir.parent]?.state !== 'widowed')) return false;
  if (s.heir !== null && (!record(s.heir) || ![...candidates(s), ...candidates(s, true)].some(q =>
    Object.entries(q).every(([k, v]) => s.heir[k] === v)))) return false;
  if (s.handover && (!s.heir || Object.keys(s.endings).length !== 3)) return false;
  let day = s.day, generation = s.generation;
  for (const row of s.history) {
    if (!record(row) || !nat(row.generation) || !row.generation || row.generation > generation ||
        !nat(row.day) || !row.day || row.day > day || !text(row.title) || !text(row.text) || !text(row.speaker) ||
        !(posts.has(row.npc) || ['home','dena','lev'].includes(row.npc))) return false;
    day = row.day;
    generation = row.generation;
  }
  return true;
}
