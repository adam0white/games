/**
 * The debrief: the climb played again from its start with one of the player's inputs removed. The mountain is the
 * same (every world draw is keyed by place and minute), so what differs comes from that input and what the people
 * did with it, compounding. SCOPE: the player picks one of at most three things they said; one replay, shown as one
 * simulated alternative. It does not search combinations or claim the alternative is what "would" surely have
 * happened.
 */
import {
  type ClimbState,
  clock,
  dayAccount,
  FACTS,
  hurtLevel,
  type Input,
  MOUNTAINS,
  replayFrames,
  restore,
} from './climb.ts';
import { place, routeName } from './mountain.ts';
import { MEMBERS, memberOf } from './party.ts';

export interface PersonFacts {
  high: string;
  summit: boolean;
  home: boolean;
  homeAt: number | null;
  hurt: number;
  hurtWhere: string | null;
  turnedAt: number | null;
  turnedWhere: string | null;
  /** Stayed at the hut all day, because the leader asked. */
  stayed?: true;
}

export type Facts = Record<string, PersonFacts>;

const COUNT = ['None', 'One', 'Two', 'Three', 'Four', 'Five'];
/** What the season's last page says of one climb: who stood on the summit, who was hurt, who was back by dark. */
export function climbWords(facts: Facts): string {
  const list = (ids: string[]) => {
    const all = ids.map((id) => memberOf(id).name);
    return all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
  };
  const who = (test: (f: PersonFacts) => boolean) =>
    Object.keys(facts).filter((id) => facts[id] && test(facts[id]));
  const tops = who((f) => f.summit);
  const badly = who((f) => f.hurt > 0 && hurtLevel(f.hurt) === 'badly');
  const hurt = who((f) => f.hurt > 0 && hurtLevel(f.hurt) === 'hurt');
  const down = who((f) => f.home).length;
  const injured = (ids: string[], how: string) =>
    ids.length ? `${list(ids)} ${ids.length > 1 ? 'were' : 'was'} ${how}.` : '';
  return [
    tops.length ? `${list(tops)} reached the summit.` : 'Nobody reached the summit.',
    injured(badly, 'badly hurt'),
    injured(hurt, 'hurt'),
    down === 5
      ? 'Everyone returned to the hut by dark.'
      : `${COUNT[down]} of the five returned to the hut by dark.`,
  ]
    .filter(Boolean)
    .join(' ');
}

export function factsOf(s: ClimbState): Facts {
  const m = MOUNTAINS[s.mountain];
  if (!m) throw new Error('no mountain');
  const { dusk } = dayAccount(s);
  const out: Facts = {};
  for (const mem of s.members) {
    const worst = mem.injuries.reduce((a, b) => (b.severity > a.severity ? b : a), {
      severity: 0,
      leg: '',
      at: 0,
      caught: false,
    });
    const turnedEntry = s.journal.findLast(
      (j) => j.who === mem.id && j.text.includes('turned for home from'),
    );
    out[mem.id] = {
      high: mem.high,
      ...(mem.stayed ? { stayed: true } : {}),
      summit: mem.summitAt !== null,
      home: mem.homeAt !== null && mem.homeAt <= dusk,
      homeAt: mem.homeAt,
      hurt: worst.severity,
      hurtWhere: worst.leg ? (m.legs.find((l) => l.id === worst.leg)?.name ?? null) : null,
      turnedAt: mem.turnedAt,
      // The top outranks a turn: someone who stood on it is never read back as having turned below it.
      turnedWhere:
        mem.summitAt === null && mem.turnedAt !== null && turnedEntry
          ? originalRouteName(
              m,
              turnedEntry.text.split('turned for home from ')[1]?.replace(/\.$/, '') ?? null,
            )
          : null,
    };
  }
  return out;
}

/** Journal wording is presentation; exported facts keep the original route identity. */
function originalRouteName(m: (typeof MOUNTAINS)[string], text: string | null): string | null {
  return [...m.places, ...m.legs].find((r) => routeName(r) === text)?.name ?? text;
}

/** How much one person's climb differs between two runs: the outcomes a player cares about weigh most. */
function diffScore(a: PersonFacts, b: PersonFacts): number {
  let d = 0;
  if (a.summit !== b.summit) d += 3;
  if (a.home !== b.home) d += 4;
  if (Math.abs(a.hurt - b.hurt) > 0.15) d += 2 + Math.abs(a.hurt - b.hurt) * 2;
  if (a.high !== b.high) d += 1;
  if (a.homeAt !== null && b.homeAt !== null) d += Math.min(1, Math.abs(a.homeAt - b.homeAt) / 120);
  return d;
}

