// The host authors the first generation once. Each person keeps their own
// body, knowledge, commitments and history across dawns, in one shared HF run.
import { occasions, personalPlan } from './occasions.js';
import { CAST } from '../frontier/story/people.js';
import { roster } from '../frontier/economy.js';
import { roll } from '../frontier/valley.js';

export const HOUR = 3_600_000, DAY = 24 * HOUR, START = 8 * HOUR;
// The two revision-nine developer studies started at the second dawn.
// Full worlds have their first real decision at tick zero.
export const time = (w, tick = w.tick) => START + (tick - (w.version === 9 ? w.dayLength : 0)) * (DAY / w.dayLength);
export const source = { type: 'host', id: 'alder' };
export const jobs = CAST.map(({ id }) => roster[id][2]);
const entry = (id, label, effort, focus, tags, extra) => [id, {
  id, label, demands: { mode: 'awake', effort, focus, requires: {}, ...extra }, tags, norms: [],
}];
export const actions = Object.fromEntries([
  ...CAST.map(({ id }) => {
    const [, , job, label] = roster[id];
    return entry(job, label, .55, .46, ['work'], {
      skill: { id: job, difficulty: .54, domain: 'motor' }, requires: { manipulation: .35 },
    });
  }),
  entry('seek', 'Fetch supplies', .38, .3, ['work'], { requires: { moving: .4 } }),
  entry('bring', 'Walk back to the post', .4, .25, ['work'], { requires: { moving: .4 } }),
  entry('glean', 'Glean barley for the pot', .26, .3, ['work'], { requires: { moving: .4 } }),
  entry('eat', 'Share the pot', .02, .05, []),
  entry('drink', 'Draw well water', .05, .05, []),
  entry('relief', 'Visit the privy', .01, .01, []),
  entry('rest', 'Take a break', 0, .04, ['rest']),
  entry('sleep', 'Sleep at home', 0, 0, ['sleep'], { mode: 'sleep' }),
]);

export const roadActions = Object.fromEntries([
  entry('lot', 'Load a market order', .42, .52, ['work'], { requires: { moving: .45 } }),
  entry('provision', 'Load a kitchen order', .45, .58, ['work'], { requires: { moving: .45 } }),
  entry('patch', 'Take a gathering basket', .25, .32, ['work'], { requires: { moving: .45 } }),
  entry('scout', 'Plan a walk to market', .18, .28, ['work'], { requires: { moving: .45 } }),
  entry('road', 'Follow the trade road', .56, .42, ['work'], {
    skill: { id: 'road', difficulty: .52, domain: 'motor' }, requires: { moving: .35 },
  }),
  entry('basket', 'Gather from the patch', .46, .44, ['work'], {
    skill: { id: 'road', difficulty: .58, domain: 'motor' }, requires: { moving: .35 },
  }),
  entry('flask', 'Drink on the road', .43, .3, ['work']),
  entry('nap', 'Catch up on sleep', 0, 0, ['sleep'], { mode: 'sleep' }),
]);
export const personalActions = Object.fromEntries([
  entry('handover', 'Hand over goods at the stall', .03, .19, ['work']),
  entry('pray-eid', 'Join the Eid gathering', .08, .19, ['social']),
  entry('chapel', 'Teach the bell ringers', .18, .21, ['social']),
  entry('appointment', 'Keep an appointment', .03, .08, ['social']),
  entry('assist', 'Help carry the ferry sacks', .48, .38, ['work'], { requires: { moving: .4 } }),
  entry('call', 'Ask a neighbour for supplies', .06, .14, ['social'], { requires: { moving: .4 } }),
]);

export const roadwork = entry('mend', 'Pack a wagon rut with stone', .48, .38, ['work'], { requires: { moving: .4 } })[1];

