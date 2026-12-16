/**
 * What the leader should hear about now, read from the climb (never changing it): a fresh hurt that wants the leader
 * there, why the leader has stopped on their own, and whether the day has nothing left for the player to decide.
 * Owner playtest 2026-10-18: Wren's fall at 14:31 passed as a margin line while the player pressed "lead on" ten
 * times without being told why the leader kept stopping, then watched three hours of a descent with nothing to do.
 * Covers only these three reads; the people's choices stay HF's and the host's.
 */
import {
  type ClimbState,
  canHear,
  distance,
  forkOf,
  hurtLevel,
  hurtToday,
  type MemberState,
  MOUNTAINS,
  waitingFor,
} from '../sim/climb.ts';
import { legsUp, routeName } from '../sim/mountain.ts';
import { memberOf } from '../sim/party.ts';

/** A hurt is fresh for this long (game minutes), unless the leader reaches them first. */
export const HURT_CALL_MIN = 45;

export interface HurtCall {
  who: string;
  /** Where it happened, in the map's words. */
  where: string;
  near: boolean;
  badly: boolean;
}

/** The most recent hurt (severity 0.15 or more) of someone still out, while the leader is not beside them. */
export function hurtCall(s: ClimbState): HurtCall | null {
  const m = MOUNTAINS[s.mountain];
  let best: { who: string; at: number; leg: string; severity: number } | null = null;
  for (const x of s.members) {
    if (x.homeAt !== null || distance(s, x.pos, s.leader.pos) < 40) continue;
    for (const i of x.injuries)
      if (i.severity >= 0.15 && s.minute - i.at <= HURT_CALL_MIN && (!best || i.at > best.at))
        best = { who: x.id, at: i.at, leg: i.leg, severity: i.severity };
  }
  if (!best) return null;
  const route = m?.legs.find((l) => l.id === best.leg);
  const where = route ? routeName(route) : 'the mountain';
  return {
    who: best.who,
    where,
    near: canHear(s, best.who),
    badly: hurtLevel(best.severity) === 'badly',
  };
}

export interface HelpCall {
  who: string;
  badly: boolean;
  /** They still carry their pack. */
  pack: boolean;
}

/** Someone hurt today whom the leader stands beside, until the two are going down together. */
export function helpCall(s: ClimbState): HelpCall | null {
  if (s.over) return null;
  const near = s.members
    .filter((x) => x.homeAt === null && hurtToday(x) && distance(s, x.pos, s.leader.pos) < 40)
    .filter((x) => !(x.move?.dir === 'down' && s.leader.follow === x.id))
    .map((x) => ({ who: x.id, worst: Math.max(...x.injuries.map((i) => i.severity)), pack: x.pack }))
    .sort((a, b) => b.worst - a.worst)[0];
  return near ? { who: near.who, badly: hurtLevel(near.worst) === 'badly', pack: near.pack } : null;
}

/** The hurt call until the leader sets off for that person, or that person walks down themselves: then it can wait. */
export function openHurtCall(s: ClimbState): HurtCall | null {
  const call = hurtCall(s);
  if (!call || s.leader.near === call.who || s.leader.follow === call.who) return null;
  return s.members.find((m) => m.id === call.who)?.move?.dir === 'down' ? null : call;
}

/** Whom this person is going to, by their own yes, to go down together. */
function goingTo(m: MemberState): string | null {
  const yes = ['assented', 'complied'].includes(m.escortMeeting?.answer?.verdict ?? '');
  return m.escortFor ?? m.companyFor ?? (yes ? (m.escortMeeting?.with ?? null) : null);
}

/** Who is on the way to someone who asked for company. */
export function companyComing(s: ClimbState, asker: string): string | null {
  return s.members.find((m) => m.homeAt === null && goingTo(m) === asker)?.id ?? null;
}

/**
 * People who asked for company and have no answer yet: nobody is coming, they are not going to somebody
 * themselves, the leader is not on the way to them, and they did not agree to wait. While the leader is on the way to someone, a call from out of earshot can wait too.
 */
export function openAsks(s: ClimbState): MemberState[] {
  // The leader walking down is the answer to everyone: the whole party is going home.
  if (s.leader.move?.dir === 'down' && !s.leader.near && !s.leader.follow) return [];
  return s.members
    .filter((m) => {
      const asked = m.asks;
      if (!asked || m.homeAt !== null || m.move?.dir === 'down' || goingTo(m) || companyComing(s, m.id))
        return false;
      // You asked, and the answer was "later". There is nothing more to answer for a while.
      const later = s.lines.findLast((l) => {
        const sent = l.input >= 0 ? s.inputs[l.input] : undefined;
        if (sent?.t !== 'say') return false;
        if (l.who === m.id) return ['wait', 'rest', 'climb'].includes(sent.act);
        return ['escort', 'escort-reach'].includes(sent.act) && sent.with === m.id && l.who === sent.to;
      });
      if (later?.verdict === 'deferred' && later.at >= asked.at && s.minute - later.at < 30) return false;
      const toward = s.leader.near ?? (s.leader.follow === 'party' ? null : s.leader.follow);
      if (toward && (toward === m.id || !canHear(s, m.id))) return false;
      const said = s.lines.findLast((l) => l.who === m.id && l.input >= 0 && l.at >= asked.at);
      const request = said && ['assented', 'complied'].includes(said.verdict) ? s.inputs[said.input] : null;
      return !(request?.t === 'say' && ['wait', 'rest', 'climb'].includes(request.act));
    })
    .sort((a, b) => (a.asks?.at ?? 0) - (b.asks?.at ?? 0));
}

