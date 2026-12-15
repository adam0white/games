/** The page after the last line: the month as a small table, and at most two moments worth another look.
 * It counts nothing for or against the player, and it names a moment, never an answer. */
import { CARDS, type Card, dayName, PHRASE } from './cards.ts';
import { type EidHow, THREADS, type Thread } from './rules.ts';
import { textOf } from './text.ts';
import type { Story } from './view.ts';

const MARK = {
  you: { sign: '●', words: 'you said it and he did it' },
  him: { sign: '○', words: 'he did it himself' },
  no: { sign: '–', words: 'not that time' },
} as const;
type Mark = keyof typeof MARK;

const markOf = (s: Story, c: Card): Mark => {
  const o = s.did[c.id]?.outcome;
  return o === 'alone' ? 'him' : o === 'said' || o === 'insisted' ? 'you' : 'no';
};
const ofEid: Record<EidHow, Mark> = { own: 'him', said: 'you', not: 'no' };

export function monthOf(s: Story, t: Thread): Mark[] {
  return [...CARDS.filter((c) => c.thread === t).map((c) => markOf(s, c)), ofEid[s.eid[t] ?? 'not']];
}

/** Moments to look at again: where he was about to and you spoke, or where he would have heard you. */
export function moments(s: Story): string[] {
  const out: string[] = [];
  if (THREADS.every((t) => s.eid[t] === 'own')) return out;
  const over = CARDS.find((c) => s.did[c.id]?.ready && s.did[c.id]?.move !== 'quiet');
  if (over) {
    const cue = textOf(over.id).ready;
    out.push(`${dayName(over.part)}. ${cue} Then you spoke.`);
  }
  const held = CARDS.filter((c) => s.did[c.id]?.move === 'insist').length;
  if (held >= 3) out.push(`You insisted ${held} times. He did those things once.`);
  const quietOn = CARDS.find(
    (c) => c.part < 4 && s.did[c.id]?.outcome === 'undone' && s.did[c.id]?.move === 'quiet',
  );
  if (out.length < 2 && quietOn) {
    const cue = textOf(quietOn.id).waiting;
    out.push(`${dayName(quietOn.part)}. ${cue} You stayed quiet too.`);
  }
  return out.slice(0, 2);
}

const esc = (t: string) => t.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function lookBack(s: Story): string {
  const rows = THREADS.map(
    (t) =>
      `<tr><th scope="row">${esc(PHRASE[t])}</th><td>${monthOf(s, t)
        .map(
          (m) =>
            `<span class="hl-mark hl-mark--${m}"><span aria-hidden="true">${MARK[m].sign}</span><span class="sr-only">${MARK[m].words}; </span></span>`,
        )
        .join('')}</td></tr>`,
  ).join('');
  const again = moments(s);
  return `<table class="hl-month"><caption>His month, from the first day to the holiday</caption><tbody>${rows}</tbody></table>
    <p class="small soft">● you said it · ○ he did it himself · – not that time</p>
    ${again.length ? `<h3 class="hl-again">Two moments you could meet differently</h3>${again.map((m) => `<p>${esc(m)}</p>`).join('')}`.replace('Two moments', again.length === 1 ? 'A moment' : 'Two moments') : ''}`;
}
