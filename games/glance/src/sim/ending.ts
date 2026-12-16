/**
 * How the week ended, for five people, and the choices that led there. Every sentence follows from what the
 * morning pages recorded; nothing here scores anybody or adds different things together.
 */
import { clock, type Dawn, type GameState, keeperOf, nightTitle, watchFrom } from './dam.ts';
import { spoken } from './reading.ts';

export type EndingPerson = 'lane' | 'morgan' | 'callum' | 'dai' | 'nerys';
export interface Ending {
  title: string;
  opening: string;
  people: { id: EndingPerson; name: string; text: string }[];
  /** Two or three, in the order they happened. */
  choices: string[];
}

const day = (d: Dawn) => nightTitle(d.night);
const NEXT: Record<string, string> = {
  Monday: 'Tuesday',
  Tuesday: 'Wednesday',
  Wednesday: 'Thursday',
  Thursday: 'Friday',
  Friday: 'Saturday',
};
const morningAfter = (d: Dawn) => NEXT[day(d)] ?? 'the next';
const list = (xs: string[]) =>
  xs.length < 2 ? (xs[0] ?? '') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`;

export function weekFacts(s: GameState) {
  const dawns = s.dawns;
  const last = dawns.at(-1) as Dawn;
  const unwarned = dawns.filter((d) => d.mill === 'flooded' && !d.overtopped);
  return {
    last,
    lost: last.overtopped || last.daytimeLoss !== undefined,
    /** Nights when water came into the lane and the people had no useful warning. */
    unwarned,
    /** Of those, the nights when the warden did knock and the lane stayed in bed. */
    ignored: unwarned.filter((d) => d.warnedAt !== null && d.heed !== 'at once'),
    warned: dawns.filter((d) => d.mill === 'saved' && !d.overtopped),
    falseAlarms: dawns.filter((d) => d.falseAlarm),
    phoneOff: dawns.filter((d) => d.phoneOff),
    square: dawns.some((d) => d.square !== 'dry' && !d.overtopped),
  };
}
type Facts = ReturnType<typeof weekFacts>;

function lane(f: Facts): string {
  if (f.lost) {
    const heard = f.last.warnedAt !== null && f.last.heed !== 'no';
    return heard
      ? 'The water took the walls of the gardens and four front doors. Everybody was out of the lane, because the warden had knocked and they had gone. The houses stood empty until the spring.'
      : f.last.warnedAt !== null
        ? 'The warden knocked, and people stayed in bed. The fire brigade took them from the upstairs windows. The houses stood empty until the spring, and not everybody came back.'
        : 'Nobody in the lane had been told. The fire brigade took people from the upstairs windows. The houses stood empty until the spring, and not everybody came back.';
  }
  if (f.unwarned.length)
    return `Water came into the houses on ${list(f.unwarned.map(day))} night, with nobody ready for it. On Saturday there were carpets over every garden wall. ${f.warned.length ? `On ${list(f.warned.map(day))} they had been warned, and they asked why that could not happen every time.` : 'People were polite to the river authority, and did not ask it in.'}`;
  if (f.warned.length)
    return `Water came into the houses on ${list(f.warned.map(day))} night. The furniture was already upstairs. On Saturday they mopped the floors with the doors open and carried it all down again.`;
  return f.falseAlarms.length
    ? 'The lane stayed dry all week. People there talk about being got out of bed, and not about the river.'
    : 'The lane stayed dry all week. Hardly anybody there knows how close the water came.';
}

function morgan(f: Facts): string {
  if (f.lost)
    return f.last.warnedAt !== null && f.last.heed !== 'no'
      ? 'Morgan went round the lane with the warden and left last. He lost his house. He told the inquiry that a desk can only know what it is told, and that he had retired because he knew it.'
      : 'Morgan was awake, because he always was at one in the morning. He got his neighbours up the stairs himself. He lost his house, and he has not rung the desk since.';
  if (f.unwarned.length)
    return `Morgan had water in his kitchen on ${list(f.unwarned.map(day))} night. On Saturday he walked up to the desk with wet boots and read the log from the first page. He said the figures were no worse than the ones he used to get. He said the difference was ringing.`;
  if (f.warned.length)
    return 'Morgan had water over his floor and dry chairs upstairs. On Saturday he came up to the desk in wet boots, sat in his old chair and asked for the level. He wrote it in pencil in the margin of the log.';
  if (f.falseAlarms.length > 1)
    return 'Morgan’s house is dry. He says he rang the warden too often in his own first year, and that it took him two more to be believed again.';
  return 'Morgan’s house is dry. On Saturday he came up to the desk, sat in his old chair and asked for the level. He wrote it in pencil in the margin of the log.';
}

function callum(s: GameState, f: Facts): string {
  const k = keeperOf(s, 'callum');
  if (s.dawns.length < 3 && !s.dawns.some((d) => d.lines.some((l) => l.id === 'callum')))
    return 'The agency had a second keeper ready to start on Wednesday. Callum lived in Mill Lane, at number two, with his partner and their baby. He never worked a night at the dam.';
  const shoulder = k.strained
    ? ' His shoulder was torn. He had turned the wheel on it and told nobody. Dai had seen.'
    : '';
  if (f.lost)
    return `Callum was at the dam when the water went over. His partner and the baby were in Mill Lane. ${f.last.warnedAt !== null && f.last.heed !== 'no' ? 'She had gone with the others before it came.' : 'They got the two of them out of an upstairs window at first light.'} He gave his notice the same day.${shoulder}`;
  if (f.unwarned.length)
    return `On ${day(f.unwarned[0] as Dawn)} night the water came into Callum’s kitchen while he was at the dam, reading the gauge for me. His partner carried the cot upstairs on her own. He finished the week. He has asked the agency for day work.${shoulder}`;
  if (f.warned.length)
    return `The water came into Callum’s kitchen, and his partner and the baby were already upstairs. He has asked to stay at the dam.${shoulder || ' He reads the gauge twice now, and says when the two figures differ.'}`;
  return `Callum’s partner never had to move the cot. He has asked to stay at the dam.${shoulder || ' Dai lets him turn the wheel without watching.'}`;
}

function dai(s: GameState, f: Facts): string {
  const k = keeperOf(s, 'dai');
  const insisted = k.week.insisted + k.night.insisted;
  if (f.lost)
    return 'Dai had kept that dam for thirty-one years, and his father before him. He told the inquiry every figure he had given me, the right ones and the wrong ones. He has not been back up the hill.';
  if (insisted >= 4)
    return `The dam held, and Dai was there at the end. I insisted ${insisted} times this week. He did what I said, and he calls me “the desk” now. He has put in for his pension.`;
  if (k.week.naps + k.night.naps >= 2)
    return 'The dam held. Dai slept on watch because I told him to, and he has told everybody in the Bridge Inn about it. He says nobody at that desk ever asked if he was tired. He is staying another winter.';
  return 'The dam held. Dai says it usually does. He has started to write a small question mark beside the figures he isn’t sure of. He says that’s for me.';
}

function nerys(f: Facts): string {
  if (f.lost)
    return 'The Bridge Inn had water to the top of the bar. Nerys and her partner were upstairs. She has kept the chart of the river steps, with every figure she gave me.';
  const silent = f.phoneOff.find((d) => d.mill !== 'dry');
  if (silent)
    return `Nerys took her phone off the hook on ${day(silent)} night, and that was the night the water came. She has said sorry for it, and I have said sorry to her. She keeps the phone by the bed now.`;
  if (f.square)
    return 'The water came into the Bridge Inn. Nerys had moved the chairs. She opened on Saturday night with candles and no beer.';
  if (f.falseAlarms.length > 1)
    return 'Nerys is civil to me on the phone. She was got out of bed twice for nothing, and she tells it as a funny story, with my name in it.';
  return 'Nerys has kept the list of her river steps behind the bar. Customers read it. There is a pint waiting for whoever has the night desk.';
}

/** Each choice carries a weight, so the two or three that mattered most are the ones told. */
function choices(s: GameState, f: Facts): string[] {
  const found: { night: number; weight: number; text: string }[] = [];
  const add = (d: Dawn, weight: number, text: string) => found.push({ night: d.night, weight, text });
  const friday = s.dawns.find((d) => d.night === 5);
  for (const d of f.falseAlarms) {
    const after = s.dawns.find((x) => x.night === d.night + 1);
    if (after && after.mill !== 'dry')
      add(
        d,
        9,
        `On ${day(d)} I warned Mill Lane, and the river stayed low. On ${day(after)} Nerys’s phone was off the hook, and nobody told me that the water was in the lane.`,
      );
    else if (d === f.falseAlarms[0])
      add(
        d,
        4,
        `On ${day(d)} I warned Mill Lane for nothing. ${after ? 'The next night Nerys took her phone off the hook, and I had no eyes on the river.' : 'They will think twice the next time.'}`,
      );
  }
  for (const d of f.ignored)
    add(
      d,
      10,
      `On ${day(d)} the warden knocked on every door in Mill Lane. They had been got up for nothing before, and they were too slow, or stayed in bed.`,
    );
  for (const d of f.unwarned)
    if (d.warnedAt === null)
      add(d, 8, `On ${day(d)} the water reached Mill Lane, and I had not sent the warden.`);
    else if (d.heed === 'at once')
      add(
        d,
        8,
        `On ${day(d)} I sent the warden at ${clock(d.warnedAt)}. That was too late for people to move anything.`,
      );
  for (const d of f.warned)
    add(
      d,
      7,
      `On ${day(d)} I sent the warden at ${clock(d.warnedAt as number)}, before the water came. People had time to carry their things upstairs.`,
    );
  // What the week left in the dam for the last night.
  const eve = s.dawns.find((d) => d.night === f.last.night - 1);
  const left = eve?.series.at(-1)?.level;
  if (eve && left !== undefined) {
    if (left >= 4.8)
      add(
        eve,
        f.lost || f.last.mill !== 'dry' ? 9 : 5,
        `On ${morningAfter(eve)} morning I left the water at ${spoken(left)}. That night’s rain had almost no room behind the dam.`,
      );
    else if (left <= 4.2)
      add(
        eve,
        6,
        `On ${morningAfter(eve)} morning I left the water at ${spoken(left)}. That was room for the next night’s rain.`,
      );
  }
  // The figure that mattered: the largest error the desk believed on the last night.
  const believed = f.last.misses
    .filter((m) => m.gauge === 'level' && !m.caught)
    .sort((a, b) => Math.abs(b.said - b.truth) - Math.abs(a.said - a.truth))[0];
  if (believed && Math.abs(believed.said - believed.truth) >= 0.3)
    add(
      f.last,
      f.lost ? 8 : 3,
      `At ${clock(believed.at)} on ${day(f.last)} night ${believed.who === 'dai' ? 'Dai' : 'Callum'} said ${spoken(believed.said)}, and I did not have it read again. It was ${spoken(believed.truth)}.`,
    );
  const opened = f.last.series.find((x) => x.gate >= 3);
  if (!opened)
    add(f.last, f.lost ? 9 : 4, `On ${day(f.last)} night I never had the gate open by more than two turns.`);
  else if (opened.m <= watchFrom(f.last.night) + 120) {
    const turns = Math.round(
      f.last.series.find((x) => x.m >= watchFrom(f.last.night) + 120)?.gate ?? opened.gate,
    );
    if (turns >= 3)
      add(
        f.last,
        2,
        `On ${day(f.last)} I had the gate open by ${spoken(turns).split(' point ')[0]} turns at midnight, before the worst of the rain.`,
      );
  } else
    add(
      f.last,
      4,
      `On ${day(f.last)} night it was ${clock(opened.m)} before I had the gate open by three turns.`,
    );
  if (friday && s.falseAlarms === 1 && f.last.warnedAt !== null && f.last.heed === 'at once')
    add(f.last, 5, 'On Friday Morgan went round the lane with the warden, and people got up for him.');
  const top = found.sort((a, b) => b.weight - a.weight || a.night - b.night).slice(0, 3);
  return top.sort((a, b) => a.night - b.night).map((x) => x.text);
}

export function endingOf(s: GameState): Ending {
  const f = weekFacts(s);
  const when = f.last.daytimeLoss
    ? `on ${morningAfter(f.last)}, in daylight, with the day keeper at the wheel`
    : `at ${clock(f.last.series.at(-1)?.m ?? 0)} on ${day(f.last)} night`;
  return {
    title: f.lost ? 'The dam was lost' : 'The week is over',
    opening: f.lost
      ? `The water went over the top of the dam ${when}. This is what became of the people below it.`
      : f.unwarned.length
        ? 'The dam held for five nights. Mill Lane did not stay dry.'
        : f.warned.length
          ? 'The dam held for five nights. When the water came to Mill Lane, people were ready.'
          : 'The dam held for five nights, and the town stayed dry.',
    people: [
      { id: 'lane', name: 'Mill Lane', text: lane(f) },
      { id: 'morgan', name: 'Morgan', text: morgan(f) },
      { id: 'callum', name: 'Callum', text: callum(s, f) },
      { id: 'dai', name: 'Dai', text: dai(s, f) },
      { id: 'nerys', name: 'Nerys', text: nerys(f) },
    ],
    choices: choices(s, f),
  };
}
