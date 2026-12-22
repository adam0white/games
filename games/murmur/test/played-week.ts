/** Plays a whole week through the player's own inputs and keeps every line the pages would show. */
import {
  type CardView,
  cardView,
  clock,
  ctxOf,
  GAME_VERSION,
  newGame,
  openMoment,
  optionsOf,
  queueInput,
  runToCard,
} from '../src/sim/game.ts';
import { weekStanding } from '../src/sim/standing.ts';
import type { GameState } from '../src/sim/types.ts';
import {
  conversationWords,
  finalInputWords,
  finalNoteLabel,
  sceneWords,
  sentenceWords,
} from '../src/ui/presentation.ts';
import { dayRecap, recapEvents, recapThreads } from '../src/ui/recap.ts';
import { pullWords } from '../src/ui/remembered.ts';
import { replyWords } from '../src/ui/reply.ts';

export interface Shown {
  day: number;
  at: number;
  moment: string;
  kind: 'scene' | 'pull' | 'option' | 'you' | 'reply' | 'result' | 'evening' | 'saturday' | 'note';
  text: string;
}
/** What she is asked to do at a card: an option, whether it is held, or null to say nothing. */
export type Player = (card: {
  id: string;
  pullTo: string;
  options: readonly string[];
  /** What the card says she would do. It runs the decision once for each option, so ask only when needed. */
  view: () => CardView;
}) => { option: string; insist?: boolean } | null;

export interface PlayedWeek {
  state: GameState;
  shown: Shown[];
  taps: { moment: string; option: string; insist: boolean; took: boolean }[];
}

/** Her reply to advice she did not follow replays the week, so a test that only reads the story leaves it out. */
export function playWeek(
  seed: number,
  player: Player,
  { from, replies = false, through }: { from?: GameState; replies?: boolean; through?: string } = {},
): PlayedWeek {
  const s = from ?? newGame(seed, GAME_VERSION);
  const shown: Shown[] = [];
  const taps: PlayedWeek['taps'] = [];
  const add = (kind: Shown['kind'], moment: string, at: number, text: string | undefined) => {
    if (text) shown.push({ day: s.day, at, moment, kind, text });
  };
  let read = s.log.length;
  let moment = '';
  const results = () => {
    for (const line of s.log.slice(read))
      if (line.who === 'narrator') add('result', moment, line.at, conversationWords(s, line.text, line.at));
      else if (line.who === 'dilan') add('reply', moment, line.at, line.text);
    read = s.log.length;
  };
  for (let turns = 0; s.phase !== 'end'; turns++) {
    if (turns > 400) throw Error(`The week with seed ${seed} never ended.`);
    if (s.phase === 'evening') {
      results();
      const page = s.pages.at(-1)!;
      const recap = dayRecap(page.day, recapEvents(s), page);
      for (const event of recap.highlights) add('evening', event.moment, event.end, event.text);
      for (const line of page.turnedAlone) add('evening', 'alone', s.minute, sentenceWords(line));
      for (const line of page.resolves) add('evening', 'intentions', s.minute, line.label);
      add('evening', 'about-you', s.minute, page.aboutYou);
      queueInput(s, { kind: 'next' });
      continue;
    }
    runToCard(s);
    results();
    const open = openMoment(s);
    if (!open || !s.card) continue;
    moment = open.id;
    const opened = s.card.openedAt;
    const c = ctxOf(s);
    const options = optionsOf(s, open);
    const ink = (id: string) => {
      const words = options.find((option) => option.id === id)?.ink ?? '';
      return typeof words === 'function' ? words(c) : words;
    };
    for (const line of s.log.filter((line) => line.at === opened))
      if (line.who === 'scene') add('scene', moment, opened, sceneWords(s, line.text, opened));
      else if (line.who === 'pull') add('pull', moment, opened, pullWords(s, line.text, opened));
    for (const option of options) add('option', moment, opened, ink(option.id));
    const say = player({
      id: moment,
      pullTo: open.pull.to,
      options: options.map((option) => option.id),
      view: () => cardView(s)!,
    });
    queueInput(
      s,
      say ? { kind: 'say', option: say.option, ...(say.insist ? { insist: true } : {}) } : { kind: 'quiet' },
    );
    const a = s.answer;
    if (!a) throw Error(`${moment} took no answer.`);
    if (say)
      taps.push({ moment, option: say.option, insist: say.insist === true, took: a.chosen === say.option });
    add(
      'you',
      moment,
      a.at,
      `${say ? `${say.option}${say.insist ? ' (held)' : ''}` : 'nothing'} -> ${a.chosen}`,
    );
    if (replies || !a.said || (a.said === a.chosen && !a.insisted))
      add('reply', moment, a.at, replyWords(s, a));
    if (moment === through) {
      results();
      return { state: s, shown, taps };
    }
  }
  if (through) throw Error(`The week ended before ${through}.`);
  results();
  const events = recapEvents(s);
  const final = s.final!;
  const standing = weekStanding(s);
  add('saturday', 'standing', s.minute, standing?.title);
  add('saturday', 'standing', s.minute, standing?.line);
  add('note', 'note', s.minute, final.note);
  add('saturday', 'note-label', s.minute, finalNoteLabel(s, final));
  add('saturday', 'final-input', s.minute, finalInputWords(s, []));
  for (const event of dayRecap(s.day, events).highlights)
    add('saturday', event.moment, event.end, event.text);
  if (s.day > 6 || final.sent === 'send') add('saturday', 'outcome', s.minute, final.line);
  for (const line of s.day === 6 ? recapThreads(final.threads ?? [], events) : (final.threads ?? []))
    add('saturday', 'threads', s.minute, line);
  for (const line of final.unasked) add('saturday', 'alone', s.minute, sentenceWords(line));
  return { state: s, shown, taps };
}

export const script = ({ state, shown }: PlayedWeek) =>
  [
    ...shown.map(
      (line) => `${line.day} ${clock(line.at)} ${line.moment.padEnd(13)} ${line.kind.padEnd(9)} ${line.text}`,
    ),
    `FACTS ${state.facts?.map((fact) => `${fact.day}/${fact.id}/${fact.how}`).join(' ')}`,
    `FLAGS ${JSON.stringify(state.flags)}`,
    `KEPT ${state.pages.map((page) => `${page.day}: +${page.kept.join(',')} -${page.missed.join(',')}`).join(' | ')}`,
  ].join('\n');
