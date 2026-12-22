// One decision at a Saturday briefing. HF owns both the verdict and the action.
// Across weekends the park owns continuity (trust, disturbance and facilities).
import { createPerson, createRun, step } from '@adam0white/human-framework';

export const version = HF_VERSION;
const day = 86400000, at = day / 3;
const park = { type: 'host', id: 'otterbend' }, owner = { type: 'voice', id: 'director' };
const need = result => {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
};
const provenance = ruleId => ({ kind: 'authored-world', ruleId, author: park.id, edition: '1' });
const demands = effort => ({ effort, focus: 0, mode: 'awake', requires: {} });

function person({ name, needs, principles, trust }) {
  return {
    id: 'person', identity: { name, sex: 'female', birthAt: at - 32 * 365 * day }, biography: [],
    origin: { kind: 'authored', basis: { kind: 'evidence', id: 'park' },
      traits: { kind: 'explicit-authoring', evidence: { kind: 'evidence', id: 'roster' } } },
    state: {
      traits: { honesty: .85, emotionality: .5, extraversion: .6, agreeableness: .5, conscientiousness: .7, openness: .65 },
      values: { benevolence: .7, universalism: .6, tradition: .3, conformity: .4, security: .6,
        achievement: .5, power: .2, hedonism: .5, stimulation: .6, selfDirection: .8 },
      body: { satiety: .85, hydration: .92, sleepPressure: .2, exertion: .12, fitness: .75, health: 1, pain: 0,
        sleepDebtHours: 0, depletion: 0, circadianPeakMs: 16 * 3600000, asleep: false, since: at,
        doze: { context: { posture: 'upright', stimulation: .7 }, basis: { kind: 'authored', author: park.id, at } },
        bladder: { fill: 0, pending: 0 }, injuries: [], illnesses: [], exposures: [] },
      needs: { safety: .65, belonging: .6, esteem: .6, autonomy: .6, competence: .6, leisure: .6, meaning: .6, ...needs },
      skills: [], heldNorms: principles.map(normId => ({
        normId, standing: 'forbidden', conviction: .97, provenance: provenance(normId),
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

export function ask({ seed, actor, plan, options }) {
  const offers = options.map(({ id, needs, effort = .1, violates = [] }) => ({
    id, actionId: id, label: id, person: 'person', durationMs: 1800000, demands: demands(effort),
    participants: [], alongside: [], tags: [], norms: violates.map(normId => ({ normId, relation: 'violates' })),
    expected: { needs, followedBy: [], provenance: ['authored:park'] }, fulfills: [], advances: [], diminishes: [],
  }));
  const rules = new Set([...actor.principles, ...offers.flatMap(a => a.norms.map(n => n.normId))]);
  const run = need(createRun({
    id: 'otterbend', seed, start: at, host: { id: park.id, edition: 'park', schema: '1' },
    definitions: {
      actions: offers.map(({ id, label, demands, norms }) => ({ id, label, demands, norms, tags: [] })),
      norms: [...rules].map(id => ({ id, label: id, standing: 'forbidden', sources: [],
        provenance: provenance(id), exemptions: [] })),
      marriageCustoms: [], skills: [], skillTransfers: [], methods: [], routines: [], sources: [park, owner],
      lexicon: { names: {}, roles: {}, prefer: 'name', actions: Object.fromEntries(offers.map(({ id }) => [id, { base: id }])) },
      calendar: { id: 'saturday', epoch: { id: 'epoch', simulationAt: 0, dayIndex: 0, msOfDay: 0 }, dayMs: day,
        days: [0, 1].map(dayIndex => ({ dayIndex, start: dayIndex * day, windows: [] })) },
    },
    lifecycle: { kinPremises: [], kinScopes: [] }, world: { revision: 0, facts: [], hostState: {} },
  }));
  need(createPerson(run, person(actor)));
  const frame = need(step(run, { until: at + 2, inputs: [
    { id: 'offers', at: at + 1, source: park, kind: 'offers.received', payload: { person: 'person', revision: 1, offers } },
    { id: 'plan', at: at + 1, source: owner, kind: 'suggestion.received', payload: { person: 'person',
      received: { kind: 'ordinary', suggestion: { adviceId: 'ask', voiceId: owner.id, affordanceId: plan, strength: .55 } } } },
  ] }));
  const resolution = frame.events.find(e => e.data.kind === 'suggestion-resolved')?.data.resolution;
  const decision = frame.events.find(e => e.data.kind === 'decision')?.data.decision;
  const action = frame.boundary.requests?.find(r => r.stage === 'start')?.offerId;
  if (!resolution || !action || action !== decision?.chosenAffordanceId) throw new Error('Missing HF decision');
  return { name: actor.name, plan, action, verdict: resolution.verdict, reason: resolution.decidedBy?.source ?? resolution.reason };
}
