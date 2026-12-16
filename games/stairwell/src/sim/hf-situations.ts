import { FACTS, KAPICI, RIDS, type Rid } from './building-cast.ts';
import {
  type ContestedSituation,
  type DayConsequence,
  SITUATION_KINDS,
  STORY_KINDS,
} from './building-types.ts';
import { nameOf } from './building-words.ts';
import { applyBuildingEvents, type BuildingEvent, buildingObservation } from './hf-game.ts';
import { caretakerScene } from './hf-player-actions.ts';
import { afterOneFavour, promiseAfter, remember as rememberWeek } from './hf-vote.ts';
import { type BuildingWorld, reportBuilding, sayBuilding } from './hf-world.ts';
import { DRAW, hashUnit } from './rng.ts';
import { memoryWords } from './vote-words.ts';

const MINS_PER_DAY = 1440;
const OPENING_MINUTES = [10 * 60 + 20, 15 * 60 + 15] as const;
const OPEN_FOR = 60;
/** The two story requests stay open longer. The player has usually heard about them before. */
const STORY_OPEN_FOR = 150;
/** Monday's choice comes after the bread round. Friday's waits until Derya is awake. */
const NOTICE_MINUTE = 9 * 60 + 15;
const DOOR_MINUTE = 15 * 60 + 35;

type Decision = {
  label: string;
  minutes: number;
  summary: string;
  pleased: string;
  sore: string;
};

type Scenario = {
  title: string;
  prompt: string;
  choices: [Decision, Decision];
  missed: string;
  followUp?: string;
};

