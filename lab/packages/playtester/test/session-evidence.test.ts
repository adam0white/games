import { expect, it } from 'vitest';
import {
  acted,
  answeredInputs,
  candidates,
  clarityReport,
  compareCohorts,
  findEdges,
  matchReplies,
  PERSONAS,
  type PlayAction,
  type PlayEvent,
  playDays,
  playSession,
  readSession,
  rememberedQuality,
  runCohort,
  type SessionTrace,
  type ShownEvent,
  StyleMind,
  summarise,
} from '../src/index.ts';
import { Cliffhanger, Garden, Lull, Toy } from './toys.ts';

const player = { ...PERSONAS.completionist, temperature: 0 };
const press: PlayAction = { id: 'wait', label: 'Wait for high tide', kind: 'adjust', promise: 1, focus: 0 };
class Ferry extends Toy {
  name = 'ferry';
  presses: string[] = [];
  actions() {
    return [press];
  }
  apply(id: string, requestId?: string) {
    if (id !== 'wait' || !requestId) throw Error('The ferry needs a press and its request ID');
    this.presses.push(requestId);
    this.pending.push({
      kind: 'arrival',
      summary: 'The ferry docked.',
      salience: 1,
      valence: 0.9,
      answers: { requestId },
    });
  }
  override observe() {
    const screen = super.observe();
    if (screen.over) screen.outcome = 'win';
    return screen;
  }
}

it('counts a game wait button, its closing response and reward once each', () => {
  const game = new Ferry(3);
  const { played, summary } = runCohort({
    game: 'ferry',
    build: 'test',
    make: () => game,
    seeds: [1],
    personas: [player],
  });
  const trace = played[0]?.trace;
  if (!trace) throw Error('missing ferry trace');
  expect(game.presses).toHaveLength(1);
  expect(trace.beats[0]).toMatchObject({ choice: 'wait', requestId: game.presses[0] });
  expect(trace.closingShown).toEqual([{ k: 'arrival', v: 0.9, a: { requestId: game.presses[0] } }]);
  expect([...answeredInputs(trace, 9)]).toEqual([0]);
  expect(readSession(trace).choices.input).toBe(1);
  expect(summary.personas[0]?.inputs).toEqual({ adjust: 1 });
  expect(summary.personas[0]?.rewardsPerSession).toBe(1);
  expect(summary.rewardedBy).toEqual({ arrival: 1 });
  expect(summary.edges.find((e) => e.subject === 'idle')).toBeUndefined();
  expect(summary.clarity.find((f) => f.signal === 'first-input')).toMatchObject({
    status: 'measurement',
    seconds: 0,
  });
  expect(acted({ choice: 'wait' })).toBe(false);
});

const reply: PlayEvent = {
  kind: 'answer',
  summary: 'I heard you.',
  salience: 0.4,
  valence: 0,
  answers: true,
};
it('allocates one reply to one request, with explicit support for batched replies', () => {
  const mind = new StyleMind('mischief');
  for (const [beat, id] of ['a', 'b', 'c'].entries()) mind.applied(beat, { ...press, mischief: true }, id);
  expect(mind.credit(3, [reply]).answered).toHaveLength(1);
  expect(mind.inputs.get('wait')).toMatchObject({ tries: 3, answered: 1 });
  expect(mind.credit(4, [{ ...reply, answers: { requestId: 'a' } }]).answered).toHaveLength(0);
  expect(mind.inputs.get('wait')).toMatchObject({ tries: 3, answered: 1, ignored: 1 });
  const presses = ['a', 'b', 'c'].map((requestId) => ({ id: 'call', requestId }));
  const assign = (targets: ShownEvent['a'][]) =>
    [...matchReplies(presses, targets, (a) => a).keys()].map((x) => x.requestId);
  expect(assign([['call']])).toEqual(['a']);
  expect(assign([1, { requestId: 'a' }])).toEqual(['a', 'b']);
  expect(assign([{ requestId: 'c' }, { requestId: 'c' }])).toEqual(['c']);
  expect(assign([{ batch: ['a', 'a', 'c', 'absent'] }])).toEqual(['a', 'c']);
});

function scripted(actions: string[]): SessionTrace {
  const tr = playSession(new Lull(3), player, 1);
  const first = tr.beats[0];
  if (!first) throw Error('missing first beat');
  tr.beats = actions.map((choice, i) => ({
    ...first,
    t: 3 * i,
    offered: 2,
    choice,
    requestId: String(i),
    shown: [],
  }));
  tr.ended.t = 3 * actions.length;
  tr.closingShown = [];
  return tr;
}

