import { createPerson, createRun, step } from '@adam0white/human-framework';

// One live HF run per foreman. Promises kept or broken and what the company
// actually did reach the run as voice evidence, so trust in the player's voice
// is HF's own memory. Each ask is answered on a fork and leaves no trace.
export const version = HF_VERSION;
const day = 86400000, t0 = day / 3, tick = 60000;
const company = { type: 'host', id: 'nighttrain' }, voice = { type: 'voice', id: 'engineer' };
const need = result => {
  if (!result.ok) throw new Error(JSON.stringify(result.error));
  return result.value;
};
const provenance = ruleId => ({ kind: 'authored-world', ruleId, author: company.id, edition: '1' });
const demands = effort => ({ effort, focus: 0, mode: 'awake', requires: {} });
export const ACTIONS = ['track', 'bridge', 'tunnel', 'haul', 'camp', 'shore', 'walk'];
export const NORMS = ['spent', 'risk', 'owed', 'kin'];

function person({ name, sex, traits = {}, values = {}, principles, trust, needs = {}, exertion = .2 }) {
  return {
    id: 'p', identity: { name, sex, birthAt: t0 - 38 * 365 * day }, biography: [],
    origin: { kind: 'authored', basis: { kind: 'evidence', id: 'payroll' },
      traits: { kind: 'explicit-authoring', evidence: { kind: 'evidence', id: 'roster' } } },
    state: {
      traits: { honesty: .8, emotionality: .5, extraversion: .55, agreeableness: .5, conscientiousness: .7, openness: .5, ...traits },
      values: { benevolence: .6, universalism: .5, tradition: .5, conformity: .4, security: .6,
        achievement: .6, power: .3, hedonism: .4, stimulation: .5, selfDirection: .7, ...values },
      body: { satiety: .85, hydration: .92, sleepPressure: .2, exertion, fitness: .8, health: 1, pain: 0,
        sleepDebtHours: 0, depletion: 0, circadianPeakMs: 16 * 3600000, asleep: false, since: t0,
        doze: { context: { posture: 'upright', stimulation: .7 }, basis: { kind: 'authored', author: company.id, at: t0 } },
        bladder: { fill: 0, pending: 0 }, injuries: [], illnesses: [], exposures: [] },
      needs: { safety: .6, belonging: .6, esteem: .6, autonomy: .6, competence: .6, leisure: .6, meaning: .6, ...needs },
      skills: [], heldNorms: principles.map(([normId, conviction]) => ({
        normId, standing: 'forbidden', conviction, provenance: provenance(normId),
      })),
      beliefs: [], consequences: [], sourceTrust: [], relationships: [], voices: [{ voiceId: voice.id, trust }],
      context: { scarcity: { kind: 'unobserved' }, smoking: { kind: 'unobserved' } },
      agenda: { exemptions: { traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
        commitments: [], goals: [], precommitments: [], owed: [] },
      family: { contactCovered: [], aptitudes: {} }, groups: [], reserve: {},
      retention: { trace: 32, chronicleDays: 31 }, habits: [], expectations: [],
      affect: { mood: { valence: 0, arousal: .3 }, regulation: .35, emotions: [] },
      promptings: { reading: 'none', responses: [] },
      review: { style: 'accounting', atMsOfDay: 21 * 3600000 }, bonds: { courtships: [], marriages: [] },
    },
  };
}

function open(seed, actor) {
  const run = need(createRun({
    id: 'nighttrain', seed, start: t0, host: { id: company.id, edition: 'line', schema: '1' },
    definitions: {
      actions: ACTIONS.map(id => ({ id, label: id, demands: demands(.2), norms: [], tags: [] })),
      norms: NORMS.map(id => ({ id, label: id, standing: 'forbidden', sources: [], provenance: provenance(id), exemptions: [] })),
      marriageCustoms: [], skills: [], skillTransfers: [], methods: [], routines: [], sources: [company, voice],
      lexicon: { names: {}, roles: {}, prefer: 'name', actions: Object.fromEntries(ACTIONS.map(id => [id, { base: id }])) },
      calendar: { id: 'works', epoch: { id: 'epoch', simulationAt: 0, dayIndex: 0, msOfDay: 0 }, dayMs: day,
        days: [0, 1].map(dayIndex => ({ dayIndex, start: dayIndex * day, windows: [] })) },
    },
    lifecycle: { kinPremises: [], kinScopes: [] }, world: { revision: 0, facts: [], hostState: {} },
  }));
  need(createPerson(run, person(actor)));
  return run;
}

// The ledger: everything the company did to this foreman, in order. Each entry
// is 'k:<what>' (promise kept), 'b' (promise broken) or a felt act such as
// '+0.4' or '-0.6'. HF turns the ledger into trust in the engineer's voice.
const trusts = new Map();
export function trust(seed, actor, ledger) {
  const key = actor.name + '|' + actor.trust + '|' + ledger.join(',');
  if (trusts.has(key)) return trusts.get(key);
  let value = actor.trust;
  if (ledger.length) {
    const run = open(seed, actor);
    const inputs = ledger.map((fact, i) => {
      const id = 'e' + i, at = t0 + (i + 1) * tick;
      return fact[0] === 'k' || fact === 'b'
        ? { id, at, source: company, kind: 'voice.promise-received',
            payload: { person: 'p', evidenceId: id, voiceId: voice.id, promise: { kept: fact !== 'b', action: fact.slice(2) || 'track' } } }
        : { id, at, source: company, kind: 'voice.evidence-received',
            payload: { person: 'p', voiceId: voice.id, evidenceId: id,
              evidence: { id, occurredAt: at, action: 'track', kind: 'act', felt: +fact } } };
    });
    // HF 4.17 applies a promise without emitting its voice-promise event, so a
    // closing acknowledgement (which moves nothing) reports the trust it left.
    const at = t0 + (ledger.length + 1) * tick;
    inputs.push({ id: 'read', at, source: company, kind: 'voice.evidence-received',
      payload: { person: 'p', voiceId: voice.id, evidenceId: 'read',
        evidence: { id: 'read', occurredAt: at, action: 'track', kind: 'support', effect: 'acknowledged' } } });
    const frame = need(step(run, { until: at, inputs }));
    value = frame.events.map(e => e.data).findLast(d => d.kind === 'voice-evidence').after;
  }
  trusts.set(key, value);
  return value;
}

// options: [{id, action, needs, effort, violates}]. A fresh run authored with
// the foreman's present body, needs and HF-derived trust answers the ask.
export function ask(seed, actor, { options, plan, strength = .55, insist = false }) {
  const run = open(seed, actor), at = t0 + 1000;
  const offers = options.map(({ id, action = id, needs = {}, effort = .1, violates = [] }) => ({
    id, actionId: action, label: id, person: 'p', durationMs: 30000, demands: demands(effort),
    participants: [], alongside: [], tags: [], norms: violates.map(normId => ({ normId, relation: 'violates' })),
    expected: { needs, followedBy: [], provenance: ['authored:nighttrain'] }, fulfills: [], advances: [], diminishes: [],
  }));
  const frame = need(step(run, { until: at + 2, inputs: [
    { id: 'offers', at, source: company, kind: 'offers.received', payload: { person: 'p', revision: 1, offers } },
    { id: 'plan', at, source: voice, kind: 'suggestion.received', payload: { person: 'p',
      received: { kind: 'ordinary', suggestion: { adviceId: 'ask', voiceId: voice.id, affordanceId: plan, strength, insist } } } },
  ] }));
  const resolution = frame.events.find(e => e.data.kind === 'suggestion-resolved')?.data.resolution;
  const decision = frame.events.find(e => e.data.kind === 'decision')?.data.decision;
  const action = frame.boundary.requests?.find(r => r.stage === 'start')?.offerId;
  if (!resolution || !action || action !== decision?.chosenAffordanceId) throw new Error('Missing HF decision');
  return { plan, action, verdict: resolution.verdict, reason: resolution.reason, kind: resolution.kind };
}
