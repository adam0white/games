import { callFacts } from '../sim/facts.ts';
import { ctxOf, optionsOf, replay } from '../sim/game.ts';
import { momentById } from '../sim/moments.ts';
import type { Answer, GameState } from '../sim/types.ts';
import { liveRecords, type MomentRecord } from './journal.ts';
import { quotedWords, spokenAction } from './presentation.ts';

const nextMoment = 'When the next moment comes, try a different suggestion, or say nothing.';

/** HF groups options by advertised needs and action IDs. Her journal names the actual alternative. */
export function otherChoiceWords(record: MomentRecord): string {
  const stop = /[.!?][”"]?$/u.test(record.said?.ink.trim() ?? '') ? '' : '.';
  const lead =
    record.chosen.id === 'none' ? 'stayed where she was.' : `chose ${quotedWords(record.chosen.ink)}`;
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
  const words: Record<string, Record<string, string[]>> = {
    alarm: {
      up: [
        'I’ll get up before I start bargaining.',
        'Yes, I’m getting out of bed this time.',
        'I’m getting up. Leave the phone there.',
        'I’ll get up, then. The floor is cold.',
        'It’s Friday. I’ll put my feet on the floor.',
      ],
      snooze: [
        'I’m staying here for five more minutes.',
        'I’m not ready yet. I’ll wait for one more alarm.',
        'I’m pulling the cover back up.',
        'I’ll sleep for five more minutes. Then I’ll face the day.',
        'It’s Friday. I want these five minutes.',
      ],
    },
    slump: {
      coffee: [
        'I’ll have coffee, then. The delivery board still shows late deliveries.',
        'I’m putting the kettle on.',
        'I want the coffee today.',
        'I’ll have one cup before I face the delivery board again.',
        'I’ll have coffee. My shift ends in two hours.',
      ],
      walk: [
        'I’ll drink some water, then go outside for a minute.',
        'I could use some air.',
        'Yes, I’ll step away from this screen for a minute.',
        'I’m taking the water with me.',
        'I’ll take a short walk, then finish routing the last deliveries.',
      ],
    },
    bus: {
      scroll: [
        'I’m opening the videos.',
        'I want something easy to watch on the ride home.',
        'I want to look at something else.',
        'I’m scrolling until my stop.',
        'It’s Friday. I want the bus ride to myself.',
      ],
      text: [
        'I’ll text Mum and promise to call tomorrow.',
        'I’ll send a message, then. I’m not calling now.',
        'I’ll tell Mum I’ll ring tomorrow.',
        'I can send her a message from here.',
        'I’m texting her before the weekend.',
      ],
      call: [
        'I have ten minutes. I can call Mum.',
        'I’m calling her before I open anything else.',
        'Yes, I want to hear Mum.',
        'I’ll ring while I have the bus ride.',
        'I’ll call Mum first. The videos can wait.',
      ],
    },
    bed: {
      write: [
        'I’ll get the notebook out.',
        'I’ll write a few lines before I sleep.',
        'I want to put today on paper.',
        'Yes, I’ll write it down while I remember.',
        'I’ll open the notebook. I have a week to write about.',
      ],
      scroll: [
        'I’ll watch one video. I’m not ready for sleep.',
        'I’m keeping the phone a little longer.',
        'I want to watch something before sleep.',
        'I’ll watch a video before I turn out the light.',
        'It’s nearly the weekend. I’ll watch one more video.',
      ],
      sleep: [
        'I’ll put the phone down. I’m done for tonight.',
        'Yes, I’ll turn out the light.',
        'I need this night’s sleep.',
        'I’ll stop looking at the screen. I’m going to sleep.',
        'The week can wait until morning.',
      ],
    },
  };
  const routineWords = words[routine ?? '']?.[a.chosen];
  if (routineWords && day >= 1 && day <= 5) return routineWords[day - 1];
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
  const chosen = optionsOf(before, momentById(a.moment, s.version)).find((o) => o.id === a.chosen);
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
const TIRED_AFTERNOONS = [
  'I need to get through this afternoon.',
  'My eyes won’t stay open.',
  'I can’t think about water today.',
  'I’ve read one postcode three times.',
  'It’s the last afternoon of the week.',
];
const NOT_YET = [
  'I don’t want the day to be over yet.',
  'I haven’t had ten minutes to myself today.',
  'I’m too full to sit up and write.',
  'I’m not ready to think about today.',
  'It’s nearly the weekend.',
];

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
            ? `Speaking up for ${a.moment === 'lunch-4' ? 'Murat' : 'Ece'} means facing the whole table.`
            : a.moment === 'lunch-2'
              ? chosen.action === 'eat-desk'
                ? 'The deliveries still need routing.'
                : 'Ece has made room for me.'
              : a.moment === 'lunch-1'
                ? 'Murat has the whole table laughing.'
                : a.moment === 'lunch-3'
                  ? 'I have to work beside them after lunch.'
                  : a.moment === 'lunch-4'
                    ? 'Murat will hear about what I say.'
                    : chosen.action === 'plan-bowl'
                      ? 'I want to go with them tonight.'
                      : 'I want tonight to myself.'
          : a.moment.startsWith('bus-')
            ? chosen.action === 'call-mum'
              ? 'Mum’s message is waiting.'
              : c.calledToday
                ? undefined
                : 'Mum’s call will have to wait.'
            : a.moment.startsWith('slump-')
              ? c.tired
                ? (TIRED_AFTERNOONS[Number(a.moment.split('-').at(-1)) - 1] ?? TIRED_AFTERNOONS[0])
                : 'I want something easy this afternoon.'
              : a.moment.startsWith('bed-')
                ? chosen.action === 'watch' || chosen.action === 'scroll'
                  ? (NOT_YET[Number(a.moment.split('-').at(-1)) - 1] ?? NOT_YET[0])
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
