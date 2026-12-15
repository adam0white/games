import { exportRun, forkRun, readRunHistory } from '@adam0white/human-framework';
import { describe, expect, it } from 'vitest';
import { dayStart, LABEL } from '../src/sim/dilan-content.ts';
import {
  hasPlaytestCorrections,
  hasStoryCorrections,
  hasWillingness,
  isCanonicalEdition,
  isHf4Edition,
  isOutcomesEdition,
  isThreeWeekEdition,
  sourceRules,
  usesWeekTwoPromises,
} from '../src/sim/edition.ts';
import { callFacts } from '../src/sim/facts.ts';
import { cardView, ctxOf, newGame, queueInput, runToCard, trustOf } from '../src/sim/game.ts';
import { momentById } from '../src/sim/moments.ts';
import type { GameState } from '../src/sim/types.ts';
import { weekTwoThreads } from '../src/sim/week2.ts';

it('keeps every old edition predicate answer and assigns each new campaign its inherited corrections', () => {
  const accepted = [
    '0.10.0',
    '0.10.1',
    '0.10.2',
    '0.10.3',
    '0.10.4',
    '0.10.5',
    '0.10.6',
    '0.10.7',
    '0.10.8',
    '0.11.0',
    '0.11.1',
    '0.11.2',
  ];
  const newEditions = ['0.11.0', '0.11.1', '0.11.2'];
  const three = ['0.10.1', '0.10.4', '0.10.7', '0.11.1'];
  const outcomes = ['0.10.2', '0.10.5', '0.10.8', '0.11.2'];
  const canonical = ['0.10.0', '0.10.3', '0.10.6', '0.11.0'];
  const playtest = ['0.10.6', '0.10.7', '0.10.8', ...newEditions];
  const story = ['0.10.3', '0.10.4', '0.10.5', ...playtest];
  for (const version of [...accepted, '0.9.2', '0.10.9', '0.11.3', 'toString']) {
    expect(isHf4Edition(version), version).toBe(accepted.includes(version));
    expect(isThreeWeekEdition(version), version).toBe(three.includes(version));
    expect(isOutcomesEdition(version), version).toBe(outcomes.includes(version));
    expect(isCanonicalEdition(version), version).toBe(canonical.includes(version));
    expect(hasPlaytestCorrections(version), version).toBe(playtest.includes(version));
    expect(hasStoryCorrections(version), version).toBe(story.includes(version));
    expect(usesWeekTwoPromises(version), version).toBe([...canonical, ...playtest].includes(version));
    expect(hasWillingness(version), version).toBe(newEditions.includes(version));
    if (accepted.includes(version)) expect(sourceRules(version)).toBe('0.10.0');
    else expect(() => sourceRules(version)).toThrow(/older rules/);
  }
});

function cloneLive(s: GameState): GameState {
  const { hf, ...host } = s;
  const { run, ...bridge } = hf;
  return { ...structuredClone(host), hf: { ...structuredClone(bridge), run: forkRun(run) } };
}

function firstOption(s: GameState) {
  const view = cardView(s);
  const option = view?.options.find((item) => !item.isPull);
  if (!view || !option) throw Error('An open card with at least one option in your voice is required.');
  return { view, option };
}

function latestAdvice(s: GameState, moment: string) {
  const input = readRunHistory(exportRun(s.hf.run))
    .flatMap((turn) => turn.inputs)
    .find((i) => i.id === `${moment}:you`);
  return input?.kind === 'suggestion.received' && input.payload.received.kind === 'ordinary'
    ? input.payload.received.suggestion
    : undefined;
}

it('never sends a hold at lower strength than the matching tap, and sends only two holds a day', () => {
  const s = newGame(1000);
  for (let turn = 0; turn < 4; turn++) {
    runToCard(s);
    const { view, option } = firstOption(s);
    const plain = cloneLive(s);
    queueInput(plain, { kind: 'say', option: option.id });
    const tap = latestAdvice(plain, view.id);
    queueInput(s, { kind: 'say', option: option.id, insist: true });
    const held = latestAdvice(s, view.id);
    expect(view.holdsLeft).toBe(Math.max(0, 2 - turn));
    expect(held?.strength).toBeGreaterThanOrEqual(tap?.strength ?? Infinity);
    expect(held?.insist === true).toBe(turn < 2);
    expect(s.answer?.insisted).toBe(turn < 2);
  }
}, 90_000);

