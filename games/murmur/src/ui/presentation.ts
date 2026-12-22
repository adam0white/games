import { DAY0, LABEL, WAKE } from '../sim/dilan-content.ts';
import { is016Text, trustBand } from '../sim/edition.ts';
import { callFacts, completed } from '../sim/facts.ts';
/** Read-only projections of the recorded 0.3.0 story. Never change advice or replay state. */
import { type CardView, DAY_NAMES, type Lean, weekdayOf, weekOf } from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import type { Answer, Final, GameState } from '../sim/types.ts';
import type { MomentRecord } from './journal.ts';
import { firstSceneOfDay, morningAfter } from './remembered.ts';

const TRUST_WORDS = {
  wary: 'She’s wary.',
  listening: 'She’s listening.',
  close: 'She trusts you.',
};
const TRUST_ORDER = Object.keys(TRUST_WORDS);

export const yourVoiceWords = (trust: number): string => TRUST_WORDS[trustBand(trust)];

export function trustShiftWords(before: number, after: number): string | undefined {
  const from = trustBand(before);
  const to = trustBand(after);
  if (from === to) return;
  return TRUST_ORDER.indexOf(to) > TRUST_ORDER.indexOf(from)
    ? 'She trusts your advice more now.'
    : 'She trusts your advice less now.';
}

export function willingness(tap: Lean, hold: Lean, capped = false): keyof typeof WILLINGNESS_WORDS {
  if (tap === 'yes' || tap === 'if pushed') return 'tap';
  if (!capped && (hold === 'yes' || hold === 'if pushed')) return 'hold';
  return 'unlikely';
}

const WILLINGNESS_WORDS = {
  tap: 'A tap may be enough.',
  hold: 'Hold to insist.',
  unlikely: 'She is unlikely to agree.',
};

export function willingnessWords(tap: Lean, hold: Lean, capped = false): string {
  return WILLINGNESS_WORDS[willingness(tap, hold, capped)];
}

export const sharedWillingnessWords = {
  tap: 'She’s listening.',
  hold: 'She’ll need a push.',
  unlikely: 'She’ll likely say no.',
} satisfies Record<ReturnType<typeof willingness>, string>;

export function noteWords(text: string): string {
  return text.replace(
    'I took the extra route and missed six.',
    'I took the extra route and missed six at Aylin’s.',
  );
}

export const answerVoice = (who: 'dilan' | 'pull'): string => (who === 'pull' ? 'Other voice' : 'Dilan');

export function playScreenName(day: number, evening = false): string {
  const week = weekOf(day);
  return `${week > 1 ? `week ${week} ` : ''}day ${weekdayOf(day)}${evening ? ': evening' : ''}`;
}

export const choiceWords = (text: string): string =>
  text.replace(/\bthe returns\b/gu, 'the returned parcels');

/** Labels belong to recorded simulation state; only speech uses Dilan's first person. */
export function spokenAction(label: string): string {
  const firstPerson: Record<string, string> = {
    'own up': 'tell the truth',
    'send her the pin': 'send Ece the map location',
    'say next week': 'tell Ece she can watch me next week',
    'stick up for Murat': 'speak up for Murat',
    'put something on': 'watch a show',
    'promise Ece practice and Friday’s close':
      'promise to practise with Ece tomorrow and help close the depot on Friday',
    'promise Ece Thursday and Friday’s close':
      'promise to practise with Ece on Thursday and help close the depot on Friday',
    'say it was her': 'say it was me',
    'keep her head down': 'keep my head down',
    'eat at her desk': 'eat at my desk',
    'say she’s busy': 'say I’m busy',
    'check the returns herself': 'check the returned parcels myself',
    'tell Aylin she is unsure': 'tell Aylin I’m unsure',
    'tell Ece she cannot stay': 'tell Ece I can’t stay',
    'Name the crooked support. Ask Aylin for a short practical visit.':
      'name the uneven shelf support and ask Aylin for a short visit',
    'Stay for dinner. Ask what Aylin wants to do on her own evening.':
      'stay for dinner and ask Aylin about her own evening',
    'Ask Ece where she takes a break away from the depot.':
      'ask Ece where she takes a break away from the depot',
    'Decline the extra route. Ask Murat to open the allocation record with you.':
      'decline the extra route and ask Murat to look at the delivery assignment record with me',
  };
  const explicit = firstPerson[label];
  if (explicit) return explicit;
  label = choiceWords(label);
  // Some choices carry the words on the button. Inside her sentence they lose the capital and become hers.
  if (!/^[A-Z][a-z]+ /u.test(label)) return label;
  return `${label[0]?.toLowerCase()}${label.slice(1)}`
    .replace(/\.$/u, '')
    .replace(/\byour\b/gu, 'my')
    .replace(/\byou (?=can|will|are)/gu, 'I ')
    .replace(/\byou\b/gu, 'me');
}

