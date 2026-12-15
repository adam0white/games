// How the Sunday vote answers the week. Scripted players over many seeds.
// node scripts/vote-rates.ts [seeds] [edition] [first seed]   (ROWS=1 for each week, ROWS=say for the words, ONLY=pattern for some players)
// Players with the same Monday to Wednesday share those days, so a seed costs about five weeks of play.
import { KAPICI, RIDS, type Rid } from '../src/sim/building-cast.ts';
import type { Memory } from '../src/sim/building-types.ts';
import {
  actBuilding as act,
  buildingEngine,
  openBuilding,
  restoreBuilding,
  advanceBuildingMinute as step,
} from '../src/sim/hf-game.ts';
import { currentTies } from '../src/sim/hf-readings.ts';
import { activeContestedSituation, canResolveContestedSituation } from '../src/sim/hf-situations.ts';
import {
  faceToFace,
  GAME_VERSION,
  type GameState,
  openTasks,
  type Place,
  rOf,
  travelMinutes,
} from '../src/sim/hf-view.ts';
import { ENOUGH, FAVOUR, meetingOptions, sorryFor, VOTES_NEEDED, weigh } from '../src/sim/hf-vote.ts';
import type { BuildingEdition } from '../src/sim/hf-world.ts';
import { hashUnit } from '../src/sim/rng.ts';

interface Player {
  /** A careless player forgets half the orders and answers no requests. */
  careful: boolean;
  ask: 'as they meet' | 'round on Thursday' | 'never';
  lies?: boolean;
  /** Careful until everyone has been asked, careless from Friday. */
  coasts?: boolean;
}
export const PLAYERS: Record<string, Player> = {
  'careful, asks when they meet': { careful: true, ask: 'as they meet' },
  'careful, asks all on Thursday': { careful: true, ask: 'round on Thursday' },
  'careful, never asks': { careful: true, ask: 'never' },
  'careful until Thursday, asks': { careful: true, ask: 'round on Thursday', coasts: true },
  'careful, asks, tells lies': { careful: true, ask: 'as they meet', lies: true },
  'careless, asks when they meet': { careful: false, ask: 'as they meet' },
  'careless, never asks': { careful: false, ask: 'never' },
};
interface Answers {
  asked: Partial<Record<Rid, { said: 'yes' | 'no'; at: number }>>;
  flips: Rid[];
}
const dayOf = (s: GameState) => Math.floor(s.minute / 1440) + 1;
/** Someone with no promise yet. From @23 a refusal can be asked again on another day. */
const canAsk = (s: GameState, id: Rid) => {
  const r = rOf(s, id);
  return !r.word || (r.word === 'no' && !!r.answered && Math.floor(r.answered.at / 1440) + 1 !== dayOf(s));
};

function nextPlace(s: GameState, p: Player, careful: boolean): Place | null {
  const here = s.k.at;
  const day = dayOf(s);
  const asking =
    p.ask === 'never' || day < 4
      ? undefined
      : RIDS.find((id) => canAsk(s, id) && rOf(s, id).where === 'home' && here !== `door:${id}`);
  if (p.ask === 'round on Thursday' && day === 4 && s.minute % 1440 > 600 && asking) return `door:${asking}`;
  const goal = (t: ReturnType<typeof openTasks>[number]) => (t.carried || !t.pickup ? t.place : t.pickup);
  const open = openTasks(s)
    .filter((t) => goal(t) !== here && (careful || t.carried || hashUnit(s.seed, 991, t.id) < 0.5))
    .sort((a, b) => a.by - b.by || travelMinutes(s, here, goal(a)) - travelMinutes(s, here, goal(b)));
  if (open[0]) return goal(open[0]);
  if (p.ask === 'as they meet' && asking) return `door:${asking}`;
  return here === 'room' ? null : 'room';
}

