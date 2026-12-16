/**
 * The Sunday vote. Residents weigh what passed between them and the caretaker this week.
 * Each thing is recorded when it happens, so every reason they give points at a real event.
 * HF still makes each choice over the offers authored here.
 */
import { KAPICI, RIDS, type Rid } from './building-cast.ts';
import { raiseOpening } from './building-copy.ts';
import { type Meeting, type Memory, type RState, STORY_KINDS, type Stand } from './building-types.ts';
import { nameOf } from './building-words.ts';
import { buildingOffer } from './hf-authoring.ts';
import { chooseBuilding, interruptBuildingPerson } from './hf-game.ts';
import { type BuildingWorld, buildingDay, sayBuilding } from './hf-world.ts';
import { goodWords, memoryWords, moveWords, pronounOf, shortWords, standWords } from './vote-words.ts';

/** What each thing is worth to the resident it happened to. */
export const WEIGHTS: Record<Memory['kind'], number> = {
  'on-time': 1,
  helped: 2,
  sat: 1,
  late: -1,
  missed: -2,
  'wrong-door': -2,
  'let-down': -3,
  unsettled: -3,
  crossed: -6,
  'made-up': -5,
  comment: -2,
  gate: -2,
  'swap-seen': -2,
  'swap-found': -2,
  compared: -5,
  'false-story': -5,
  'fund-settled': 2,
  explained: 3,
};
/** Votes the caretaker needs, out of five. */
export const VOTES_NEEDED = 3;
/** They promise, or agree at the meeting, from this total up. */
export const ENOUGH = 3;
/** A promise holds until what happened after it totals this, a false story comes out, or their wish is refused. */
export const TOO_MUCH = -3;
/** At this total the promise wavers, and the Residents list says so. */
export const UNSURE = -2;
export const FAVOUR = 3;
/** An apology makes up for one complaint. It makes up for half of going against what their vote rested on. */
export const sorryFor = (kind: Memory['kind']): number =>
  kind === 'crossed' ? -WEIGHTS[kind] / 2 : -WEIGHTS[kind];
const isLie = (m: Pick<Memory, 'kind'>) =>
  m.kind === 'compared' || m.kind === 'false-story' || m.kind === 'made-up';
/** One of these ends a promise on its own, whatever else went well. */
const endsPromise = (m: Pick<Memory, 'kind'>) => isLie(m) || m.kind === 'crossed';

const person = (world: BuildingWorld, id: Rid): RState => {
  const found = world.residents.find((resident) => resident.id === id);
  if (!found) throw Error('The vote has lost its resident.');
  return found;
};
export const weigh = (memories: readonly Memory[]) => memories.reduce((sum, m) => sum + WEIGHTS[m.kind], 0);
/** The heaviest complaint, and the latest of equals. */
export const complaint = (memories: readonly Memory[]): Memory | undefined =>
  memories.reduce<Memory | undefined>(
    (worst, m) => (WEIGHTS[m.kind] < 0 && (!worst || WEIGHTS[m.kind] <= WEIGHTS[worst.kind]) ? m : worst),
    undefined,
  );
/** Something the caretaker chose to do for them. */
const isFavour = (m: Pick<Memory, 'kind'>) =>
  m.kind === 'helped' || m.kind === 'fund-settled' || m.kind === 'explained';
/** The choice they speak of: what their vote rested on first, then the latest. */
const kindness = (world: BuildingWorld, memories: readonly Memory[]) => {
  const story = (m: Memory) =>
    m.kind !== 'helped' ||
    STORY_KINDS.some((kind) => kind === world.situations?.find((entry) => entry.opensAt === m.of)?.kind);
  return memories.findLast((m) => isFavour(m) && story(m)) ?? memories.findLast(isFavour);
};
const settledFor = (memories: readonly Memory[]) => memories.findLast((m) => m.kind === 'helped');

