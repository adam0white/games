import { expect, it } from 'vitest';
import { applyInput, nightEnd, stepMinute } from './night.ts';
import { fill, OWN_LINES } from './own-words.ts';
import { familyWords } from './people.ts';
import { publicFixture } from './public-fixture.ts';
import { buildFrame } from './view.ts';
import { dawnVoices } from './voices.ts';

it('grounds both parents and Ada’s guardian in their own household ties', () => {
  const s = publicFixture();
  expect(familyWords(s, 'samira')).toContain('her children, Lena and Pell');
  expect(familyWords(s, 'idris')).toContain('his children, Lena and Pell');
  expect(familyWords(s, 'kian')).toContain('his little sister, Ada');
});

it('does not repeat a previous night’s night-off account the next dawn', () => {
  const s = publicFixture();
  if (!s.duskRest) throw new Error('Missing night-off requests');
  s.duskRest.requests.kian = {
    askedAt: s.minute - 1200,
    until: s.minute - 1000,
    priorPost: null,
    status: 'returned',
    begunAt: s.minute - 1150,
    endedAt: s.minute - 1000,
    returnedAt: s.minute - 999,
  };
  expect(buildFrame(s, 0, false).watchers.find((w) => w.id === 'kian')?.duskRest?.account).toBeNull();
  s.duskRest.requests.kian.until = nightEnd(s);
  expect(buildFrame(s, 0, false).watchers.find((w) => w.id === 'kian')?.duskRest?.account).toBeTruthy();
});

it('records each lit breach with its own grain loss and keeps it for dawn', () => {
  const s = publicFixture();
  s.phase = 'dusk';
  s.nightStart = s.minute;
  s.spawns = [];
  s.grain = 6;
  expect(applyInput(s, { k: 'lantern', section: 'mill' })).toBe(true);
  expect(applyInput(s, { k: 'begin' })).toBe(true);
  const token = (id: number, section: 'west' | 'mill') => ({
    id,
    section,
    kind: 'wolf' as const,
    pos: 1,
    hp: 1,
    climb: 100,
    state: 'foot' as const,
    since: s.minute,
  });
  // A watcher at the Mill prevents lantern-only repulsion. These climbs complete before anyone can throw.
  s.place.tamar = 'mill-1';
  s.tokens = [token(1, 'mill'), token(2, 'mill'), token(3, 'west')];
  s.rng = 1;
  stepMinute(s);
  expect(s.grain).toBe(3);
  const reports = s.alerts.filter((a) => a.kind === 'in');
  expect(new Set(reports.map((a) => a.text)).size).toBe(3);
  s.minute = nightEnd(s) - 1;
  stepMinute(s);
  const mill = s.dawn?.lines.find((x) => x.section === 'mill')?.text;
  const west = s.dawn?.lines.find((x) => x.section === 'west')?.text;
  expect(mill).toContain('the mill wall');
  expect(mill).toContain('2 sacks');
  expect(west).toContain('the west wall');
  expect(west).toContain('1 sack');
});

it('does not say a watcher stayed after their actual leaving note', () => {
  // Authored accessible event history isolates narration; no actor memory or motive is manufactured.
  const s = publicFixture();
  s.notes.push(
    { minute: s.minute - 30, who: 'kian', kind: 'ran', section: 'east' },
    { minute: s.minute - 60, who: 'kian', kind: 'together', section: 'east', other: 'tamar' },
  );
  const text = dawnVoices(s).voices.find((v) => v.who === 'kian')?.text ?? '';
  expect(text).not.toContain('I stayed because');
});

it('describes witnessed fear at the actual post without inventing an attacker', () => {
  const s = publicFixture();
  s.posts.kian = 'gate-1';
  s.place.kian = 'east-1';
  s.notes.push({ minute: s.minute - 10, who: 'kian', kind: 'shaken', section: 'east' });
  const quote = dawnVoices(s).voices.find((v) => v.who === 'kian')?.text;
  expect((OWN_LINES.kian?.shaken ?? []).map((line) => `“${fill(line, { at: 'the east wall' })}”`)).toContain(
    quote,
  );
  expect(quote).not.toMatch(/Gate|Nothing happened|breathing under/);
});

it('recognizes a prior unanswered lesson request when the same pupil asks again', async () => {
  const { dayHook, settleLifeCard, FIRST_DAY, LESSON_DAY } = await import('./life.ts');
  const { DAY } = await import('./config.ts');
  const s = publicFixture((LESSON_DAY - FIRST_DAY) * DAY);
  s.phase = 'summer';
  dayHook(s)(null, LESSON_DAY - FIRST_DAY, s.minute);
  const first = s.card;
  expect(first?.kind).toBe('practise');
  if (!first) throw new Error('No actual lesson request');
  settleLifeCard(s, first, null);
  // A following-year opening carries the actual unanswered receipt, not a simulated year of life.
  const later = publicFixture((365 + LESSON_DAY - FIRST_DAY) * DAY);
  later.year = 2;
  later.phase = 'summer';
  later.chronicle = structuredClone(s.chronicle);
  dayHook(later)(null, 365 + LESSON_DAY - FIRST_DAY, later.minute);
  expect(later.card?.text).toContain('asks again');
  expect(later.card?.who).toBe(first.who);
});

it('does not count a requested post at nightfall as actual first guard work', async () => {
  const { WatchRun } = await import('./run.ts');
  const run = new WatchRun(7);
  run.input({ k: 'start' });
  expect(run.state.posts.tamar).toBeTruthy();
  expect(run.state.cast.tamar?.stood).not.toBe(true);
  run.input({ k: 'begin' });
  expect(run.state.cast.tamar?.stood).not.toBe(true);
});