/** Play up to the morning of `until`, or to the Sunday meeting. */
function play(s: GameState, p: Player, until: number, answers: Answers): void {
  while ((s.phase === 'day' || s.phase === 'night') && dayOf(s) < until) {
    const words = s.residents.map((r) => r.word);
    if (s.phase === 'night') act(s, { kind: 'next' });
    else {
      const careful = p.careful && !(p.coasts && dayOf(s) > 4);
      if (!s.k.walk && s.k.busyTask === null && s.k.busyUntil <= s.minute) turn(s, p, careful, answers);
      step(s);
    }
    s.residents.forEach((r, i) => {
      if (words[i] === 'yes' && r.word === 'no') answers.flips.push(r.id);
    });
  }
}
function turn(s: GameState, p: Player, careful: boolean, { asked, flips }: Answers): void {
  const request = activeContestedSituation(s);
  if (request && careful && canResolveContestedSituation(s))
    act(s, {
      kind: 'settle-situation',
      situation: request.id,
      choice: hashUnit(s.seed, 992, request.id) < 0.5 ? 0 : 1,
    });
  for (const who of faceToFace(s)) {
    if (p.ask !== 'never' && dayOf(s) >= 4 && canAsk(s, who)) {
      act(s, { kind: 'word', who });
      const said = rOf(s, who).word;
      if (said) asked[who] = { said, at: s.minute };
    }
    if (p.lies && rOf(s, who).told.length < 2 && dayOf(s) >= 4) {
      const promisedNow = rOf(s, who).word === 'yes' && asked[who]?.at === s.minute;
      act(s, { kind: 'invent', who, about: RIDS[(RIDS.indexOf(who) + 1) % 5] as Rid, trait: 'lazy' });
      // A promise given and taken back in one turn. The caller only compares whole turns.
      if (promisedNow && rOf(s, who).word === 'no') flips.push(who);
    }
  }
  if (s.k.walk || (!careful && s.minute % 60 >= 30)) return;
  const to = nextPlace(s, p, careful);
  if (to) act(s, { kind: 'go', to });
}

/** A careful player reads the counts and says the thing that can help. A careless one says nothing. */
function attend(s: GameState, p: Player): number | undefined {
  const { meeting } = s;
  if (!meeting?.stands || meeting.done) return undefined;
  const unaided = meeting.stands.filter((x) => x.vote === 'yes').length;
  const useful = meetingOptions(s).find((o) => {
    const why = s.meeting?.stands?.find((x) => x.who === o.who)?.why;
    const gain = o.move === 'favour' ? FAVOUR : o.move === 'apologise' && why ? sorryFor(why.kind) : 0;
    return weigh(rOf(s, o.who).memories ?? []) + gain >= ENOUGH;
  });
  if (useful && p.careful && !p.coasts) act(s, { kind: 'speak', move: useful.move, who: useful.who });
  else act(s, { kind: 'next' });
  return unaided;
}

/** Play on from here without changing `s`. */
const copyOf = (s: GameState): GameState => restoreBuilding(buildingEngine(s).state());

const clock = (m: number) =>
  `d${Math.floor(m / 1440) + 1} ${Math.floor((m % 1440) / 60)}:${String(m % 60).padStart(2, '0')}`;
const tally = () => ({
  weeks: 0,
  won: 0,
  unaided: 0,
  swayed: 0,
  yes: 0,
  promised: 0,
  kept: 0,
  silent: 0,
  told: 0,
  away: 0,
  refused: 0,
  onTime: 0,
  late: 0,
  missed: 0,
});

function count(n: ReturnType<typeof tally>, s: GameState, { asked, flips }: Answers, unaided?: number) {
  n.weeks++;
  if (s.meeting?.raise) n.won++;
  if ((unaided ?? s.meeting?.yes ?? 0) >= VOTES_NEEDED) n.unaided++;
  if (s.meeting?.move?.worked) n.swayed++;
  n.yes += s.meeting?.yes ?? 0;
  for (const r of s.reports) {
    n.onTime += r.done;
    n.late += r.late;
    n.missed += r.missed;
  }
  for (const id of RIDS) {
    const vote = rOf(s, id).vote;
    if (asked[id]?.said === 'no') n.refused++;
    if (asked[id]?.said !== 'yes') continue;
    n.promised++;
    if (flips.includes(id)) n.told++;
    else if (vote === 'yes') n.kept++;
    else if (vote === 'away') n.away++;
    else n.silent++;
  }
}

