/** Which stored lines the day's log shows. Display only: the stored journal keeps every line. */
import type { Said } from '../sim/building-types.ts';
import { NOTHING_HEARD } from '../sim/hf-speech.ts';
import { dayOf, dayStart } from '../sim/hf-view.ts';

const MEETING = /^(\S+) and (\S+) (?:(?:talked|were talking) |did not exchange an audible message\.)/;
/** Said on every morning without news of its own. Once is enough. */
const PLAIN_MORNING = 'The bakery opens at seven. The building still needs its daily work.';
/** Answers to “Anything new?” with no news in them. The conversation shows them; the log does not keep them. */
const NO_NEWS = new Set(['Nothing new since we last spoke.', 'I have no news for you today.']);
const nothing = new Set<string>(NOTHING_HEARD);
/** Two residents who stopped to talk. What was heard of it follows in lines of its own. */
const meeting = (line: Said) =>
  line.who === 'narrator' && line.kind === 'journal' ? MEETING.exec(line.text) : null;
/** What was said, without who said it. */
const claim = (text: string) => text.replace(/^\S+: /, '');

/** Every stored line except talk that tells the player nothing: not heard, or heard before from anybody. */
export function shownLines(said: readonly Said[]): Said[] {
  const known = new Set<string>();
  const shown: Said[] = [];
  let opener: Said | undefined;
  for (const line of said) {
    if (meeting(line)) {
      opener = line.text.includes(' were talking ') ? line : undefined;
      continue;
    }
    if (line.kind === 'heard') {
      if (nothing.has(line.text) || known.has(claim(line.text))) continue;
      known.add(claim(line.text));
      // A reply to the caretaker is stored as heard too. It does not belong to a talk of another minute.
      if (opener?.at === line.at) shown.push(opener);
      opener = undefined;
    } else if (line.kind === 'voice') {
      if (NO_NEWS.has(line.text)) continue;
      known.add(line.text);
    } else if (line.text === PLAIN_MORNING) {
      if (known.has(line.text)) continue;
      known.add(line.text);
    }
    shown.push(line);
  }
  return shown;
}

/** The words since `from` that are worth stopping for. */
export const freshWords = (said: readonly Said[], from: number): Said[] =>
  (said.at(-1)?.n ?? -1) < from
    ? []
    : shownLines(said).filter((line) => (line.n ?? -1) >= from && line.kind !== 'journal');

const EVENING = 19 * 60;
/** One line in the evening for all the talk of the day. */
export function eveningLine(said: readonly Said[], minute: number): Said | undefined {
  const start = dayStart(dayOf(minute));
  const at = start + EVENING;
  if (minute < at) return undefined;
  const pairs = said.flatMap((line) => {
    const met = line.at >= start && line.at < at ? meeting(line) : null;
    return met ? [[met[1], met[2]].sort().join(' and ')] : [];
  });
  if (pairs.length < 2) return undefined;
  const times = new Map<string, number>();
  for (const pair of pairs) times.set(pair, (times.get(pair) ?? 0) + 1);
  const [first, second] = [...times].sort((a, b) => b[1] - a[1]);
  const most = first && first[1] > (second?.[1] ?? 0) ? ` ${first[0]} talked most often.` : '';
  return {
    at,
    who: 'narrator',
    kind: 'journal',
    text: `The neighbours stopped to talk ${pairs.length} times today.${most}`,
  };
}