it('uses the same assignment in edge and clarity reports, including the last screen', () => {
  const tr = scripted(Array(7).fill('press'));
  for (const beat of tr.beats) beat.mischief = true;
  tr.closingShown = [{ k: 'reply', v: 0, a: 1 }];
  expect([...answeredInputs(tr, 9)]).toEqual([4]);
  expect(clarityReport(tr).find((f) => f.signal === 'unanswered-input')).toMatchObject({ beats: 4 });
  expect(
    findEdges([{ trace: tr, persona: player }]).find((e) => e.kind === 'mischief-ignored')?.detail,
  ).toContain('5 tries, answered 20%');
  tr.closingShown = [{ k: 'reply', v: 1, a: { batch: ['4', '5', '6'] } }];
  expect([...answeredInputs(tr, 9)]).toEqual([4, 5, 6]);
});

function crowd(): PlayEvent[] {
  // More moderately salient items than this HF player can attend to at once.
  return Array.from({ length: 10 }, (_, i) => ({
    kind: 'visitor',
    summary: `Visitor ${i}`,
    valence: 0,
    salience: 0.8,
  }));
}

it('associates attended percepts by identity even when the text is identical', () => {
  class News extends Lull {
    override observe() {
      const screen = super.observe();
      if (!screen.over)
        screen.events = [
          { kind: 'setback', summary: 'The bell rings', valence: -0.9, salience: 0 },
          ...crowd(),
          { kind: 'reward', summary: 'The bell rings', valence: 0.9, salience: 1 },
        ];
      return screen;
    }
  }
  const tr = playSession(new News(3), player, 1);
  expect(tr.beats[0]?.noticed.filter((s) => s === 'The bell rings')).toHaveLength(1);
  expect(tr.moments.some((m) => m.kind === 'rewarded')).toBe(true);
  expect(tr.moments.some((m) => m.kind === 'setback')).toBe(false);
});

it('shows missed replies to structural reviewers without teaching the mischief policy', () => {
  class Whisper extends Toy {
    name = 'whisper';
    actions() {
      return [{ ...press, id: 'tease', mischief: true }];
    }
    apply(_id: string, requestId?: string) {
      if (!requestId) throw Error('missing request');
      this.pending.push(...crowd(), { ...reply, salience: 0, answers: { requestId } });
    }
  }
  const tr = playSession(new Whisper(24), { ...PERSONAS.mischief, temperature: 0 }, 1);
  expect(tr.beats.some(acted)).toBe(true);
  expect([...answeredInputs(tr, 9)]).toHaveLength(tr.beats.filter(acted).length);
  expect(tr.beats.flatMap((b) => b.noticed)).not.toContain(reply.summary);
  expect(tr.moments.filter((m) => m.kind === 'answered')).toHaveLength(0);
  expect(tr.moments.some((m) => m.kind === 'ignored')).toBe(true);
});

it('withholds the availability warning when an old trace omitted the menu while looking away', () => {
  const tr = scripted(Array(15).fill('press'));
  for (const b of tr.beats) {
    b.stance = 'look-away';
    b.offered = 0;
    delete b.screen;
    delete b.requestId;
    b.choice = 'wait';
  }
  expect(clarityReport(tr).find((f) => f.signal === 'first-choice-available')).toMatchObject({
    status: 'unmeasured',
  });
});

it('samples the first beat of each elapsed minute and stops at the cap', () => {
  for (const step of [7, 23, 39, 59]) {
    const times: number[] = [];
    const tr = playSession(new Garden(), { ...player, beatSeconds: step }, 1, {
      maxMinutes: 5,
      onDecide: (level, t) => {
        if (level === 'minute') times.push(t);
      },
    });
    expect(times).toEqual([0, 1, 2, 3, 4].map((m) => Math.ceil((m * 60) / step) * step));
    expect(tr.ended.t).toBe(300);
  }
  const tr = scripted(['a', 'b', 'c', 'd', 'e', 'f']);
  for (const [i, b] of tr.beats.entries()) {
    b.t = i * 23;
    b.engagement = i === 5 ? 1 : 0;
  }
  expect(rememberedQuality(tr)).toBeCloseTo(1 / 3);
});