// In each pair the first choice helps the first resident and the second choice
// helps the second. Each choice leaves a specific complaint for the other one.
const authored: Record<ContestedSituation['kind'], (a: string, b: string, variant: 0 | 1) => Scenario> = {
  favour(a, b, variant) {
    const equipment = variant === 0 ? 'the handcart' : 'the trolley';
    return {
      title: `Who gets ${equipment}?`,
      prompt: `${a} needs you to take ${equipment} to the shop for a heavy order. ${b} needs you to take it to the entrance to unload the delivery van. There is time for one trip before ${equipment} has to go back.`,
      choices: [
        {
          label: 'Bring the heavy order',
          minutes: 14,
          summary: `You gave ${a} the only trip with ${equipment}. The van left before ${b} could unload.`,
          pleased: 'Thank you. I could not have carried that order upstairs.',
          sore: 'The van has gone. Now I have to book another delivery.',
        },
        {
          label: 'Unload the van',
          minutes: 10,
          summary: `You helped ${b} unload the van. The shop put ${a}’s order back into storage.`,
          pleased: 'We got the boxes out before the driver left.',
          sore: 'The shop put my order away. I have to go back tomorrow.',
        },
      ],
      missed: `You let the booking lapse. ${a}’s order went back into storage and ${b}’s boxes stayed on the van.`,
      followUp: `leave a new booking slip for ${equipment}`,
    };
  },
  blame(a, b, variant) {
    const broken = variant === 0 ? 'the landing lamp' : 'the hall mirror';
    return {
      title: `Who broke ${broken}?`,
      prompt: `${a} says ${broken} came off a loose bracket and asks you to put it on the building’s repair bill. ${b} says ${a} caught it with a chair and asks you to record that before the repairer writes the bill.`,
      choices: [
        {
          label: 'Record a loose bracket',
          minutes: 8,
          summary: `You put ${broken} on the shared bill. ${a} avoided the charge, and ${b} disputed the bill.`,
          pleased: 'Thank you for recording the loose bracket.',
          sore: 'I saw the chair knock it down. I am disputing this bill.',
        },
        {
          label: 'Record the chair strike',
          minutes: 12,
          summary: `You recorded the chair strike. ${b} kept the charge off the shared bill, and ${a} had to pay.`,
          pleased: 'Thank you. That is what I saw.',
          sore: 'If the bracket had been sound, the chair would not have brought it down. Now I have the bill.',
        },
      ],
      missed: `You left the repair record blank. ${a} and ${b} each got half the bill while they disputed it.`,
    };
  },
  loan(a, b, variant) {
    const item = variant === 0 ? 'the ladder' : 'the stepladder';
    return {
      title: `A loan of ${item}`,
      prompt: `${a} lent ${item} to ${b}, who promised it back an hour ago. ${a} needs it to fix a rattling shutter. ${b} asks you to leave it until the high cupboard is cleared for collection.`,
      choices: [
        {
          label: 'Return it to its owner',
          minutes: 12,
          summary: `You returned ${item} to ${a}. ${b} couldn’t empty the cupboard before collection.`,
          pleased: 'The shutter will close tonight. Thank you for bringing it back.',
          sore: 'The cupboard was still full at collection time. I have to arrange another pickup.',
        },
        {
          label: 'Give the borrower more time',
          minutes: 6,
          summary: `You extended ${b}’s loan of ${item}. ${a} was left with the rattling shutter for the night.`,
          pleased: 'The cupboard went out empty. I can bring it back in the morning.',
          sore: 'That shutter will bang all night. I lent it on the condition I had it back today.',
        },
      ],
      missed: `You never settled the loan of ${item}. ${a} left the shutter open and ${b} missed the collection while waiting for your answer.`,
      followUp: `leave a note confirming where ${item} was returned`,
    };
  },
  line(a, b, variant) {
    const wash = variant === 0 ? 'a wet rug' : 'two wet blankets';
    return {
      title: 'One free washing line',
      prompt: `There is one free line on the roof until evening. ${a} has a guest tonight and asks you to hang the guest’s sheets on it. ${b} asks you to hang ${wash} there before the smell sets in.`,
      choices: [
        {
          label: 'Hang the sheets',
          minutes: 10,
          summary: `You hung ${a}’s sheets on the free line. ${b} was left with ${wash} in the bath.`,
          pleased: 'The sheets will be dry by tonight. Thank you.',
          sore: 'It is all still in the bath, and now it smells.',
        },
        {
          label: `Hang the ${variant === 0 ? 'rug' : 'blankets'}`,
          minutes: 14,
          summary: `You hung ${wash} on the free line for ${b}. ${a}’s guest will have damp sheets.`,
          pleased: 'That was heavy. I could not have got it up there.',
          sore: 'I have to dry the sheets on chairs, with a guest coming.',
        },
      ],
      missed: `You answered neither of them. Somebody else took the line, and ${a} and ${b} both had wet washing all night.`,
    };
  },
  noise(a, b, variant) {
    const job = variant === 0 ? 'put up a shelf' : 'fix a curtain rail';
    return {
      title: 'The drill and the headache',
      prompt: `${a} has a headache and asks you to keep the stairwell quiet this hour. ${b} has borrowed a drill that goes back today, and asks you to ${job} now.`,
      choices: [
        {
          label: 'Keep it quiet',
          minutes: 4,
          summary: `You kept the stairwell quiet for ${a}. The drill went back, and ${b} still has nothing on the wall.`,
          pleased: 'I slept for an hour. Thank you.',
          sore: 'The drill has gone back. I do not know when I can borrow it again.',
        },
        {
          label: variant === 0 ? 'Put up the shelf' : 'Fix the curtain rail',
          minutes: 14,
          summary: `You drilled for ${b}. ${a} lay awake with the headache.`,
          pleased: 'It is straight, too. Thank you.',
          sore: 'I asked for one quiet hour. I could feel that drill in my teeth.',
        },
      ],
      missed: `You answered neither of them. ${b} drilled alone and gave up halfway, and ${a} heard all of it.`,
    };
  },
  table(a, b, variant) {
    const guests = variant === 0 ? 'six people for lunch' : 'a cousin and four children';
    return {
      title: 'Who gets the folding table?',
      prompt: `The building has one folding table. ${a} has ${guests} and asks you to carry it up. ${b} asks for it too, to sort papers that must be posted today.`,
      choices: [
        {
          label: 'Carry it up for the guests',
          minutes: 12,
          summary: `You carried the table to ${a}. ${b} sorted papers on the floor and missed the post.`,
          pleased: 'Everyone had a place to sit. Thank you.',
          sore: 'I was on my knees with those papers, and the post has gone.',
        },
        {
          label: 'Carry it up for the papers',
          minutes: 10,
          summary: `You carried the table to ${b}. ${a}’s guests ate with plates on their knees.`,
          pleased: 'Everything is in the post. Thank you.',
          sore: 'My guests ate off their knees. I was ashamed.',
        },
      ],
      missed: `You answered neither of them. The table stayed in the cellar. ${a}’s guests ate standing, and ${b} missed the post.`,
    };
  },
  notice(hacer, sevim) {
    return {
      title: 'Two notices and one frame',
      prompt: `${hacer} has written a notice for the street door: “Quiet after eleven, please. Somebody goes up at night, and I do not know his feet.” ${sevim} has corrected it in red pencil: “Visitors after eleven give their names at flat 1.” The frame by the door holds one sheet. Each of them asks you to put up hers.`,
      choices: [
        {
          label: 'Put up Hacer’s own words',
          minutes: 4,
          summary: `You put up ${hacer}’s own notice. ${sevim} read it through her glasses and took her red pencil upstairs.`,
          pleased: 'Thank you. It sounds like me. If you hear those feet, tell me.',
          sore: 'It can be read in two ways. But it is up now, and you put it there.',
        },
        {
          label: 'Put up Sevim’s correction',
          minutes: 4,
          summary: `You put up ${sevim}’s version. ${hacer} read it twice. She had asked for quiet, and now she is collecting names.`,
          pleased: 'Thank you. Now nobody can misunderstand it.',
          sore: 'I never asked for anybody’s name. Now they will all think that I did.',
        },
      ],
      missed: `You put up neither notice. The frame by the street door stayed empty, and ${hacer} and ${sevim} each think that you took the other’s side.`,
    };
  },
  door(hacer, derya) {
    return {
      title: 'The street door tonight',
      prompt: `${hacer} has heard a man at the door of flat 5 every night this week. She asks you to bolt the street door at ten tonight. ${derya} asks you to leave it on the latch. Somebody is coming to her late, and he has no key.`,
      choices: [
        {
          label: 'Bolt the door at ten',
          minutes: 6,
          summary: `You told them you will bolt the street door at ten. ${derya} closed her door without a word.`,
          pleased: 'Thank you. I will sleep tonight.',
          sore: 'He has nowhere else to go tonight. I asked you for one thing.',
        },
        {
          label: 'Leave it on the latch',
          minutes: 6,
          summary: `You told them the street door stays on the latch tonight. ${hacer} said she will sit up and watch it herself.`,
          pleased: 'Thank you. He will be quiet. I promise you that.',
          sore: 'A stranger walks in at night, and you hold the door for him.',
        },
      ],
      missed: `You answered neither note. ${hacer} will bolt the street door herself tonight, and ${derya} has no way to let her visitor in.`,
    };
  },
  pump(tarik, sevim) {
    return {
      title: 'The pump and the missing ₺600',
      prompt: `The boiler has been cold since Wednesday. The fund is ₺600 short, because one flat is behind. ${sevim} will pay the ₺600 today if Burak’s notice says which flat it is. ${tarik} has sent you a note: “It is my flat. My pension is late. Please keep my name off the board.”`,
      choices: [
        {
          label: 'Keep the name off the board',
          minutes: 8,
          summary: `You told ${sevim} that you will not name the flat. She kept her ₺600, and the pump must wait until next week.`,
          pleased: 'Thank you, son. I will pay every lira of it.',
          sore: 'I offered my own money. I only asked to know who it was for.',
        },
        {
          label: 'Name the flat',
          minutes: 8,
          summary: `The notice went up: flat 7 is behind. ${sevim} paid the ₺600, and the engineer comes this evening. ${tarik} read the notice on the stairs.`,
          pleased: 'Good. Now everybody knows where they stand, and we will have hot water.',
          sore: 'Forty years on the ferry, and now I am a notice on a board.',
        },
      ],
      missed: `You answered neither of them. Burak’s notice asked the flat that is behind to come forward. ${tarik} stayed indoors, and ${sevim} took her offer back.`,
    };
  },
};