export interface Branch {
  input: number;
  who: string;
  score: number;
  /** "If you hadn't insisted at the col (10:40), Tamar would have turned back there." */
  sentence: string;
  /** What actually happened to them, in the same words. */
  actual: string;
  alternative: string;
}

/** The phrase for an input, from the player's side: "insisted that Tamar climb". */
export function inputPhrase(inp: Input): string {
  switch (inp.t) {
    case 'field-rules':
      return 'chose the new mountain plans';
    case 'say': {
      const who = inp.to === 'all' ? 'everyone' : memberOf(inp.to).name;
      const verb = inp.force === 'ask' ? 'asked' : inp.force === 'urge' ? 'urged' : 'insisted that';
      const what: Record<string, string> = {
        climb: 'keep climbing',
        descend: 'turn back',
        rest: 'rest',
        eat: 'eat',
        wait: 'wait',
        rope: `rope up with ${inp.with ? memberOf(inp.with).name : 'someone'}`,
        pack:
          inp.to === 'all'
            ? 'hand you their packs'
            : `hand you ${memberOf(inp.to).they === 'she' ? 'her' : 'his'} pack`,
        ahead: 'go on ahead',
        'scout-route': 'cross the next leg and report conditions',
        drink: 'drink',
        relieve: 'step aside',
        'escort-reach': `meet ${inp.with ? memberOf(inp.with).name : 'someone'} before going down`,
        escort: `go down with ${inp.with ? memberOf(inp.with).name : 'someone'}`,
        gather: `meet ${inp.with ? memberOf(inp.with).name : 'the other person'} and wait together`,
      };
      return inp.force === 'insist'
        ? `${verb} ${who} ${what[inp.act]}`
        : `${verb} ${who} to ${what[inp.act]}`;
    }
    case 'stay':
      return `asked ${memberOf(inp.to).name} to stay at the hut`;
    case 'release-person':
      return `asked ${memberOf(inp.to).name} to end ${memberOf(inp.to).they === 'she' ? 'her' : 'his'} mountain chapter`;
    case 'ask-life':
      return `asked ${memberOf(inp.to).name} about ${memberOf(inp.to).they === 'she' ? 'her' : 'his'} life`;
    case 'promise':
      return `promised to turn back at ${String(inp.hour).padStart(2, '0')}:00`;
    case 'tell':
      return `shared this news: “${FACTS[inp.fact].words}”`;
    case 'lead':
      if (inp.dir === 'near') return `walked close to ${inp.who ? memberOf(inp.who).name : 'someone'}`;
      if (inp.dir === 'with')
        return inp.who && inp.who !== 'party' ? `walked to ${memberOf(inp.who).name}` : 'kept with the party';
      return inp.dir === 'up'
        ? inp.via
          ? 'chose that route up'
          : 'led the way uphill'
        : inp.dir === 'down'
          ? 'turned back'
          : 'stopped';
    case 'fix':
      return 'fixed the rope';
    case 'scout':
      return 'went to look at the way up';
    case 'share':
      return `gave ${memberOf(inp.to).name} your food`;
  }
}

/** An outcome in words, without numbers: "stood on the top and was down by 16:20". */
/** "at the col" for a place, "on the ridge" for a leg: the names read as places a person stands. */
export function atOrOn(s: ClimbState, name: string): string {
  // A fall can belong to the climb before, on another mountain.
  const leg = Object.values(MOUNTAINS).some((m) => m.legs.some((l) => l.name === name));
  return leg && !MOUNTAINS[s.mountain]?.places.some((p) => p.name === name) ? `on ${name}` : `at ${name}`;
}

