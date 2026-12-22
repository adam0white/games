/** The page after the last line: the month as a small table, and at most two moments worth another look.
 * It counts nothing for or against the player, and it names a moment, never an answer. */
import { CARDS, type Card, dayName, PHRASE } from './cards.ts';
import {
  type EidHow,
  newDay,
  openingHead,
  play,
  THREADS,
  type Thread,
  wouldHear,
  wouldYield,
} from './rules.ts';
import { textOf } from './text.ts';
import type { Story } from './view.ts';

const MARK = {
  you: { sign: '●', words: 'you spoke, even if he refused' },
  him: { sign: '○', words: 'he did it himself' },
  no: { sign: '–', words: 'you didn’t speak and he didn’t do it' },
} as const;
type Mark = keyof typeof MARK;

const markOf = (s: Story, c: Card): Mark => {
  const d = s.did[c.id];
  if (d && d.move !== 'quiet') return 'you';
  return d?.outcome === 'alone' ? 'him' : 'no';
};
const ofEid: Record<EidHow, Mark> = { own: 'him', said: 'you', not: 'no' };

export function monthOf(s: Story, t: Thread): Mark[] {
  return [...CARDS.filter((c) => c.thread === t).map((c) => markOf(s, c)), ofEid[s.eid[t] ?? 'not']];
}

/** He would have done it then if you had said it, or held your line. His head is built again from what was played. */
function wouldHaveDone(s: Story, card: Card): boolean {
  let head = openingHead();
  let part = 1;
  for (const c of CARDS) {
    if (c.part !== part) {
      part = c.part;
      head = newDay(head, part);
    }
    if (c === card) break;
    const move = s.did[c.id]?.move;
    if (move) head = play(head, c, move).head;
  }
  return wouldHear(head, card) || wouldYield(head, card);
}

const heldOn = (s: Story, t: Thread) =>
  CARDS.filter((c) => c.thread === t && s.did[c.id]?.outcome === 'insisted');
/** You held this same line on an earlier card, and he has not done it any other way. */
export const heldBefore = (s: Story, card: Card): boolean =>
  heldOn(s, card.thread).some((c) => CARDS.indexOf(c) < CARDS.indexOf(card)) &&
  !CARDS.some((c) => c.thread === card.thread && /^(?:said|alone)$/u.test(s.did[c.id]?.outcome ?? ''));
/** You held a line on a card before this one. */
export const heldElsewhere = (s: Story, card: Card): boolean =>
  CARDS.slice(0, CARDS.indexOf(card)).some((c) => s.did[c.id]?.outcome === 'insisted');

/** He began this by himself, and the last time it came up you had left it to him. The day you did. */
export function leftBefore(s: Story, card: Card): string | undefined {
  if (s.did[card.id]?.outcome !== 'alone') return;
  const before = CARDS.slice(0, CARDS.indexOf(card)).findLast((c) => c.thread === card.thread);
  return before && s.did[before.id]?.left ? dayName(before.part) : undefined;
}

const daysOf = (cards: readonly Card[], eid = false) => {
  if (!cards.length && eid) return 'Eid';
  const days = [...new Set(cards.map((c) => c.part))].map((part) => dayName(part).replace('Ramadan ', ''));
  if (eid) days.push('Eid');
  return `Ramadan ${days.length < 2 ? days.join('') : `${days.slice(0, -1).join(', ')} and ${days.at(-1)}`}`;
};
/** How one line came to stand where it does on the holiday, in the days you said it and the day he began. */
export function howItCame(s: Story, t: Thread): string {
  const on = (outcome: string) => CARDS.filter((c) => c.thread === t && s.did[c.id]?.outcome === outcome);
  const said = CARDS.filter((c) => c.thread === t && s.did[c.id]?.move === 'say');
  const alone = on('alone');
  const refused = on('refused');
  const saidOnEid = s.eid[t] === 'said';
  const left = CARDS.filter((c) => c.thread === t && s.did[c.id]?.left);
  const held = heldOn(s, t);
  const parts = [
    (said.length || saidOnEid) && `You said it on ${daysOf(said, saidOnEid)}.`,
    held.length && `You held it on ${daysOf(held)}.`,
    refused.length && `He refused on ${daysOf(refused)}.`,
    left.length && `You left it to him on ${daysOf(left)}.`,
    alone.length || s.eid[t] === 'own'
      ? `He began to do it himself on ${alone[0] ? dayName(alone[0].part) : 'Eid'}.`
      : said.length || held.length || saidOnEid
        ? 'It did not become his own.'
        : 'You left it unsaid, and it did not happen.',
  ];
  return parts.filter(Boolean).join(' ');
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
  const held = CARDS.filter((c) => s.did[c.id]?.outcome === 'insisted').length;
  if (held >= 3)
    out.push(
      `You insisted, and he gave in, ${held} times. He did it because you would not let go. It did not become a habit that way.`,
    );
  const quietOn = CARDS.find(
    (c) =>
      c.part < 4 &&
      s.did[c.id]?.outcome === 'undone' &&
      s.did[c.id]?.move === 'quiet' &&
      // Leaving it to him was a choice with something to show for it, and a card that passed asked you nothing.
      !s.did[c.id]?.left &&
      !s.did[c.id]?.auto &&
      wouldHaveDone(s, c),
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
      `<tr><th scope="row">${esc(PHRASE[t])}<span class="hl-how">${esc(howItCame(s, t))}</span></th><td>${monthOf(
        s,
        t,
      )
        .map(
          (m) =>
            `<span class="hl-mark hl-mark--${m}"><span aria-hidden="true">${MARK[m].sign}</span><span class="sr-only">${MARK[m].words}; </span></span>`,
        )
        .join('')}</td></tr>`,
  ).join('');
  const again = moments(s);
  const own = THREADS.filter((t) => s.eid[t] === 'own');
  const kept = {
    table: 'He sat down to eat.',
    plain: 'He told a neighbour how he was doing.',
    door: 'He opened the door before anyone rang.',
    call: 'He told Selin how the morning had gone.',
    walk: 'He took the long way home.',
  } satisfies Record<Thread, string>;
  const line = own.length
    ? `He did this on his own. ${own.map((t) => kept[t]).join(' ')}`
    : Object.values(s.eid).includes('said')
      ? 'On Eid he still heard a word from you.'
      : 'On Eid he still had things he couldn’t start.';

  return `<p>${esc(line)}</p><details><summary>Look back at the month</summary><p>${s.eidWordUsed ? 'You spoke once on Eid.' : 'You stayed quiet on Eid.'}</p><table class="hl-month"><caption>His month, from the first day to the holiday</caption><tbody>${rows}</tbody></table>
    <p class="small soft">${Object.values(MARK)
      .map(({ sign, words }) => `${sign} ${words}`)
      .join(' · ')}</p>
    ${again.length ? `<h3 class="hl-again">What could go differently</h3>${again.map((m) => `<p>${esc(m)}</p>`).join('')}` : ''}</details>`;
}