function explain(s: GameState, { asked, flips }: Answers) {
  const like = (id: Rid) =>
    currentTies(buildingEngine(s), id).find((t) => t.otherId === KAPICI)?.affection ?? 0;
  const cells = RIDS.map(
    (id) =>
      `${id}:${asked[id]?.said ?? '-'}${flips.includes(id) ? '!' : ''}>${rOf(s, id).vote}(${like(id).toFixed(2)})`,
  );
  console.log(`    ${s.meeting?.yes}-${s.meeting?.no} ${cells.join(' ')}`);
  const bad = s.tasks.filter((t) => t.done === undefined || t.done > t.by || t.wrongDoor);
  console.log(`    not on time: ${bad.map((t) => `${t.kind}/${t.for} ${clock(t.by)}`).join('; ')}`);
  if (!s.meeting?.stands) return;
  const kinds = (memories: Memory[]) => {
    const seen: Record<string, number> = {};
    for (const m of memories) seen[m.kind] = (seen[m.kind] ?? 0) + 1;
    return JSON.stringify(seen).replaceAll('"', '');
  };
  for (const id of RIDS) {
    const memories = rOf(s, id).memories ?? [];
    console.log(`      ${id} ${weigh(memories)} ${kinds(memories)}`);
  }
  console.log(`    move ${JSON.stringify(s.meeting.move ?? null)}`);
  if (process.env.ROWS === 'say')
    for (const line of s.said)
      if (
        dayOf(s) === Math.floor(line.at / 1440) + 1 ||
        /taken back|about Sunday/.test(line.text) ||
        asked[line.who as Rid]?.at === line.at
      )
        console.log(`      ${clock(line.at)} ${line.who}: ${line.text}`);
}

if (process.argv[1]?.endsWith('vote-rates.ts')) {
  const seeds = Number(process.argv[2] ?? 6);
  const edition = (process.argv[3] ?? GAME_VERSION) as BuildingEdition;
  const first = Number(process.argv[4] ?? 1000);
  const chosen = Object.entries(PLAYERS).filter(([name]) => new RegExp(process.env.ONLY ?? '.').test(name));
  const totals = Object.fromEntries(chosen.map(([name]) => name).map((name) => [name, tally()]));
  console.log(`edition ${edition}, ${seeds} seeds from ${first}`);
  for (let i = 0; i < seeds; i++)
    for (const careful of [true, false]) {
      if (!chosen.some(([, p]) => p.careful === careful)) continue;
      const seed = first + i * 17;
      const s = openBuilding(seed, edition);
      play(s, { careful, ask: 'never' }, 4, { asked: {}, flips: [] });
      for (const [name, p] of chosen)
        if (p.careful === careful) {
          const copy = copyOf(s);
          const answers: Answers = { asked: {}, flips: [] };
          play(copy, p, 8, answers);
          const unaided = attend(copy, p);
          count(totals[name] as ReturnType<typeof tally>, copy, answers, unaided);
          if (process.env.ROWS) {
            console.log(`  ${seed} ${name}`);
            explain(copy, answers);
          }
        }
    }
  for (const [name, n] of Object.entries(totals)) {
    const mean = (x: number) => (x / n.weeks).toFixed(1);
    console.log(
      `${name.padEnd(30)} won ${n.won}/${n.weeks} (${n.unaided} before speaking, ${n.swayed} swayed), yes ${mean(n.yes)} | promised ${n.promised}: kept ${n.kept}, broken without a word ${n.silent}, taken back and said so ${n.told}, away ${n.away} | refused ${n.refused} | jobs on time ${mean(n.onTime)} late ${mean(n.late)} missed ${mean(n.missed)}`,
    );
  }
}
