/** What residents say about Sunday. Every claim is worded from one recorded memory of this week. */
import type { Rid } from './building-cast.ts';
import type { MeetingMove, Memory, Stand, Task } from './building-types.ts';
import { nameOf } from './building-words.ts';
import { complaint } from './hf-vote.ts';
import type { BuildingWorld } from './hf-world.ts';
import { requestMemory } from './request-words.ts';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
export const weekdayOf = (minute: number) => DAYS[Math.floor(minute / 1440) % 7] as string;
export const pronounOf = (id: Rid) => (id === 'burak' || id === 'tarik' ? 'his' : 'her');

/** One order, in the words of the resident who wanted it. */
export function workWords(task: Task, outcome: 'done' | 'late' | 'missed', day: string): string {
  if (task.kind === 'job') {
    const request = task.label
      .split('.')[0]
      ?.replace(/^./, (c) => c.toLowerCase())
      .replace(/\b(his|her)\b/g, 'my');
    const result =
      outcome === 'missed'
        ? 'It went undone.'
        : outcome === 'late'
          ? 'You did it late.'
          : 'You did it on time.';
    return `On ${day} I asked you to ${request}. ${result}`;
  }
  const delivery =
    task.kind === 'bread'
      ? 'bread'
      : task.kind === 'shopping'
        ? 'shopping'
        : task.kind === 'paper'
          ? 'newspaper'
          : 'parcel';
  if (outcome === 'missed') return `On ${day} I had no ${delivery} from you.`;
  if (task.wrongDoor) return `On ${day} ${nameOf(task.wrongDoor)} had to bring me my ${delivery}.`;
  return `On ${day} you brought my ${delivery} ${outcome === 'late' ? 'late' : 'on time'}.`;
}

export function memoryWords(world: BuildingWorld, who: Rid, memory: Memory): string {
  const day = weekdayOf(memory.at);
  const from = memory.from ? nameOf(memory.from) : '';
  switch (memory.kind) {
    case 'on-time':
    case 'late':
    case 'missed':
    case 'wrong-door': {
      const task = world.tasks.find((entry) => entry.id === memory.of);
      if (!task) throw Error('A resident remembers an order that does not exist.');
      return workWords(
        task,
        memory.kind === 'missed' ? 'missed' : memory.kind === 'on-time' ? 'done' : 'late',
        day,
      );
    }
    case 'helped':
    case 'crossed':
    case 'let-down':
    case 'unsettled': {
      const request = world.situations?.find((entry) => entry.opensAt === memory.of);
      if (!request) throw Error('A resident remembers a request that does not exist.');
      return `On ${day} ${requestMemory(request, who)}`;
    }
    case 'sat':
      return `On ${day} you sat with me for a while.`;
    case 'made-up':
      return `On ${day} you told me a story and could not say who saw it.`;
    case 'compared':
      return `On ${day} ${from} and I compared what you had told us. It did not match.`;
    case 'false-story':
      return memory.of === 1
        ? `On ${day} ${from} repeated what you said about me. It was not true.`
        : `On ${day} ${from} told me what you had said. I knew it was not true.`;
    case 'comment':
      return `On ${day} ${from} repeated what you said about me. You should have said it to me.`;
    case 'fund-settled':
      return who === 'tarik'
        ? `On ${day} you carried my message to Burak, and he spoke with me and not with the board.`
        : `On ${day} you brought me a way to pay for the pump, and nobody had to be named.`;
    case 'explained': {
      // The memory may be kept from the day of the door. The words belong to the day they were said.
      const told = world.residents
        .find((r) => r.id === who)
        ?.told.find((entry) => entry.prop === 'derya:brother' && entry.value);
      return `On ${told ? weekdayOf(told.at) : day} you told me who the man at night was.`;
    }
    case 'gate':
      return `On ${day} I found the courtyard gate open. You had left it like that.`;
    case 'swap-seen':
      return `On ${day} I saw you swap the newspapers.`;
    case 'swap-found':
      return `On ${day} there were someone else’s pencil marks on my crossword. You had swapped the papers.`;
  }
}

