/**
 * What a day was worth, in words: who stood on the summit, who came home, what your word cost, and what each of the
 * five will remember. Everything here is read from the day's record (places, hours, injuries, recorded answers). It
 * reads no private trust or mood, and it changes nobody. SCOPE: one line a person a day; the last page of the season.
 */
import { type ClimbState, clock, hurtLevel, MOUNTAINS, personOf } from './climb.ts';
import type { Facts, PersonFacts } from './debrief.ts';
import { DISCOVERIES } from './discoveries.ts';
import { type Mountain, place } from './mountain.ts';
import { MEMBERS, memberOf } from './party.ts';

/** Your own day. */
export interface YourDay {
  /** Highest place reached. The hut, if you never left it. */
  high: string;
  summitAt: number | null;
  homeAt: number | null;
  turnedAt: number | null;
  /** Where you turned, and the minutes of walking that were left to the summit. */
  turnedWhere: { name: string; left: number } | null;
  /** Walked on above the place where Ezra turned. */
  pastEzra: boolean;
  word: { hour: number; status: 'open' | 'kept' | 'broken' } | null;
}

export interface Memory {
  who: string;
  text: string;
}

const list = (names: string[]): string =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const nameOf = (id: string): string => memberOf(id).name;
const stayed = (f: PersonFacts): boolean => !!f.stayed;
/** The broad ledge on Kestrel Pike. */
const EZRA = 'shoulder';

export function yourDay(s: ClimbState): YourDay {
  const L = s.leader;
  const hut = MOUNTAINS[s.mountain]?.hut ?? 'hut';
  return {
    high: L.high ?? hut,
    summitAt: L.summitAt ?? null,
    homeAt: L.homeAt ?? null,
    turnedAt: L.turnedAt,
    turnedWhere: L.turnedAt !== null ? (L.turnedWhere ?? null) : null,
    pastEzra: s.beatsDone.includes(`you:past:${EZRA}`) || (s.mountain === 'kestrel' && !!L.summitAt),
    word: s.promise ? { hour: s.promise.hour, status: s.promise.status } : null,
  };
}

/** Did anybody go up at all? A day at the hut is not a climb. */
export const nobodyLeft = (facts: Facts, you: YourDay): boolean =>
  you.turnedAt === null &&
  you.summitAt === null &&
  (you.high === 'hut' || !you.high) &&
  Object.values(facts).every(stayed);

export function summitWords(facts: Facts, you: YourDay): string {
  const tops = Object.keys(facts).filter((id) => facts[id]?.summit);
  if (you.summitAt !== null)
    return tops.length
      ? `You stood on the summit at ${clock(you.summitAt)}. So did ${list(tops.map(nameOf))}.`
      : `You stood on the summit at ${clock(you.summitAt)}. None of the five did.`;
  return tops.length
    ? `${list(tops.map(nameOf))} stood on the summit. You did not.`
    : 'Nobody stood on the summit.';
}

export function homeWords(facts: Facts): string {
  const up = Object.entries(facts).filter(([, f]) => !stayed(f));
  const pick = (test: (f: PersonFacts) => boolean) => up.filter(([, f]) => test(f)).map(([id]) => nameOf(id));
  const out = pick((f) => f.homeAt === null);
  const late = pick((f) => f.homeAt !== null && !f.home);
  const kept = Object.entries(facts)
    .filter(([, f]) => stayed(f))
    .map(([id]) => nameOf(id));
  const bad = pick((f) => hurtLevel(f.hurt) === 'badly');
  const hurt = pick((f) => hurtLevel(f.hurt) === 'hurt');
  const were = (names: string[]) => (names.length > 1 ? 'were' : 'was');
  return [
    kept.length ? `${list(kept)} stayed at the hut.` : '',
    bad.length ? `${list(bad)} ${were(bad)} badly hurt.` : '',
    hurt.length ? `${list(hurt)} ${were(hurt)} hurt.` : '',
    out.length ? `${list(out)} did not come back that night.` : '',
    late.length ? `${list(late)} came back after dark.` : '',
    up.length && !out.length && !late.length
      ? `${kept.length ? 'Everyone who went up' : 'Everyone'} came back before dark.`
      : '',
  ]
    .filter(Boolean)
    .join(' ');
}

