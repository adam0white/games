/** How the month's words are written down and read back. A scene is a list of short strings:
 *   "RIZA: You went white."   someone speaks (the name is shown as written here)
 *   "*Stand.*"                the other voice, in pencil
 *   "= Warm milk, not hot."   Nuran's own written words, printed in serif inside quotation marks
 *   anything else             what happens
 * Nuran's words never appear in pencil: the pencil only borrows her name. */
import type { Story } from './view.ts';

export type Line =
  | { kind: 'tell'; text: string }
  | { kind: 'speech'; who: string; text: string }
  | { kind: 'pencil'; text: string }
  | { kind: 'hers'; text: string };

const SPEAKER = /^([A-ZÇĞİÖŞÜ][A-ZÇĞİÖŞÜ ]*)(, [^:]{1,40})?: (.+)$/;

export function line(raw: string): Line {
  if (raw.startsWith('*') && raw.endsWith('*')) return { kind: 'pencil', text: raw.slice(1, -1) };
  if (raw.startsWith('= ')) return { kind: 'hers', text: raw.slice(2) };
  const speech = SPEAKER.exec(raw);
  if (speech) return { kind: 'speech', who: `${speech[1]}${speech[2] ?? ''}`, text: speech[3] as string };
  return { kind: 'tell', text: raw };
}
export const lines = (raw: readonly (string | false | null | undefined)[]): Line[] =>
  raw.filter((x): x is string => typeof x === 'string' && x.length > 0).map(line);

type Raw = readonly (string | false | null | undefined)[];

/** Everything written for one card. `refused` and `alone` are absent only where the rules can never reach them. */
export interface CardText {
  scene(s: Story): Raw;
  pencil(s: Story): string;
  /** Your line. A second entry is another wording of the same thing. */
  yours: readonly [string] | readonly [string, string];
  /** What he is doing when he would do it without you, and when he would not. */
  ready: string;
  waiting: string;
  said(s: Story, wording: 0 | 1): Raw;
  insisted(s: Story, wording: 0 | 1): Raw;
  alone?(s: Story): Raw;
  refused?(s: Story, wording: 0 | 1): Raw;
  undone(s: Story): Raw;
  /** The same moment in two to four lines, for a page where nothing is asked of you. Cards read whole have none. */
  brief?: { alone(s: Story): Raw; undone(s: Story): Raw };
  /** One thing in the picture that can be looked at when he did it himself, and what it says about Nuran. */
  look?: { name: string; text: string };
}
