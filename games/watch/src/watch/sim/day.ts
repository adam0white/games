/**
 * The day between two nights (G3-2), summarised: at the dusk transition the watchers live 06:00 to 17:00 in one
 * go (sleep, eat, work, rest, mend the bell rope) and the dusk panel shows a line per watcher.
 *
 * Scope. The rope is mended by someone's day: each completed two hours of mending takes `ROPE_MEND_PER_HOUR × 2 ×
 * craft` wear off, and a snapped rope is whole again once its wear is below 1. A quick knot at dawn takes
 * `ROPE_DAWN_MEND` off whatever happens. Wounds are dressed in the village (tended once). Newcomers arrive at dusk.
 * Not covered: the fair, trade, seasons and years (G3-3).
 */

import type { SimEvent } from './actor.ts';
import { observeAct, skillLevel, tend } from './actor-effects.ts';
import { DAY, DUSK_START, NIGHTFALL, ROPE_DAWN_MEND, ROPE_MEND_PER_HOUR, type WatcherId } from './config.ts';
import { readDeaths } from './life.ts';
import { presentIds, stepPeople } from './night.ts';
import { arrive, isWatcher, nameOf, personOf, villager } from './people.ts';
import { keepWorks } from './remember.ts';
import { attempt, lived } from './rough-day.ts';
import type { DaySummary, WatchState } from './state.ts';

export function resetDawnWatch(s: WatchState): void {
  s.called = { west: false, gate: false, mill: false, east: false };
  s.rope.wear = Math.max(0, s.rope.wear - ROPE_DAWN_MEND);
}

export function finishRopeRepairs(s: WatchState): void {
  if (s.rope.snapped && s.rope.wear < 1) s.rope.snapped = false;
  if (s.rope.wear >= 1) s.rope = { wear: 1, snapped: true };
}

/**
 * Lives the day and opens the next dusk, for the 'toDusk' input. It pauses after each hour and tells what
 * people did in it, so a page can show the day passing.
 */
export function* dayHours(s: WatchState): Generator<SimEvent[], void> {
  const day = Math.floor(s.minute / DAY);
  const dusk = day * DAY + DUSK_START;
  const ropeBefore = s.rope.snapped ? 1 : s.rope.wear;
  s.dawn = null;
  s.alerts = [];
  s.slowUntil = -1;
  s.commands = {};
  for (const [id, post] of Object.entries(s.letGo)) {
    const w = id as WatcherId;
    if (post && s.posts[w] === null && !Object.values(s.posts).includes(post)) s.posts[w] = post;
  }
  s.letGo = {};
  resetDawnWatch(s);
  for (const p of s.community.people) tend(p);

  let slept: Partial<Record<WatcherId, number>> = {};
  let mended: Partial<Record<WatcherId, number>> = {};
  let worked: Partial<Record<WatcherId, number>> = {};
  const rough = s.roughDays?.length ?? 0;
  yield* lived(s, dusk, function* () {
    // Step in hours so the world's clock follows the day.
    for (let t = Math.min(dusk, s.minute + 60); ; t = Math.min(dusk, t + 60)) {
      s.minute = t;
      const events = stepPeople(s, t);
      for (const e of events) {
        const id = e.personId as WatcherId;
        if (e.kind === 'finish' && e.action === 'sleep' && e.status === 'completed')
          slept[id] = (slept[id] ?? 0) + (e.duration ?? 0) / 60;
        if (e.kind === 'finish' && e.action === 'work' && e.status === 'completed')
          worked[id] = (worked[id] ?? 0) + (e.duration ?? 0) / 60;
        if (e.kind === 'finish' && e.action === 'mend' && e.status === 'completed') {
          const p = personOf(s, id);
          const craft = p ? skillLevel(p, 'craft') : 0.3;
          s.rope.wear = Math.max(0, s.rope.wear - ((ROPE_MEND_PER_HOUR * (e.duration ?? 0)) / 60) * craft);
          mended[id] = (mended[id] ?? 0) + (e.duration ?? 0) / 60;
        }
      }
      keepWorks(s, events);
      readDeaths(s, events);
      if (t >= dusk) break;
      yield events;
    }
  });
  // Nothing is said of a day that was not lived as days are.
  const plain = (s.roughDays?.length ?? 0) > rough;
  if (plain) {
    slept = {};
    mended = {};
    worked = {};
  }
  finishRopeRepairs(s);

  const lines: DaySummary['lines'] = [];
  for (const p of s.community.people) {
    // Of a day that passed without the people, nothing is known.
    if (!isWatcher(s, p) || (plain && s.roughDays?.at(-1)?.how === 'still')) continue;
    const id = p.id;
    const name = nameOf(s, id);
    const parts: string[] = [];
    if ((mended[id] ?? 0) > 0) parts.push('spent time mending the bell rope');
    else if ((worked[id] ?? 0) >= 4) parts.push('worked most of the day');
    if (plain) parts.push('stayed at home');
    else if ((slept[id] ?? 0) === 0) parts.push('did not finish sleeping');
    lines.push({
      who: id,
      text: parts.length > 0 ? `${name} ${parts.join(' and ')}.` : `${name} slept.`,
    });
  }
  s.night += 1;
  s.winterNight += 1;
  s.minute = dusk;
  s.nightStart = day * DAY + NIGHTFALL;
  s.phase = 'dusk';
  s.day = { night: s.night, lines, ropeBefore, ropeAfter: s.rope.snapped ? 1 : s.rope.wear };
  // If they cannot come in today, they come tomorrow.
  if (!attempt(s, () => newcomers(s)))
    for (const v of Object.values(s.cast))
      if (v.status === 'coming' && v.comes.year === s.year && v.comes.night === s.winterNight)
        v.comes.night += 1;
}

/** Those who come through the gate today, and how they are met. */
function newcomers(s: WatchState): void {
  const lines = s.day?.lines ?? [];
  const watchers = new Set(presentIds(s));
  for (const id of arrive(s)) {
    if (!presentIds(s).includes(id) || watchers.has(id)) continue;
    const usual = villager(s, id).usual;
    const taken = Object.values(s.posts).includes(usual) || !s.openPosts.includes(usual);
    s.posts[id] = taken ? null : usual;
    s.postedAt[id] = s.minute;
    lines.push({
      who: id,
      text: `${nameOf(s, id)} came through the gate today to guard the wall with you.`,
      came: true,
    });
    // An old grudge shows the moment they meet: someone turns away, and the Keeper sees it.
    for (const p of s.community.people) {
      if (p.id === id) continue;
      const tie = p.social.relationships.find((r) => r.otherId === id);
      if (!tie || tie.affection > -0.4) continue;
      const w = p.id;
      if (!isWatcher(s, p)) continue;
      lines.push({ who: w, text: `${nameOf(s, w)} turned away when ${nameOf(s, id)} came in.` });
      observeAct(s.keeper, w, { at: s.minute, clarity: 0.8, withId: id, toward: -1 });
    }
  }
}