/** What happened after this resident gave their word. */
export const sincePromise = (resident: RState): Memory[] => {
  const given = resident.answered;
  if (resident.word !== 'yes' || !given) return [];
  const all = resident.memories ?? [];
  // The answer says how much of the week it rests on. A thing in the same minute can still come after it.
  return all.slice(given.after ?? all.findLastIndex((m) => m.at <= given.at) + 1);
};
/** The weight of what came after a promise. Good work repairs a complaint, but it cannot be saved up for the next. */
const sinceWeight = (kinds: readonly Memory['kind'][]): number =>
  kinds.reduce((sum, kind) => Math.min(0, sum + WEIGHTS[kind]), 0);
/** What one more thing would do to a standing promise. The request page and the rules both ask this. */
export function promiseAfter(
  resident: RState,
  next: Memory['kind'],
): 'none' | 'kept' | 'unsure' | 'taken back' {
  if (resident.word !== 'yes') return 'none';
  const total = sinceWeight([...sincePromise(resident).map((m) => m.kind), next]);
  if (endsPromise({ kind: next }) || (WEIGHTS[next] < 0 && total <= TOO_MUCH)) return 'taken back';
  return total <= UNSURE ? 'unsure' : 'kept';
}
/** The last thing of this sort, when nothing has been settled for them since. */
const unforgiven = (resident: RState, sort: (m: Memory) => boolean): Memory | undefined => {
  const all = resident.memories ?? [];
  return all.slice(all.findLastIndex(isFavour) + 1).findLast(sort);
};
/** A lie they found out, and nothing you have settled for them since. */
export const unforgivenLie = (resident: RState): Memory | undefined => unforgiven(resident, isLie);
/** Why they would refuse whatever else went well: a lie, or a decision against what their vote rested on. */
export const standingRefusal = (resident: RState): Memory | undefined => unforgiven(resident, endsPromise);
/**
 * They have refused or taken a promise back, and one more request settled for them would not change that.
 * Returns the complaint that stands in the way. The player has already heard their answer.
 */
export const afterOneFavour = (resident: RState): Memory | undefined => {
  const memories = resident.memories ?? [];
  return resident.word === 'no' && weigh(memories) + WEIGHTS.helped < ENOUGH
    ? complaint(memories)
    : undefined;
};
/** The promise still stands, and one more bad day would end it. Good work brings it back. */
export const isWavering = (resident: RState): boolean =>
  sinceWeight(sincePromise(resident).map((m) => m.kind)) <= UNSURE;

/** Record one event for one resident. */
export function remember(world: BuildingWorld, id: Rid, memory: Omit<Memory, 'at'>, at = world.minute): void {
  const resident = person(world, id);
  const unsure = isWavering(resident);
  const then = promiseAfter(resident, memory.kind);
  resident.memories ??= [];
  resident.memories.push({ at, ...memory });
  const since = sincePromise(resident);
  if (!since.length) return;
  const last = since.at(-1);
  const why = last && endsPromise(last) ? last : complaint(since);
  if (why && then === 'taken back') {
    resident.word = 'no';
    resident.answered = { at: world.minute, why: { ...why }, tookBack: true };
    sayBuilding(
      world,
      'narrator',
      `${nameOf(id)} has taken back ${pronounOf(id)} promise for Sunday. “${memoryWords(world, id, why)}”`,
      'event',
    );
  } else if (why && !unsure && isWavering(resident))
    sayBuilding(
      world,
      'narrator',
      `${nameOf(id)} is no longer sure about Sunday. “${memoryWords(world, id, why)}”`,
      'event',
    );
  else if (unsure && !isWavering(resident))
    sayBuilding(world, 'narrator', `${nameOf(id)} is sure about Sunday again.`, 'event');
}

const verdictOffers = (id: Rid, total: number, yes: string, no: string) => [
  buildingOffer(id, 'for-caretaker', 'help', 2, {
    label: yes,
    target: KAPICI,
    tags: ['help'],
    expected: { needs: { belonging: 0.05 }, material: total, followedBy: [], provenance: [] },
  }),
  buildingOffer(id, 'against-caretaker', 'wait', 2, {
    label: no,
    expected: { needs: { safety: 0.04 }, material: 0 - total, followedBy: [], provenance: [] },
  }),
];
/** HF chooses. The week's total decides how much each side is worth. */
function decide(world: BuildingWorld, id: Rid, inFavour: boolean, reason: string): boolean {
  interruptBuildingPerson(world, id, reason);
  const choice = chooseBuilding(
    world,
    id,
    verdictOffers(id, inFavour ? 2 : -2, 'support the caretaker on Sunday', 'make no promise'),
    reason,
  );
  return choice.chosenAffordanceId === 'for-caretaker';
}