/** A vote rests on the answer to these. */
export const isStoryRequest = (situation: Pick<ContestedSituation, 'kind'>): boolean =>
  STORY_KINDS.some((kind) => kind === situation.kind);

const closes = (situation: ContestedSituation) =>
  situation.opensAt + (isStoryRequest(situation) || situation.kind === 'notice' ? STORY_OPEN_FOR : OPEN_FOR);

function scenario(situation: ContestedSituation): Scenario {
  const [a, b] = situation.people;
  return authored[situation.kind](nameOf(a), nameOf(b), situation.variant);
}

/** The week's two story requests: the street door on Friday, and the pump money on Saturday. */
function storyRequest(
  world: BuildingWorld,
  day: number,
  slot: number,
): ContestedSituation['kind'] | undefined {
  const here = (id: Rid) => world.castPauses?.[id] !== 'paused';
  if (day === 5 && slot === 1 && here('hacer') && here('derya')) return 'door';
  // The four-week game settles the pump through the monthly payments.
  if (day === 6 && slot === 0 && !world.month && here('sevim') && here('tarik')) return 'pump';
  return undefined;
}

/** How many ordinary requests came before this one. The first week has six in all, one of each kind. */
function ordinaryIndex(day: number, slot: number): number {
  const week = Math.floor((day - 1) / 7);
  const weekday = ((day - 1) % 7) + 1;
  if (week === 0) return weekday < 4 ? 2 * (weekday - 2) + slot : weekday === 4 ? 4 : 6 - slot;
  // Later weeks have two a day from Monday to Saturday.
  return 6 + 12 * (week - 1) + 2 * (weekday - 1) + slot;
}
/** Two requests a day. In the first week, Thursday has only the morning one and Friday only the street door. */
const hasRequest = (day: number, slot: number): boolean =>
  day > 7 || (day === 4 ? slot === 0 : day === 5 ? slot === 1 : true);

