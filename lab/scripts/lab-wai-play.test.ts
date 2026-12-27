import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  actionableNames,
  answer,
  attemptDirectory,
  checkPlaytesterPrompt,
  dailyPlan,
  normalizeTapName,
  responseText,
  scheduledDirectory,
  scheduledDue,
  sweepFailure,
} from './lab-wai-play.ts';

describe('Workers AI runner response envelopes', () => {
  it('reads ordinary response and chat content, with reasoning fallback', () => {
    expect(responseText({ response: '{"op":1}' })).toBe('{"op":1}');
    expect(
      responseText({
        choices: [{ message: { content: '{"op":2}', reasoning: 'unused' } }],
      }),
    ).toBe('{"op":2}');
    expect(
      responseText({
        choices: [{ message: { content: '', reasoning: '{"op":3}' } }],
      }),
    ).toBe('{"op":3}');
    expect(() => responseText({ choices: [] })).toThrow('no text response');
  });
  it('isolates explicit attempts without moving the UTC day or accepting traversal', () => {
    const date = new Date('2026-10-24T00:40:00Z');
    const base = attemptDirectory(date);
    expect(attemptDirectory(date, '2')).toBe(`${base}/attempt-2`);
    expect(() => attemptDirectory(date, '../escape')).toThrow('Invalid attempt');
  });
});

describe('visible accessible name transport', () => {
  it('unwraps only an exact, uniquely visible role serialization', () => {
    const controls = '- button "Begin"\n- link "Help"';
    expect(actionableNames(controls)).toEqual([
      { role: 'button', name: 'Begin' },
      { role: 'link', name: 'Help' },
    ]);
    expect(normalizeTapName({ op: 'tap', name: 'button "Begin"' }, controls)).toEqual({
      op: 'tap',
      name: 'Begin',
    });
    expect(normalizeTapName({ op: 'tap', name: 'button "Begin"' }, `${controls}\n- button "Begin"`)).toEqual({
      op: 'tap',
      name: 'button "Begin"',
    });
  });
  it('preserves literal quoted names and mismatched roles', () => {
    const literal = { op: 'tap' as const, name: 'button "Begin"' };
    const controls = `- button ${JSON.stringify(literal.name)}\n- button "Begin"`;
    expect(normalizeTapName(literal, controls)).toEqual(literal);
    const quoted = { op: 'tap' as const, name: 'Say "hello"' };
    expect(normalizeTapName(quoted, `- button ${JSON.stringify(quoted.name)}`)).toEqual(quoted);
    const wrongRole = {
      op: 'tap' as const,
      role: 'link',
      name: 'button "Begin"',
    };
    expect(normalizeTapName(wrongRole, '- button "Begin"')).toEqual(wrongRole);
  });
});

it('accepts the Chicago afternoon window through 23:30 UTC across DST', () => {
  expect(scheduledDue(new Date('2026-10-23T21:00:00Z'))).toBe(true);
  expect(scheduledDue(new Date('2026-11-02T22:00:00Z'))).toBe(true);
  expect(scheduledDue(new Date('2026-10-23T21:01:00Z'))).toBe(true);
  expect(scheduledDue(new Date('2026-10-23T20:59:59Z'))).toBe(false);
  expect(scheduledDue(new Date('2026-11-02T21:59:59Z'))).toBe(false);
  expect(scheduledDue(new Date('2026-10-23T23:30:00Z'))).toBe(true);
  expect(scheduledDue(new Date('2026-10-23T23:30:01Z'))).toBe(false);
  expect(scheduledDue(new Date('2026-10-24T00:00:00Z'))).toBe(false);
  expect(scheduledDue(new Date('2026-11-03T01:00:00Z'))).toBe(false);
});

it('plans one rotating focused session and one control without repeated rounds', () => {
  const first = dailyPlan(new Date('2026-10-23T21:00:00Z'));
  const next = dailyPlan(new Date('2026-10-24T21:00:00Z'));
  expect(first.filter((s) => !s.control)).toHaveLength(1);
  expect(first.filter((s) => s.control)).toHaveLength(1);
  expect(first[0]?.game).not.toBe(next[0]?.game);
});

it('continues after only a definite local cap refusal', () => {
  expect(sweepFailure('STOP: daily neuron cap reached')).toBe('next');
  expect(sweepFailure('STOP: shared daily admission unavailable or capped; reservation retained')).toBe(
    'stop',
  );
  expect(sweepFailure('USAGE LIMIT: Workers AI HTTP 429; stop')).toBe('stop');
});

it('separates scheduled receipts from manually run receipts', () => {
  const date = new Date('2026-10-23T22:50:00Z');
  expect(scheduledDirectory(date)).toBe(`${attemptDirectory(date)}/scheduled`);
});

it('does not send attributed play record ids to the model', () => {
  const protocol = readFileSync(new URL('../docs/lab/playtester-prompt.md', import.meta.url), 'utf8');
  expect(() => checkPlaytesterPrompt(protocol)).not.toThrow();
  const sample = `r-${'a'.repeat(10)}`;
  expect(() => checkPlaytesterPrompt(`Run ${sample}.`)).toThrow('Remove play record references');
});

it('marks lab games as agent sessions without tagging external controls', () => {
  for (let day = 1; day <= 24; day++) {
    for (const entry of dailyPlan(new Date(Date.UTC(2026, 11, day)))) {
      expect(new URL(entry.url).searchParams.getAll('labRunSource')).toEqual(entry.control ? [] : ['agent']);
    }
  }
});

it('accepts nonempty reports only on a stop operation', () => {
  const stop = { op: 'log', kind: 'stop', reason: 'FINISHED', reaction: 'I made one choice.' };
  const report = (value: unknown, op: unknown = stop) => answer(JSON.stringify({ op, report: value })).report;
  for (const empty of [undefined, null, '', '  ', {}, []]) expect(report(empty)).toBeUndefined();
  expect(report(' Done ')).toBe('Done');
  expect(report({ decision: 'Wait' })).toBe('{"decision":"Wait"}');
  expect(report('Early', { op: 'wait', s: 1 })).toBeUndefined();
});
