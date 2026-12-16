/** The month as a list of steps, and the state after any list of taps. The save is that list: loading plays
 * it again, so the same taps always give the same story. No DOM here. */
import { CARDS, type Card, EID_SCENES } from './cards.ts';
import {
  asks,
  canLearn,
  type EidHow,
  type Head,
  type Move,
  newDay,
  type Outcome,
  openingHead,
  ownOnEid,
  PARTS,
  play,
  readyAlone,
  type Thread,
} from './rules.ts';

/** `say2` and `insist2` use the second wording of your line; the rules treat them as `say` and `insist`. */
export const INPUTS = ['go', 'say', 'say2', 'insist', 'insist2', 'quiet'] as const;
export type Input = (typeof INPUTS)[number];
export const isInput = (value: unknown): value is Input => (INPUTS as readonly unknown[]).includes(value);

export type Step =
  /** The day's first page: the date, and one line about the days since. */
  | { kind: 'open'; part: number }
  | { kind: 'card'; card: Card }
  | { kind: 'after'; card: Card }
  /** Things that happened without you, one after another: he began them himself, or you had no words left. */
  | { kind: 'own'; part: number; cards: readonly Card[] }
  /** The page that ends a day: Stop here, or Go on. */
  | { kind: 'evening'; part: number }
  | { kind: 'eid-open' }
  /** A holiday scene that is not his own, while you still have your word: Say it, or Stay quiet. */
  | { kind: 'eid-ask'; thread: Thread; minute: number }
  | { kind: 'eid'; thread: Thread; minute: number }
  | { kind: 'last' };

export interface Did {
  outcome: Outcome;
  /** Which wording of your line you used: 0 or 1. Quiet is 0. */
  wording: 0 | 1;
  move: Move;
  /** The cue he was showing before you chose. */
  ready: boolean;
  /** Nobody asked you: it passed by itself. */
  auto?: true;
  /** You left it to him, he missed it, and that brought him closer to doing it himself. */
  left?: true;
}

export interface Story {
  step: Step;
  /** His head as it is for the step shown. */
  head: Head;
  /** What happened on each card played so far. */
  did: Record<string, Did>;
  eid: Partial<Record<Thread, EidHow>>;
  /** The one word of the holiday has been used. */
  eidWordUsed: boolean;
  /** The card on which you first stayed quiet and he did it anyway. The pencil remarks on it once. */
  firstAlone: string | null;
  /** How many taps have been played. */
  count: number;
}

export const EID_PART = PARTS + 1;

export function begin(): Story {
  return {
    step: { kind: 'open', part: 1 },
    head: openingHead(),
    did: {},
    eid: {},
    eidWordUsed: false,
    firstAlone: null,
    count: 0,
  };
}

const moveOf = (input: Input): { move: Move; wording: 0 | 1 } | null =>
  input === 'say'
    ? { move: 'say', wording: 0 }
    : input === 'say2'
      ? { move: 'say', wording: 1 }
      : input === 'insist'
        ? { move: 'insist', wording: 0 }
        : input === 'insist2'
          ? { move: 'insist', wording: 1 }
          : input === 'quiet'
            ? { move: 'quiet', wording: 0 }
            : null;

/** These are read whole, so each has a page of its own when it passes by itself. */
export const WHOLE: ReadonlySet<string> = new Set([
  'hl-3-table',
  'hl-3-door',
  'hl-3-call',
  'hl-4-table-b',
  'hl-5-call',
]);

/** The page after the card at this place in the list. Cards that ask nothing are played here, and share a page. */
function following(story: Story, part: number, index: number): Step {
  const passed: Card[] = [];
  for (let i = index; ; i++) {
    const card = CARDS[i];
    if (card?.part !== part)
      return passed.length ? { kind: 'own', part, cards: passed } : { kind: 'evening', part };
    const before = story.head;
    if (asks(before, card))
      return passed.length ? { kind: 'own', part, cards: passed } : { kind: 'card', card };
    if (passed.length && WHOLE.has(card.id)) return { kind: 'own', part, cards: passed };
    const { head, outcome } = play(before, card, 'quiet');
    if (outcome === 'alone' && before.stage[card.thread] < 3) story.firstAlone ??= card.id;
    story.head = head;
    story.did[card.id] = { outcome, wording: 0, move: 'quiet', ready: readyAlone(before, card), auto: true };
    passed.push(card);
    if (WHOLE.has(card.id)) return { kind: 'own', part, cards: passed };
  }
}