export function outcomeWords(s: ClimbState, f: PersonFacts): string {
  const m = MOUNTAINS[s.mountain];
  if (!m) return '';
  if (f.stayed) return 'stayed at the hut that day';
  const parts: string[] = [];
  if (f.summit) parts.push('reached the summit');
  else if (f.turnedWhere) parts.push(`turned back ${atOrOn(s, f.turnedWhere)}`);
  else parts.push(`climbed as far as ${place(m, f.high).name}`);
  const lv = hurtLevel(f.hurt);
  // Someone who turned back where they were hurt is told of one place, once.
  const where =
    f.hurtWhere && f.hurtWhere === f.turnedWhere && !f.summit
      ? 'there'
      : `on ${f.hurtWhere ?? 'the mountain'}`;
  if (lv === 'badly') parts.push(`was badly hurt ${where}`);
  else if (lv === 'hurt') parts.push(`was hurt ${where}`);
  if (f.homeAt === null) parts.push('was still on the mountain when it got dark');
  else if (f.home) parts.push(`was back at the hut by ${clock(f.homeAt)}`);
  else parts.push(`returned to the hut at ${clock(f.homeAt)}, after dark`);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}

/**
 * The few things the player said that could have mattered most, in the order they were said. This is a guess from the
 * record, made without replaying: how many people did what they were asked, how hard they were pushed, and whether one
 * of them was hurt, turned back, reached the summit or stayed out later that day. The same request counts once.
 */
export function choices(s: ClimbState, max = 3): number[] {
  const agreed = (i: number) =>
    s.lines.filter((l) => l.input === i && ['assented', 'complied'].includes(l.verdict)).map((l) => l.who);
  const eventful = (who: string, at: number): boolean => {
    const mem = s.members.find((x) => x.id === who);
    if (!mem) return false;
    return (
      mem.homeAt === null ||
      [mem.summitAt, mem.turnedAt, ...mem.injuries.map((x) => x.at)].some((t) => t !== null && t >= at)
    );
  };
  const weight = (i: number): number => {
    const inp = s.inputs[i];
    if (!inp || s.unheard.includes(i)) return 0;
    if (inp.t === 'promise') return 3;
    if (inp.t === 'tell' || inp.t === 'stay') return 2;
    if (inp.t !== 'say' || !s.lines.some((l) => l.input === i)) return 0;
    const people = agreed(i);
    return (
      (['climb', 'descend', 'ahead', 'escort'].includes(inp.act) ? 3 : 1) +
      (inp.force === 'insist' ? 1 : 0) +
      people.length / 2 +
      people.filter((who) => eventful(who, inp.at)).length
    );
  };
  const said = new Set<string>();
  return s.inputs
    .map((inp, i) => ({ i, inp, weight: weight(i) }))
    .filter((x) => x.weight > 0)
    .sort((a, b) => b.weight - a.weight || a.i - b.i)
    .filter(({ inp }) => {
      // Asked, urged or insisted: to the same person it is one thing.
      const key = inp.t === 'say' ? `${inp.act}:${inp.to}:${inp.with ?? ''}` : inputPhrase(inp);
      return !said.has(key) && said.add(key);
    })
    .slice(0, max)
    .map((x) => x.i)
    .sort((a, b) => a - b);
}

const withoutInput = (played: ClimbState, i: number) => played.inputs.filter((_, j) => j !== i);

function compare(played: ClimbState, alt: ClimbState, i: number): Branch | null {
  const a = factsOf(played);
  const b = factsOf(alt);
  let best: Branch | null = null;
  for (const x of MEMBERS) {
    const fa = a[x.id];
    const fb = b[x.id];
    if (!fa || !fb) continue;
    const score = diffScore(fa, fb);
    if (score < 1 || (best && best.score >= score)) continue;
    const inp = played.inputs[i];
    if (!inp) continue;
    const where = played.inputWhere[i] ?? 'the mountain';
    const actual = outcomeWords(played, fa);
    const alternative = outcomeWords(alt, fb);
    best = {
      input: i,
      who: x.id,
      score,
      actual,
      alternative,
      sentence: `If you hadn't ${inputPhrase(inp)} ${atOrOn(played, where)} (${clock(inp.at)}), ${x.name} would have ${perfect(alternative)}. Instead, ${x.they} ${actual}.`,
    };
  }
  return best;
}

/** "stood on the top and was down by 16:20" → "stood on the top and been down by 16:20". */
function perfect(words: string): string {
  return words.replace(/\bwas\b/g, 'been');
}

/** The day played once more without one input. Yields the minute reached; null means no outcome changed enough to tell. */
export function* replayWithout(
  startJson: string,
  played: ClimbState,
  i: number,
): Generator<number, Branch | null, void> {
  return compare(played, yield* replayFrames(restore(startJson), withoutInput(played, i)), i);
}

export const ALTERNATIVE_CAPTION =
  'This simulation uses the same mountain and weather, with one input removed. Small changes can affect later events. This is a possible outcome, not a certainty.';