const plural = (one: string, many: string) => (n: number) => `${n} ${n === 1 ? one : many}`;
const GROUPS: { kinds: Memory['kind'][]; words: (n: number) => string }[] = [
  { kinds: ['on-time'], words: plural('job on time', 'jobs on time') },
  {
    kinds: ['late', 'wrong-door'],
    words: plural('job late or left at the wrong door', 'jobs late or left at the wrong door'),
  },
  { kinds: ['missed'], words: plural('job missed', 'jobs missed') },
  { kinds: ['helped'], words: plural('request settled for them', 'requests settled for them') },
  { kinds: ['fund-settled'], words: () => 'the pump money settled without a name' },
  { kinds: ['explained'], words: () => 'the visitor explained' },
  { kinds: ['let-down'], words: plural('request settled against them', 'requests settled against them') },
  {
    kinds: ['crossed'],
    words: (n) => `${n === 1 ? 'one' : n} decided against what their vote rested on`,
  },
  { kinds: ['unsettled'], words: plural('request never settled', 'requests never settled') },
  { kinds: ['sat'], words: plural('visit', 'visits') },
  {
    kinds: ['compared', 'false-story', 'comment', 'made-up'],
    words: plural('story against you', 'stories against you'),
  },
  { kinds: ['gate', 'swap-seen', 'swap-found'], words: plural('prank', 'pranks') },
];
/** The whole week in counts, as the player could have kept it. */
export function weekCounts(memories: readonly Memory[]): string {
  return `${GROUPS.map((group) => ({ group, n: memories.filter((m) => group.kinds.includes(m.kind)).length }))
    .filter(({ group, n }) => n || group.kinds[0] === 'on-time')
    .map(({ group, n }) => group.words(n))
    .join(', ')}.`;
}

const weekOf = (world: BuildingWorld, who: Rid, until: number) =>
  (world.residents.find((r) => r.id === who)?.memories ?? []).filter((m) => m.at <= until);
/** Why a resident is content: what you chose to do for them, or how the week with you was. Never a count of jobs. */
export function goodWords(world: BuildingWorld, who: Rid, why?: Memory, until = world.minute): string {
  if (why) return memoryWords(world, who, why);
  const week = weekOf(world, who, until);
  if (week.filter((m) => m.kind === 'sat').length >= 2)
    return 'You sat down with me more than once this week.';
  if (!week.some((m) => m.kind === 'on-time')) return '';
  return week.some((m) => m.kind === 'late' || m.kind === 'missed')
    ? 'Most of what I asked for came when I asked for it.'
    : 'What I asked for came when I asked for it.';
}
export function shortWords(world: BuildingWorld, who: Rid, why?: Memory, until = world.minute): string {
  if (why) return memoryWords(world, who, why);
  const week = weekOf(world, who, until);
  if (!week.some((m) => m.kind === 'on-time')) return 'I have seen very little of you this week.';
  return week.some((m) => m.kind === 'sat')
    ? 'You do your work. But when I needed something decided, you were not there for me.'
    : 'You do your work. But you have not decided anything for me, and you have never sat down with me.';
}