/** Minutes of walking below the summit at which a turn gives the summit up. */
const NEAR = 75;

const walk = (minutes: number): string =>
  minutes < 90
    ? `about ${Math.max(5, Math.round(minutes / 5) * 5)} minutes`
    : `about ${Math.round(minutes / 60)} hours`;

/** Your word, the place it held or broke, and its price. */
export function wordWords(you: YourDay, m: Mountain): string {
  const { word, turnedAt, turnedWhere } = you;
  const below = turnedWhere && you.summitAt === null && turnedWhere.left > 0;
  if (!word)
    return turnedAt !== null && below
      ? `You promised no hour. You turned at ${clock(turnedAt)}, ${walk(turnedWhere.left)} of walking below the summit.`
      : 'You promised no hour.';
  const hour = `${word.hour}:00`;
  if (word.status === 'kept') {
    const when = turnedAt !== null ? ` You turned at ${clock(turnedAt)}` : '';
    if (below)
      return `You kept your word. You had promised to turn at ${hour}.${when}, ${turnedWhere.name}. The summit was ${walk(turnedWhere.left)} of walking away${turnedWhere.left <= NEAR ? ', and you gave it up' : ''}.`;
    return `You kept your word. You had promised to turn at ${hour}.${when}${you.summitAt !== null ? ', with the summit behind you' : ''}.`;
  }
  if (word.status === 'broken')
    return `You broke your word. You had promised to turn at ${hour}, and half an hour later you had not.${you.summitAt !== null ? ` You stood on the summit of ${m.name}.` : ' You did not stand on the summit either.'}`;
  return `You promised to turn at ${hour}. The day ended before then.`;
}

type Event =
  | 'night'
  | 'hurt'
  | 'missing'
  | 'gaveUp'
  | 'kept'
  | 'broken'
  | 'summit'
  | 'pushed'
  | 'talk'
  | 'stayed'
  | 'day';
