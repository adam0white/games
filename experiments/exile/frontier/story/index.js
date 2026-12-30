// One personal chronicle per player. No clock, DOM, network or inventory writes.
// The host verifies proximity and applies the returned costs and rewards in the
// same transaction as the story. Never accept a balance or a reward from a client.
import { paper } from './records.js';
import { CAST, person } from './people.js';
import { CAMPAIGNS, ENDINGS, topic } from './scenes.js';
import { opening, bread, river, crown, earlyVisit, storyText } from './flood.js';
import { favour, personal, relationship, visitMemory } from './friends.js';
import { handLetter, letterEntry } from './letters.js';
import { invitation, upcoming } from './invitations.js';
import { home, benefits, rankEffect, lessonTerms } from './house.js';
import { legacyMission } from './legacy.js';
import { assembly, assemblyEntry } from './assembly.js';
import { orchard, trail, trailEntry } from './trail.js';
import { tableEntry, tableScene, tableStamp, tableTerms } from './table.js';
import { bowlEntry, bowlScene } from './bowl.js';

export { CAST, SITES, cast } from './people.js';
export { CAMPAIGNS, ENDINGS } from './scenes.js';
export { validHousehold } from './valid.js';
export { family } from './friends.js';
export { benefits, rankEffect };
export { campaigns } from './legacy.js';
export { findClue } from './trail.js';

const founders = { bread, river, crown };
const places = { bread: 'nell', river: 'ivo', crown: 'varric' };
const names = { wood: 'timber', grain: 'barley', herb: 'yarrow', fish: 'trout', coin: 'crowns' };
const siteOf = npc => npc === 'home' ? 'camp' : CAST.find(p => p.id === npc)?.site;

export function createStory({ seed = 1, difficulty = 'road', household = 0 } = {}) {
  return {
    seed, difficulty, household, day: 0, turn: 0, generation: 1, name: 'The exile', age: 25,
    opening: null, lastCampaign: '', decisions: {}, endings: {}, history: [],
    ties: {}, kin: [], partner: null, court: null, heir: null, handover: false,
    legacy: null, lineage: [], council: null, pledge: null, trail: null, relic: null, table: null,
  };
}

function context(s, c) {
  return { day: c.day ?? Math.max(s.day, 1), difficulty: c.difficulty || s.difficulty,
    lived: c.lived, reserved: c.reserved, record: !!c.record, deceased: c.deceased || [], season: c.season, orchard: c.orchard, straits: c.straits, settlement: c.settlement, activeContract: !!c.activeContract,
    stats: c.stats || {}, built: c.built || {}, bag: c.bag || {}, doorFree: c.doorFree, ducks: c.ducks,
    visited: c.visited || [], finds: c.finds || [], tech: c.tech || [] };
}

function pending(s, c) {
  if (!s.opening) return [opening()];
  const focus = s.lastCampaign || (s.generation === 1 && s.opening === 'case' ? 'crown' : '');
  const list = [];
  for (const { id } of CAMPAIGNS) {
    if (s.endings[id]) continue;
    const q = s.generation === 1 ? founders[id](s, c) : legacyMission(id, s, c);
    if (id === focus) list.unshift(q);
    else list.push(q);
  }
  return list;
}

export function journal(s, ctx = {}) {
  const c = context(s, ctx);
  const out = pending(s, c).map(q => ({
    id: q.id, title: storyText(q.title), text: q.objective, npc: q.npc, site: siteOf(q.npc), done: false, campaign: q.label,
  }));
  const route = trailEntry(s, c);
  if (route) out.unshift(route);
  const letter = letterEntry(s, c);
  if (letter) out.unshift(letter);
  const dispute = assemblyEntry(s, c);
  if (dispute) out.unshift(dispute);
  const table = tableEntry(s, c);
  if (table) out.push(table);
  for (const plan of upcoming(s, c.day)) out.push({
    ...plan, id: 'guest-' + plan.npc, topic: 'invitation', done: false, optional: true, campaign: 'Invitation',
    text: plan.when + ' · Visit ' + plan.name + ' and ask about “' + plan.title + '”.',
  });
  const bowl = bowlEntry(s, c);
  if (bowl) {
    if (bowl.optional) out.push(bowl);
    else out.unshift(bowl);
  }
  for (const { id } of CAMPAIGNS) {
    const end = ENDINGS[s.endings[id]];
    if (end) out.push({ id, title: end.title, text: end.text, npc: places[id], site: siteOf(places[id]), done: true, ending: s.endings[id] });
  }
  return out;
}