const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
/** Each resident's own way of keeping their word, breaking it, and saying what they said before. */
const KEPT: Record<Rid, (day: string) => string> = {
  hacer: (day) => `I said yes on ${day}, and I do not say it twice.`,
  sevim: (day) => `I gave my word on ${day}. I keep it.`,
  burak: (day) => `You asked me on ${day} and I said yes. It is still yes.`,
  derya: (day) => `I promised on ${day}. So, yes.`,
  tarik: (day) => `On ${day} I gave you my word, son. A word is a word.`,
};
const TOOK_BACK: Record<Rid, string> = {
  hacer: 'I had promised you. Then I took it back, and you know it.',
  sevim: 'I changed my mind this week. I do not do that often.',
  burak: 'I said yes, and then I could not stay with it.',
  derya: 'I promised. I don’t any more.',
  tarik: 'I gave my word and had to take it back. At my age that is not a small thing.',
};
const NEVER_ASKED: Record<Rid, string> = {
  hacer: 'You never asked me. I waited for it.',
  sevim: 'You did not ask me. One does ask.',
  burak: 'You never asked me for my vote.',
  derya: 'You didn’t ask me. I noticed.',
  tarik: 'You did not ask me, son. Perhaps you thought I would forget.',
};
/** What a resident says at the meeting before the vote. */
export function standWords(world: BuildingWorld, stand: Stand): string {
  const { who, why } = stand;
  const day = stand.since === undefined ? '' : weekdayOf(stand.since);
  if (stand.vote === 'away') return '';
  if (stand.basis === 'promise') {
    if (stand.wavered && why)
      return `${memoryWords(world, who, why)} I thought again about my promise. But I gave my word on ${day}, and I am keeping it.`;
    const good = goodWords(world, who, why);
    return stand.absent
      ? join(`I promised my vote on ${day}. Count it as a yes.`, good)
      : join(good, KEPT[who](day));
  }
  if (stand.basis === 'took-back') return join(TOOK_BACK[who], shortWords(world, who, why));
  if (stand.basis === 'refused')
    return join(`I told you on ${day} that I would not promise.`, shortWords(world, who, why, stand.since));
  return stand.vote === 'yes'
    ? join(NEVER_ASKED[who], goodWords(world, who, why), 'I am for it anyway.')
    : join(NEVER_ASKED[who], why ? memoryWords(world, who, why) : '', 'I am against it.');
}

const ACCEPT: Record<Rid, string> = {
  hacer: 'All right. I will raise my hand.',
  sevim: 'Very well. You may count my vote.',
  burak: 'Fair enough, my friend. I am with you.',
  derya: 'Fine. You have my vote.',
  tarik: 'Good, son. I will vote for you.',
};
const REFUSE: Record<Rid, string> = {
  hacer: 'No. I am sorry. It is still no.',
  sevim: 'No. I have made up my mind.',
  burak: 'I am sorry, my friend. Not this time.',
  derya: 'No. It stays a no.',
  tarik: 'No, son. Not this week.',
};
/** What you say, and what the resident answers. */
export function moveWords(
  world: BuildingWorld,
  move: MeetingMove,
  stand: Stand,
): { you: string; answer: string } {
  const about = stand.why ? memoryWords(world, stand.who, stand.why) : '';
  const memories = world.residents.find((r) => r.id === stand.who)?.memories ?? [];
  // The next thing they hold against you, when an apology for the first is not enough.
  const more = complaint(memories.filter((m) => m.at !== stand.why?.at || m.kind !== stand.why.kind));
  const also = more ? memoryWords(world, stand.who, more) : '';
  const verdict = move.worked ? ACCEPT[move.who] : REFUSE[move.who];
  if (move.kind === 'ask')
    return {
      you: `${nameOf(move.who)}, will you vote for me?`,
      answer: join(
        move.worked ? goodWords(world, stand.who) : about || shortWords(world, stand.who),
        verdict,
      ),
    };
  if (move.kind === 'apologise')
    return {
      you: `${nameOf(move.who)}, I am sorry. You are right about that.`,
      answer: join(
        move.worked
          ? 'Thank you for saying so in front of everyone.'
          : also
            ? `Thank you. But it was not only that. ${also}`
            : 'Thank you. But a word on Sunday is not enough for that.',
        verdict,
      ),
    };
  const friend = world.residents
    .find((r) => r.id === move.friend)
    ?.memories?.findLast((m) => m.kind === 'helped');
  if (!move.friend || !friend) throw Error('Nobody owes this favour.');
  return {
    you: `${nameOf(move.friend)} speaks for you: “${memoryWords(world, move.friend, friend)} ${nameOf(move.who)}, please think again.”`,
    answer: join(move.worked || !about ? '' : `I have not forgotten. ${about}`, verdict),
  };
}