export function specification(seed, crew = [], live = false, repairs = false) {
  const activity = { ...actions, ...(crew.length ? roadActions : {}), ...(live ? personalActions : {}) };
  if (repairs) activity.mend = roadwork;
  const skills = crew.length ? [...jobs, 'road'] : jobs;
  const spec = {
    id: 'alder', seed, start: START,
    host: { id: source.id, edition: 'posts', schema: '1' },
    definitions: {
      actions: Object.values(activity),
      skills: skills.map(id => ({ id, label: activity[id].label, domain: 'motor' })),
      norms: [], marriageCustoms: [], skillTransfers: [], methods: [], routines: [], sources: [source],
      lexicon: {
        names: Object.fromEntries([...CAST, ...crew].map(p => [p.id, p.name])),
        roles: {}, prefer: 'name',
        actions: Object.fromEntries(Object.values(activity).map(a => [a.id, { base: a.label }])),
      },
      calendar: {
        id: 'alder', epoch: { id: 'epoch', simulationAt: 0, dayIndex: 0, msOfDay: 0 }, dayMs: DAY,
        days: Array.from({ length: 2 }, (_, dayIndex) => ({ dayIndex, start: dayIndex * DAY, windows: [] })),
      },
    },
    lifecycle: { kinPremises: [], kinScopes: [] },
    world: { revision: 0, facts: [], hostState: null },
  };
  if (live) occasions(spec.definitions);
  return spec;
}

export function author(seed, { id, name, age, sex, trade }, tired, live = false) {
  const [, , job, label] = trade ? [null, null, 'road', 'Find a market for the workshop'] : roster[id];
  const vary = key => roll(seed, id, 'opening:' + key);
  const profile = names => Object.fromEntries(names.split(' ').map(k => [k, .28 + .5 * vary(k)]));
  const person = {
    id, identity: { name, sex, birthAt: START - age * 365.25 * DAY }, biography: [],
    origin: {
      kind: 'authored', basis: { kind: 'evidence', id: 'cast:' + id },
      traits: { kind: 'explicit-authoring', evidence: { kind: 'evidence', id: 'story:' + id } },
    },
    state: {
      traits: profile('honesty emotionality extraversion agreeableness conscientiousness openness'),
      values: profile('benevolence universalism tradition conformity security achievement power hedonism stimulation selfDirection'),
      body: {
        satiety: .4 + .23 * vary('food'), hydration: .6 + .2 * vary('water'),
        sleepPressure: .12 + .12 * vary('sleep'), sleepDebtHours: 0, depletion: 0,
        exertion: .04, fitness: .45 + .35 * vary('fitness'), health: 1, pain: 0,
        circadianPeakMs: 16 * HOUR, asleep: false, since: START,
        doze: { context: { posture: 'upright', stimulation: .5 }, basis: { kind: 'authored', author: source.id, at: START } },
        bladder: { fill: .16, pending: 0 }, injuries: [], illnesses: [], exposures: [],
      },
      needs: { safety: .8, belonging: .7, esteem: .55, autonomy: .7, competence: .6, leisure: .6, meaning: .55 },
      skills: [{ id: job, level: .58 + .25 * vary('practice'), practicedMs: 600 * HOUR, lastPracticed: START }],
      heldNorms: [], beliefs: [], consequences: [], sourceTrust: [], relationships: [], voices: [],
      context: { scarcity: { kind: 'unobserved' }, smoking: { kind: 'unobserved' } },
      agenda: {
        exemptions: { traveling: { kind: 'unobserved' }, illnessSeverity: { kind: 'unobserved' } },
        commitments: [{
          id: 'shift:' + id, kind: 'job', label, actions: [job], from: START, until: START + 12 * HOUR,
          completion: 'end', importance: .72, recurEveryMs: DAY, exemptWhen: ['illness'],
        }],
        goals: [{
          id: 'supply:' + id, label: 'Walk four supply routes', serves: ['security', 'competence'],
          progress: 0, advancedBy: [{ action: 'seek', amount: .125 }, { action: 'bring', amount: .125 }],
          importance: .7, baseImportance: .7, completionHalfLifeMs: 6 * HOUR,
        }], precommitments: [], owed: [],
      },
      family: { contactCovered: [], aptitudes: {} }, groups: [], reserve: {},
      retention: { trace: 32, chronicleDays: 120 }, habits: [], expectations: [],
      affect: { mood: { valence: 0, arousal: .3 }, regulation: .38, emotions: [] },
      promptings: { reading: 'none', responses: [] },
      review: { style: 'accounting', atMsOfDay: 21 * HOUR },
      bonds: { courtships: [], marriages: [] },
    },
  };
  if (trade) {
    const { agenda, body } = person.state;
    const orders = ['lot', 'provision', 'patch', 'scout'];
    Object.assign(agenda.commitments[0], { actions: orders, until: START + 7 * HOUR, importance: .46 });
    Object.assign(agenda.goals[0], {
      label: 'Reach four trading days', advancedBy: orders.map(action => ({ action, amount: .25 })),
    });
    if (trade === tired) body.sleepPressure = .85;
  }
  if (live) personalPlan(person);
  return person;
}
