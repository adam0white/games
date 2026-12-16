/** Halil's rules: how a word lands, and when he does a thing himself. Whole numbers, no chance, no DOM.
 * One predicate answers "would he do it alone" and one answers "would a tap land". The story, the cue line, the
 * pose and the note under your line all ask these, so what the player reads cannot differ from what happens. */

export const THREADS = ['table', 'plain', 'door', 'call', 'walk'] as const;
export type Thread = (typeof THREADS)[number];

/** 0 not heard, 1 did it because you said so, 2 did it once himself, 3 his own. */
export type Stage = 0 | 1 | 2 | 3;

export interface CardRule {
  id: string;
  /** 1 to 5. The story's dates are in cards.ts. */
  part: number;
  thread: Thread;
  /** How far he is from doing it when you say it. */
  gap: 1 | 2;
  /** How settled the habit must be before he does it without you. */
  alone: 1 | 2;
}

const rule = (id: string, thread: Thread, gap: 1 | 2, alone: 1 | 2): CardRule => ({
  id,
  part: Number(id.split('-')[1]),
  thread,
  gap,
  alone,
});

/** Every card in the order it is played. The numbers are the measured ones; changing one changes the month. */
export const CARD_RULES: readonly CardRule[] = [
  rule('hl-1-table-a', 'table', 1, 1),
  rule('hl-1-plain', 'plain', 1, 1),
  rule('hl-1-door', 'door', 2, 1),
  rule('hl-1-table-b', 'table', 1, 1),
  rule('hl-1-call', 'call', 2, 1),
  rule('hl-2-table', 'table', 1, 1),
  rule('hl-2-plain', 'plain', 2, 1),
  rule('hl-2-door', 'door', 1, 1),
  rule('hl-2-walk', 'walk', 2, 1),
  rule('hl-2-call', 'call', 1, 1),
  rule('hl-3-table', 'table', 1, 1),
  rule('hl-3-walk', 'walk', 2, 1),
  rule('hl-3-door', 'door', 2, 2),
  rule('hl-3-plain', 'plain', 1, 1),
  rule('hl-3-call', 'call', 2, 2),
  rule('hl-4-table-a', 'table', 1, 2),
  rule('hl-4-call', 'call', 2, 2),
  rule('hl-4-door', 'door', 1, 1),
  rule('hl-4-table-b', 'table', 2, 2),
  rule('hl-4-walk', 'walk', 2, 2),
  rule('hl-5-table', 'table', 1, 2),
  rule('hl-5-plain', 'plain', 2, 1),
  rule('hl-5-walk', 'walk', 2, 2),
  rule('hl-5-door', 'door', 1, 2),
  rule('hl-5-call', 'call', 2, 2),
];

/** From this part on, a card is put to you only when it asks something. The rest pass by themselves. */
export const LATE_FROM = 3;
/** The words and the rules of this scene wait for two readers, so it stays a card whatever his head is like. */
export const CLINIC = 'hl-3-walk';

/** Words you have on each of the five days, by part. */
export const WORDS = [5, 4, 3, 2, 1] as const;
export const PARTS = WORDS.length;

export interface Head {
  trust: number;
  stage: Record<Thread, Stage>;
  /** He sat down for the most recent meal. On such a day he has something left for other people. */
  steady: boolean;
  words: number;
  /** You have raised your voice today. */
  insisted: boolean;
  /** Something has already gone well today. */
  wentWell: boolean;
}

/** What you do on a card: say it, insist on it, or stay quiet. */
export type Move = 'say' | 'insist' | 'quiet';

/** `said` he did it because you said so. `insisted` he did it because you would not let go. `alone` he did it
 * himself. `refused` you said it and he did not. `undone` you stayed quiet and it did not happen. */
export type Outcome = 'said' | 'insisted' | 'alone' | 'refused' | 'undone';
export const isDone = (o: Outcome): boolean => o === 'said' || o === 'insisted' || o === 'alone';

