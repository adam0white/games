import { callFacts } from '../sim/facts.ts';
import { ctxOf, optionsOf, replay } from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import type { Answer, GameState } from '../sim/types.ts';
import { liveRecords, type MomentRecord } from './journal.ts';
import { choiceWords, quotedWords, spokenAction } from './presentation.ts';

const nextMoment = 'When the next moment comes, try a different suggestion, or say nothing.';

/** HF groups options by advertised needs and action IDs. Her journal names the actual alternative. */
export function otherChoiceWords(record: MomentRecord): string {
  const stop = /[.!?][”"]?$/u.test(record.said?.ink.trim() ?? '') ? '' : '.';
  const lead =
    record.chosen.id === 'none'
      ? 'stayed where she was.'
      : `chose ${quotedWords(choiceWords(record.chosen.ink))}`;
  if (record.answer.verdict === 'assented' || record.answer.verdict === 'complied')
    return `${stop} She went along with it, then ${lead}`;
  return `${stop} She turned that down and ${lead}`;
}

/** Replace generic assent only; pressure, refusal and bodily limits keep their own words. */
function assentWords(a: Answer): string | undefined {
  if (
    a.insisted ||
    a.verdict !== 'assented' ||
    !/^(?:Alright[,.] I['’]ll do it\.|Fine\.)$/.test(a.says ?? '')
  )
    return a.says;
  const day = Number(a.moment.split('-').at(-1));
  const routine = a.moment.split('-')[0];
  const words: Record<string, Record<string, Readonly<Record<number, string>>>> = {
    alarm: {
      up: {
        1: 'I’ll get up before I start bargaining.',
        5: 'It’s Friday. I’ll put my feet on the floor.',
      },
      snooze: {
        1: 'I’m staying here for five more minutes.',
        5: 'It’s Friday. I want these five minutes.',
      },
    },
    slump: {
      coffee: {
        1: 'I’ll have coffee, then. The delivery board still shows late deliveries.',
      },
      walk: {
        1: 'I’ll drink some water, then go outside for a minute.',
      },
    },
    bus: {
      scroll: {
        1: 'I’m opening the videos.',
        2: 'I want something easy to watch on the ride home.',
        5: 'It’s Friday. I want the bus ride to myself.',
      },
      text: {
        1: 'I’ll text Mum and promise to call tomorrow.',
        2: 'I’ll send a message, then. I’m not calling now.',
        5: 'I’m texting her before the weekend.',
      },
      call: {
        1: 'I have ten minutes. I can call Mum.',
        2: 'I’m calling her before I open anything else.',
        5: 'I’ll call Mum first. The videos can wait.',
      },
    },
    mum: {
      call: { 4: 'I’ll talk to her now. The shelf can wait.' },
      scroll: { 4: 'Not tonight. I was with her yesterday.' },
      text: { 4: 'I’ll send her something, so she knows.' },
    },
    bed: {
      write: {
        1: 'I’ll get the notebook out.',
        2: 'I’ll write a few lines before I sleep.',
        4: 'Yes, I’ll write it down while I remember.',
      },
      scroll: {
        1: 'I’ll watch one video. I’m not ready for sleep.',
        2: 'I’m keeping the phone a little longer.',
        4: 'I’ll watch a video before I turn out the light.',
      },
      sleep: {
        1: 'I’ll put the phone down. I’m done for tonight.',
        2: 'Yes, I’ll turn out the light.',
        4: 'I’ll stop looking at the screen. I’m going to sleep.',
      },
    },
  };
  const routineWords = words[routine ?? '']?.[a.chosen];
  if (routineWords?.[day]) return routineWords[day];
  if (a.moment === 'note-1' && a.chosen === 'reply')
    return 'I’ll tell Aylin I’ll call Mum tonight on the bus.';
  return a.says;
}

const COMPLIED_WORDS = [
  'All right. I heard you the first time.',
  'You can let go now. I’m doing it.',
  'I’ll do it. I wish you’d asked once.',
  'Give me a second. I need to do it myself.',
  'Fine. Let me finish it in my own time.',
  'I’m going. Let me get there on my own.',
];

function compliedWords(s: GameState, a: Answer): string | undefined {
  const earlier = liveRecords(s).filter(
    (r) =>
      r.answer.at < a.at &&
      r.insisted &&
      r.answer.verdict === 'complied' &&
      r.answer.said === r.answer.chosen,
  );
  return COMPLIED_WORDS[earlier.length % COMPLIED_WORDS.length];
}

const inputIndex = (s: GameState, a: Answer) =>
  s.inputs.findLastIndex((input) => input.kind === 'say' && input.at === a.at && input.option === a.said);

/**
 * What she chose and what held just before. The journal's running replay already has it. A state whose card did not
 * come from its own inputs has no journal record, so rebuild that moment.
 */
function decisionOf(s: GameState, a: Answer, index: number) {
  const record = liveRecords(s).find((r) => r.moment === a.moment && r.answer.at === a.at);
  if (record)
    return record.chosenLabel && record.before
      ? { chosen: { action: record.chosenAction, label: record.chosenLabel }, before: record.before }
      : null;
  const before = replay(s.seed, s.inputs.slice(0, index), a.at, s.version, s.castChapter, s.plainEnglish);
  const chosen = optionsOf(before, momentById(a.moment)).find((o) => o.id === a.chosen);
  if (!chosen) return null;
  const c = ctxOf(before);
  return {
    chosen,
    before: {
      tired: c.tired,
      missedMum: c.missedMum,
      calledToday: callFacts(before).some((fact) => fact.day === before.day),
    },
  };
}

/** She turns the same advice down on most days. She should not say it in the same words. */
const NOT_YET: Readonly<Record<number, string>> = {
  1: 'I don’t want the day to be over yet.',
  2: 'I haven’t had ten minutes to myself today.',
  4: 'I’m not ready to think about today.',
};

/** Her reply plus a way forward. Reconstruct the decision without changing the run or its export. */
export function replyWords(s: GameState, a: Answer): string | undefined {
  if (!a.said) return a.says;
  if (a.said === a.chosen) return a.verdict === 'complied' ? compliedWords(s, a) : assentWords(a);
  if (a.insisted && a.says) return a.says;

  const index = inputIndex(s, a);
  if (index < 0) return [a.says, `Let me choose this time. ${nextMoment}`].filter(Boolean).join(' ');
  const decision = decisionOf(s, a, index);
  if (!decision) return a.says;
  const { chosen, before: c } = decision;
  const reason = a.moment.startsWith('alarm-')
    ? chosen.action === 'get-up'
      ? 'The alarm has already gone.'
      : c.tired
        ? 'I’m still tired.'
        : 'I’m not ready to face the morning.'
    : a.moment === 'ece-13'
      ? chosen.action === 'answer-ece'
        ? 'Ece can try Monday on her own.'
        : chosen.action === 'offer-practice'
          ? 'A few more minutes together might help.'
          : 'I’ve read her message. It can wait.'
      : a.moment.startsWith('ece-')
        ? 'Ece caught me in the middle of work.'
        : a.moment.startsWith('lunch-')
          ? a.said === 'defend'
            ? 'Speaking up for Ece means facing the whole table.'
            : a.moment === 'lunch-2'
              ? chosen.action === 'eat-desk'
                ? 'The deliveries still need routing.'
                : 'Ece has made room for me.'
              : a.moment === 'lunch-1'
                ? 'Murat has the whole table laughing.'
                : chosen.action === 'plan-bowl'
                  ? 'I want to go with them tonight.'
                  : 'I want tonight to myself.'
          : a.moment.startsWith('bus-') || a.moment === 'mum-4'
            ? chosen.action === 'call-mum'
              ? 'Mum’s message is waiting.'
              : c.calledToday
                ? undefined
                : 'Mum’s call will have to wait.'
            : a.moment.startsWith('slump-')
              ? c.tired
                ? 'I need to get through this afternoon.'
                : 'I want something easy this afternoon.'
              : a.moment.startsWith('bed-')
                ? chosen.action === 'watch' || chosen.action === 'scroll'
                  ? (NOT_YET[Number(a.moment.split('-').at(-1))] ?? NOT_YET[1])
                  : chosen.action === 'write'
                    ? 'The notebook is right beside me.'
                    : 'I need sleep.'
                : a.moment.startsWith('note-')
                  ? `I haven’t got an answer for ${a.moment === 'note-3' && c.missedMum >= 2 ? 'Mum' : 'Aylin'} yet.`
                  : undefined;
  if (reason) return `${reason} I’m going to ${spokenAction(chosen.label)}.`;
  if (a.verdict === 'deferred') return `I’m going to ${spokenAction(chosen.label)}.`;
  if (a.verdict === 'modified') return `I’m going to ${spokenAction(chosen.label)} instead.`;
  return a.says;
}