/** A resident who took a promise back gives another only after the player has done something for them since. */
export const mustEarnAgain = (resident: RState): boolean => {
  const taken = resident.answered;
  return !!taken?.tookBack && !(resident.memories ?? []).some((m) => isFavour(m) && m.at > taken.at);
};

export const TOO_EARLY = 'Ask me from Thursday. We’ll see then.';
export const EARN_AGAIN = 'I promised you once, and I took it back.';

/** The player asks for a vote, from Thursday, face to face. The caller has checked both. */
export function askForVote(world: BuildingWorld, id: Rid): void {
  const resident = person(world, id);
  if (resident.word === 'yes') {
    sayBuilding(world, id, 'I said I would. Don’t ask twice.', 'voice');
    return;
  }
  if (mustEarnAgain(resident)) {
    const why = resident.answered?.why;
    sayBuilding(
      world,
      id,
      `${EARN_AGAIN} Asking again is not enough. Settle something for me first${why && isLie(why) ? '' : ', or say sorry on Sunday'}.`,
      'voice',
    );
    return;
  }
  if (resident.answered && Math.floor(resident.answered.at / 1440) + 1 === buildingDay(world)) {
    sayBuilding(world, id, 'I gave you my answer today. Ask me another day.', 'voice');
    return;
  }
  resident.memories ??= [];
  const refusal = standingRefusal(resident);
  const yes = decide(
    world,
    id,
    !refusal && weigh(resident.memories) >= ENOUGH,
    'The resident weighs the week and answers the caretaker.',
  );
  const why = yes ? kindness(world, resident.memories) : (refusal ?? complaint(resident.memories));
  resident.word = yes ? 'yes' : 'no';
  resident.answered = {
    at: world.minute,
    after: resident.memories.length,
    ...(why ? { why: { ...why } } : {}),
  };
  resident.until = world.minute + 2;
  // They say so when you have settled something for them since, and it does not cover the week.
  const helpedSince = !yes && !!why && resident.memories.some((m) => isFavour(m) && m.at > why.at);
  sayBuilding(
    world,
    id,
    [
      raiseOpening(id, yes),
      yes ? goodWords(world, id, why) : shortWords(world, id, why),
      helpedSince
        ? 'You have settled something for me since, and I thank you. It does not make up for the week.'
        : '',
    ]
      .filter(Boolean)
      .join(' '),
    'voice',
  );
}

/** Those who are sure speak first. Whoever still makes up their mind speaks last. */
const speaksAt = (stand: Stand) =>
  stand.basis === 'unasked' ? 3 : stand.wavered ? 2 : stand.basis === 'promise' ? 0 : 1;

export function openVote(world: BuildingWorld, present: readonly Rid[]): void {
  const all = RIDS.map((who): Stand => {
    const resident = person(world, who);
    const memories = resident.memories ?? [];
    const here = present.includes(who);
    const answer = resident.answered;
    const why = answer?.why ? { why: { ...answer.why } } : {};
    if (resident.word === 'yes' && answer) {
      const doubt = isWavering(resident) ? complaint(sincePromise(resident)) : undefined;
      // What they speak of on Sunday is the week as it ended, not as it stood when they promised.
      const good = kindness(world, memories);
      return {
        who,
        vote: 'yes',
        basis: 'promise',
        since: answer.at,
        ...(doubt ? { why: { ...doubt }, wavered: true } : good ? { why: { ...good } } : {}),
        ...(here ? {} : { absent: true }),
      };
    }
    const basis = !answer ? 'unasked' : answer.tookBack ? 'took-back' : 'refused';
    if (!here) return { who, vote: 'away', basis, absent: true };
    if (answer) return { who, vote: 'no', basis, since: answer.at, ...why };
    // Nobody asked. They support the caretaker only after a request settled for them and a week without a complaint.
    const bad = complaint(memories);
    const good = kindness(world, memories);
    const yes = decide(world, who, !bad && !!good, 'The resident was not asked and weighs the week alone.');
    const reason = yes ? good : bad;
    return { who, vote: yes ? 'yes' : 'no', basis, ...(reason ? { why: { ...reason } } : {}) };
  });
  const stands = all.sort((a, b) => speaksAt(a) - speaksAt(b));
  world.meeting = { done: false, yes: 0, no: 0, raise: false, stands };
  for (const stand of stands) {
    const words = standWords(world, stand);
    if (stand.absent)
      sayBuilding(
        world,
        'narrator',
        stand.vote === 'yes'
          ? `${nameOf(stand.who)} could not come and sent a note with Mr Burak: “${words}”`
          : `${nameOf(stand.who)} did not come.`,
        'event',
      );
    else sayBuilding(world, stand.who, words, 'voice');
  }
}

