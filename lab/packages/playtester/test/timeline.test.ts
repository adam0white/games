import { expect, it } from 'vitest';
import { make } from '../adapters/ferry.ts';
import { PERSONAS, playSession, readSession, summarise, timelineHtml, traceTimeline } from '../src/index.ts';

function ferry() {
  return playSession(make(1), PERSONAS.completionist, 1);
}

it('plots the synthetic ferry and distinguishes replies from identical ambient lines', () => {
  const trace = ferry();
  const plot = traceTimeline(trace);
  expect(plot).toMatchObject({
    inputs: 11,
    shown: 11,
    noticed: 8,
    unknown: 0,
    duration: 180,
    ending: 'game-over',
    quitAt: null,
    lull: { start: 99, end: 123, seconds: 24 },
  });
  const crowd = trace.beats.find((beat) => beat.shown.length === 11);
  if (!crowd) throw Error('Expected the third crossing to be crowded');
  expect(crowd.noticed).toContain('A hand goes up.');
  expect(plot.rows.find((r) => r.t === crowd.t)).toMatchObject({ shown: 1, noticed: 0 });
  const html = timelineHtml(trace);
  expect(html).toContain('Longest lull from 1:39 to 2:03. Game ended at 3:00.');
  expect(html).not.toMatch(/A hand goes up|Voluntary quit|<script|requestId|player.spec/);
});

it('includes a closing reply, counts a batch once, and labels old attention evidence unknown', () => {
  const trace = ferry();
  trace.beats = [];
  trace.ended = { reason: 'quit', t: 9, clock: 'dusk', why: 'private reasoning' };
  trace.closingShown = [{ k: 'call', v: 1, a: { batch: ['one', 'two'] } }];
  trace.closingNoticedIndices = [0];
  expect(traceTimeline(trace)).toMatchObject({
    inputs: 0,
    shown: 1,
    noticed: 1,
    unknown: 0,
    quitAt: 9,
    lull: null,
  });
  expect(timelineHtml(trace)).toContain('Voluntary quit at 0:09.');
  delete trace.closingNoticedIndices;
  expect(traceTimeline(trace)).toMatchObject({ noticed: 0, unknown: 1, rows: [{ noticed: null }] });
  expect(timelineHtml(trace)).not.toContain('private reasoning');
  expect(timelineHtml(trace)).toContain('Attention evidence is missing');
});

it('measures the actual final interval and keeps the right chapter when game clocks repeat', () => {
  const trace = ferry();
  const beat = trace.beats[0];
  if (!beat) throw Error('missing first beat');
  trace.beats = [
    {
      ...beat,
      t: 0,
      engagement: 0.75,
      clock: 'noon',
      chapter: 'dock',
      kind: '</text><script>untrusted</script>',
    },
    { ...beat, t: 4, engagement: 0.04, clock: 'noon', chapter: 'cove' },
  ];
  trace.ended = { reason: 'agenda', t: 5.5, clock: 'noon', why: 'work' };
  trace.closingShown = [];
  expect(readSession(trace).longestLull).toMatchObject({ startSecond: 4, seconds: 1.5 });
  const summary = summarise(
    { game: 'ferry', build: 'one', seeds: [1] },
    [PERSONAS.completionist],
    [{ persona: PERSONAS.completionist, trace }],
  );
  expect(summary.personas[0]?.lull).toMatchObject({ max: 1.5, where: 'cove' });
  expect(traceTimeline(trace).quitAt).toBeNull();
  const html = timelineHtml(trace);
  expect(html).toContain('Prior commitment at 0:05.50.');
  expect(html).toContain('&#60;script&#62;untrusted');
  expect(html).not.toContain('<script>');
});
