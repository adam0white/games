/** What the dawn page says and what its picture shows agree, over several nights. */

import { expect, it } from 'vitest';
import { planInputs } from '../../../test/watch/plans.ts';
import { sceneStateFrom } from '../ui/scene/adapter.ts';
import { die } from './actor-life.ts';
import { SECTION_IDS, type SectionId, theSection } from './config.ts';
import { living, readDeaths } from './life.ts';
import { catchLeaving, looksAs } from './moments.ts';
import { newGame } from './night.ts';
import { ANY_LINES, fill, OWN_LINES } from './own-words.ts';
import { WatchRun } from './run.ts';
import type { WatchState } from './state.ts';
import { buildFrame, type Frame } from './view.ts';

/** The wall someone's words end at, which is where a reader looks for them. */
function lastWall(text: string): SectionId | null {
  const found = SECTION_IDS.map((id) => ({ id, at: text.lastIndexOf(theSection(id)) })).filter(
    (x) => x.at >= 0,
  );
  return found.sort((a, b) => b.at - a.at)[0]?.id ?? null;
}
function mismatches(frame: Frame): string[] {
  const picture = sceneStateFrom(frame);
  return (frame.dawn?.voices ?? []).flatMap(({ who, text }) => {
    const said = lastWall(text);
    const at = picture.people.find((p) => p.id === who)?.at;
    if (!said || at?.kind !== 'post' || at.wall === said) return [];
    return [`${who} says "${text}" and is drawn at ${at.wall}`];
  });
}

it('draws each watcher at the wall their words end with, and counts the people there are', () => {
  let voices = 0;
  let moved = 0;
  for (const seed of [3, 7]) {
    const run = new WatchRun(seed);
    const s: WatchState = run.state;
    run.input({ k: 'start' });
    for (let night = 0; night < 2 && s.phase === 'dusk'; night++) {
      for (const input of planInputs(s, 'mismatched', false)) run.input(input);
      run.input({ k: 'begin' });
      for (let minutes = 0; minutes < 1000 && run.state.phase === 'night'; minutes++) run.step();
      const frame = buildFrame(s, 0, false);
      expect(mismatches(frame), `seed ${seed}, night ${night + 1}`).toEqual([]);
      voices += frame.dawn?.voices.length ?? 0;
      // Without the place their words end with, someone who moved in the night would be drawn at another wall.
      if (frame.dawn)
        for (const v of frame.dawn.voices)
          for (const line of [...(OWN_LINES[v.who]?.['at-dawn'] ?? []), ...(ANY_LINES['at-dawn'] ?? [])])
            for (const id of SECTION_IDS) v.text = v.text.replace(fill(line, { at: theSection(id) }), '');
      moved += mismatches(frame).length;
      const people = s.community.people.filter((p) => p.body.alive && s.cast[p.id]?.status === 'here');
      expect(living(s)).toHaveLength(people.length);
      run.input({ k: 'toDusk' });
    }
  }
  expect(voices).toBeGreaterThan(10);
  // The case that was wrong before does come up.
  expect(moved).toBeGreaterThan(0);
}, 300_000);

it('tells of a death that no event handed on, and counts one fewer', () => {
  const run = new WatchRun(7);
  const s: WatchState = run.state;
  const before = buildFrame(s, 0, false).souls;
  const someone = s.community.people.find((p) => s.cast[p.id]?.status === 'here');
  if (!someone) throw new Error('Nobody lives here.');
  die(someone);
  s.actorEvents = [];
  readDeaths(s, []);
  expect(s.cast[someone.id]?.status).toBe('dead');
  expect(s.chronicle.filter((l) => l.kind === 'death' && l.who === someone.id)).toHaveLength(1);
  readDeaths(s, [{ kind: 'died', personId: someone.id }]);
  expect(s.chronicle.filter((l) => l.kind === 'death')).toHaveLength(1);
  expect(buildFrame(s, 0, false).souls).not.toBe(before);
});

it('asks once a night whether a watcher may leave the wall', () => {
  const card = (asked: 'family' | null) => {
    const s = newGame(7);
    s.phase = 'night';
    if (asked) s.momentLog.push({ kind: asked, who: 'kian', minute: s.minute, choice: 'let' });
    catchLeaving(s, 'kian', 'go-home', 'east');
    return s.moment?.text ?? null;
  };
  expect(card(null)).toContain('Kian is climbing down');
  expect(card('family')).toBeNull();
});

it('says what the light shows of someone who leaves the wall', () => {
  const of = (signs: object) =>
    looksAs({
      life: { sex: 'female' },
      condition: { outwardSigns: { pain: 0, fear: 0, fatigue: 0, ...signs } },
    } as never);
  expect(of({ fear: 0.6, fatigue: 0.7 })).toBe(' She looks afraid and tired.');
  expect(of({})).toBe(' Nothing in her face says why. You can ask at dawn.');
});