const LINES: Record<string, Record<Event, string[]>> = {
  tamar: {
    night: ['I teach people not to spend a night like that. Now I can tell them why.'],
    missing: [
      'I put a lamp in the window and left it there. Not everyone was back.',
      'I counted us at the table. The number was wrong, and I kept counting.',
    ],
    hurt: ['I knew the step was bad, and I took it. I will think about that one.'],
    gaveUp: [
      'You turned when you had said you would, with the summit in reach. I have not always managed that.',
    ],
    kept: ['You named an hour and you turned at it. That is most of the job.'],
    broken: ['You named an hour. Then the hour came. I noticed, and so did the others.'],
    summit: ['I stood up there and did not once think about my students. Almost not once.'],
    pushed: ['I went on because you insisted. Next time I would like to be asked.'],
    talk: ['I told you about the day I blamed the weather. I had not told anyone.'],
    stayed: ['I listened for boots on the path all day. Waiting is harder than climbing.'],
    day: [
      'Nobody hurried on the bad ground. I will remember that.',
      'Today people said what they thought before it was too late. That is rarer than a summit.',
    ],
  },
  oskar: {
    night: ['It gets very quiet up there at night. I talked to my camera.'],
    missing: [
      'I kept making jokes tonight. Nobody laughed. There was an empty place at the table.',
      'I wanted to go back out and look. I had my boots on.',
    ],
    hurt: ['It looked worse than it was. No, that’s not true. It hurt a lot.'],
    gaveUp: ['We could see it! And you turned round. I was so angry. I am a bit less angry now.'],
    kept: ['One thing about you: when you say an hour, you mean the hour.'],
    broken: ['So much for turning back on time. I should be pleased. I’m not sure I am.'],
    summit: ['I was up there. I forgot to take a picture. Can you believe that?'],
    pushed: ['You don’t have to shout, you know. I was coming anyway. Probably.'],
    talk: ['I told you about the photograph. You didn’t laugh. Thanks.'],
    stayed: ['A whole day beside a stove. Never again.'],
    day: [
      'Not the day I wanted. The light was good, though.',
      'I looked at the summit the whole way down. It looked back.',
    ],
  },
  nell: {
    night: ['I told Mum I would call. I kept thinking of her phone not ringing.'],
    missing: [
      'I couldn’t sleep. I listened for the door.',
      'I left the hut book open, so there would be something to write when they came in.',
    ],
    hurt: ['I fell, and I thought: so this is what it’s like. Then it was over, and it hurt.'],
    gaveUp: [
      'You said we would turn, and we turned, even that close. I was so glad, and I didn’t dare say it.',
    ],
    kept: ['You turned when you said. I could tell Mum the exact time.'],
    broken: ['You said we would turn. I kept looking at my watch, and then at you.'],
    summit: ['I was on top. Me! I don’t know what it’s called on my map yet.'],
    pushed: ['I went because you said I had to. I was frightened the whole way.'],
    talk: ['You asked about my maps, and you didn’t say they were useless.'],
    stayed: ['I drew the hut. It was the only thing I could see all day.'],
    day: [
      'My crampons stayed on. I counted that as a good day.',
      'I have a new name for the first slope. I won’t say it in front of Oskar.',
    ],
  },
  bilal: {
    night: ['The stove was up there with me, and the tea was down here. Think about that, friends.'],
    missing: [
      'I made tea for six, and some of it went cold.',
      'I kept a plate warm all night. I would do it again.',
    ],
    hurt: ['My bones will tell this story for a while, I think.'],
    gaveUp: ['To turn back so near, because you had said so. Ezra did that once. I thought of him.'],
    kept: ['You said an hour and you kept it. The tea tastes better for it.'],
    broken: [
      'Friend, you gave us an hour, and then you gave us another. I would rather have the truth at breakfast.',
    ],
    summit: ['I was up there with Ezra’s tin. It was a good place for it.'],
    pushed: ['You pushed me today, friend. I went. I would like us to speak about it some time.'],
    talk: ['You asked about the lamp. Tomorrow I will show you the heron.'],
    stayed: ['I kept the stove warm. Somebody must.'],
    day: [
      'One pot of tea, and nobody in a hurry. I ask for no more.',
      'I carried the stove up and I carried it down. A stove should see something of the world.',
    ],
  },
  wren: {
    night: ['It was cold. That’s all I’m saying about it.'],
    missing: [
      'Not everyone came back. I don’t want to talk about it.',
      'I stood outside with a torch for a long time. It was stupid. I’d do it again.',
    ],
    hurt: ['I’m fine. Stop looking at it.'],
    gaveUp: ['You turned. That close. I wouldn’t have. I’m still thinking about it.'],
    kept: ['You said when, and you did it. Fine. Good.'],
    broken: ['You said one thing and did another. I wrote it down.'],
    summit: ['Oskar said I wouldn’t. I did.'],
    pushed: ['Don’t insist with me again.'],
    talk: ['I showed you the page. You read all of it. People don’t.'],
    stayed: ['I counted birds. Eleven.'],
    day: [
      'There was a plant by the path. I went back to count the leaves.',
      'Better than I expected. Don’t tell Oskar.',
    ],
  },
};

