/** Three scripted leaders for counting how a season goes: a careful one, a bold one, and one who does what the game teaches. */
import {
  type ClimbState,
  canHear,
  distance,
  hurtLevel,
  hurtToday,
  MOUNTAINS,
  memberState,
  type NewInput,
  personOf,
  queueInput,
  step,
  stillHurt,
} from '../src/sim/climb.ts';
import { readPerson } from '../src/sim/hf4.ts';
import { playScripted } from './script.ts';

export type Plan = 'careful' | 'bold' | 'taught';

export function playPlan(
  s: ClimbState,
  plan: Plan,
  turnAt?: number,
  each?: (s: ClimbState) => void,
): ClimbState {
  if (plan === 'careful')
    return playScripted(s, {
      turnAt: turnAt ?? 12 * 60,
      careful: true,
      force: 'ask',
      ...(each ? { extra: each } : {}),
    });
  if (plan === 'bold')
    return playScripted(s, { turnAt: turnAt ?? 15 * 60, force: 'urge', ...(each ? { extra: each } : {}) });
  return playTaught(s, turnAt ?? 13 * 60, each);
}

const PAIRS = [
  ['tamar', 'nell'],
  ['oskar', 'wren'],
] as const;

/**
 * Leaves anybody still badly hurt at the hut, promises a time to turn back, ties two pairs, secures a rope on every
 * stretch that takes one, rests and feeds the tired where the party stops, keeps to the ridge, answers whoever wants
 * to go down, and turns everybody round when somebody is badly hurt. It uses only what a player can see and ask for.
 */
export function playTaught(s: ClimbState, turnAt: number, each?: (s: ClimbState) => void): ClimbState {
  const m = MOUNTAINS[s.mountain];
  if (!m) throw new Error('no mountain');
  const say = (to: string, act: 'climb' | 'descend' | 'rest' | 'eat' | 'rope' | 'escort', more = {}) =>
    queueInput(s, { t: 'say', to, act, force: 'ask', ...more } as NewInput);
  for (const x of stillHurt(s)) if (x.badly) queueInput(s, { t: 'stay', to: x.id });
  queueInput(s, { t: 'promise', hour: turnAt / 60 });
  queueInput(s, { t: 'lead', dir: 'up' });
  say('all', 'climb');
  const asked: Record<string, number> = {};
  /** Whether `key` was last asked `every` minutes ago or longer; asking is noted. */
  const again = (key: string, every: number) => {
    if (s.minute - (asked[key] ?? -Infinity) < every) return false;
    asked[key] = s.minute;
    return true;
  };
  while (!s.over) {
    step(s);
    each?.(s);
    const L = s.leader;
    const mod = s.minute - s.day * 1440;
    const out = s.members.filter((x) => x.homeAt === null);
    if (!out.length) continue;
    const near = out.filter((x) => canHear(s, x.id));
    const badly = out.some((x) => x.injuries.some((i) => hurtLevel(i.severity) === 'badly'));
    const climbing = out.filter((x) => x.turnedAt === null && !hurtToday(x));
    const topped = climbing.length > 0 && climbing.every((x) => x.summitAt !== null);
    if (L.turnedAt === null && L.pos.place !== 'hut' && (mod >= turnAt || badly || topped)) {
      queueInput(s, { t: 'lead', dir: 'down' });
      say('all', 'descend');
      continue;
    }
    if (L.turnedAt !== null) {
      const up = out.filter((x) => x.move?.dir !== 'down' && x.pos.place !== 'hut');
      for (const x of up) if (canHear(s, x.id) && again(`down:${x.id}`, 20)) say(x.id, 'descend');
      const far = up.find((x) => !canHear(s, x.id));
      if (far && !L.follow && again('fetch', 30)) queueInput(s, { t: 'lead', dir: 'with', who: far.id });
      else if (L.follow && L.follow !== 'party' && canHear(s, L.follow)) {
        say(L.follow, 'descend');
        queueInput(s, { t: 'lead', dir: 'down' });
      } else if (!L.move && !L.follow && L.pos.place !== 'hut') queueInput(s, { t: 'lead', dir: 'down' });
      continue;
    }
    // Somebody wants to go down: the nearest person still climbing is asked to go with them.
    for (const x of near.filter((y) => y.asks)) {
      const mate = near
        .filter((y) => y.id !== x.id && distance(s, y.pos, x.pos) < 400)
        .sort((a, b) => distance(s, a.pos, x.pos) - distance(s, b.pos, x.pos))[0];
      if (mate && again(`escort:${x.id}`, 60)) say(mate.id, 'escort', { with: x.id });
    }
    for (const [a, b] of PAIRS) {
      const [p, q] = [memberState(s, a), memberState(s, b)];
      if (p.ropedTo || q.ropedTo || p.homeAt !== null || q.homeAt !== null) continue;
      if (distance(s, p.pos, q.pos) < 40 && canHear(s, a) && canHear(s, b) && again(`rope:${a}`, 60))
        say(a, 'rope', { with: b });
    }
    // What the leader has seen of the way and the weather, the others are told once.
    for (const fact of s.known)
      if (near.some((x) => !s.told[fact]?.includes(x.id)) && again(`tell:${fact}`, 90))
        queueInput(s, { t: 'tell', fact });
    if (L.move || L.fixing || !L.pos.place) continue;
    if (L.pos.place === m.summit) {
      for (const x of near) if (x.summitAt === null && again(`climb:${x.id}`, 20)) say(x.id, 'climb');
      continue;
    }
    const here = near.filter((x) => distance(s, x.pos, L.pos) < 60);
    const tired = here.filter((x) => readPerson(personOf(s, x.id)).body.capacity < 0.55);
    const ups = m.legs.filter((l) => l.from === L.pos.place && l.kind !== 'gully');
    const lg = ups[0] ?? m.legs.find((l) => l.from === L.pos.place);
    if (lg?.fixable && !s.fixed.includes(lg.id)) {
      for (const x of here) if (again(`eat:${x.id}:${L.pos.place}`, 600) && x.rations > 0) say(x.id, 'eat');
      queueInput(s, { t: 'fix', via: lg.id });
      continue;
    }
    if (tired.length && again(`rest:${L.pos.place}`, 600)) {
      asked.until = s.minute + 20;
      for (const x of tired) say(x.id, 'rest');
    }
    if (s.minute < (asked.until ?? 0)) continue;
    queueInput(s, { t: 'lead', dir: 'up', ...(lg ? { via: lg.id } : {}) });
    say('all', 'climb', lg ? { via: lg.id } : {});
  }
  return s;
}