it('retains each evening and settles or releases only its own bedtime', () => {
  const early = playSession(new Lull(3), PERSONAS.returner, 1);
  expect(early.player.agenda.commitments.find((c) => c.label === 'going to bed')?.status).toBe('released');
  const days = playDays(new Cliffhanger(), PERSONAS.returner, 1, { days: 1 });
  const [first, second] = days.sessions;
  if (!first || !second) throw Error('missing second evening');
  expect(first.player).not.toBe(second.player);
  expect(first.player.now).toBeLessThan(second.startedAt);
  const bedtime = (tr: SessionTrace) =>
    tr.player.agenda.commitments.filter((c) => c.label === 'going to bed').map((c) => c.status);
  // HF chose a twenty-minute break before the window opened. Those bookings are released.
  expect(first.ended.t).toBeLessThan(28 * 60);
  expect(second.ended.t).toBeLessThan(28 * 60);
  expect(bedtime(first)).toEqual(['released']);
  expect(bedtime(second)).toEqual(['released', 'released']);
  second.player.agenda.commitments.length = 0;
  expect(bedtime(first)).toEqual(['released']);
  const inWindow = playSession(
    new Lull(3),
    {
      ...PERSONAS.returner,
      mustStopAfter: { ...PERSONAS.returner.mustStopAfter, minutes: 2 },
    },
    1,
  );
  expect(bedtime(inWindow)).toEqual(['kept']);
});

it('preserves the first tied alternating run and reads a long loop in linear work', () => {
  const trace = scripted([...Array.from('ab'.repeat(8)), ...Array.from('cd'.repeat(8))]);
  const edge = () => findEdges([{ trace, persona: player }]).find((e) => e.kind === 'degenerate-loop');
  expect(edge()?.subject).toBe('a / b');
  trace.beats = scripted(Array.from('ab'.repeat(1000))).beats;
  trace.ended.t = trace.beats.length * 3;
  let reads = 0;
  for (const beat of trace.beats) {
    const choice = beat.choice;
    Object.defineProperty(beat, 'choice', {
      get() {
        reads++;
        return choice;
      },
    });
  }
  expect(edge()?.detail).toContain('2000 inputs running');
  expect(reads).toBeLessThan(40 * trace.beats.length);
});

it('counts prototype names normally in game labels, input kinds and designer suggestions', () => {
  const tr = scripted(['tap']);
  const first = tr.beats[0];
  if (!first) throw Error('missing first beat');
  first.kind = 'constructor';
  tr.final.chapter = '__proto__';
  tr.ended.reason = 'quit';
  tr.closingShown = [{ k: 'toString', v: 1 }];
  const s = summarise({ game: 'test', build: 'one', seeds: [1] }, [player], [{ persona: player, trace: tr }]);
  expect(s.rewardedBy.toString).toBe(1);
  expect(s.personas[0]?.inputs.constructor).toBe(1);
  expect(Object.entries(s.personas[0]?.quitAt ?? {})).toEqual([['__proto__', 1]]);
  expect(candidates(s).find((p) => p.id === 'ease-quit:__proto__')).toMatchObject({ evidence: 1 });
  expect(JSON.parse(JSON.stringify(s))).toEqual(s);
});

it('compares legacy Warren releases and reports a complete reversal of outcomes', () => {
  const tr = scripted(['tap']);
  const old = summarise(
    { game: 'the-warren-0.1.0', build: 'the-warren-0.1.0', seeds: [1] },
    [player],
    [{ persona: player, trace: tr }],
  );
  const before = old.personas[0];
  if (!before) throw Error('missing summary');
  before.outcomes = { win: 1 };
  const next = structuredClone(old);
  next.game = 'the-warren';
  next.build = '0.2.0';
  next.personas = [{ ...before, outcomes: { loss: 1 } }];
  const changes = compareCohorts(old, next);
  expect(changes).toMatchObject({
    game: 'the-warren',
    from: '0.1.0',
    to: '0.2.0',
    personas: [{ wins: [1, 0], losses: [0, 1] }],
  });
  expect(changes.lines.join('\n')).toContain('wins 1/1 → 0/1, losses 0/1 → 1/1');
  expect(changes.lines.join('\n')).not.toContain('no change');
  expect(() => compareCohorts(old, { ...next, game: 'the-pass' })).toThrow('different games');
});

it('rejects empty cohorts and invalid caps before loading a game', () => {
  const spec = {
    game: 'test',
    build: 'one',
    make: () => {
      throw Error('unexpected game load');
    },
    seeds: [1],
  };
  expect(() => runCohort({ ...spec, seeds: [] })).toThrow('at least one seed');
  for (const maxMinutes of [0, -1, NaN, Infinity])
    expect(() => runCohort({ ...spec, maxMinutes })).toThrow('minutes');
});
