/**
 * The sentences current cooks say. Human Framework decides what a person does and records why. This file turns those
 * records into plain sentences. The framework's own sentences describe its records ("I put off acting on the advice",
 * "I had an urge to skim"), so none of them may reach a player: `test/plain-words.test.ts` checks that.
 */
import type { ClosedDay } from './hf4-run.ts';
import type { Person, SuggestionResolution } from './historical-display.ts';

export interface SpokenAnswer {
  text: string;
  /** The few words on a job button. */
  short: string;
}

const JOB: Record<string, string> = {
  grill: 'work at the grill',
  cold: 'work at the cold side',
  dish: 'wash the dishes',
  oven: 'look after the oven',
  break: 'take a ten-minute break',
  eat: 'eat something',
  home: 'go home',
  'teach-grill': 'teach at the grill',
  'check-in': 'talk with you',
  private: 'talk with you',
  'follow-up': 'talk with you',
  room: 'work in the dining room',
};
const job = (verb: string) => JOB[verb] ?? 'do that';

/** What a cook wants to do first or instead, by the label the kitchen gave that choice. */
const FIRST: Record<string, SpokenAnswer> = {
  'use the bathroom': { text: 'I need the bathroom first, Chef.', short: 'after the bathroom' },
  'pray maghrib': { text: 'Let me say the sunset prayer first, Chef.', short: 'after the sunset prayer' },
  maghrib: { text: 'Let me say the sunset prayer first, Chef.', short: 'after the sunset prayer' },
  'catch my breath': { text: 'Let me catch my breath first, Chef.', short: 'let me catch my breath' },
  'have a cigarette in the yard': {
    text: 'I want to have a cigarette in the yard first, Chef.',
    short: 'after a cigarette',
  },
  'check the score out back': {
    text: 'I want to check the football score first, Chef.',
    short: 'after I check the score',
  },
  'ring my mother': { text: 'I need to call my mother first, Chef.', short: 'after I call my mother' },
  // He would not say this one aloud.
  'take a few notes from the jar': { text: 'Give me a minute first, Chef.', short: 'in a minute' },
  'take ten out back': { text: 'I want my ten-minute break first, Chef.', short: 'after my break' },
  'take my agreed meal break': { text: 'I want my meal break first, Chef.', short: 'after my meal' },
  'eat and catch my breath': { text: 'I want my meal break first, Chef.', short: 'after my meal' },
  'eat something': { text: 'I need to eat first, Chef.', short: 'after I eat' },
  'go home': { text: 'I want to go home, Chef.', short: 'I want to go home' },
};
const STATION: Record<string, string> = {
  'work the grill': 'the grill',
  'work the cold side': 'the cold side',
  'wash plates': 'the dishes',
  'mind the oven': 'the oven',
};

/** Why, when the cook names no other choice. Each starts a sentence of its own. */
const WHY: Record<string, string> = {
  'need:bladder': 'I need the bathroom.',
  'need:food': 'I am hungry.',
  'need:water': 'I am thirsty.',
  'need:rest': 'I need to sit down.',
  'need:sleep': 'I am tired.',
  'need:leisure': 'I need a little time to myself.',
  'need:relief': 'I need to catch my breath.',
  'norm:salah': 'It is time for the sunset prayer.',
  'norm:theft': 'That money is not mine.',
  'rule:my rule about the plates': 'I do not wash the dishes in the rush.',
  'rule:my rule about smoking': 'I said I would not smoke in the rush.',
  'rule:my rule about the jar': 'I said I would leave the tip jar alone.',
  'forecast:body': 'It would leave me too tired for the rest of the night.',
  effort: 'That is too much work for me right now.',
};

/** The kitchen adds where and until when, so a yes to a station is only the yes. */
const isStation = (verb: string) => ['grill', 'cold', 'dish', 'oven'].includes(verb);
const YES = ['Yes, Chef.', 'All right, Chef.', 'I can do that, Chef.'];
const INSISTED = ['You insist, Chef, so I will do it.', 'I will do it, but only because you insist.'];
/** The same cook does not give the same yes all night. The minute chooses, so a replay says the same words. */
const pick = <T>(pool: readonly T[], p: Person, verb: string): T =>
  pool[(Math.floor(p.now / 5) + verb.length + p.id.length) % pool.length] as T;

