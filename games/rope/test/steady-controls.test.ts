// @vitest-environment happy-dom
// Controls that stay where they are, the morning after a hard day, and words that agree with what happened.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { campFacts, campFallback } from '../src/sim/camp.ts';
import { clock, MOUNTAINS, memberState, personOf, queueInput, step, stillHurt } from '../src/sim/climb.ts';
import { factsOf, outcomeWords } from '../src/sim/debrief.ts';
import { newSeason } from '../src/sim/season.ts';
import { Game } from '../src/ui/game.ts';

vi.mock('../src/ui/scene.ts', () => ({
  Scene: class {
    mount = async () => {};
    draw() {}
    destroy() {}
    at = new Map();
  },
}));
vi.mock('@adam0white/lab-client', async (original) => ({
  ...(await original<typeof import('@adam0white/lab-client')>()),
  personaChannel: () => ({ ready: Promise.resolve(), enabled: false, setEnabled() {}, request: vi.fn() }),
  watchPersonaCheckpoint: () => () => {},
}));
vi.mock('../src/ui/lab.ts', () => ({
  lab: {
    setPersonaRecording() {},
    allowPersonaRecording() {},
    build: () => ({ c: 'test' }),
    screen() {},
    milestone() {},
    trackRun: () => () => {},
    captureSave() {},
    telemetryOn: false,
    setTelemetryOff() {},
  },
}));

// A test reaches private members of the page.
let d: any;
const text = (selector: string) => document.querySelector(selector)?.textContent ?? '';
beforeEach(async () => {
  vi.stubGlobal('requestAnimationFrame', (fn: FrameRequestCallback) =>
    setTimeout(() => fn(performance.now()), 0),
  );
  vi.stubGlobal('cancelAnimationFrame', () => {});
  vi.stubGlobal('indexedDB', undefined);
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  vi.stubGlobal(
    'Worker',
    class {
      postMessage() {}
      terminate() {}
    },
  );
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  d = new Game(document.querySelector('#app')!);
  await d.boot();
  const { season, climb } = newSeason(7);
  d.season = season;
  d.climb = climb;
  d.start = season.start;
  d.disc = { unlocked: [], seen: [] };
  d.continuity.localOnly = true;
  d.continuity.attach({ season, climb });
  d.closePage();
});
afterEach(() => {
  d.destroy();
  vi.unstubAllGlobals();
});

const key = (name: string) => document.querySelector<HTMLButtonElement>(`[data-key="${name}"]`);

it('keeps every button the same element, and its focus, while time stands still', () => {
  d.target = 'nell';
  d.verb = 'descend';
  d.panel = 'force';
  d.slowUntil = performance.now() + 5000;
  d.renderSheet();
  const ask = key('force:ask');
  const lead = key('verb:lead');
  ask?.focus();
  expect(document.activeElement).toBe(ask);
  // The reading pause ends, a note leaves and somebody answers: each of them draws the sheet again.
  d.slowUntil = 0;
  d.renderSheet(true);
  d.dismissNote();
  d.climb.journal.push({ at: d.climb.minute, text: 'Something else happened.' });
  d.renderSheet(true);
  expect(key('force:ask')).toBe(ask);
  expect(key('verb:lead')).toBe(lead);
  expect(document.activeElement).toBe(ask);
  // It still does its work, for the request on the page now.
  const sent = vi.spyOn(d, 'send').mockImplementation(() => {});
  d.target = 'oskar';
  d.renderSheet();
  key('force:ask')?.click();
  expect(sent).toHaveBeenCalledWith({ t: 'say', to: 'oskar', act: 'descend', force: 'ask' });
});

it('keeps the folded-out warning open and the people row in place when the words change', () => {
  d.target = 'all';
  d.panel = 'main';
  d.renderSheet();
  const chip = key('to:nell');
  memberState(d.climb, 'nell').asks = { at: d.climb.minute };
  d.renderSheet();
  expect(key('to:nell')).toBe(chip);
  expect(chip?.textContent).toContain('asks who will go down');
});

it('says once why nobody can be asked', () => {
  const last = MOUNTAINS[d.climb.mountain]?.legs.at(-1)?.id;
  for (const mem of d.climb.members) mem.pos = { leg: last, t: 0.9 };
  d.renderSheet();
  expect(text('.verbs-reason')).toBe('They cannot hear you. Walk closer.');
  expect(document.querySelectorAll('.people-verbs .verb-reason')).toHaveLength(0);
  expect(key('verb:climb')?.disabled).toBe(true);
  // With everyone home there is nobody to walk closer to.
  for (const mem of d.climb.members) mem.homeAt = d.climb.minute;
  d.renderSheet();
  expect(text('.verbs-reason')).toBe('Everyone is back at the hut.');
  expect(key('verb:climb')?.disabled).toBe(true);
});

