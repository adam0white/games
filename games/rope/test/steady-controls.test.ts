// @vitest-environment happy-dom
// Controls that stay where they are, the morning after a hard day, and words that agree with what happened.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { clock, MOUNTAINS, memberState, personOf, queueInput, step, stillHurt } from '../src/sim/climb.ts';
import { factsOf, outcomeWords } from '../src/sim/debrief.ts';
import { remembers } from '../src/sim/evening.ts';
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
  d.panel = 'people';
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
  // What cannot be asked is not shown. The way to make it possible is.
  expect(key('verb:climb')).toBeNull();
  expect(key('verb:with')?.textContent).toBe('stay with them');
  // With everyone home there is nobody to walk closer to.
  for (const mem of d.climb.members) mem.homeAt = d.climb.minute;
  d.renderSheet();
  expect(text('.verbs-reason')).toBe('Everyone is back at the hut.');
  expect(key('verb:with')).toBeNull();
});

it('says once, above the requests, that their food is gone, and keeps the row as it was', () => {
  const c = d.climb;
  const row = () =>
    [...document.querySelectorAll('.people-verbs > :not(.verbs-reason)')].map((el) => el.textContent);
  d.panel = 'main';
  d.renderSheet();
  const before = row();
  expect(before).toEqual(['to everyone ▾', 'climb on', 'turn back', 'more requests ▾']);
  const leg = MOUNTAINS[c.mountain]?.legs[0]?.id;
  for (const mem of c.members) {
    mem.rations = 0;
    mem.pos = { leg, t: 0.5 };
  }
  c.leader.pos = { leg, t: 0.5 };
  d.renderSheet();
  expect(row()).toEqual(before);
  expect(text('.verbs-reason')).toBe('They have no food left. You can share yours.');
  d.panel = 'more';
  d.renderSheet();
  expect(key('verb:rest')).not.toBeNull();
  expect(key('verb:eat')).toBeNull();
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
  const evening = remembers(c, factsOf(c))
    .map((x) => x.text)
    .join(' ');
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
  d.climbIntro();
  expect(text('.hut-sheet')).toContain('Summit: about 10:30 without ropes.');
  d.closePage();
  c.leader.pos = { place: 'col', leg: null, t: 0 };
  memberState(c, 'oskar').pos = { place: null, leg: 'gully', t: 0.02 };
  d.panel = 'route';
  d.renderSheet();
  expect(text('.sheet .label')).toContain('Which way up?');
  // Ridge and step are 67 and 49 minutes on the map, the channel and the scramble 55 and 30. A party takes longer.
  expect(key('verb:route:ridge')?.textContent).toContain('About 2 h 10 min to the summit, open to the wind.');
  expect(key('verb:route:gully')?.textContent).toContain(
    'About 1 h 40 min to the summit, out of the wind. Oskar is on it.',
  );
  // The leader walks on once a way is chosen, so a rope on that way is offered here.
  key('verb:fix:gully')?.click();
  expect(c.inputs.at(-1)).toMatchObject({ t: 'fix', via: 'gully' });
  expect(c.leader).toMatchObject({ route: 'gully', fixing: { leg: 'gully' } });
  for (let i = 0; i < 26; i++) step(c);
  d.panel = 'route';
  d.renderSheet();
  expect(key('verb:fix:gully')).toBeNull();
  expect(key('verb:route:gully')?.textContent).toContain('The rope is secure.');
  expect(key('verb:fix:ridge')).not.toBeNull();
});

it('offers the rope as a button where the leader stops for it', () => {
  const c = d.climb;
  c.leader.pos = { place: 'tower', leg: null, t: 0 };
  for (const m of c.members) m.pos = { place: 'tower', leg: null, t: 0 };
  d.disc.unlocked = ['rope', 'fix'];
  d.panel = 'main';
  d.renderSheet();
  const button = key('verb:fix');
  expect(button?.closest('.leader-bar')).not.toBeNull();
  button?.click();
  expect(c.inputs.at(-1)).toMatchObject({ t: 'fix' });
});