export interface MeetingOption {
  move: 'ask' | 'apologise' | 'favour';
  who: Rid;
  friend?: Rid;
}
/** What the player may say before the hands go up: one thing, to one resident who is against. */
export function meetingOptions(world: BuildingWorld): MeetingOption[] {
  const { meeting } = world;
  if (world.phase !== 'sunday' || !meeting || meeting.done || !meeting.stands) return [];
  const friend = meeting.stands.find(
    (s) => s.vote === 'yes' && !s.absent && settledFor(person(world, s.who).memories ?? []),
  )?.who;
  return meeting.stands.flatMap((s): MeetingOption[] => {
    if (s.vote !== 'no') return [];
    const options: MeetingOption[] = [];
    if (s.basis === 'unasked') options.push({ move: 'ask', who: s.who });
    else if (s.why && !isLie(s.why)) options.push({ move: 'apologise', who: s.who });
    // A neighbour cannot speak for a story that the resident found out.
    if (friend && !unforgivenLie(person(world, s.who))) options.push({ move: 'favour', who: s.who, friend });
    return options;
  });
}

export function speakAtMeeting(world: BuildingWorld, kind: MeetingOption['move'], who: Rid): void {
  const option = meetingOptions(world).find((entry) => entry.move === kind && entry.who === who);
  const stand = world.meeting?.stands?.find((entry) => entry.who === who);
  if (!option || !stand || !world.meeting) throw Error('Nobody at this meeting is waiting for that.');
  const total = weigh(person(world, who).memories ?? []);
  const gain = kind === 'favour' ? FAVOUR : kind === 'apologise' && stand.why ? sorryFor(stand.why.kind) : 0;
  const worked = decide(
    world,
    who,
    total + gain >= ENOUGH,
    'The resident answers the caretaker at the meeting.',
  );
  const move = { kind, who, ...(option.friend ? { friend: option.friend } : {}), worked };
  world.meeting.move = move;
  const words = moveWords(world, move, stand);
  if (kind === 'favour') sayBuilding(world, 'narrator', words.you, 'event');
  else sayBuilding(world, KAPICI, words.you, 'voice');
  sayBuilding(world, who, words.answer, 'voice');
}

/** Each resident's hand, exactly as they said. */
export function castVotes(world: BuildingWorld): Pick<Meeting, 'yes' | 'no'> {
  const meeting = world.meeting;
  if (!meeting?.stands) throw Error('The residents have not spoken yet.');
  const count = { yes: 0, no: 0 };
  for (const stand of meeting.stands) {
    const vote = meeting.move?.worked && meeting.move.who === stand.who ? 'yes' : stand.vote;
    person(world, stand.who).vote = vote;
    if (vote === 'away') continue;
    count[vote]++;
    if (stand.absent) continue;
    interruptBuildingPerson(world, stand.who, 'The resident pauses free time for the actual meeting vote.');
    const offer = verdictOffers(stand.who, 0, 'raise a hand for the caretaker', 'keep it as it is').slice(
      vote === 'yes' ? 0 : 1,
      vote === 'yes' ? 1 : 2,
    );
    chooseBuilding(world, stand.who, offer, 'The resident votes as they said they would.');
  }
  return count;
}

/** A new week starts with a clean page. */
export function forgetWeek(world: BuildingWorld): void {
  for (const resident of world.residents) {
    delete resident.memories;
    delete resident.answered;
  }
}