/** What each of them will remember of the day. A line used on an earlier evening is not said again. */
export function remembers(s: ClimbState, facts: Facts, said: string[] = []): Memory[] {
  const you = yourDay(s);
  const near = you.summitAt === null && you.turnedWhere !== null && you.turnedWhere.left <= NEAR;
  const out: Memory[] = [];
  for (const { id } of MEMBERS) {
    const f = facts[id];
    if (!f || !personOf(s, id).body.alive) continue;
    const heard = !!s.promise?.hearers.includes(id) && !f.stayed;
    const pushed = s.lines.some((l) => {
      const asked = s.inputs[l.input];
      return l.who === id && l.verdict === 'complied' && asked?.t === 'say' && asked.force === 'insist';
    });
    const talked = s.journal.some(
      (j) => j.who === id && !!DISCOVERIES[id] && j.text.includes(DISCOVERIES[id].clue),
    );
    const level = hurtLevel(f.hurt);
    const happened: [Event, boolean][] = [
      ['stayed', !!f.stayed],
      ['night', f.homeAt === null],
      ['hurt', level === 'badly' || level === 'hurt'],
      ['missing', f.homeAt !== null && Object.values(facts).some((x) => !x.stayed && x.homeAt === null)],
      ['gaveUp', heard && you.word?.status === 'kept' && near && !f.summit],
      ['broken', heard && you.word?.status === 'broken'],
      ['summit', f.summit],
      ['talk', talked],
      ['pushed', pushed],
      ['kept', heard && you.word?.status === 'kept'],
      ['day', !f.stayed],
    ];
    const text = happened
      .filter(([, yes]) => yes)
      .flatMap(([event]) => LINES[id]?.[event] ?? [])
      .find((x) => !said.includes(x));
    if (text) out.push({ who: id, text });
  }
  return out;
}

/** The last page: where Ezra turned, who passed that place, who touched the rock, and what was written after. */
export function ezraWords(facts: Facts, you: YourDay): { told: string[]; book: string } {
  const m = MOUNTAINS.kestrel;
  if (!m) return { told: [], book: '' };
  const ledge = place(m, EZRA).alt;
  const high = (id: string) => place(m, id).alt;
  const ids = Object.keys(facts).filter((id) => !facts[id]?.stayed);
  // Somebody who turned, or fell, on the ridge above the ledge had gone on past it.
  const above = m.legs.filter((l) => l.from === EZRA).map((l) => l.name);
  const passed = ids.filter((id) => {
    const f = facts[id];
    return f && (f.summit || above.includes(f.turnedWhere ?? '') || above.includes(f.hurtWhere ?? ''));
  });
  const reached = ids.filter((id) => !passed.includes(id) && high(facts[id]?.high ?? m.hut) >= ledge);
  const youReached = !you.pastEzra && high(you.high) >= ledge;
  const told = [
    'Two summers ago Ezra turned back at the broad ledge on Kestrel Pike, because of the wind. “I will try again next year,” he wrote in the hut book.',
  ];
  const on = [...passed.map(nameOf), ...(you.pastEzra ? ['you'] : [])];
  const to = [...reached.map(nameOf), ...(youReached ? ['you'] : [])];
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
  if (on.length) told.push(`${cap(list(on))} went on past that place.`);
  if (to.length) told.push(`${cap(list(to))} came as far as he did${on.length ? ', and no further' : ''}.`);
  if (!on.length && !to.length) told.push('This summer nobody came as far as he did.');
  const tamar = facts.tamar;
  if (tamar && !tamar.stayed && high(tamar.high) >= ledge)
    told.push('Tamar Vale touched the rock where he had turned.');
  const bilal = facts.bilal;
  if (bilal?.summit)
    told.push('Bilal’s tin is empty now. Ezra’s tea was drunk on the summit, from his own mug.');
  else if (bilal) told.push('Bilal’s tin is still closed. The tea in it is for the summit.');
  const tops = [
    ...ids.filter((id) => facts[id]?.summit).map(nameOf),
    ...(you.summitAt !== null ? ['I'] : []),
  ];
  const out = ids.filter((id) => facts[id]?.homeAt === null);
  const book = out.length
    ? `${list(out.map(nameOf))} spent the night on the mountain. In the morning we were all at the table. Ezra, I understand the wind better now.`
    : tops.length
      ? `${list(tops)} stood on Kestrel Pike this summer. Ezra, we went on from your ledge. We left your page as it was.`
      : nobodyLeft(facts, you)
        ? 'We did not go up this time. Ezra, your page is still the last one about Kestrel Pike.'
        : you.word?.status === 'kept'
          ? `We turned at ${you.word.hour}:00, because I had said we would. Ezra, now I know what your sentence cost you. We will try again next year.`
          : 'We turned back below the summit. Ezra, we will try again next year.';
  return { told, book };
}
