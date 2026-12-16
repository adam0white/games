import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { canHear, memberState, queueInput, replay, startClimb, step } from '../src/sim/climb.ts';
import { recordInputs } from './archive.ts';

/** Authored host positions and paths, not a claim that anyone climbed to the col. */
function atCol() {
  const s = startClimb(2, 3);
  for (const x of [...s.members, s.leader]) {
    x.pos = { place: 'col', leg: null, t: 0 };
    x.path = ['meadow', 'moraine', 'snow'];
  }
  for (const x of s.members) x.high = 'col';
  return s;
}

it('someone who decides alone to go down asks for company, and waits 45 minutes before going', () => {
  const s = atCol();
  for (const x of s.members.filter((m) => m.id !== 'wren')) {
    x.pos = { place: 'hut', leg: null, t: 0 };
    x.homeAt = s.minute;
  }
  // Hurt, so the way up is closed and the way down is Wren's own choice. Nobody asked her.
  const wren = memberState(s, 'wren');
  wren.injuries.push({ at: s.minute, severity: 0.3, leg: 'snow', caught: false });
  for (let i = 0; i < 240 && wren.turnedAt === null; i++) step(s);
  const ask = s.lines.find((l) => l.who === 'wren' && l.reason === 'asks:company');
  const alone = s.journal.find((j) => j.who === 'wren' && j.text.includes('set off alone'));
  // The leader stood beside her all that time, so the journal does not say that nobody came.
  expect(alone?.text).toBe('You did not go down with Wren, who set off alone.');
  expect(ask?.says).toBe('I’m hurt. It’s fine. I am going down. Is anyone coming, or not?');
  expect(alone).toBeDefined();
  expect(alone!.at - ask!.at).toBeGreaterThanOrEqual(45);
});

it('someone who agreed to your request goes down without asking again', () => {
  const s = atCol();
  for (const x of s.members.filter((m) => m.id !== 'wren')) x.pos = { place: 'hut', leg: null, t: 0 };
  const input = queueInput(s, { t: 'say', to: 'wren', act: 'descend', force: 'insist' });
  for (let i = 0; i < 10; i++) step(s);
  expect(s.lines.some((l) => l.input === input && l.who === 'wren' && l.verdict === 'assented')).toBe(true);
  expect(memberState(s, 'wren').move?.dir).toBe('down');
  expect(s.lines.some((l) => l.reason === 'asks:company')).toBe(false);
});

it('an escort request produces a real HF answer and honest physical effects', () => {
  const s = atCol();
  // Authored pending host request, used to exercise the response without inventing an HF decision.
  memberState(s, 'nell').asks = { at: s.minute };
  const input = queueInput(s, {
    t: 'say',
    to: 'tamar',
    act: 'escort',
    force: 'insist',
    with: 'nell',
  });
  step(s);
  expect(s.lines.find((l) => l.input === input && l.who === 'tamar')?.verdict).toBe('assented');
  expect(memberState(s, 'tamar').ropedTo).toBe('nell');
  expect(memberState(s, 'nell').ropedTo).toBe('tamar');
  expect(memberState(s, 'nell').asks).toBeNull();
  expect(
    s.journal.some((j) => j.who === 'tamar' && j.text.includes('went down with Nell, roped together')),
  ).toBe(true);
  const admitted = recordInputs();
  for (let i = 0; i < 90; i++) step(s);
  const receipt = admitted.find(
    (i) =>
      i.kind === 'action.resolved' &&
      i.payload.person === 'tamar' &&
      i.payload.outcome?.actionId === 'descend' &&
      i.payload.outcome.status === 'completed',
  );
  expect(receipt).toBeDefined();
  if (receipt?.kind === 'action.resolved')
    expect(receipt.payload.outcome!.end - receipt.payload.outcome!.start).toBeGreaterThan(0);
});

it('turning home answers a request within earshot', () => {
  const s = atCol();
  // Authored host request and location; no HF decision is simulated.
  const asker = memberState(s, 'wren');
  asker.asks = { at: s.minute };
  expect(canHear(s, asker.id)).toBe(true);
  queueInput(s, { t: 'lead', dir: 'down' });
  step(s);
  expect(asker.asks).toBeNull();
  expect(s.journal.some((j) => j.who === asker.id && j.text.includes('had someone to walk down with'))).toBe(
    true,
  );
});

it('refuses the legacy owner replay without changing its source file', () => {
  const url = new URL('../docs/playtests/owner-2026-10-19-kestrel-334144833.json', import.meta.url);
  const original = readFileSync(url, 'utf8');
  const e = JSON.parse(original);
  expect(() => replay(e.start, e.inputs, undefined, 3)).toThrow(/fresh|unsupported|older/i);
  expect(readFileSync(url, 'utf8')).toBe(original);
});

it('two people side by side who both want to go down set off together, and neither says that nobody came', () => {
  const s = atCol();
  const [tamar, bilal] = ['tamar', 'bilal'].map((id) => memberState(s, id));
  if (!tamar || !bilal) throw Error('missing');
  for (const x of s.members.filter((m) => m !== tamar && m !== bilal)) x.homeAt = s.minute;
  // Both are hurt, so going down is each one's own choice. The leader is at the far end of the mountain.
  for (const m of [tamar, bilal])
    m.injuries.push({ at: s.minute, severity: 0.3, leg: 'snow', caught: false });
  s.leader.pos = { place: 'summit', leg: null, t: 0 };
  const turned = (id: string) => memberState(s, id).turnedAt;
  for (let i = 0; i < 240 && (turned('tamar') === null || turned('bilal') === null); i++) step(s);
  expect(turned('tamar')).not.toBeNull();
  expect(turned('bilal')).not.toBeNull();
  expect(Math.abs((turned('tamar') ?? 0) - (turned('bilal') ?? 0))).toBeLessThanOrEqual(15);
  expect(s.members.filter((m) => m.asks)).toEqual([]);
  expect(s.journal.filter((j) => /asked who would come/.test(j.text))).toHaveLength(1);
  expect(s.journal.some((j) => /Nobody came/.test(j.text))).toBe(false);
});