it('says once, above the requests, that their food is gone, and keeps the row as it was', () => {
  const c = d.climb;
  const row = () =>
    [...document.querySelectorAll('.people-verbs > :not(.verbs-reason)')]
      .slice(0, 6)
      .map((el) => el.textContent);
  d.panel = 'main';
  d.renderSheet();
  const before = row();
  expect(before[5]).toContain('more requests');
  const leg = MOUNTAINS[c.mountain]?.legs[0]?.id;
  for (const mem of c.members) {
    mem.rations = 0;
    mem.pos = { leg, t: 0.5 };
  }
  c.leader.pos = { leg, t: 0.5 };
  d.renderSheet();
  expect(row()).toEqual(before);
  expect(text('.verbs-reason')).toBe('They have no food left. You can share yours.');
  expect(key('verb:eat')?.disabled).toBe(true);
});

it('lets someone still hurt speak once, and leaves them at the hut if the player says so', async () => {
  const c = d.climb;
  expect(stillHurt(c)).toEqual([]);
  c.climbNo = 2;
  const wren = personOf(c, 'wren');
  (wren.body as any).injuries = [{ part: 'leg', severity: 0.35 }];
  const nell = personOf(c, 'nell');
  (nell.body as any).injuries = [{ part: 'arm', severity: 0.2 }];
  d.climbIntro();
  expect(document.querySelectorAll('.still-hurt')).toHaveLength(2);
  expect(text('.hut-sheet').split('It still hurts').length - 1).toBe(1);
  expect(text('[data-sore="wren"]')).toContain('Wren is still hurt from the last climb');
  document.querySelector<HTMLElement>('[data-stay="wren"]')?.click();
  expect(document.querySelector('[data-stay="wren"]')?.getAttribute('aria-pressed')).toBe('true');
  d.sentAt = -Infinity;
  document.querySelector<HTMLElement>('[data-hour="13"]')?.click();
  await vi.waitFor(() => expect(c.promise?.hour).toBe(13));
  expect(c.inputs.filter((input: any) => input.t === 'stay')).toEqual([
    { t: 'stay', to: 'wren', at: c.startMinute + 1 },
  ]);
  expect(memberState(c, 'wren').homeAt).not.toBeNull();
  expect(memberState(c, 'nell').homeAt).toBeNull();
  expect(outcomeWords(c, factsOf(c).wren as any)).toBe('stayed at the hut that day');
  queueInput(c, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 40; i++) step(c);
  expect(memberState(c, 'wren').pos.place).toBe('hut');
  expect(c.members.filter((m: any) => m.id !== 'wren').some((m: any) => m.pos.place !== 'hut')).toBe(true);
  expect(c.journal.some((j: any) => /Wren stayed at the hut/.test(j.text))).toBe(true);
});

it('writes who left the hut when they leave, and not before', () => {
  const { climb } = newSeason(7);
  const left = () => climb.journal.filter((j) => /left the hut/.test(j.text)).map((j) => j.text);
  for (let i = 0; i < 10; i++) step(climb);
  const alone = climb.members.filter((m) => m.pos.place !== 'hut').length;
  if (!alone) expect(left()).toEqual([]);
  queueInput(climb, { t: 'lead', dir: 'up' });
  queueInput(climb, { t: 'say', to: 'all', act: 'climb', force: 'ask' });
  for (let i = 0; i < 40; i++) step(climb);
  for (const m of climb.members) {
    const gone = m.pos.place !== 'hut';
    const named = left().some((t) => t.includes('five of them') || t.includes(personOf(climb, m.id).name));
    expect([m.id, named]).toEqual([m.id, gone]);
  }
  expect(left().some((t) => /you/i.test(t))).toBe(true);
  expect(clock(climb.minute)).toBe('05:50');
});

it('tells each outcome once, and a fall and a turn in one place as one', () => {
  const c = d.climb;
  const evening = campFallback(campFacts(c, 'Hollin Crag')).join(' ');
  for (const m of c.members) expect(evening).not.toContain(outcomeWords(c, factsOf(c)[m.id] as any));
  const words = outcomeWords(c, {
    high: 'hut',
    summit: false,
    home: true,
    homeAt: c.minute,
    hurt: 0.6,
    hurtWhere: 'the snow slope below the pass',
    turnedAt: c.minute,
    turnedWhere: 'the snow slope below the pass',
  });
  expect(words.split('snow slope').length - 1).toBe(1);
  expect(words).toContain('was badly hurt there');
});