function eidStep(story: Story, index: number): Step {
  const scene = EID_SCENES[index];
  if (!scene) return { kind: 'last' };
  if (ownOnEid(story.head, scene.thread)) {
    story.eid[scene.thread] = 'own';
    return { kind: 'eid', ...scene };
  }
  if (story.eidWordUsed) {
    story.eid[scene.thread] = 'not';
    return { kind: 'eid', ...scene };
  }
  return { kind: 'eid-ask', ...scene };
}

/** Which taps the step shown will take. */
export function accepts(story: Story): Input[] {
  const { step, head } = story;
  switch (step.kind) {
    case 'card': {
      // Once a phrase is his own it leaves your side of the card: he says it, and you can only go on.
      if (head.stage[step.card.thread] === 3) return ['quiet'];
      const out: Input[] = ['quiet'];
      if (head.words > 0) {
        out.push('say', 'say2');
        if (!head.insisted) out.push('insist', 'insist2');
      }
      return out;
    }
    case 'eid-ask':
      return ['say', 'quiet'];
    case 'last':
      return [];
    default:
      return ['go'];
  }
}

/** One tap. Returns a new story; the one passed in is not changed. */
export function apply(prev: Story, input: Input): Story {
  if (!accepts(prev).includes(input)) throw Error(`“${input}” cannot be played here.`);
  const story: Story = {
    ...prev,
    did: { ...prev.did },
    eid: { ...prev.eid },
    count: prev.count + 1,
  };
  const step = prev.step;
  switch (step.kind) {
    case 'open':
      story.step = following(
        story,
        step.part,
        CARDS.findIndex((c) => c.part === step.part),
      );
      break;
    case 'card': {
      const chosen = moveOf(input);
      if (!chosen) throw Error('A card needs a choice.');
      const before = prev.head;
      const result = play(before, step.card, chosen.move);
      story.head = result.head;
      story.did[step.card.id] = {
        outcome: result.outcome,
        wording: chosen.wording,
        move: chosen.move,
        ready: readyAlone(before, step.card),
        ...(chosen.move === 'quiet' && before.words > 0 && canLearn(before, step.card)
          ? { left: true as const }
          : {}),
      };
      if (result.outcome === 'alone' && before.stage[step.card.thread] < 3 && !prev.firstAlone)
        story.firstAlone = step.card.id;
      story.step = { kind: 'after', card: step.card };
      break;
    }
    case 'after':
      story.step = following(story, step.card.part, CARDS.indexOf(step.card) + 1);
      break;
    case 'own':
      story.step = following(story, step.part, CARDS.indexOf(step.cards.at(-1) as Card) + 1);
      break;
    case 'evening':
      if (step.part < PARTS) {
        story.head = newDay(prev.head, step.part + 1);
        story.step = { kind: 'open', part: step.part + 1 };
      } else story.step = { kind: 'eid-open' };
      break;
    case 'eid-open':
      story.step = eidStep(story, 0);
      break;
    case 'eid-ask':
      if (input === 'say') story.eidWordUsed = true;
      story.eid[step.thread] = input === 'say' ? 'said' : 'not';
      story.step = { kind: 'eid', thread: step.thread, minute: step.minute };
      break;
    case 'eid':
      story.step = eidStep(story, EID_SCENES.findIndex((s) => s.thread === step.thread) + 1);
      break;
    case 'last':
      break;
  }
  return story;
}

export function replay(inputs: readonly Input[]): Story {
  let story = begin();
  for (const input of inputs) story = apply(story, input);
  return story;
}

/** The part of the month a step belongs to: 1 to 5, or 6 for the holiday and the look back. */
export function partOf(step: Step): number {
  switch (step.kind) {
    case 'open':
    case 'evening':
    case 'own':
      return step.part;
    case 'card':
    case 'after':
      return step.card.part;
    default:
      return EID_PART;
  }
}

/** Did the thing on this card get done, however it came about? Undefined before the card is played. */
export function done(story: Story, id: string): boolean | undefined {
  const d = story.did[id];
  return d ? d.outcome === 'said' || d.outcome === 'insisted' || d.outcome === 'alone' : undefined;
}

/** How many times you spoke on the five days (the holiday's word is counted apart). */
export function wordsSpoken(story: Story): number {
  return Object.values(story.did).filter((d) => d.move !== 'quiet').length;
}