describe('a completed first week under 0.11', () => {
  it('leaves a workable suggestion every day after a Monday spent holding', () => {
    const s = newGame(1000);
    const heard = new Set<number>();
    for (let turn = 0; turn < 90 && s.phase !== 'end'; turn++) {
      if (s.phase === 'evening') queueInput(s, { kind: 'next' });
      runToCard(s);
      if (!s.card) continue;
      const { option } = firstOption(s);
      queueInput(s, { kind: 'say', option: option.id, insist: s.day === 1 });
      if (s.answer?.verdict === 'assented' || s.answer?.verdict === 'complied') heard.add(s.day);
    }
    expect(s.phase).toBe('end');
    expect([...heard]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(trustOf(s, 'you')).toBeGreaterThan(0.47);
  }, 180_000);

  it('keeps the Wednesday kitchen call in later pages and counts only completed facts', () => {
    const s = newGame(17);
    for (let turn = 0; turn < 90 && s.phase !== 'end'; turn++) {
      if (s.phase === 'evening') queueInput(s, { kind: 'next' });
      runToCard(s);
      if (!s.card) continue;
      queueInput(s, s.card.moment === 'note-3' ? { kind: 'say', option: 'call' } : { kind: 'quiet' });
    }
    expect(s.phase).toBe('end');
    const call = callFacts(s).find((fact) => fact.id === 'note-3:call');
    expect(call).toMatchObject({ day: 3, who: 'dilan', how: 'call-mum' });
    expect(call?.minute).toBeLessThan(dayStart(3) + 17 * 60 + 30);
    const wednesday = s.pages.find((page) => page.day === 3);
    expect(wednesday?.kept).toContain(LABEL.mum);
    expect(wednesday?.missed).not.toContain(LABEL.mum);
    const later = s.pages
      .filter((page) => page.day >= 3)
      .flatMap((page) => [page.review, page.herLine, page.aboutYou]);
    expect(
      [
        s.final?.note,
        ...later,
        ...s.log.filter((line) => line.at >= dayStart(3)).map((line) => line.text),
      ].join('\n'),
    ).not.toMatch(
      /I know I didn’t call\. |never rang Mum|never called Mum|I didn’t make time to talk to Mum.{0,80}Wednesday/u,
    );
    expect(s.final?.note).toContain('I know I didn’t call every day');
    const lines = s.log
      .filter((line) => line.who === 'scene')
      .flatMap((line) => line.text.split('\n'))
      .filter(Boolean);
    expect(new Set(lines).size).toBe(lines.length);
    expect(s.log.some((line) => line.text.includes('because of the coffee.'))).toBe(true);
    expect(s.log.some((line) => line.text.includes('third coffee'))).toBe(false);
  }, 180_000);
});

it('uses completed calls rather than promise ticks for the week-two ending', () => {
  const s = newGame(17);
  s.day = 13;
  s.facts = [
    { id: 'mum-attention-8:listen', day: 8, minute: dayStart(8) + 1160, who: 'dilan', how: 'listen-to-mum' },
    { id: 'evening-11:own', day: 11, minute: dayStart(11) + 1160, who: 'dilan', how: 'call-mum' },
  ];
  expect(weekTwoThreads(s)).toContain('Dilan kept two of her promised calls to Mum this week.');
});

it('varies Murat’s late scenes and uses Ece’s aunt in the completed lunch', () => {
  const s = newGame(17);
  const c = ctxOf(s);
  const scenes = [1, 2, 3].map((day) => {
    const m = momentById(`late-${day}`, s.version);
    return typeof m.scene === 'function' ? m.scene({ ...c, day }) : m.scene;
  });
  expect(new Set(scenes).size).toBe(3);
  const { options } = momentById('lunch-2', s.version);
  const sit = (typeof options === 'function' ? options(c) : options).find((o) => o.id === 'sit');
  expect(typeof sit?.done === 'function' && sit.done({ ...c, day: 2 })).toContain('her aunt’s football team');
});
