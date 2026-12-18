import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  accepts as callAccepts,
  apply as callApply,
  begin as callBegin,
  did as callDid,
  ready as callReady,
  HEAD,
  MIDDLING,
  type Tap,
} from '../../src/campaign/call/rules.ts';
import { CALL_TEXT, lastLines as callLast, OPEN } from '../../src/campaign/call/text.ts';
import { type Card, clockOf, dayName, PARTS_OF_MONTH, PHRASE } from '../../src/campaign/halil/cards.ts';
import { eidText, eidVersion, lastLines } from '../../src/campaign/halil/eid.ts';
import { lines } from '../../src/campaign/halil/lines.ts';
import {
  heldBefore,
  heldElsewhere,
  howItCame,
  leftBefore,
  moments,
  monthOf,
} from '../../src/campaign/halil/lookback.ts';
import { evening, opening } from '../../src/campaign/halil/pages.ts';
import {
  CLINIC,
  canLearn,
  LATE_FROM,
  readyAlone,
  THREADS,
  wouldHear,
  wouldYield,
} from '../../src/campaign/halil/rules.ts';
import { textOf } from '../../src/campaign/halil/text.ts';
import { accepts, apply, begin, type Input, partOf, type Story } from '../../src/campaign/halil/view.ts';
import { actualChoices, mostlyQuiet, speak } from './halil.ts';

const times = ['', 'once', 'twice', 'three times', 'four times', 'five times'];
const pencil = (line: string) => `The other voice: ${line}`;
const sayYou = (text: string, insisting = false) => `You${insisting ? ', insisting' : ''}: ${text}`;
const buttons = (...text: string[]) => text.map((label) => `[${label}]`).join('  ');
const readyPage = (part: number) => (part > 5 ? 'The holiday' : dayName(part));
const clockHeader = (part: number, minute: number) => `${readyPage(part)} · ${clockOf(minute)}`;
const sanitizeName = (who: string) =>
  who.replace(/^[^,]+/, (name) =>
    name === 'RIZA' ? 'Rıza' : name.charAt(0) + name.slice(1).toLocaleLowerCase('en'),
  );
const show = (raw: Parameters<typeof lines>[0]): string[] =>
  lines(raw).map((line) => {
    switch (line.kind) {
      case 'speech':
        return `${sanitizeName(line.who)}: ${line.text}`;
      case 'pencil':
        return pencil(line.text);
      case 'hers':
        return `“${line.text}”`;
      default:
        return line.text;
    }
  });

// These labels and visibility conditions follow the plain-text pages in src/ui/halil.ts.
function cardNote(story: Story, card: Card, ready: boolean): string {
  const { head } = story;
  if (ready && !Object.values(story.did).some((d) => d.ready))
    return 'Look: he has started without you. If you say it now, he does it because you said so. If you stay quiet, it is his.';
  if (ready) return '';
  const next = card.part === 5 ? 'tomorrow' : 'next time';
  const askedLate = Object.entries(story.did).some(
    ([id, d]) => Number(id.split('-')[1]) >= LATE_FROM && id !== CLINIC && !d.auto,
  );
  if (canLearn(head, card) && wouldHear(head, card) && askedLate)
    return `Say it, and it happens today. Leave it to him, and ${next} may be his.`;
  if (canLearn(head, card) && wouldHear(head, card))
    return `Say it, and he does it today because you said so. Leave it to him, and today he misses it. But ${next} he may begin by himself.`;
  if (card.part >= LATE_FROM && card.id !== CLINIC && head.stage[card.thread] === 2 && wouldHear(head, card))
    return 'He has nearly got this by himself. Say it, and it happens today, but you will have told him again.';
  if (wouldHear(head, card)) return 'He is listening.';
  if (wouldYield(head, card) && card.id !== CLINIC && heldBefore(story, card))
    return 'He did this before because you held. It has not become easier for him. You can hold again.';
  if (wouldYield(head, card))
    return card.id === 'hl-1-door'
      ? 'Said once, he would let it go by. Hold your line down to insist: he gives in, but he minds. You can do that once a day.'
      : 'A plain word won’t do it. Hold your line down to insist.';
  return head.insisted && wouldYield({ ...head, insisted: false }, card)
    ? 'A plain word won’t do it, and you have insisted once today already.'
    : 'He won’t hear this today, even if you insist.';
}

function cardPage(story: Story, card: Card): string[] {
  const { head } = story;
  const t = textOf(card.id);
  const ready = readyAlone(head, card);
  const page = [...show(t.scene(story)), pencil(t.pencil(story)), ready ? t.ready : t.waiting];
  if (head.words === 0 && head.stage[card.thread] < 3)
    return [...page, 'You have said all you can today. See what he does.', buttons('Go on')];
  if (head.stage[card.thread] === 3)
    return [...page, `“${PHRASE[card.thread]}” He says this one to himself now.`, buttons('Go on')];
  return [
    ...page,
    `Your voice · You can speak ${times[head.words]} today`,
    buttons(...t.yours),
    cardNote(story, card, ready),
    buttons(canLearn(head, card) ? 'Leave it to him' : 'Stay quiet'),
  ];
}