it('says who lost trust after being pushed, and names the pairs that are tied', () => {
  const c = d.climb;
  const voice = personOf(c, 'nell').will.voices.find((v) => v.voiceId === 'leader');
  if (!voice) throw Error('no voice');
  c.inputs.push({ t: 'say', to: 'nell', act: 'rest', force: 'insist', at: c.minute });
  const input = c.inputs.length - 1;
  c.lines.push({ at: c.minute, who: 'nell', input, verdict: 'complied', reason: '', says: 'Fine.' });
  d.panel = 'main';
  d.renderSheet();
  expect(text('.request-result')).not.toContain('trust');
  const people = c.people.map((p: any) =>
    p.id === 'nell'
      ? {
          ...p,
          will: {
            ...p.will,
            voices: [{ ...voice, history: [{ at: c.minute * 60000, delta: -0.04, reason: 'pushed' }] }],
          },
        }
      : p,
  );
  c.people = people;
  memberState(c, 'wren').ropedTo = 'nell';
  memberState(c, 'nell').ropedTo = 'wren';
  d.renderSheet();
  expect(text('.request-result')).toContain('You pushed Nell too hard. She trusts you a little less.');
  expect(text('.sheet')).toContain('Tied together: Nell and Wren.');
});

it('tells how far it is to the summit by each way, the wind on it, and who is on it', () => {
  const c = d.climb;
  const hollin = MOUNTAINS[c.mountain];
  const ways = hollin?.legs.filter((l) => l.from === 'col') ?? [];
  expect(ways.map((l) => l.id)).toEqual(['ridge', 'gully']);
  // 300 minutes to the pass, then the first way up from there.
  d.climbIntro();
  expect(text('.hut-sheet')).toContain('Summit: about 8 h away.');
  d.closePage();
  c.leader.pos = { place: 'col', leg: null, t: 0 };
  memberState(c, 'oskar').pos = { place: null, leg: 'gully', t: 0.02 };
  d.panel = 'route';
  d.renderSheet();
  expect(text('.sheet .label')).toContain('Which way up?');
  // Ridge and step are 104 and 72 minutes on the map, the channel and the scramble 78 and 39.
  expect(key('verb:route:ridge')?.textContent).toContain('About 3 h to the summit, open to the wind.');
  expect(key('verb:route:gully')?.textContent).toContain(
    'About 2 h to the summit, out of the wind. Oskar is on it.',
  );
});

it('offers the rope as a button where the leader stops for it', () => {
  const c = d.climb;
  c.leader.pos = { place: 'tower', leg: null, t: 0 };
  for (const m of c.members) m.pos = { place: 'tower', leg: null, t: 0 };
  d.panel = 'main';
  d.renderSheet();
  const button = [...document.querySelectorAll<HTMLButtonElement>('.ask-bar button')].find(
    (b) => b.textContent === 'secure a rope',
  );
  expect(button).toBeDefined();
  button?.click();
  expect(c.inputs.at(-1)).toMatchObject({ t: 'fix' });
});

it('says on the last page who reached a summit, who was hurt and who was late', () => {
  const day = (over: Record<string, object> = {}) =>
    Object.fromEntries(
      d.climb.members.map((m: any) => [
        m.id,
        {
          high: '',
          summit: false,
          home: true,
          homeAt: 1,
          hurt: 0,
          hurtWhere: null,
          turnedAt: 1,
          ...over[m.id],
        },
      ]),
    );
  const page = (climbNo: number, mountain: string, facts: object) => ({
    climbNo,
    mountain,
    facts,
    notes: [],
  });
  d.season.history = [
    page(1, 'hollin', day()),
    page(2, 'tooth', day({ oskar: { hurt: 0.5, home: false }, wren: { hurt: 0.2 }, nell: { hurt: 0.05 } })),
    page(3, 'kestrel', day({ tamar: { summit: true }, nell: { summit: true } })),
  ];
  d.season.over = true;
  d.climb.promise = { hour: 13, status: 'kept' };
  d.seasonPage();
  const words = [...document.querySelectorAll('.page h2 + p')].map((p) => p.textContent);
  expect(words).toEqual([
    'Nobody reached the summit. Everyone returned to the hut by dark.',
    'Nobody reached the summit. Oskar was badly hurt. Wren was hurt. Four of the five returned to the hut by dark.',
    'Tamar Vale and Nell reached the summit. Everyone returned to the hut by dark.',
  ]);
  // One flag, on the one summit they reached.
  expect(document.querySelectorAll('.page .peaks path[fill="var(--rope)"]')).toHaveLength(1);
  expect(document.querySelector('header')?.textContent ?? text('#app')).not.toContain('turn back at 13:00');
});
