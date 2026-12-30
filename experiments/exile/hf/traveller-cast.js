// A seat owns one independent run. Its time advances only while its player
// is present. A household handover starts a different adult with their own
// body. The family keeps its known recipes, buildings and written record.
import { fnv1a } from '../../kit/seed.js';
import { createRun, createPerson, inspect, restart } from './runtime.js';
import { author, specification, actions, DAY, ORIGIN } from './ensemble-cast.js';
import { disciplines, novice } from '../frontier/training.js';

export const read = r => {
  if (!r.ok) throw Error('Traveller clock: ' + JSON.stringify(r.error));
  return r.value;
};

const demands = {
  trail: [.38,.24], saddle: [.33,.46], field: [.59,.44], bench: [.35,.62],
  works: [.61,.54], trade: [.12,.69,'knowledge'], defence: [.69,.56],
  care: [.34,.61,'general'], sea: [.53,.68],
};
const craft = Object.entries(demands).map(([id, [effort, focus, domain='motor']]) => ({
  id, label: disciplines[id], tags:['work'], norms:[],
  demands: { mode:'awake', effort, focus, requires:{}, skill:{ id, difficulty:.39, domain } },
}));
export const exercises = Object.fromEntries([...craft, actions.sleep, actions.rest].map(a => [a.id, a]));

export function newTraveller(w, p) {
  const c = { id:p.id, name:p.title, sex:p.look.sex, age:p.story.age, job:'line' };
  // The seat stays put. Give each successor their own profile and HF
  // draws, even when a later generation uses the same name again.
  const generation = p.story.generation;
  const origin = generation === 1 ? w : {
    tick:w.tick, dayLength:w.dayLength, seed:fnv1a([w.seed,p.id,generation,c.name,c.age].join('|')),
  };
  return start(spec => createRun(w, spec), origin, c, generation, p.hunger);
}

// A seat can return to play after a fall. An HF death is final for that
// run. Continue the role in a new run at the same private instant. Keep
// the raw skill anchors, not the decayed estimates shown to the player.
export function returnTraveller(run, h, {dayLength, unit}) {
  const current = read(inspect(run, {perspective:{kind:'host'}, people:[h.id], select:['current']})).current;
  const prior = current.people[h.id];
  if (current.at !== h.at || prior.body.alive) throw Error('Invalid traveller return.');
  const age = (h.at-prior.life.bornAt)/(365.25*DAY);
  const c = {id:h.id, name:prior.name, sex:prior.life.sex, age, job:'line'};
  const seed = fnv1a([prior.randomIdentity.origin.runSeed,h.id,h.generation,h.at,'return'].join('|'));
  return start(spec => restart(run, spec), {seed, dayLength, tick:(h.at-ORIGIN)/unit}, c, h.generation, h.food, prior, h.revision);
}

function start(create, origin, c, generation, food, prior, revision=0) {
  const spec = specification(origin, [c], 'traveller-'+c.id+'-'+generation);
  spec.world.revision = revision;
  spec.host.edition = 'traveller';
  const d = spec.definitions;
  d.actions = Object.values(exercises);
  d.skills = craft.map(({id,label,demands}) => ({id, label, domain:demands.skill.domain}));
  d.lexicon.actions = Object.fromEntries(d.actions.map(({id,label}) => [id, {base:label}]));
  const entry = author(origin, c), s = entry.state;
  // Duty and work plans of the NPC template do not bind a player.
  s.agenda = {...s.agenda, commitments:[], goals:[]};
  if (prior) {
    entry.identity.birthAt = prior.life.bornAt;
    s.traits = prior.traits;
    s.values = prior.values;
    s.needs = prior.needs;
    s.skills = d.skills.map(({id}) => ({id, ...prior.skills[id]}));
    for (const k of ['satiety','hydration','sleepPressure','sleepDebtHours','fitness','exertion','depletion','bladder'])
      s.body[k] = prior.body[k];
    s.body.health = .63; // Same recovery fraction as the cart. No change to RPG meters or stock.
  } else {
    s.skills = d.skills.map(({id}) => ({id, level:novice/1000, practicedMs:0, lastPracticed:spec.start}));
    s.body.satiety = Math.max(.1,Math.min(.91,food/100));
    s.body.hydration = .8;
    s.body.exertion = 0;
    s.body.sleepPressure = .16;
  }
  const run = read(create(spec));
  read(createPerson(run, entry));
  return run;
}
