import { KAPICI, RIDS, type Rid } from './building-cast.ts';
import { type ContestedSituation, type DayConsequence, SITUATION_KINDS } from './building-types.ts';
import { nameOf } from './building-words.ts';
import { applyBuildingEvents, type BuildingEvent, buildingObservation } from './hf-game.ts';
import { caretakerScene } from './hf-player-actions.ts';
import { remember as rememberWeek } from './hf-vote.ts';
import { type BuildingWorld, reportBuilding, sayBuilding } from './hf-world.ts';
import { DRAW, hashUnit } from './rng.ts';

const MINS_PER_DAY = 1440;
const OPENING_MINUTES = [10 * 60 + 20, 15 * 60 + 15] as const;
const OPEN_FOR = 60;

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
  secret(a, b, variant) {
    const item = variant === 0 ? 'the grocer’s unpaid account' : 'a late electricity bill';
    return {
      title: 'A confidence and a deadline',
      prompt: `${a} privately told you about ${item} and asked you not to say why the repair money is late. ${b}, who is collecting the money, asks you to name the flat holding up the payment before calling the repairer.`,
      choices: [
        {
          label: 'Keep the confidence',
          minutes: 6,
          summary: `You kept ${a}’s confidence. ${b} cancelled the repairer because the contribution was still in doubt.`,
          pleased: 'Thank you for letting me explain in my own time.',
          sore: 'I could not promise the repairer the full amount. I had to cancel.',
        },
        {
          label: 'Explain the missing payment',
          minutes: 8,
          summary: `You told ${b} about ${item}. The repairer kept the booking, and ${a} learned you had told.`,
          pleased: 'I paid the difference and kept the booking.',
          sore: 'I told you that in confidence. I will remember next time.',
        },
      ],
      missed: `You answered neither note. ${b} cancelled the repairer and ${a} had to explain the missing payment in front of the other residents.`,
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
};

const closes = (situation: ContestedSituation) => situation.opensAt + OPEN_FOR;

function scenario(situation: ContestedSituation): Scenario {
  const [a, b] = situation.people;
  return authored[situation.kind](nameOf(a), nameOf(b), situation.variant);
}

export function planContestedSituations(world: BuildingWorld, day: number): void {
  if (day === 1 || day % 7 === 0) return;
  const available = RIDS.filter((id) => world.castPauses?.[id] !== 'paused');
  if (available.length < 2) return;
  const kinds = SITUATION_KINDS.map((kind, i) => ({
    kind,
    rank: hashUnit(world.seed, DRAW.situation, i),
  })).sort((a, b) => a.rank - b.rank);
  world.situations ??= [];
  for (const [slot, minute] of OPENING_MINUTES.entries()) {
    const draw = (i: number) => hashUnit(world.seed, DRAW.situation, day, slot, i);
    const first = Math.floor(draw(1) * available.length);
    const second = (first + 1 + Math.floor(draw(2) * (available.length - 1))) % available.length;
    const a = available[first];
    const b = available[second];
    const index = 2 * (day - 2) + slot;
    const kind = kinds[index % kinds.length]?.kind;
    if (!a || !b || !kind) throw Error('The seeded request has no authored pair.');
    world.situations.push({
      kind,
      people: [a, b],
      opensAt: (day - 1) * MINS_PER_DAY + minute + Math.floor(draw(3) * 15),
      variant:
        (Math.floor(index / kinds.length) + Math.floor(hashUnit(world.seed, DRAW.situation, 4) * 2)) % 2 === 0
          ? 0
          : 1,
    });
  }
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
  const [a, b] = current.people.map(nameOf);
  // The one thing a decision can cost on Sunday that the player already knows.
  const cost = (helped: string | undefined, down: Rid) => {
    const promised = world.residents.find((resident) => resident.id === down)?.word === 'yes';
    return `Helps ${helped}. Lets ${nameOf(down)} down${promised ? `, who promised you a vote` : ''}.`;
  };
  return {
    id: current.opensAt,
    title: copy.title,
    prompt: copy.prompt,
    closesAt: closes(current),
    choices: [
      { label: `${first.label} · ${first.minutes} min`, cost: cost(a, current.people[1]) },
      { label: `${second.label} · ${second.minutes} min`, cost: cost(b, current.people[0]) },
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
  const owed = leaveFollowUp(world, sore, copy.followUp);
  recordBuildingConsequence(world, {
    summary: decision.summary,
    pleased,
    sore,
    ...(owed ? { owed } : {}),
    weight: current.kind === 'secret' || current.kind === 'blame' ? 4 : 3,
  });
  rememberWeek(world, pleased, { kind: 'helped', of: id });
  rememberWeek(world, sore, { kind: 'let-down', of: id });
  sayBuilding(world, pleased, decision.pleased, 'heard');
  sayBuilding(world, sore, decision.sore, 'heard');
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
  const copy = scenario(current);
  if (world.minute === current.opensAt) {
    sayBuilding(world, 'narrator', `Two residents left requests: ${copy.title}`, 'event');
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
    rememberWeek(world, person, { kind: 'unsettled', of: current.opensAt });
}
