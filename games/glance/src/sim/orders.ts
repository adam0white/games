/**
 * What a keeper says to an order. HF decides whether he does it and why not; these are only his words for it. Every
 * order gets one of these lines: he names the job he is going to do, or he says that he will not do it.
 */
import type { SuggestionResolution } from './hf4.ts';
import type { KeeperId } from './keepers.ts';

export type Job = 'level' | 'weir' | 'gate' | 'stove' | 'nap' | 'clear';
/** `woke`: he agreed, fell asleep before he finished, and is going again. */
export type Manner = 'willing' | 'reluctant' | 'ordered' | 'standing' | 'woke' | 'later';

const NUMBERS = ['shut', 'one turn', 'two turns', 'three turns', 'four turns', 'five turns', 'six turns'];
export const turnsIn = (n: number) => NUMBERS[n] ?? `${n} turns`;
const capital = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);

/** "open the gate to three turns", "shut the gate": the job as the desk would say it. */
export function jobWords(job: Job, target?: number): string {
  if (job === 'gate') return target === 0 ? 'shut the gate' : `set the gate to ${turnsIn(target ?? 1)}`;
  return {
    level: 'read the level',
    weir: 'walk up to the weir',
    stove: 'sit by the stove',
    nap: 'take a nap',
    clear: 'clear the tree off the screen',
  }[job];
}

export function acceptWords(
  id: KeeperId,
  job: Job,
  target: number | undefined,
  gate: number,
  manner: Manner,
): string {
  const dai = id === 'dai';
  const sir = dai ? '' : ', sir';
  const going =
    job === 'gate'
      ? target === gate
        ? `${dai ? 'It should be there already' : 'I think it’s there already, sir'}. I’ll go and check the wheel.`
        : target === 0
          ? `I’m going to shut the gate${sir}.`
          : `${capital(turnsIn(target ?? 1))}. I’m going to the wheel${sir}.`
      : {
          level: `I’m going down to read the level${sir}.`,
          weir: `I’m walking up to the weir${sir}. It’s a long way.`,
          stove: dai ? 'All right. I’ll sit down for a while.' : 'Thank you, sir. I’ll sit down for a while.',
          nap: dai
            ? 'A nap. All right. Call me if it rises.'
            : 'Yes, sir. I’ll lie down. Please call me if it rises.',
          clear: `I’ll get the tree off the screen${sir}. It takes a while, and the wheel has to wait.`,
        }[job];
  switch (manner) {
    case 'reluctant':
      return `${dai ? 'I wouldn’t. But it’s your desk.' : 'If you’re sure, sir.'} ${going}`;
    case 'ordered':
      return `${dai ? 'You’re insisting. Right.' : 'Yes, sir. Right away.'} ${going}`;
    case 'standing':
      return `${dai ? 'That’s your mark.' : 'That’s the mark you gave me, sir.'} ${going}`;
    case 'woke':
      return `${dai ? 'I fell asleep before I’d done it.' : 'I’m sorry, sir. I fell asleep before I’d done it.'} ${going}`;
    case 'later':
      return `${dai ? 'Now, then.' : 'I’m ready now, sir.'} ${going}`;
    default:
      return going;
  }
}

const BECAUSE: [RegExp, string][] = [
  [/sleep/, 'I need sleep'],
  [/rest/, 'I need to rest first'],
  [/food/, 'I need to eat something'],
  [/water|thirst/, 'I need a drink'],
  [/capacity/, 'I haven’t the strength for it'],
  [/distrust|trust/, 'I don’t think it’s right'],
];
const because = (r: Pick<SuggestionResolution, 'reason'> | undefined) =>
  BECAUSE.find(([test]) => test.test(r?.reason ?? ''))?.[1];

/** A refusal names the job he is not doing, so nobody waits for it. */
export function refuseWords(
  id: KeeperId,
  job: Job,
  target: number | undefined,
  r: Pick<SuggestionResolution, 'reason'> | undefined,
  instead?: Job,
): string {
  const why = because(r);
  const reason = why ? ` ${why}.` : '';
  const other = instead && instead !== job ? ` I’m going to ${jobWords(instead)}.` : '';
  return id === 'dai'
    ? `No. I won’t ${jobWords(job, target)} now.${reason}${other}`
    : `I’m sorry, sir. I can’t ${jobWords(job, target)} now.${reason}${other}`;
}

export function laterWords(id: KeeperId, job: Job, target: number | undefined, first: Job): string {
  return id === 'dai'
    ? `I’ll ${jobWords(first)} first. Then I’ll ${jobWords(job, target)}.`
    : `I’ll ${jobWords(first)} first, sir. Then I’ll ${jobWords(job, target)}.`;
}

/** A new order takes the place of one he had agreed to. He says which job he is leaving. */
export function leaveWords(job: Job): string {
  return {
    level: 'I’ll leave the reading.',
    weir: 'I’ll leave the weir.',
    gate: 'I’ll leave the gate as it is.',
    clear: 'I’ll leave the tree.',
    stove: '',
    nap: '',
  }[job];
}