function afterPage(story: Story, card: Card, hadChoice: boolean): string[] {
  const t = textOf(card.id);
  const d = story.did[card.id];
  assert(d);
  const raw =
    d.outcome === 'said'
      ? t.said(story, d.wording)
      : d.outcome === 'insisted'
        ? t.insisted(story, d.wording)
        : d.outcome === 'alone'
          ? (t.alone ?? ((s) => t.said(s, 0)))(story)
          : d.outcome === 'refused'
            ? (t.refused ?? t.undone)(story, d.wording)
            : t.undone(story);
  const you =
    d.move === 'quiet'
      ? hadChoice
        ? d.left
          ? 'You leave it to him.'
          : 'You stay quiet.'
        : ''
      : sayYou(t.yours[d.wording] ?? t.yours[0], d.move === 'insist');
  const over = Object.entries(story.did).find(([, outcome]) => outcome.ready && outcome.move !== 'quiet');
  const took = over?.[0] === card.id ? 'He was about to. Now he is doing it because he was told.' : '';
  const price =
    d.outcome === 'insisted' && card.id !== CLINIC && !heldElsewhere(story, card)
      ? 'He did it because you would not let go. He trusts you a little less, and it does not become a habit.'
      : '';
  const learned = d.left
    ? `Later he thinks of it himself. It is too late for today. ${card.part === 5 ? 'Tomorrow' : 'Next time'} he may not wait for you.`
    : '';
  const remark = story.firstAlone === card.id ? pencil('Nobody told him to do that.') : '';
  const closer = d.outcome === 'alone' && t.look ? [buttons(`Look closer: ${t.look.name}`), t.look.text] : [];
  return [you, took, ...show(raw), price, learned, remark, ...closer, buttons('Go on')];
}

function ownPage(story: Story, cards: readonly Card[]): string[] {
  const page: string[] = [];
  for (const card of cards) {
    const t = textOf(card.id);
    const alone = story.did[card.id]?.outcome === 'alone';
    const raw = t.brief
      ? (alone ? t.brief.alone : t.brief.undone)(story)
      : [...t.scene(story), ...(alone ? (t.alone ?? ((s) => t.said(s, 0))) : t.undone)(story)];
    page.push(...show(raw));
    const left = leftBefore(story, card);
    if (left) page.push(`You left this to him on ${left}. Today he began by himself.`);
    if (story.firstAlone === card.id) page.push(pencil('Nobody told him to do that.'));
  }
  const spent = cards.some((card) => !story.did[card.id]?.ready);
  const own = cards.some((card) => story.did[card.id]?.ready);
  if (!cards.some(({ id }) => id === 'hl-4-table-b' || id === 'hl-5-call'))
    page.push(
      own
        ? spent
          ? 'You have said all you can today. Some of it he does without you.'
          : 'He did not need you for this.'
        : 'You have said all you can today.',
    );
  return [...page, buttons('Go on')];
}