export function openingHead(): Head {
  return {
    trust: 4,
    stage: { table: 0, plain: 0, door: 0, call: 0, walk: 0 },
    steady: false,
    words: WORDS[0],
    insisted: false,
    wentWell: false,
  };
}

/** A new day: your words are counted out again and yesterday's are gone. */
export function newDay(h: Head, part: number): Head {
  return { ...h, words: WORDS[part - 1] ?? 0, insisted: false, wentWell: false };
}

const reach = (h: Head, t: Thread): number => (h.trust <= 6 ? 1 : 2) + (h.stage[t] >= 1 ? 1 : 0);

/** Would he do this if you stayed quiet? The ready cue is shown exactly when this is true. */
export function readyAlone(h: Head, c: CardRule): boolean {
  const s = h.stage[c.thread];
  return s > c.alone || (s === c.alone && h.steady);
}
/** Would he do it if you said it plainly? */
export function wouldHear(h: Head, c: CardRule): boolean {
  return h.words > 0 && c.gap <= reach(h, c.thread);
}
/** Would he do it if you insisted? */
export function wouldYield(h: Head, c: CardRule): boolean {
  return h.words > 0 && !h.insisted && c.gap <= reach(h, c.thread) + 1;
}

/** Is there anything here for you to decide? Not when he has begun by himself, and not when you have no words left. */
export function asks(h: Head, c: CardRule): boolean {
  return c.part < LATE_FROM || c.id === CLINIC || (h.words > 0 && !readyAlone(h, c));
}
/** He has done this when told and not yet by himself. Left to miss it now, he is the one who remembers it. */
export function canLearn(h: Head, c: CardRule): boolean {
  return c.part >= LATE_FROM && c.id !== CLINIC && h.stage[c.thread] === 1 && !readyAlone(h, c);
}

export function allowed(h: Head, move: Move): boolean {
  return move === 'quiet' || (h.words > 0 && (move === 'say' || !h.insisted));
}

const clampTrust = (n: number) => Math.max(2, Math.min(10, n));

/** One card. The head that comes in is never changed. */
export function play(h: Head, c: CardRule, move: Move): { head: Head; outcome: Outcome } {
  if (!allowed(h, move)) throw Error(`That cannot be done on ${c.id}.`);
  const head: Head = { ...h, stage: { ...h.stage } };
  let outcome: Outcome;
  if (move === 'quiet') {
    outcome = readyAlone(h, c) ? 'alone' : 'undone';
    if (outcome === 'alone') head.stage[c.thread] = Math.min(3, h.stage[c.thread] + 1) as Stage;
    // With no word left there was no silence to keep, so only a choice to leave it to him counts.
    else if (h.words > 0 && canLearn(h, c)) head.stage[c.thread] = 2;
  } else {
    head.words -= 1;
    if (move === 'say') {
      outcome = wouldHear(h, c) ? 'said' : 'refused';
      // Speaking over something he had begun to do himself sets it back.
      if (outcome === 'said') head.stage[c.thread] = Math.max(1, h.stage[c.thread] - 1) as Stage;
    } else {
      outcome = wouldYield(h, c) ? 'insisted' : 'refused';
      head.trust = clampTrust(head.trust - 2);
      head.insisted = true;
    }
  }
  if ((outcome === 'said' || outcome === 'alone') && !h.wentWell) {
    head.trust = clampTrust(head.trust + 1);
    head.wentWell = true;
  }
  if (c.thread === 'table') head.steady = isDone(outcome);
  return { head, outcome };
}

// ---------- Eid ----------

/** The order of the day's scenes. */
export const EID_THREADS: readonly Thread[] = ['walk', 'table', 'door', 'plain', 'call'];
/** `own` he begins it himself, `said` he hears you and does it, `not` it does not happen today. */
export type EidHow = 'own' | 'said' | 'not';

export function ownOnEid(h: Head, t: Thread): boolean {
  return h.stage[t] === 3 || (h.stage[t] === 2 && h.steady);
}
