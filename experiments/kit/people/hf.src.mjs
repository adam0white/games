import { createPerson, createRun, step } from '@adam0white/human-framework';

export const version = HF_VERSION;
const day = 86400000, at = day / 3;
const brigade = { type: 'host', id: 'people' }, owner = { type: 'voice', id: 'captain' };
const need = result => {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
};
const provenance = ruleId => ({ kind: 'authored-world', ruleId, author: brigade.id, edition: '1' });
const demands = effort => ({ effort, focus: 0, mode: 'awake', requires: {} });

function person({ name, actorSex, needs, principles, trust, exertion, conviction = 1 }) {
  return {
    id: 'person', identity: { name, sex: actorSex, birthAt: at - 32 * 365 * day }, biography: [],
    origin: { kind: 'authored', basis: { kind: 'evidence', id: 'brigade' },
      traits: { kind: 'explicit-authoring', evidence: { kind: 'evidence', id: 'roster' } } },
    state: {
      traits: { honesty: .85, emotionality: .5, extraversion: .6, agreeableness: .5, conscientiousness: .7, openness: .65 },
      values: { benevolence: .7, universalism: .6, tradition: .3, conformity: .4, security: .6,
        achievement: .5, power: .2, hedonism: .5, stimulation: .6, selfDirection: .8 },
      body: { satiety: .85, hydration: .92, sleepPressure: .2, exertion, fitness: .75, health: 1, pain: 0,
        sleepDebtHours: 0, depletion: 0, circadianPeakMs: 16 * 3600000, asleep: false, since: at,
        doze: { context: { posture: 'upright', stimulation: .7 }, basis: { kind: 'authored', author: brigade.id, at } },
        bladder: { fill: 0, pending: 0 }, injuries: [], illnesses: [], exposures: [] },
      needs: { safety: .65, belonging: .6, esteem: .6, autonomy: .6, competence: .6, leisure: .6, meaning: .6, ...needs },
      skills: [], heldNorms: principles.map(normId => ({
        normId, standing: 'forbidden', conviction, provenance: provenance(normId),
      })),
      beliefs: [], consequences: [], sourceTrust: [], relationships: [], voices: [{ voiceId: owner.id, trust }],
      context: { scarcity: { kind: 'unobserved' }, smoking: { kind: 'unobserved' } },
      agenda: { exemptions: { traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
        commitments: [], goals: [], precommitments: [], owed: [] },
      family: { contactCovered: [], aptitudes: {} }, groups: [], reserve: {},
      retention: { trace: 0, chronicleDays: 31 }, habits: [], expectations: [],
      affect: { mood: { valence: 0, arousal: .3 }, regulation: .35, emotions: [] },
      promptings: { reading: 'none', responses: [] },
      review: { style: 'accounting', atMsOfDay: 21 * 3600000 }, bonds: { courtships: [], marriages: [] },
    },
  };
}

export function ask({ host = 'people', seed, actor, plan, options, strength = .55 }) {
  const offers = options.map(({ id, needs, effort = .1, violates = [] }) => ({
    id, actionId: id, label: id, person: 'person', durationMs: 30000, demands: demands(effort),
    participants: [], alongside: [], tags: [], norms: violates.map(normId => ({ normId, relation: 'violates' })),
    expected: { needs, followedBy: [], provenance: ['authored:brigade'] }, fulfills: [], advances: [], diminishes: [],
  }));
  const rules = new Set([...actor.principles, ...offers.flatMap(a => a.norms.map(n => n.normId))]);
  const run = need(createRun({
    id: host, seed, start: at, host: { id: brigade.id, edition: 'brigade', schema: '1' },
    definitions: {
      actions: offers.map(({ id, label, demands, norms }) => ({ id, label, demands, norms, tags: [] })),
      norms: [...rules].map(id => ({ id, label: id, standing: 'forbidden', sources: [],
        provenance: provenance(id), exemptions: [] })),
      marriageCustoms: [], skills: [], skillTransfers: [], methods: [], routines: [], sources: [brigade, owner],
      lexicon: { names: {}, roles: {}, prefer: 'name', actions: Object.fromEntries(offers.map(({ id }) => [id, { base: id }])) },
      calendar: { id: 'fire', epoch: { id: 'epoch', simulationAt: 0, dayIndex: 0, msOfDay: 0 }, dayMs: day,
        days: [0, 1].map(dayIndex => ({ dayIndex, start: dayIndex * day, windows: [] })) },
    },
    lifecycle: { kinPremises: [], kinScopes: [] }, world: { revision: 0, facts: [], hostState: {} },
  }));
  need(createPerson(run, person(actor)));
  const frame = need(step(run, { until: at + 2, inputs: [
    { id: 'offers', at: at + 1, source: brigade, kind: 'offers.received', payload: { person: 'person', revision: 1, offers } },
    { id: 'plan', at: at + 1, source: owner, kind: 'suggestion.received', payload: { person: 'person',
      received: { kind: 'ordinary', suggestion: { adviceId: 'ask', voiceId: owner.id, affordanceId: plan, strength } } } },
  ] }));
  const resolution = frame.events.find(e => e.data.kind === 'suggestion-resolved')?.data.resolution;
  const decision = frame.events.find(e => e.data.kind === 'decision')?.data.decision;
  const action = frame.boundary.requests?.find(r => r.stage === 'start')?.offerId;
  if (!resolution || !action || action !== decision?.chosenAffordanceId) throw new Error('Missing HF decision');
  return { name: actor.name, plan, action, verdict: resolution.verdict, reason: resolution.reason };
}