function halil(policy: typeof speak): string {
  let story = begin();
  let previous: Story | undefined;
  let priorInput: Input | undefined;
  const pages: string[][] = [];
  for (;;) {
    const { step } = story;
    const part = partOf(step);
    switch (step.kind) {
      case 'open':
      case 'eid-open': {
        const date = PARTS_OF_MONTH[part - 1];
        assert(date);
        const count =
          part === 1
            ? `You are a voice in Halil’s head. There is another one, in pencil. At each moment you can say your line, or stay quiet and see what he does. You can speak ${times[date.words]} today.`
            : part > 5
              ? 'You can speak once, in the whole day.'
              : `You can speak ${times[date.words]} today.`;
        pages.push([
          readyPage(part),
          date.weekday,
          ...show(opening(story, part)),
          count,
          buttons('Begin the day'),
        ]);
        break;
      }
      case 'card':
        pages.push([clockHeader(part, step.card.minute), ...cardPage(story, step.card)]);
        break;
      case 'after':
        pages.push(afterPage(story, step.card, Boolean(previous && accepts(previous).length > 1)));
        break;
      case 'own': {
        const first = step.cards[0];
        assert(first);
        pages.push([clockHeader(part, first.minute), ...ownPage(story, step.cards)]);
        break;
      }
      case 'evening':
        pages.push(['Night', `“${evening(story, part)}”`, buttons('Go on', 'Stop here')]);
        break;
      case 'eid-ask':
        pages.push([
          clockHeader(part, step.minute),
          ...show(eidText(step.thread).lead(story)),
          'Your voice · You can speak once today',
          PHRASE[step.thread],
          buttons('Say it', 'Stay quiet'),
        ]);
        break;
      case 'eid': {
        const asked = priorInput === 'say' || priorInput === 'quiet';
        const how = story.eid[step.thread] ?? 'not';
        const lead = asked
          ? [how === 'said' ? sayYou(PHRASE[step.thread]) : 'You stay quiet.']
          : [clockHeader(part, step.minute), ...show(eidText(step.thread).lead(story))];
        pages.push([...lead, ...show(eidVersion(story, step.thread, how)), buttons('Go on')]);
        break;
      }
      case 'last': {
        const mark = { you: '●', him: '○', no: '–' };
        const rows = THREADS.flatMap((thread) => [
          PHRASE[thread],
          howItCame(story, thread),
          monthOf(story, thread)
            .map((m) => mark[m])
            .join('  '),
        ]);
        const again = moments(story);
        pages.push([
          ...show(lastLines(story)),
          story.eidWordUsed ? 'Today you said one thing.' : 'Today you said nothing.',
          'His month, from the first day to the holiday',
          ...rows,
          '● you said it · ○ he did it himself · – not that time',
          ...(again.length ? ['What could go differently', ...again] : []),
          buttons('To the title page', 'Another month'),
        ]);
        return pages.map((page) => page.filter(Boolean).join('\n')).join('\n\n');
      }
    }
    previous = story;
    priorInput = policy(story, actualChoices(story));
    story = apply(story, priorInput);
  }
}

const who = {
  Dilan: ['Dilan', 'She has', 'hers'],
  Halil: ['Halil', 'He has', 'his'],
  both: ['Dilan and Halil', 'They have', 'theirs'],
} as const;

function call(tell: boolean, stay: boolean): string {
  // Both first moments are already his or hers. On the last two each can go either way.
  const before = { ...MIDDLING, door: false };
  let story = callBegin(before);
  let previous: Tap | null = null;
  const pages: string[][] = [];
  const ending = `${tell ? 'Selin is told' : 'Selin hears about a form'}. ${stay ? 'They stay on the phone' : 'They hang up'}.`;
  pages.push([ending]);
  for (;;) {
    const { step, words } = story;
    let tap: Tap = 'go';
    if (step.kind === 'open') pages.push(['A phone call', ...show(OPEN), buttons('Go on')]);
    else if (step.kind === 'card') {
      const t = CALL_TEXT[step.id];
      const [name, has, theirs] = who[HEAD[step.id]];
      const ready = callReady(before, step.id);
      const page = [
        `${name} · ${t.clock(story)}`,
        ...show(t.scene(story)),
        pencil(t.pencil),
        ready ? t.ready : t.waiting,
      ];
      if (words > 0) {
        page.push(
          words === 2 ? 'Your voice · You can say two things' : 'Your voice · You can say one more thing',
          buttons(t.yours),
          ready ? `${has} started without you. If you stay quiet, it is ${theirs}.` : '',
          buttons('Stay quiet'),
        );
      } else page.push('You have said all you can on this call.', buttons('Go on'));
      pages.push(page);
      tap = (step.id === 'true' && tell) || (step.id === 'stay' && stay) ? 'say' : 'quiet';
    } else if (step.kind === 'after') {
      const t = CALL_TEXT[step.id];
      const you = previous === 'say' ? sayYou(t.yours) : words > 0 ? 'You stay quiet.' : '';
      const outcome = story.did[step.id];
      assert(outcome);
      pages.push([you, ...show(t[outcome](story)), buttons('Go on')]);
    } else {
      assert.equal(callDid(story, 'true'), tell);
      assert.equal(callDid(story, 'stay'), stay);
      pages.push([
        ...show(callLast(story)),
        `On this call you said ${['nothing', 'one thing', 'two things'][2 - words]}.`,
        buttons('To the title page', 'Hear it again', 'Hear it the other way'),
      ]);
      return pages.map((page) => page.filter(Boolean).join('\n')).join('\n\n');
    }
    assert(callAccepts(story).includes(tap));
    story = callApply(story, tap);
    previous = tap;
  }
}

const out = process.argv[2];
assert(out, 'Pass the output directory.');
writeFileSync(join(out, 'transcript-halil-speak.txt'), `${halil(speak)}\n`);
writeFileSync(join(out, 'transcript-halil-quiet.txt'), `${halil(mostlyQuiet)}\n`);
const calls = [call(false, false), call(false, true), call(true, false), call(true, true)];
writeFileSync(
  join(out, 'transcript-call.txt'),
  `${calls.join('\n\n────────────────────────────────────\n\n')}\n`,
);
