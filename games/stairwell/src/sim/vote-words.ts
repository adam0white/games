/** What residents say about Sunday. Every claim is worded from one recorded memory of this week. */
import type { Rid } from './building-cast.ts';
import type { MeetingMove, Memory, Stand, Task } from './building-types.ts';
import { nameOf } from './building-words.ts';
import { weigh } from './hf-vote.ts';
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
    case 'gate':
      return `On ${day} I found the courtyard gate open. You had left it like that.`;
    case 'swap-seen':
      return `On ${day} I saw you swap the newspapers.`;
    case 'swap-found':
      return `On ${day} there were someone else’s pencil marks on my crossword. You had swapped the papers.`;
  }
}

const jobs = (n: number) => `${n} ${n === 1 ? 'job' : 'jobs'}`;
type Group = { kinds: Memory['kind'][]; words: (n: number) => string };
const plural = (one: string, many: string) => (n: number) => `${n} ${n === 1 ? one : many}`;
const groups = (them: 'them' | 'me'): Group[] => [
  { kinds: ['on-time'], words: (n) => `${jobs(n)} on time` },
  { kinds: ['late', 'wrong-door'], words: (n) => `${jobs(n)} late or left at the wrong door` },
  { kinds: ['missed'], words: (n) => `${jobs(n)} missed` },
  { kinds: ['helped'], words: plural(`request settled for ${them}`, `requests settled for ${them}`) },
  {
    kinds: ['let-down'],
    words: plural(`request settled against ${them}`, `requests settled against ${them}`),
  },
  {
    kinds: ['crossed'],
    words: (n) =>
      `${n === 1 ? 'one' : n} decided against what ${them === 'me' ? 'my' : 'their'} vote rested on`,
  },
  { kinds: ['unsettled'], words: plural('request never settled', 'requests never settled') },
  { kinds: ['sat'], words: plural('visit', 'visits') },
  {
    kinds: ['compared', 'false-story', 'comment', 'made-up'],
    words: plural('story against you', 'stories against you'),
  },
  { kinds: ['gate', 'swap-seen', 'swap-found'], words: plural('prank', 'pranks') },
];
const within = (memories: readonly Memory[], { kinds }: Group) =>
  memories.filter((m) => kinds.includes(m.kind));
/** The whole week in counts, as the player could have kept it. */
export function weekCounts(memories: readonly Memory[]): string {
  return `${groups('them')
    .map((group) => ({ group, n: within(memories, group).length }))
    .filter(({ group, n }) => n || group.kinds[0] === 'on-time')
    .map(({ group, n }) => group.words(n))
    .join(', ')}.`;
}
/** The two counts that decided this vote: the complaint they named, and what weighed most besides it. */
export function mainCounts(memories: readonly Memory[], why?: Memory, them: 'them' | 'me' = 'them'): string {
  const weight = (group: Group) => Math.abs(weigh(within(memories, group)));
  const named = (group: Group) => !!why && group.kinds.includes(why.kind);
  const main = groups(them)
    .filter((group) => weight(group) > 0)
    .sort((a, b) => Number(named(b)) - Number(named(a)) || weight(b) - weight(a))
    .slice(0, 2)
    .map((group) => group.words(within(memories, group).length));
  return main.length ? `${main.join(', ')}.` : 'No jobs on time.';
}
const onTime = (world: BuildingWorld, who: Rid, until = world.minute) =>
  (world.residents.find((r) => r.id === who)?.memories ?? []).filter(
    (m) => m.kind === 'on-time' && m.at <= until,
  ).length;
/** Why a resident is content: the request you settled for them, or the count of jobs done on time. */
export function goodWords(world: BuildingWorld, who: Rid, why?: Memory, until?: number): string {
  if (why) return memoryWords(world, who, why);
  const n = onTime(world, who, until);
  return n ? `You have done ${jobs(n)} for me on time this week.` : '';
}
export function shortWords(world: BuildingWorld, who: Rid, why?: Memory, until?: number): string {
  if (why) return memoryWords(world, who, why);
  const n = onTime(world, who, until);
  return n
    ? `You have done ${jobs(n)} for me on time this week. I want to see more than that.`
    : 'You have not finished one job for me on time this week.';
}

const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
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
      : join(`I gave my word on ${day}, and I am keeping it.`, good);
  }
  if (stand.basis === 'took-back')
    return join('I promised, and then I changed my mind.', shortWords(world, who, why), 'So I am against.');
  if (stand.basis === 'refused')
    return join(`I told you on ${day} that I would not promise.`, shortWords(world, who, why, stand.since));
  return stand.vote === 'yes'
    ? join('You never asked me for my vote.', goodWords(world, who, why), 'I am for it anyway.')
    : join('You never asked me for my vote.', why ? memoryWords(world, who, why) : '', 'I am against.');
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
  const week = `I count your week: ${mainCounts(memories, stand.why, 'me')}`;
  const verdict = move.worked ? ACCEPT[move.who] : REFUSE[move.who];
  if (move.kind === 'ask')
    return { you: `${nameOf(move.who)}, will you vote for me?`, answer: join(week, verdict) };
  if (move.kind === 'apologise')
    return {
      you: `${nameOf(move.who)}, I am sorry. You are right about that.`,
      answer: join(
        move.worked
          ? 'Thank you for saying so in front of everyone.'
          : 'Thank you. But it was not only that.',
        move.worked ? '' : week,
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
