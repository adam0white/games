/** Reads a played week the way a player does and lists every line that disagrees with what happened. */
import { clock } from '../src/sim/game.ts';
import type { PlayedWeek, Shown } from './played-week.ts';

const NOTE_ON_BUS = /voice note (?:is still|at the top)|sees Mum’s voice note|mentioned the voice note/u;
const isCall = (how: string, id: string) =>
  how === 'listen-to-mum' || (how === 'call-mum' && !/^(?:photos-16|bus-(?:8|9|10|11|12)):/u.test(id));

export function contradictions({ state, shown }: PlayedWeek): string[] {
  const facts = state.facts ?? [];
  const faults: string[] = [];
  const week = (day: number) => Math.floor((day - 1) / 7);
  const did = (id: string, before = Number.POSITIVE_INFINITY) =>
    facts.some((fact) => fact.id === id && fact.minute <= before);
  const calls = facts.filter((fact) => isCall(fact.how, fact.id));
  const fault = (line: Shown, why: string) =>
    faults.push(`${clock(line.at)} on day ${line.day} (${line.moment}): ${why}. “${line.text}”`);

  for (const line of shown) {
    const { text, at, day, kind } = line;
    const live = kind === 'scene' || kind === 'pull' || kind === 'option' || kind === 'result';
    const said = (words: RegExp) => words.test(text);
    if (kind === 'you') continue;

    // ---------- Mum ----------
    const calledBefore = calls.some((call) => week(call.day) === week(day) && call.minute < at);
    const noteSent = shown.some(
      (past) => past.kind === 'scene' && /^Mum sends a voice note/u.test(past.text),
    );
    if (live && (said(NOTE_ON_BUS) || said(/She said you don’t need to call/u))) {
      if (!noteSent) fault(line, 'Mum left no voice note');
      // The result of a call belongs to that call.
      const answered = calls.some(
        (call) => week(call.day) === week(day) && call.minute < (kind === 'result' ? at - 25 : at),
      );
      if (answered) fault(line, 'she has called Mum since the note');
    }
    if (said(/I know I didn’t call\. |never called Mum/u) && calledBefore) fault(line, 'she called Mum');
    if (said(/only once/u) && calls.length !== 1) fault(line, `she called Mum ${calls.length} times`);
    if (said(/You called yesterday/u) && !calls.some((call) => call.day === day - 1))
      fault(line, 'she did not call yesterday');
    if (said(/I know I (?:rang|didn’t call every day)/u) && !calledBefore)
      fault(line, 'she never called Mum');

    // ---------- coffee ----------
    const cups = facts.filter(
      (fact) => fact.how === 'coffee' && fact.day === day && fact.minute <= at,
    ).length;
    const named = /\b(second|third) coffee/u.exec(text)?.[1] as 'second' | 'third' | undefined;
    const serving = kind === 'result' || kind === 'evening' ? 0 : 1;
    if (named && cups + serving !== { second: 2, third: 3 }[named]) fault(line, `she had had ${cups} today`);
    if (
      said(/(?:because of|It was) the (?:third )?coffee|^The coffee kept/u) &&
      !facts.some((fact) => fact.how === 'coffee' && fact.day === (at % 1440 < 400 ? day - 1 : day))
    )
      fault(line, 'she had no coffee that day');

    // ---------- the lie about the ring road ----------
    const told = facts.filter(
      (fact) => /^(?:late-\d+:(?:lie|truth)|murat-2:(?:own|again))$/u.test(fact.id) && fact.minute < at,
    );
    const lieStands = /:(?:lie|again)$/u.test(told.at(-1)?.id ?? '');
    if (kind === 'scene' && said(/ring road/u) && !lieStands)
      fault(line, 'Murat has no reason to ask about the road');
    if (said(/Murat knows|Murat stopped asking/u)) fault(line, 'nothing shows that');
    if (said(/never told Murat the truth/u) && told.some((fact) => /:(?:truth|own)$/u.test(fact.id)))
      fault(line, 'she told him');

    // ---------- who is blamed for the wrong depot ----------
    const owned = ['mistake-2:own', 'ece-4:tell'].some((id) => did(id, at - 1));
    if (
      (kind === 'scene' || kind === 'pull') &&
      said(/Ece’s scanner sent|her scanner sent|apologising/u) &&
      owned
    )
      fault(line, 'she has said it was her');
    if (kind === 'pull' && said(/mistake/u) && owned) fault(line, 'there is no mistake left to hide');
    if (said(/left Ece to manage alone/u) && (did('ece-1:talk') || did('shadow-4:stay')))
      fault(line, 'she helped Ece');

    // ---------- Aylin’s birthday, the shelf, the evenings out ----------
    if (
      said(/did not make time for Aylin/u) &&
      ['truth', 'yes', 'reveal-aylin'].some((option) => did(`dinner-3:${option}`))
    )
      fault(line, 'she stayed for the birthday dinner');
    if (
      (day === 3 || day === 4) &&
      did('dinner-3:home', at) &&
      said(/full of cake|cake crumbs|is cake for|have cake for|about the cake|half the cake/u)
    )
      fault(line, 'she left before the cake');
    if (line.moment === 'bus-5' && said(/bowling/u)) fault(line, 'she is not going bowling');
    if (said(/dock again|know her now|brought a friend/u) && !did('lunch-1:outside', at - 60))
      fault(line, 'she has not eaten there before');
    if (
      said(/I finished the shelf/u) &&
      !did('shelf-5:build') &&
      !(state.cast?.encounters ?? []).some((met) => met.person === 'aylin' && met.action === 'shelf')
    )
      fault(line, 'the shelf is unfinished');
    if (said(/did your deliveries for you on Monday/u)) fault(line, 'nothing on Monday showed that');

    // ---------- mornings and nights with no card ----------
    const lateNow = did(`alarm-${day}:snooze`, at);
    if (
      (kind === 'scene' || kind === 'result') &&
      said(/still in bed|slept through|this morning’s time/u) &&
      !lateNow
    )
      fault(line, 'she got up in time');
    if (said(/next to her name again/u) && !did('alarm-3:snooze'))
      fault(line, 'it is the first time this week');
    const sleptLate = facts.some((fact) => fact.day === day - 1 && fact.how === 'coffee');
    if (said(/still awake at midnight/u) && !sleptLate) fault(line, 'nothing kept her awake');
    if (said(/got up without you|got up anyway/u) && day === 2 && did('alarm-2:snooze', at))
      fault(line, 'she slept through the alarm');
    if (said(/Dilan had heard the real one/u) && !did('early-2:wait') && !did('early-2:cough'))
      fault(line, 'she was not there for that call');
    if (said(/to bed in good time/u) && sleptLate) fault(line, 'she was awake until midnight');
    if (said(/told Mum she would ring|said eight/u) && !did('door-3:mine'))
      fault(line, 'she promised no call');
    if (said(/The phone rings. It is Mum/u) && !did('door-3:hers')) fault(line, 'Mum had no reason to ring');
    if (said(/you spoke first/u) && !did('alarm-1:up')) fault(line, 'nobody got her up on Monday');
    if (said(/she stayed in bed, and she has not/u) && !did('alarm-1:snooze'))
      fault(line, 'she got up on Monday');
    if (said(/Does she know yet/u) && (owned || !did('table-3:tell'))) fault(line, 'Aylin has not been told');

    // ---------- the clock ----------
    const stated = /^It is (\d\d:\d\d)/mu.exec(text)?.[1];
    if (kind === 'scene' && stated && stated !== clock(at)) fault(line, 'the clock says something else');
    if (kind === 'result')
      for (const [, hour, minute] of text.matchAll(/ed at (\d\d):(\d\d)/gu))
        if (Number(hour) * 60 + Number(minute) > at % 1440) fault(line, 'that has not happened yet');

    // ---------- people, and words that are not a story ----------
    if (said(/\bher son\b/u)) fault(line, 'Ece is 24 and lives with her aunt');
    if (said(/No completed reply|no reply was completed|was recorded/u))
      fault(line, 'that is a record, not a sentence');
    if (kind === 'reply' && said(/I’m going to [A-Z]/u))
      fault(line, 'a button’s label is inside her sentence');
  }
  return faults;
}