export function planContestedSituations(world: BuildingWorld, day: number): void {
  if (day % 7 === 0) return;
  if (day === 1) {
    const wait = Math.floor(hashUnit(world.seed, DRAW.situation, 1, 0, 3) * 15);
    world.situations = [
      { kind: 'notice', people: ['hacer', 'sevim'], opensAt: NOTICE_MINUTE + wait, variant: 0 },
    ];
    return;
  }
  const available = RIDS.filter((id) => world.castPauses?.[id] !== 'paused');
  if (available.length < 2) return;
  const kinds = SITUATION_KINDS.map((kind, i) => ({
    kind,
    rank: hashUnit(world.seed, DRAW.situation, i),
  })).sort((a, b) => a.rank - b.rank);
  world.situations ??= [];
  for (const [slot, minute] of OPENING_MINUTES.entries()) {
    if (!hasRequest(day, slot)) continue;
    const draw = (i: number) => hashUnit(world.seed, DRAW.situation, day, slot, i);
    const opensAt = (day - 1) * MINS_PER_DAY + minute + Math.floor(draw(3) * 15);
    const story = storyRequest(world, day, slot);
    if (story) {
      // A pump that is already paid for needs no decision.
      if (story === 'pump' && world.stories?.fund.agreed) continue;
      world.situations.push({
        kind: story,
        people: story === 'door' ? ['hacer', 'derya'] : ['tarik', 'sevim'],
        opensAt:
          story === 'door' ? (day - 1) * MINS_PER_DAY + DOOR_MINUTE + Math.floor(draw(3) * 10) : opensAt,
        variant: 0,
      });
      continue;
    }
    if (day === 6 && slot === 0) continue; // This hour belongs to the pump.
    const a = available[Math.floor(draw(1) * available.length)];
    const others = available.filter((id) => id !== a);
    const b = others[Math.floor(draw(2) * others.length)];
    const index = ordinaryIndex(day, slot);
    const kind = kinds[index % kinds.length]?.kind;
    if (!a || !b || !kind) throw Error('The seeded request has no authored pair.');
    world.situations.push({
      kind,
      people: [a, b],
      opensAt,
      variant:
        (Math.floor(index / kinds.length) + Math.floor(hashUnit(world.seed, DRAW.situation, 4) * 2)) % 2 === 0
          ? 0
          : 1,
    });
  }
}

/** On Saturday afternoon somebody you went against this week asks for something. It is a way back. */
function wayBack(world: BuildingWorld, current: ContestedSituation): void {
  const [a, b] = current.people;
  const crossed = world.residents.filter(
    (resident) =>
      world.castPauses?.[resident.id] !== 'paused' &&
      resident.word !== 'yes' &&
      resident.memories?.some((memory) => memory.kind === 'crossed'),
  );
  const who = crossed[Math.floor(hashUnit(world.seed, DRAW.situation, 6, 1, 4) * crossed.length)]?.id;
  if (!who || who === a || who === b) return;
  current.people = [who, b];
}