/** Everyone with an open question about going down, in one sentence. */
export function askingWords(s: ClimbState): string {
  const asks = openAsks(s);
  const out = s.members.filter((m) => m.homeAt === null).length;
  if (!asks.length) return '';
  if (asks.length > 2 && asks.length === out) return 'Everyone wants to go down.';
  return `${names(asks.map((m) => m.id))} ${asks.length > 1 ? 'want' : 'wants'} to go down.`;
}

/** A halt that asks something of the player. Waiting for people to catch up ends by itself, so it is not one. */
export function haltCall(s: ClimbState): string | null {
  return waitingFor(s).length ? null : haltReason(s);
}

/** The route above where the leader stands, if a rope can still be secured on it. */
export function ropeHere(s: ClimbState) {
  const m = MOUNTAINS[s.mountain];
  const L = s.leader;
  if (!m || !L.pos.place || L.move || L.fixing) return undefined;
  return legsUp(m, L.pos.place).find((l) => l.fixable && !s.fixed.includes(l.id));
}

/** Why the leader is standing still, when it was not the player's own "stop". Null while walking or at the hut. */
export function haltReason(s: ClimbState): string | null {
  const m = MOUNTAINS[s.mountain];
  const L = s.leader;
  if (!m || s.over) return null;
  const waiting = waitingFor(s);
  if (waiting.length > 0)
    return `You are waiting for ${names(waiting)} to catch up. Tap lead on to go without them.`;
  if (L.move || L.follow || L.fixing || L.scouting || !L.pos.place) return null;
  if (L.pos.place === m.hut && L.path.length === 0) return null;
  const last = [...s.inputs].reverse().find((i) => i.t === 'lead');
  if (last?.t === 'lead' && last.dir === 'stop') return null;
  // Someone badly hurt beside you comes before the route.
  const help = helpCall(s);
  if (help?.badly && s.members.find((x) => x.id === help.who)?.move?.dir !== 'down')
    return `${memberOf(help.who).name} is badly hurt, and you are beside ${memberOf(help.who).they === 'she' ? 'her' : 'him'}.`;
  if (L.pos.place === m.summit) return 'You are at the summit. Lead them down when you are ready.';
  if (L.turnedAt !== null) return null;
  const ups = legsUp(m, L.pos.place);
  if (forkOf(m) === L.pos.place && ups.length > 1)
    return 'The path splits here. Tap Lead on to choose a route.';
  const fixable = ropeHere(s);
  if (fixable)
    return `You stopped below ${routeName(fixable)}. You can secure a rope here for others to use, or lead on.`;
  const secured = ups.find((l) => s.fixed.includes(l.id));
  if (secured) return `The rope on ${routeName(secured)} is secure. Lead on when you are ready.`;
  const out = s.members.filter((x) => x.homeAt === null);
  if (out.length > 0 && !out.some((x) => canHear(s, x.id))) {
    return `You are standing still, and nobody can hear you. ${names(out.map((x) => x.id))} ${out.length === 1 ? 'is' : 'are'} too far away.`;
  }
  return null;
}

/**
 * Nothing left to decide: the leader and everyone still out have turned for home, and nobody is asking for company
 * or freshly hurt. The player may then walk the rest of the day quickly.
 */
export function onlyWalkingLeft(s: ClimbState): boolean {
  if (s.over || s.leader.turnedAt === null || s.leader.follow) return false;
  if (s.leader.move && s.leader.move.dir !== 'down') return false;
  if (s.members.some((x) => x.homeAt === null && x.turnedAt === null)) return false;
  if (s.members.some((x) => x.asks && x.homeAt === null)) return false;
  return hurtCall(s) === null;
}

const names = (ids: string[]): string => {
  const n = ids.map((id) => memberOf(id).name);
  return n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : (n[0] ?? '');
};

export interface PromiseDue {
  hour: number;
  near: string[];
  far: string[];
}

/**
 * The promised hour has come and the leader has not turned yet: for an hour after it, who can hear the call and who
 * cannot. Late playtest 2026-10-18: "When my promised hour arrives … show clearly who heard me and who didn't."
 */
export function promiseDue(s: ClimbState): PromiseDue | null {
  const pr = s.promise;
  // Not the leader's turnedAt: walking back to the party also sets it. Heading down is what answers the hour.
  if (pr?.status !== 'open' || s.over || s.leader.move?.dir === 'down') return null;
  const from = s.day * 1440 + pr.hour * 60;
  if (s.minute < from || s.minute > from + 60) return null;
  if (s.leader.turnedAt !== null && s.leader.turnedAt >= from) return null;
  // To lead on after the hour is an answer too.
  if (s.inputs.some((i) => i.t === 'lead' && i.dir === 'up' && i.at > from && i.at <= s.minute)) return null;
  const out = s.members.filter((x) => x.homeAt === null);
  return {
    hour: pr.hour,
    near: out.filter((x) => canHear(s, x.id)).map((x) => x.id),
    far: out.filter((x) => !canHear(s, x.id)).map((x) => x.id),
  };
}

export const namesOf = (ids: string[]): string => names(ids);