function topics(s, npc, c) {
  if (c.record || c.deceased.includes(npc) || s.memorial?.[npc]) {
    const records = pending(s, c).filter(q => q.npc === npc).map(q => paper(q, s.generation === 1));
    // The marks are still on the bell, wheel and anvil at these desks.
    const marks = trail(s, c, npc);
    if (marks) records.push({ ...marks, record: true });
    return records;
  }
  const table = tableScene(s, c, npc);
  const bowl = bowlScene(s, c, npc);
  if (npc === 'home') return [home(s, c), table, bowl, assembly(s, c, npc), relationship(s, c), trail(s, c, npc)].filter(Boolean);
  const list = pending(s, c).filter(q => q.npc === npc);
  if (s.opening) {
    const road = trail(s, c, npc);
    if (road) list.unshift(road);
    const letter = handLetter(s, c, npc, lessonTerms);
    if (letter) list.unshift(letter);
    const item = assembly(s, c, npc);
    if (item) list.unshift(item);
    if (bowl) list.unshift(bowl);
    const visit = personal(s, c, npc);
    if (visit) list.push(visit);
    const guest = invitation(s, npc, c.day, c.ducks);
    if (guest) list.push(guest);
    const errand = favour(s, c, npc);
    if (errand) list.push(errand);
    if (table) list.push(table);
    if (npc === 'oda') list.push(orchard(c));
  }
  if (!list.length) {
    const p = person(s, npc);
    list.push(topic('visit', 'visit', npc, 'Visit', p.role, earlyVisit(s, c, npc) || p.bio, []));
  }
  return list;
}

function quote(s, q, o, c) {
  const cost = { ...o.cost }, reward = { ...o.reward }, xp = o.xp ?? (q.campaign ? 10 : 0);
  const missing = Object.entries(cost).filter(([key, n]) => !Number.isSafeInteger(c.bag[key]) || c.bag[key] < n);
  const disabled = o.disabled || (missing.length ? 'Need ' + missing.map(([key, n]) => n + ' ' + (names[key] || key)).join(' and ') + '.' : '');
  // A previously displayed price can change when somebody builds in a shared world.
  // Include it in the action ID so a stale choice never incurs an unseen charge.
  const terms = q.id === 'table' || q.stage === 'tableDeed' ? [tableStamp(s,c)] : [];
  // A vote at dawn can change who will receive this bread or use this land.
  if (q.record) terms.push('record');
  if (q.settlement) terms.push(q.settlement);
  if (q.paper) terms.push(q.paper);
  if (o.paper) terms.push(o.paper);
  if (o.promise) terms.push('promise', ...Object.entries(o.promise).map(([k,n])=>k+n));
  const id = [s.turn, q.npc, q.stage, o.key, ...Object.entries(cost).map(([k, n]) => k + n), ...terms].join('.');
  let detail=o.detail;
  if (c.lived===1&&o.ending) {
    const before=benefits(s),after=benefits({...s,endings:{...s.endings,[q.id]:o.ending}});
    detail=Object.keys(ENDINGS[o.ending].gain).map(rank=>{
      const n=after[rank]-before[rank];
      return n?'+'+n+' '+rank+' · '+rankEffect(rank,n):rank+' at maximum';
    }).join('. ');
    if (s.decisions.grant === o.ending) detail += reward.coin ?
      '. The crew pays you ' + reward.coin + ' crowns.' : '. The crew covers the cost.';
  }
  return { id, key: o.key, label: storyText(o.label), detail, cost, reward, xp, disabled,
    ...(o.promise ? {promise:{...o.promise}} : {}) };
}