/** Authored options may already carry quotation marks. Add just one pair for display. */
export function quotedWords(text: string, nested = false): string {
  const bare =
    (text.startsWith('“') && text.endsWith('”')) || (text.startsWith('"') && text.endsWith('"'))
      ? text.slice(1, -1)
      : text;
  const words = bare;
  return nested ? `‘${words}’` : `“${words}”`;
}

/** Close a sentence once, including when its final words are quoted. */
export function sentenceWords(text: string): string {
  const words = text.trim().replace(/([.!?][”’"'])\.$/u, '$1');
  return /[.!?][”’"']?$/u.test(words) ? words : `${words}.`;
}

/** Terminal punctuation belongs before the speech tag; quoted choices keep their own quotes. */
export function attributedWords(text: string): string {
  const words = text.trim().replace(/\.([’']?)$/u, '$1');
  return `“${words}${/[!?]([’']?)$/u.test(words) ? '' : ','}”`;
}

/** Describe completed actions in the journal without changing the saved lines. */
export function conversationWords(s: GameState, text: string, at?: number): string {
  text = noteWords(depotWords(renewalWords(text)));
  if (
    text ===
    'She walked around the yard. She came back and fell asleep in front of the delivery board. Murat saw her.'
  ) {
    return 'She drank the water and walked around the yard. She was still tired when she came back. She fell asleep at the delivery board, and Murat saw her.';
  }
  if (is016Text(s) && text === 'She turned over. When she looked again, it was after seven.')
    return 'She slept through the alarm. When she looked again, it was after seven.';
  if (is016Text(s) && text === 'She lay awake past midnight because of the coffee.')
    return 'She was still awake at midnight. She blamed the afternoon coffee.';
  if (text === 'She lay awake past midnight because of the third coffee.') {
    return 'The afternoon coffee kept her awake past midnight.';
  }
  if (text.endsWith('The promised conversation was unfinished.')) {
    return text.replace(
      'The promised conversation was unfinished.',
      'They did not have time to finish talking.',
    );
  }
  if (text.endsWith('Today’s promised call was still unfinished.')) {
    const minute = at ?? s.minute;
    const day = Math.floor((minute - DAY0) / 1440) + 1;
    const connected = callFacts(s).some((fact) => fact.day === day && fact.minute <= minute);
    return text
      .replace(
        'Today’s promised call was still unfinished.',
        connected ? '' : 'They had barely started talking.',
      )
      .trimEnd();
  }
  if (
    text === 'She kept scrolling and missed her stop by two stops.' &&
    at !== undefined &&
    s.log.some((line) => line.who === 'narrator' && line.text === text && line.at < at)
  ) {
    return 'By the time she looked up from the phone, she was two stops late again.';
  }
  const extra: Record<string, string> = {
    'They talked for twenty minutes. Mum told her about the neighbour’s roof. Dilan laughed twice.':
      '“He says he can patch it himself,” Mum said. “He said that before the rain, too.”',
    'Mum had bought too many tomatoes. She gave Dilan instructions for three dinners.': is016Text(s)
      ? '“You can freeze the sauce,” Mum said. Dilan wrote down the recipe.'
      : '“You can freeze it,” Mum said. “I know,” Dilan said, and wrote it down anyway.',
    'Mum put the phone down to find her glasses. Dilan could hear her asking where they were, though nobody else was there.':
      '“Are they on your head?” Dilan asked. The room went quiet. “Well, there they are,” Mum said.',
  };
  return boardOnFirstMention(s, extra[text] ? `${text} ${extra[text]}` : text, at ?? s.minute);
}

/** The notebook knows her intentions. Only the day's completed messages can establish a promise. */
export function intentionWords(s: GameState, label: string): string {
  if (is016Text(s) && label === LABEL.bedtime)
    return s.day < 15 ? 'I want to put my phone down by 21:55.' : 'I’d like to be in bed earlier.';
  if (label === LABEL.alarm) return 'I want to get up when the alarm rings.';
  if (label === LABEL.mum) {
    const did = (moment: string, option: string) => s.facts.some((fact) => fact.id === `${moment}:${option}`);
    if (s.day === 1 && did('note-1', 'reply')) return 'I told Aylin I’d call Mum tonight.';
    if (s.day > 1 && did(`bus-${s.day - 1}`, 'text')) return 'I texted Mum to say I’d call today.';
    return 'I want to make time to talk to Mum.';
  }
  return label === LABEL.aylin ? 'I want to stay for dinner with Aylin.' : label;
}

type Thought = NonNullable<GameState['thoughts']>[number];
const recallOf = (t: Thought) =>
  t.action === 'call-mum'
    ? 'You told me to call Mum. I didn’t, but I thought about it. Maybe I will this time.'
    : `You said, “${t.ink}” I didn’t follow your suggestion then, but I thought about it.`;

/** surfacedAt is the first related card's recorded opening, including after import. */
export function cardThought(s: GameState, view: CardView): string | undefined {
  if (!view.recalled) return;
  const t = s.thoughts?.findLast((t) => recallOf(t) === view.recalled);
  if (!t || !s.card) return;
  return t.surfacedAt === s.card.openedAt
    ? `On ${DAY_NAMES[momentById(t.moment).day]}, you said ${quotedWords(t.ink, true)}`
    : undefined;
}

function retainedWords(t: Thought): string {
  const specific: Record<string, string> = {
    'get-up': 'I’m not ready to get up yet. I heard you, though.',
    'call-mum': 'I could make time to call Mum. I haven’t forgotten the idea.',
    reply: 'Aylin’s message is still there. I could tell her when I’ll be free.',
    help: 'I could make time for Ece. I haven’t forgotten what you asked.',
    defend: 'I could have spoken up when they laughed. You gave me the words.',
    walk: 'You suggested water and a walk. I wanted coffee, but I can see why you said it.',
    'own-up': 'If I tell the truth, I will have to answer for it. Still, I can’t forget the idea.',
    write: 'The notebook is beside the bed. I could put the phone down for it.',
    'lights-out': 'I could sleep before watching another video. That would be a different end to the day.',
  };
  return (
    specific[t.action] ??
    `You suggested ${quotedWords(t.ink, true)} I could still ${spokenAction(t.label)} another time.`
  );
}

export function answerThoughts(s: GameState, a: Answer, records: MomentRecord[]): string[] {
  const lines: string[] = [];
  const origin = s.thoughts?.find((t) => t.at === a.at && t.moment === a.moment);
  if (a.stayed && origin) lines.push(retainedWords(origin));
  const record = records.find((r) => r.answer.at === a.at && r.moment === a.moment);
  const recalled = s.thoughts?.findLast(
    (t) => t.surfacedAt === record?.sceneAt && recallOf(t) === a.recalled,
  );
  if (record && recalled) {
    if (record.chosenAction === recalled.action) {
      if (!record.completed) return lines;
      const done: Record<string, string> = {
        'get-up': 'I got up and put my feet on the floor this time.',
        'call-mum': 'I called her. In the end, I followed your idea.',
        reply: 'I answered Aylin this time.',
        help: 'I made time for Ece this time.',
        walk: 'I took the walk this time.',
        defend: 'I spoke up this time.',
        'own-up': 'I told the truth this time.',
        write: 'I opened the notebook this time.',
        'lights-out': 'I put the phone down and turned out the light this time.',
      };
      lines.push(
        done[recalled.action] ?? `This time I chose to ${spokenAction(recalled.label)}. You’d asked me to.`,
      );
    } else if (record.chosen.id === 'none') {
      lines.push(`I couldn’t ${spokenAction(recalled.label)} this time. I stayed where I was.`);
    } else {
      lines.push(
        `I still didn’t ${spokenAction(recalled.label)}. This time I chose ${quotedWords(record.chosen.ink, true)}`,
      );
    }
  }
  return lines;
}

/** The final card's own recorded input; earlier pressure never counts here. */
export function finalInputWords(s: GameState, records: readonly MomentRecord[]): string | undefined {
  const ending = s.day === 6 ? 'voice-6' : s.day === 13 ? 'ece-13' : 'voice-20';
  const r = records.findLast((r) => r.moment === ending);
  if (!r) return;
  if (!r.said)
    return r.quiet === 'timeout'
      ? 'Time ran out. Dilan made the last choice herself.'
      : 'You left the last choice to her.';
  if (r.insisted)
    return r.answer.chosen === r.said.id &&
      (r.answer.verdict === 'assented' || r.answer.verdict === 'complied')
      ? `You insisted on ${quotedWords(r.said.ink)} She went along with you.`
      : `You insisted on ${quotedWords(r.said.ink)} She chose ${quotedWords(r.chosen.ink)} anyway.`;
  return r.said.id === r.chosen.id
    ? `She took your suggestion: ${quotedWords(r.said.ink)}`
    : `You suggested ${quotedWords(r.said.ink)} She chose ${quotedWords(r.chosen.ink)}`;
}

/** The disposition recorded by the completed ending action. */
export function finalNoteLabel(s: GameState, f: Final): string {
  if (s.day === 13) return '';
  if (s.day === 20 && !s.flags.w3?.note) return 'Voice note to Mum';
  if (f.sent === 'send') return 'Voice note to Mum · sent';
  if (f.sent === 'revise') return 'Voice note to Mum · revised and sent';
  if (f.sent === 'keep') return 'Voice note to Mum · kept';
  if (f.sent === 'call') return 'Voice note to Mum · she called instead';
  return s.flags.sent === 'delete' ? 'Voice note to Mum · deleted' : 'Voice note to Mum';
}

/** Describe movement even when the same voice stays ahead. */
export function trustChangeWords({ start, end }: Final['hands']): string | undefined {
  const movement = (change: number) => (change > 0.02 ? 'more' : change < -0.02 ? 'less' : null);
  const you = movement(end.you - start.you);
  const pull = movement(end.pull - start.pull);
  if (you && pull) return `Since Monday, Dilan came to trust your advice ${you} and the other voice ${pull}.`;
  if (you) return `Since Monday, Dilan came to trust your advice ${you}.`;
  if (pull) return `Since Monday, Dilan came to trust the other voice ${pull}.`;
  return undefined;
}

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** Whom she followed this week, counted from the choices themselves. */
export function followedWords(
  s: Pick<GameState, 'day' | 'version'>,
  records: readonly MomentRecord[],
): string {
  const week = records.filter((r) => weekOf(Number(r.moment.split('-').at(-1))) === weekOf(s.day));
  const pullsTo = (r: MomentRecord) =>
    is016Text(s) ? r.answer.pullWon : momentById(r.moment).pull.to === r.chosen.id;
  const you = week.filter((r) => r.said?.id === r.chosen.id);
  const both = you.filter(pullsTo).length;
  const yours = you.length - both;
  const pulls = week.filter((r) => r.said?.id !== r.chosen.id && pullsTo(r)).length;
  const alone = week.length - you.length - pulls;
  const other = [
    pulls ? `She did what the other voice wanted ${times(pulls)}.` : '',
    is016Text(s) && alone ? `She made her own choice ${times(alone)}.` : '',
  ]
    .filter(Boolean)
    .join(' ');
  if (!week.some((r) => r.said))
    return ['You gave her no advice this week.', other].filter(Boolean).join(' ');
  return [
    yours
      ? `She took your advice over the other voice’s ${times(yours)}.`
      : 'She never took your advice over the other voice’s.',
    both ? `You and the other voice wanted the same thing ${times(both)}.` : '',
    other,
  ]
    .filter(Boolean)
    .join(' ');
}

/** Saturday's account of the two voices. A level end says who moved to make it level. */
export function trustStory(hands: Final['hands'], followed: string) {
  const ahead = (h: { you: number; pull: number }) =>
    h.pull - h.you > 0.04 ? 'pull' : h.you - h.pull > 0.04 ? 'you' : 'level';
  const before = ahead(hands.start);
  const now = ahead(hands.end);
  const more = (who: 'pull' | 'you') =>
    who === 'pull'
      ? 'she trusted the other voice more than you'
      : 'she trusted you more than the other voice';
  const monday =
    before === 'level'
      ? 'On Monday evening, neither voice was ahead with her.'
      : `On Monday evening, ${more(before)}.`;
  const gained = hands.end.you - hands.start.you;
  const lost = hands.end.pull - hands.start.pull;
  /** How much the lead of whoever was ahead has grown since Monday. */
  const lead = before === 'pull' ? lost - gained : gained - lost;
  const saturday =
    now !== 'level'
      ? now === before
        ? `By Saturday, she still did${lead < -0.01 ? ', but by less' : lead > 0.01 ? ', and by more' : ''}.`
        : `By Saturday, ${more(now)}.`
      : before === 'pull'
        ? gained >= -lost
          ? 'By Saturday, you had caught up.'
          : 'By Saturday, it had lost its lead.'
        : before === 'you'
          ? 'By Saturday, the other voice had caught up.'
          : 'By Saturday, that had not changed.';
  return { followed, monday, saturday, change: trustChangeWords(hands) };
}

/** Who a name is, said once in plain words. The stored scene stays exact for replay. */
const FIRST_MENTION: [string, string][] = [
  ['Murat', 'Murat, her supervisor at the delivery depot,'],
  ['Aylin', 'Aylin, her sister,'],
  ['Ece', 'Ece, a new driver at the depot,'],
];

function depotWords(text: string): string {
  return choiceWords(text)
    .replace('The board is black', 'The delivery board won’t turn on')
    .replace('The board came on', 'The delivery board came on')
    .replace('Wrong bay.', 'Wrong loading bay.')
    .replace('the wrong bay.', 'the wrong loading bay.')
    .replace(
      'Read off the board alone, the instruction would send a van to the wrong loading bay.',
      'If they go by the board, the driver will take the van to the wrong loading bay.',
    )
    .replace('this late slip', 'this slip for a late parcel')
    .replace('handover sheet for the loading floor', 'list of parcels for the next shift');
}

function renewalWords(text: string): string {
  return text
    .replace(
      'The renewal is for one year. The signed copy is due back Friday at 17:00.',
      '“Another year. I’ve got till five on Friday to sign it and take it back,” she thinks.',
    )
    .replace(' Other terms are not shown here. The consequences are unknown.', '');
}

function boardOnFirstMention(s: GameState, text: string, at: number): string {
  if (
    !text.includes('delivery board') ||
    s.log.some(
      (line) =>
        line.at < at &&
        (line.who === 'scene' || line.who === 'narrator') &&
        line.text.includes('delivery board'),
    )
  )
    return text;
  return text.replace(
    /\bdelivery board\b/u,
    'delivery board (the screen where she assigns parcels to drivers)',
  );
}

/** Glosses a name in the first scene that mentions it; later scenes read as written. */
export function sceneWords(s: GameState, text: string, at: number): string {
  let out = noteWords(depotWords(renewalWords(text)))
    .replace(
      'The unfinished shelf is in the corner.',
      'The shelf she started building is in pieces in the corner.',
    )
    .replace('The day got this far without you.', 'Most of Dilan’s shift is over.')
    .replace(' Her family appears in alphabetical order.', '')
    .replace('a letter about renewing her tenancy', 'a letter about renewing her lease')
    .replace('A letter about renewing her tenancy', 'A letter about renewing her lease')
    .replace(
      'She promised Mum twenty minutes of her attention each evening this week.',
      'She set aside twenty minutes each evening to talk to Mum.',
    )
    .replace('Dilan promised Mum twenty minutes.', 'Dilan set aside twenty minutes for their call.')
    .replace(
      'Dilan promised her twenty minutes, not just a hello.',
      'Dilan meant to stay on the phone for twenty minutes.',
    )
    .replace(
      'She was still talking to Mum on Saturday when the kettle finished boiling.',
      'She called Mum on Saturday after recording the note.',
    )
    .replace('Mum is bringing everything.', 'Mum is bringing dinner.')
    .replace('Mum is cutting a cake nobody asked her to bring.', 'Mum is cutting the cake.')
    .replace(
      '“Friday, you close the depot. Alone.”',
      '“Friday, you close the depot. Alone.” She’ll handle the last vans and lock up.',
    )
    .replace(
      '“It’s Friday, everybody has gone home, and a van comes back full. What do I do first?”',
      '“Say it’s Friday and a van comes back with parcels still in it. Everyone’s gone. The driver wants to go home. What do I do first?”',
    );
  const letterWasRead = s.facts.some((fact) => fact.how === 'read-letter' && fact.minute <= at);
  if (out.startsWith('Dilan has read the tenancy letter.') && letterWasRead) {
    out =
      'The lease renewal is still unsigned. “I’ve got till five on Friday to sign it and take it back,” she thinks.';
  }
  out = out.replaceAll('tenancy letter', 'lease renewal letter');
  out = boardOnFirstMention(s, out, at);
  if (!is016Text(s)) out = out.replace('returned parcels', 'parcels the drivers brought back');
  if (firstSceneOfDay(s, at)) {
    const line = morningAfter(s, at);
    // A day that starts later starts with what has been waiting since the morning.
    if (line) out = (at - DAY0) % 1440 === WAKE ? `${out} ${line}` : `${line}\n${out}`;
  }
  // Ece sits alone because of Monday's lunch. Nothing else on the page says so.
  if (completed(s, 'lunch-1:laugh'))
    out = out.replace(
      'Ece eats alone at the end of the long table.',
      'Ece eats alone at the end of the long table. She heard who laughed yesterday.',
    );
  for (const [name, gloss] of FIRST_MENTION) {
    const mention = new RegExp(`\\b${name}\\b(?=\\s)`, 'u');
    const prior = new RegExp(`\\b${name}\\b`, 'u');
    const said = s.log.some((line) => line.who === 'scene' && line.at < at && prior.test(line.text));
    if (!said && !(name === 'Ece' && out.includes('Ece, the new driver,'))) out = out.replace(mention, gloss);
  }
  return out;
}