function active(world: BuildingWorld): ContestedSituation | undefined {
  return world.phase === 'day'
    ? world.situations?.find(
        (situation) =>
          situation.result === undefined &&
          situation.opensAt <= world.minute &&
          world.minute < closes(situation),
      )
    : undefined;
}

export function activeContestedSituation(world: BuildingWorld) {
  const current = active(world);
  if (!current) return;
  const copy = scenario(current);
  const [first, second] = copy.choices;
  const [a, b] = current.people;
  // The one thing a decision can cost on Sunday that the player already knows.
  const story = isStoryRequest(current);
  const cost = (up: Rid, down: Rid) => {
    const helped = world.residents.find((entry) => entry.id === up);
    const short = helped && afterOneFavour(helped);
    const notYet = short
      ? ` ${nameOf(up)} will still not promise you a vote for this alone: “${memoryWords(world, up, short)}”`
      : '';
    const resident = world.residents.find((entry) => entry.id === down);
    const then = resident ? promiseAfter(resident, story ? 'crossed' : 'let-down') : 'none';
    const name = nameOf(down);
    const vote =
      then === 'taken back'
        ? ` ${name} promised you a vote and will take it back.`
        : then === 'none' && story
          ? ` ${name}’s vote rests on this.`
          : '';
    return `Helps ${nameOf(up)}.${notYet} ${story ? `Goes against ${name}.` : `Lets ${name} down.`}${vote}`;
  };
  return {
    id: current.opensAt,
    title: copy.title,
    prompt: copy.prompt,
    /** What the answer weighs on Sunday. */
    weight: story
      ? 'Each of them says that their vote rests on this. What helps one goes against the other.'
      : 'Both of them will remember it when they vote on Sunday.',
    closesAt: closes(current),
    choices: [
      { label: `${first.label} · ${first.minutes} min`, cost: cost(a, b) },
      { label: `${second.label} · ${second.minutes} min`, cost: cost(b, a) },
    ] as const,
  };
}

export function canResolveContestedSituation(world: BuildingWorld): boolean {
  return !!active(world) && !world.k.walk && world.k.busyTask === null && world.k.busyUntil <= world.minute;
}

export function recordBuildingConsequence(world: BuildingWorld, consequence: DayConsequence): void {
  const report = reportBuilding(world);
  report.consequences ??= [];
  report.consequences.push(consequence);
  sayBuilding(world, 'narrator', consequence.summary, 'event');
}

function remember(world: BuildingWorld, person: Rid, summary: string, helped: boolean): BuildingEvent[] {
  return [
    buildingObservation(world, person, {
      channel: 'saw',
      kind: 'fact',
      actorId: KAPICI,
      salience: 0.9,
      valence: helped ? 0.4 : -0.4,
      summary,
    }),
    {
      kind: 'social.received',
      payload: {
        person,
        other: KAPICI,
        evidenceId: `stairwell:situation:${world.protocol.evidence++}`,
        event: { kind: helped ? 'help' : 'harm', byMe: false, magnitude: helped ? 0.22 : 0.42 },
      },
    },
  ];
}

function leaveFollowUp(world: BuildingWorld, forWhom: Rid, label: string | undefined): string | undefined {
  const tomorrow = Math.floor(world.minute / MINS_PER_DAY) + 1;
  if (!label || (tomorrow + 1) % 7 === 0) return;
  world.tasks.push({
    id: world.nextTask++,
    kind: 'job',
    for: forWhom,
    label,
    place: `door:${forWhom}`,
    from: tomorrow * MINS_PER_DAY + 7 * 60,
    by: tomorrow * MINS_PER_DAY + 10 * 60,
    work: 6,
  });
  return `Visit ${nameOf(forWhom)} before 10:00 to ${label}.`;
}

/** What a story request changes in the building, apart from the votes. An unanswered one changes nothing here. */
function settleStory(world: BuildingWorld, current: ContestedSituation): void {
  const fund = world.stories?.fund;
  if (current.kind !== 'pump' || current.result !== 1 || !fund) return;
  fund.agreed = true;
  fund.named = true;
  fund.repairAt = (Math.floor(world.minute / MINS_PER_DAY) * 24 + 19) * 60;
  applyBuildingEvents(
    world,
    RIDS.filter((id) => id !== 'tarik' && id !== 'burak' && world.castPauses?.[id] !== 'paused').map((id) =>
      buildingObservation(world, id, {
        channel: 'saw',
        kind: 'fact',
        summary: 'the notice about flat 7',
        claims: [{ prop: FACTS.dues, value: true, confidence: 0.95 }],
      }),
    ),
  );
}