export function dialogue(s, npc, ctx = {}, topicId) {
  const site = siteOf(npc);
  if (!site || (ctx.site && ctx.site !== site)) return null;
  const c = context(s, ctx), list = topics(s, npc, c);
  const scene = list.find(q => q.id === topicId) || list[0];
  if (!scene) return null;
  return {
    title: storyText(scene.title), speaker: scene.record ? person(s, npc).name + ' · Record' : npc === 'home' ? 'Household' : person(s, npc).name,
    text: scene.text, topic: scene.id, topics: list.map(({ id, label }) => ({ id, label })),
    choices: scene.choices.map(o => quote(s, scene, o, c)),
    ...(scene.delivery ? {delivery:scene.delivery} : {}),
    ...(scene.transfer ? {transfer:scene.transfer} : {}),
  };
}

const signals = {
  rope: 'cargo', supper: 'smoke', drill: 'bell', secondDrill: 'bell', storm: 'rain', freight: 'cargo',
  testimony: 'horn', breadLaw: 'cheer', riverLaw: 'bell', crownLaw: 'horn', proposal: 'cheer',
};
const failure = message => ({ ok: false, message });

export function choose(s, npc, choiceId, ctx = {}) {
  if (!ctx.site || siteOf(npc) !== ctx.site) return failure('Move closer to the speaker.');
  if (!Number.isSafeInteger(ctx.day) || ctx.day < 1 || ctx.day < s.day) return failure('Check the current day.');
  const c = context(s, ctx);
  for (const q of topics(s, npc, c)) {
    for (const o of q.choices) {
      const offer = quote(s, q, o, c);
      if (offer.id !== choiceId) continue;
      if (offer.disabled) return failure(offer.disabled);

      if (q.campaign) {
        if (q.id === 'opening') s.opening = o.key;
        else {
          s.decisions[q.stage] = o.key;
          s.lastCampaign = q.id;
          if (o.ending) s.endings[q.id] = o.ending;
        }
      }
      o.apply?.(s);
      s.turn++;
      s.day = c.day;
      const title = o.ending ? ENDINGS[o.ending].title : q.title;
      if (o.record !== false) {
        s.history.unshift({ day: s.day, generation: s.generation, npc, title, text: o.message,
          speaker: q.record ? 'Valley record' : npc === 'home' ? 'Household' : person(s, npc).name });
        if (s.history.length > 24) s.history.length = 24;
      }
      let kind = o.signal || (q.stage === 'proposal' && o.key !== 'yes' ? null : signals[q.stage]);
      if (q.stage === 'drill' || q.stage === 'secondDrill') {
        kind = { light: 'smoke', riders: 'horn', bell: 'bell' }[s.decisions.alarm];
      }
      const result = { ok: true, title: storyText(title), message: storyText(o.message), cost: offer.cost, reward: offer.reward, xp: offer.xp,
        topic: q.id, campaign: q.campaign ? q.id : null, ending: o.ending || null };
      // Keep the journal verbatim. At the fire Mara can speak for herself.
      // Don't send the traveller to someone who has already died.
      if (o.speech && !q.record && !c.deceased.includes(o.refers) && !s.memorial?.[o.refers]) {
        result.speech = o.speech;
        if (o.lead) result.message = o.lead;
      }
      if (kind) result.signal = { site: ctx.site, kind, text: title };
      return result;
    }
  }
  return failure('That offer has changed. Ask again.');
}

export function timeline(s) {
  return s.history.map(row => {
    const detail = tableTerms(s, row) || visitMemory(s, row);
    return { ...row, title: storyText(row.title), text: storyText(row.text), ...(detail ? { detail } : {}) };
  });
}
