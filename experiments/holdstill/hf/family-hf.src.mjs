import { createPerson, createRun, step } from '@adam0white/human-framework';

export const version = HF_VERSION;
const DAY = 86400000, START = 14 * 3600000;
const host = { type: 'host', id: 'family' };
const voice = { type: 'voice', id: 'photographer' };
const demands = { effort: .04, focus: 0, mode: 'awake', requires: {} };
const acts = { formal: 'face the camera', secret: 'lean in', joke: 'pull a face' };
const boundaries = {
  school: 'Pose for another school picture',
  twins: 'Be photographed as one of the twins',
  tease: 'Make someone the butt of a joke',
  gossip: 'Whisper in company',
  beard: 'Get close to a prickly beard',
};
const provenance = ruleId => ({ kind: 'authored-world', author: host.id, ruleId, edition: '1' });
function need(result) {
  if (result.ok) return result.value;
  throw new Error(JSON.stringify(result.error));
}

function person({ id, name, sex, age, fun, rules, conviction = 1 }) {
  const at = START;
  return {
    id, identity: { name, birthAt: at - age * 365 * DAY, sex }, biography: [],
    origin: {
      kind: 'authored', basis: { kind: 'evidence', id: 'holdstill:cast' },
      traits: { kind: 'explicit-authoring', evidence: { kind: 'evidence', id: 'holdstill:traits' } },
    },
    state: {
      traits: { honesty: .84, emotionality: .5, extraversion: fun, agreeableness: .6, conscientiousness: 1 - fun, openness: .74 },
      values: { benevolence: .8, universalism: .5, tradition: 1 - fun, conformity: .3, security: .5,
        achievement: .4, power: .2, hedonism: .4, stimulation: fun, selfDirection: .8 },
      body: {
        satiety: .9, hydration: .95, sleepPressure: .15, exertion: .08, fitness: .7, health: 1, pain: 0,
        sleepDebtHours: 0, depletion: 0, circadianPeakMs: 16 * 3600000, asleep: false, since: at,
        doze: { context: { posture: 'upright', stimulation: .7 }, basis: { kind: 'authored', author: host.id, at } },
        bladder: { fill: 0, pending: 0 }, injuries: [], illnesses: [], exposures: [],
      },
      needs: { safety: .8, belonging: .25, esteem: .18 + fun * .5, autonomy: .48, competence: .6, leisure: .68 - fun * .6, meaning: .51 },
      skills: [], heldNorms: rules.map(normId => ({ normId, standing: 'forbidden', conviction, provenance: provenance(normId) })),
      beliefs: [], consequences: [], sourceTrust: [],
      context: { scarcity: { kind: 'unobserved' }, smoking: { kind: 'unobserved' } },
      relationships: [], voices: [{ voiceId: voice.id, trust: .68 }],
      agenda: {
        exemptions: { traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
        commitments: [], goals: [], precommitments: [], owed: [],
      },
      family: { contactCovered: [], aptitudes: {} }, groups: [], reserve: {},
      retention: { trace: 0, chronicleDays: 31 }, habits: [], expectations: [],
      affect: { mood: { valence: .2, arousal: .3 }, regulation: .35, emotions: [] },
      promptings: { reading: 'none', responses: [] },
      review: { style: 'accounting', atMsOfDay: 21 * 3600000 },
      bonds: { courtships: [], marriages: [] },
    },
  };
}

function spec(seed) {
  return {
    id: 'holdstill', seed, start: START,
    host: { id: host.id, edition: 'portrait', schema: '1' },
    definitions: {
      actions: Object.entries(acts).map(([id, label]) => ({ id, label, demands, tags: [], norms: [] })),
      norms: Object.entries(boundaries).map(([id, label]) => ({
        id, label, standing: 'forbidden', sources: [{ kind: 'assumption', ref: label }],
        provenance: provenance(id), exemptions: [],
      })),
      marriageCustoms: [], skills: [], skillTransfers: [], methods: [], routines: [],
      sources: [host, voice],
      lexicon: { names: {}, roles: {}, prefer: 'name', actions: Object.fromEntries(Object.entries(acts).map(([id, base]) => [id, { base }])) },
      calendar: {
        id: 'party', epoch: { id: 'epoch', simulationAt: 0, dayIndex: 0, msOfDay: 0 }, dayMs: DAY,
        days: [{ dayIndex: 0, start: 0, windows: [] }, { dayIndex: 1, start: DAY, windows: [] }],
      },
    },
    lifecycle: { kinPremises: [], kinScopes: [] },
    world: { revision: 0, facts: [], hostState: {} },
  };
}

// One independent decision per sitting. The host describes every available
// pairing, including the proposed one. Only HF may veto it or start a pose.
export function choose(seed, actor, options, asked) {
  const run = need(createRun(spec(seed)));
  need(createPerson(run, person(actor)));
  const at = START + 1, id = actor.id;
  const offers = options.map(({ pose, withId, needs, tags }) => ({
    id: pose + '-' + withId, actionId: pose, label: acts[pose] + ' with ' + withId, person: id,
    durationMs: 10000, demands, participants: [], alongside: [], tags: [],
    norms: tags.map(normId => ({ normId, relation: 'violates' })),
    expected: { needs, followedBy: [], provenance: ['authored:family'] },
    fulfills: [], advances: [], diminishes: [],
  }));
  let inputs = [{ id: 'choices', at, source: host, kind: 'offers.received', payload: { person: id, revision: 1, offers } }];
  if (asked) inputs.push({ id: 'ask', at, source: voice, kind: 'suggestion.received', payload: {
    person: id, received: { kind: 'ordinary', suggestion: { adviceId: 'pose', voiceId: voice.id, affordanceId: asked, strength: .8 } },
  } });
  let answer, started, decision;
  for (let i = 0; i < 10; i++) {
    const { events, boundary } = need(step(run, { until: at + 1, inputs }));
    for (const { data } of events) {
      if (data.kind === 'suggestion-resolved') answer = data.resolution;
      if (data.kind === 'decision') decision = data.decision.chosenAffordanceId;
    }
    if (boundary.type === 'until') {
      if (!started || started !== decision || (asked && !answer)) throw new Error('Unsettled portrait');
      const [pose, withId] = started.split('-');
      return { pose, withId, verdict: answer?.verdict ?? 'own', reason: answer?.reason ?? '' };
    }
    inputs = boundary.requests.map(({ id: requestId, person, activityId, stage, worldRevision, requestHash, offerId, boundaryAt }) => {
      if (stage !== 'start') throw new Error('Unexpected HF boundary');
      started = offerId;
      return { id: 'start', at: boundaryAt, source: host, kind: 'action.resolved',
        payload: { requestId, person, activityId, stage, worldRevision, requestHash, observations: [], disposition: 'accepted' } };
    });
  }
  throw new Error('HF settlement limit');
}