export function spokenAnswer(p: Person, r: SuggestionResolution, verb: string): SpokenAnswer {
  const why = WHY[r.reason] ?? '';
  if (r.verdict === 'assented') {
    const yes = pick(YES, p, verb);
    return { text: isStation(verb) ? yes : `${yes} I will ${job(verb)}.`, short: 'yes' };
  }
  if (r.verdict === 'complied')
    return { text: [why, pick(INSISTED, p, verb)].filter(Boolean).join(' '), short: 'if you insist' };
  if (r.verdict === 'refused') {
    if (r.kind === 'cannot') return { text: 'I cannot do that now, Chef.', short: 'I cannot' };
    if (r.reason === 'rule:my rule about the plates' && p.id === 'selim')
      return {
        text: 'I have worked on Nevin’s grill for twenty years. I don’t wash the dishes in the rush.',
        short: 'no',
      };
    return { text: why ? `No, Chef. ${why}` : `No, Chef. I do not want to ${job(verb)}.`, short: 'no' };
  }
  // A cook who promised to stay says so, whatever else they would do now.
  if (verb === 'home' && r.decidedBy?.source?.startsWith('abstain:'))
    return { text: 'I said I would stay until closing time, Chef.', short: 'I said I would stay' };
  const label = r.counterOffer?.label ?? '';
  const station = STATION[label];
  if (station)
    return r.verdict === 'modified'
      ? { text: `I would rather work at ${station}, Chef.`, short: `I would rather have ${station}` }
      : { text: `I want to stay at ${station} for now, Chef.`, short: `I want to stay at ${station}` };
  return FIRST[label] ?? { text: why ? `Not now, Chef. ${why}` : 'Not now, Chef.', short: 'not now' };
}

/** A table asks at the kitchen door. These answers are for the customers, so they never say "Chef". */
export const guestRefusal = (table: number) =>
  `I am sorry, table ${table}. I cannot leave my work now. We still have your order.`;
export const guestDishes = (table: number) =>
  `I will wash the dishes now, table ${table}. The other orders wait while I do that.`;
export const explainWait = (table: number) =>
  `I will tell table ${table} why their food is late. I will leave my work for three minutes.`;
export const explainedWait = (table: number) =>
  `I told table ${table} that their order keeps its place. They can wait or leave.`;

type Week = readonly Pick<ClosedDay, 'trust' | 'habits' | 'actions'>[];
/** The kitchen work a cook took to this week, most first. */
function growing(days: Week): string[] {
  const swing = new Map<string, number>();
  for (const habit of days.flatMap((d) => d.habits))
    if (habit.action in HABIT)
      swing.set(habit.action, (swing.get(habit.action) ?? 0) + (habit.direction === 'up' ? 1 : -1));
  return [...swing]
    .filter(([, n]) => n > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([action]) => action);
}
/** Whether a cook did work they are getting used to without being asked. The notebook stamp says so. */
export const actedUnasked = (days: Week) =>
  growing(days).some((action) =>
    days.some((d) => d.actions.some((a) => a.action === action && a.done > a.prompted)),
  );

/** What the chef can honestly note about a cook on Sunday, from the week's records. Null when nothing stands out. */
export function weekNote(name: string, days: Week): string | null {
  const trust = days.flatMap((d) => d.trust).filter((t) => t.voiceId === 'chef');
  const moved = trust.reduce((sum, t) => sum + t.delta, 0);
  const [action] = growing(days);
  const lines = [
    moved > 0.02
      ? `${name} trusts me more than last week.`
      : moved < -0.02
        ? `${name} trusts me less than last week.`
        : '',
    action ? `${name} is getting used to ${HABIT[action]}.` : '',
  ].filter(Boolean);
  return lines.length ? lines.join(' ') : null;
}
const HABIT: Record<string, string> = {
  grill: 'the work at the grill',
  cold: 'the work at the cold side',
  dish: 'washing the dishes',
  oven: 'looking after the oven',
};

/** What a cook is doing, after "Now:". The kitchen's labels are commands ("wash plates"), so they read badly there. */
const DOING: Record<string, string> = {
  'work the grill': 'working at the grill',
  'work the cold side': 'working at the cold side',
  'wash plates': 'washing the dishes',
  'mind the oven': 'looking after the oven',
  'use the bathroom': 'in the bathroom',
  'pray maghrib': 'saying the sunset prayer',
  'catch my breath': 'catching their breath',
  'have a cigarette in the yard': 'smoking a cigarette',
  'check the score out back': 'checking the football score',
  'ring my mother': 'on the phone',
  'take ten out back': 'on a ten-minute break',
  'take my agreed meal break': 'on a meal break',
  'eat and catch my breath': 'on a meal break',
  'eat something': 'eating',
  'go home': 'going home',
  'take a few notes from the jar': 'near the tip jar',
  'stop answering requests for twelve minutes': 'not answering requests for twelve minutes',
  'end my employment and travel home': 'going home for good',
  'work in the dining room for fifteen minutes': 'working in the dining room',
  'talk with the chef for three minutes': 'talking with you',
  'clear the abandoned meal and return its plate': 'clearing a table',
};
export const doingWords = (label: string | undefined): string =>
  label === undefined
    ? 'between jobs'
    : (DOING[label] ??
      (label.startsWith('explain the wait')
        ? 'explaining a wait to a table'
        : label.startsWith('guide ')
          ? 'teaching at the grill'
          : 'busy'));