it('says on the last page who reached a summit, who was hurt and who was late', () => {
  const day = (over: Record<string, object> = {}) =>
    Object.fromEntries(
      d.climb.members.map((m: any) => [
        m.id,
        {
          high: 'hut',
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
    you: {
      high: 'hut',
      summitAt: null,
      homeAt: 1,
      turnedAt: 1,
      turnedWhere: null,
      pastEzra: false,
      word: null,
    },
    remembered: [],
    unhealed: [],
    notes: [],
  });
  d.season.history = [
    page(1, 'hollin', day()),
    page(2, 'tooth', day({ oskar: { hurt: 0.5, home: false }, wren: { hurt: 0.2 }, nell: { hurt: 0.05 } })),
    page(
      3,
      'kestrel',
      day({ tamar: { high: 'summit', summit: true }, nell: { high: 'summit', summit: true } }),
    ),
  ];
  d.season.over = true;
  d.climb.promise = { hour: 13, status: 'kept' };
  d.seasonPage();
  const words = [...document.querySelectorAll('.page h2 + p')].slice(1, 4).map((p) => p.textContent);
  expect(words).toEqual([
    'Nobody stood on the summit. Everyone came back before dark.',
    'Nobody stood on the summit. Oskar was badly hurt. Wren was hurt. Oskar came back after dark.',
    'Tamar Vale and Nell stood on the summit. You did not. Everyone came back before dark.',
  ]);
  // One flag, on the one summit they reached.
  expect(document.querySelectorAll('.page .peaks path[fill="var(--rope)"]')).toHaveLength(1);
  expect(document.querySelector('header')?.textContent ?? text('#app')).not.toContain('turn back at 13:00');
});

it('shows at most eight choices and skip, says each thing once, and offers nothing that cannot be done', () => {
  const c = d.climb;
  d.disc.unlocked = ['insist', 'tell', 'promise', 'rope', 'fix', 'pack', 'share'];
  d.disc.seen = ['intro-skip'];
  const at = (place: string | null, leg: string | null = null, t = 0) => ({ place, leg, t });
  const places: Record<string, [object, object]> = {
    'on the path together': [at(null, 'meadow', 0.5), at(null, 'meadow', 0.5)],
    'where the way splits': [at('col'), at('col')],
    'below a stretch that takes a rope': [at('tower'), at('tower')],
    'everybody out of earshot': [at('summit'), at(null, 'meadow', 0.5)],
    'the others far below': [at('col'), at(null, 'snow', 0.4)],
    'beside somebody who is hurt': [at(null, 'ridge', 0.4), at(null, 'ridge', 0.4)],
  };
  for (const [name, [leader, others]] of Object.entries(places)) {
    c.leader.pos = leader;
    for (const m of c.members) m.pos = { ...others };
    if (name === 'beside somebody who is hurt')
      memberState(c, 'nell').injuries.push({ at: c.minute, leg: 'ridge', severity: 0.2, caught: false });
    d.panel = 'main';
    d.renderSheet();
    const choices = [
      ...document.querySelectorAll<HTMLButtonElement>('.sheet .verb, .sheet .force, .leader-bar .verb'),
    ];
    expect(choices.length, name).toBeLessThanOrEqual(8);
    expect(
      choices.filter((b) => b.disabled).map((b) => b.textContent),
      name,
    ).toEqual([]);
    const said = [...document.querySelectorAll('#app *')]
      .filter((el) => !el.children.length && !el.closest('[hidden], .skip-button'))
      .map((el) => el.textContent?.trim() ?? '')
      .filter((words) => words.split(/\s+/).length > 3);
    expect(
      said.filter((words, i) => said.indexOf(words) !== i),
      name,
    ).toEqual([]);
  }
});

it('shows each further move once, and none that nobody could hear', () => {
  const c = d.climb;
  d.disc.unlocked = ['insist', 'tell', 'promise', 'rope', 'fix', 'pack', 'share'];
  c.known = ['ridge-solid'] as typeof c.known;
  c.leader.pos = { place: 'tower', leg: null, t: 0 };
  for (const m of c.members) m.pos = { place: 'tower', leg: null, t: 0 };
  const words = () =>
    [...document.querySelectorAll<HTMLButtonElement>('.sheet .verb, .leader-bar .verb')].map(
      (b) => b.textContent,
    );
  d.panel = 'leader-more';
  d.renderSheet();
  expect(words()).toContain('tell');
  expect(words().filter((w, i, all) => all.indexOf(w) !== i)).toEqual([]);
  for (const m of c.members) m.pos = { place: null, leg: 'meadow', t: 0.1 };
  d.renderSheet();
  expect(words()).not.toContain('tell');
});

it('lets you ask the others again once the one who fell is walking down', () => {
  const c = d.climb;
  c.leader.pos = { place: null, leg: 'ridge', t: 0.6 };
  for (const m of c.members) m.pos = { place: null, leg: 'ridge', t: 0.5 };
  const nell = memberState(c, 'nell');
  nell.injuries.push({ at: c.minute, leg: 'ridge', severity: 0.2, caught: false });
  const choices = () =>
    [...document.querySelectorAll('.sheet .verb, .sheet .force, .leader-bar .verb')].map(
      (b) => b.textContent,
    );
  d.panel = 'main';
  d.renderSheet();
  expect(choices()).toContain('turn her back');
  expect(choices()).not.toContain('climb on');
  nell.move = { leg: 'ridge', dir: 'down', fromT: 0.5, toT: 0, start: c.minute, end: c.minute + 30 };
  d.renderSheet();
  expect(choices()).toEqual(expect.arrayContaining(['walk to Nell', 'climb on', 'turn back']));
  expect(choices().length).toBeLessThanOrEqual(8);
  // Far from all of them, the sheet says once that nobody can hear.
  c.leader.pos = { place: null, leg: 'meadow', t: 0.1 };
  d.renderSheet();
  expect(document.querySelector('.sheet')?.textContent?.match(/hear you/g)).toHaveLength(1);
});

it('starts when the page that serves the fonts never answers', { timeout: 30_000 }, async () => {
  d.destroy();
  localStorage.clear();
  document.body.innerHTML = '<div id="app"></div>';
  Object.defineProperty(document, 'fonts', { configurable: true, value: { ready: new Promise(() => {}) } });
  try {
    d = new Game(document.querySelector('#app')!);
    const started = await Promise.race([
      d.boot().then(() => true),
      new Promise((done) => setTimeout(() => done(false), 15_000)),
    ]);
    expect(started).toBe(true);
    expect(text('.page-title')).toContain('Five people will climb three mountains');
  } finally {
    Reflect.deleteProperty(document, 'fonts');
  }
});