export function settleContestedSituation(world: BuildingWorld, id: number, choice: 0 | 1): void {
  const current = active(world);
  if (!current || current.opensAt !== id || !canResolveContestedSituation(world)) return;
  const copy = scenario(current);
  const decision = copy.choices[choice];
  const pleased = current.people[choice];
  const sore = current.people[choice === 0 ? 1 : 0];
  if (!caretakerScene(world, `request:${id}`, 'help', decision.minutes, 0.15)) return;
  current.result = choice;
  applyBuildingEvents(world, [
    ...remember(world, pleased, decision.summary, true),
    ...remember(world, sore, decision.summary, false),
  ]);
  const story = isStoryRequest(current);
  settleStory(world, current);
  const owed = leaveFollowUp(world, sore, copy.followUp);
  recordBuildingConsequence(world, {
    summary: decision.summary,
    pleased,
    sore,
    ...(owed ? { owed } : {}),
    weight: story ? 5 : current.kind === 'blame' ? 4 : 3,
  });
  rememberWeek(world, pleased, { kind: 'helped', of: id });
  rememberWeek(world, sore, { kind: story ? 'crossed' : 'let-down', of: id });
  const knew = current.kind === 'door' && choice === 1 && world.residents.some(knowsBrother);
  if (knew) rememberWeek(world, 'hacer', { kind: 'explained' });
  const sorely = knew
    ? 'A brother has feet like everybody else. I will lie awake and count them.'
    : decision.sore;
  answer(world, pleased, decision.pleased);
  answer(world, sore, sorely);
}

const knowsBrother = (resident: BuildingWorld['residents'][number]) =>
  resident.id === 'hacer' && resident.told.some((told) => told.prop === 'derya:brother' && told.value);
/** Somebody who sleeps or is at work cannot answer across the stairs. Their words come on paper. */
function answer(world: BuildingWorld, who: Rid, words: string): void {
  const where = world.residents.find((resident) => resident.id === who)?.where;
  if (where === 'asleep' || where === 'work' || where === 'shop')
    sayBuilding(world, 'narrator', `${nameOf(who)} sent you a note: “${words}”`, 'event');
  else sayBuilding(world, who, words, 'heard');
}

function boundary(world: BuildingWorld, minute: number): ContestedSituation | undefined {
  return world.situations?.find(
    (situation) =>
      situation.result === undefined && (situation.opensAt === minute || closes(situation) === minute),
  );
}

export const contestedSituationBoundary = (world: BuildingWorld, minute: number): boolean =>
  boundary(world, minute) !== undefined;

export function advanceContestedSituations(world: BuildingWorld): void {
  const current = boundary(world, world.minute);
  if (!current) return;
  if (world.minute === current.opensAt) {
    if (current.kind === 'pump') {
      // The fund was settled in private this morning, so nobody has to be named.
      if (world.stories?.fund.agreed) {
        world.situations = world.situations?.filter((entry) => entry !== current);
        return;
      }
    } else if (!isStoryRequest(current) && Math.floor(world.minute / MINS_PER_DAY) % 7 === 5)
      wayBack(world, current);
  }
  const copy = scenario(current);
  if (world.minute === current.opensAt) {
    sayBuilding(
      world,
      'narrator',
      current.kind === 'notice'
        ? `Hacer and Sevim both want something from you. ${copy.title}.`
        : `${nameOf(current.people[0])} and ${nameOf(current.people[1])} have each sent you a request. ${copy.title.replace(/([^?])$/, '$1.')}`,
      'event',
    );
    return;
  }
  current.result = 'expired';
  const [sore, alsoSore] = current.people;
  applyBuildingEvents(world, [
    ...remember(world, sore, copy.missed, false),
    ...remember(world, alsoSore, copy.missed, false),
  ]);
  const owed = leaveFollowUp(world, sore, copy.followUp);
  recordBuildingConsequence(world, {
    summary: copy.missed,
    sore,
    alsoSore,
    ...(owed ? { owed } : {}),
    weight: 3,
  });
  for (const person of current.people)
    rememberWeek(world, person, {
      kind: isStoryRequest(current) ? 'crossed' : 'unsettled',
      of: current.opensAt,
    });
}
