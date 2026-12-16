import { describe, expect, it } from 'vitest';
import { CAST_MOMENTS } from '../../sim/cast-moments.ts';
import { MOMENTS } from '../../sim/moments.ts';
import { OUTCOME_MOMENTS } from '../../sim/outcome-moments.ts';
import type { Ctx, Moment } from '../../sim/types.ts';
import { FRIDAY_HANDOVER, WEEK_THREE } from '../../sim/week3.ts';
import {
  actForAnswer,
  isPlace,
  lightAt,
  PLACE_PROPS,
  placeOf,
  resolveProps,
  resolveSpec,
  sceneForMoment,
  soundsFor,
} from './data.ts';
import { ACT_KINDS, PEOPLE, PLACES } from './types.ts';

// Every moment the game can show, taken from the simulation's own lists (never a hand-kept list of ids).
const ALL: Moment[] = [...MOMENTS, ...CAST_MOMENTS, FRIDAY_HANDOVER, ...WEEK_THREE, ...OUTCOME_MOMENTS];
const ctx = (m: Moment): Ctx => ({
  day: m.day,
  flags: {},
  missedMum: 0,
  tired: false,
  chosen: {},
  note: '',
  week: Math.ceil(m.day / 7),
  weekday: ((m.day - 1) % 7) + 1,
  phrases: [],
});

describe('scene data for the real moments', () => {
  it('has moments to check', () => {
    expect(ALL.length).toBeGreaterThan(100);
  });

  it('draws every place the simulation names', () => {
    const named = [...new Set(ALL.map((m) => m.place))].sort();
    // A new place in the simulation should fail here, not fall back to the flat without anyone noticing.
    expect(named.filter((p) => !isPlace(p))).toEqual([]);
  });

  it.each(ALL.map((m) => [m.id, m] as const))(
    '%s resolves to a known place with every object set',
    (_id, m) => {
      const scene = sceneForMoment(m.id, m.place);
      expect(PLACES).toContain(scene.place);
      expect(scene.place).toBe(placeOf(m.place));
      const wanted = PLACE_PROPS[scene.place];
      expect(Object.keys(scene.props).sort()).toEqual(Object.keys(wanted).sort());
      for (const [key, fallback] of Object.entries(wanted)) {
        expect(typeof scene.props[key], key).toBe(typeof fallback);
        if (typeof scene.props[key] === 'number') expect(Number.isFinite(scene.props[key])).toBe(true);
      }
      for (const person of scene.people) {
        expect(PEOPLE).toContain(person);
        expect(person).not.toBe('dilan');
      }
      expect(new Set(scene.people).size).toBe(scene.people.length);
    },
  );

  it('gives every place an option can move her to a drawing', () => {
    const moved = new Set<string>();
    for (const m of ALL) {
      let options: { placeId?: string }[] = [];
      try {
        options = typeof m.options === 'function' ? m.options(ctx(m)) : m.options;
      } catch {
        // Some option lists need a live game; the moment's own place is checked above.
      }
      for (const o of options) if (o.placeId) moved.add(o.placeId);
    }
    expect(moved.size).toBeGreaterThan(3);
    for (const place of moved) expect(PLACES).toContain(placeOf(place));
  });

  it('knows who is there and what has changed', () => {
    expect(sceneForMoment('alarm-1', 'bed').props.alarm).toBe(true);
    expect(sceneForMoment('bed-1', 'bed').props).toMatchObject({ alarm: false, notebook: true });
    expect(sceneForMoment('late-1', 'depot').people).toEqual(['murat']);
    expect(sceneForMoment('late-8', 'depot').props.tea).toBe(true);
    expect(sceneForMoment('handover-5', 'depot')).toMatchObject({ people: ['ece'], props: { sheet: true } });
    expect(sceneForMoment('reading-10', 'depot').people).toEqual(['ece', 'murat']);
    expect(sceneForMoment('ece-1', 'depot').people).toEqual([]);
    expect(sceneForMoment('ece-13', 'home').props.phoneLit).toBe(true);
    expect(sceneForMoment('shelf-visit-6', 'home')).toMatchObject({ people: ['aylin'], props: { shelf: 3 } });
    expect(sceneForMoment('shelf-5', 'home').props.shelf).toBe(2);
    expect(sceneForMoment('bus-12', 'bus').props.standing).toBe(true);
    expect(sceneForMoment('dinner-3', 'aylin')).toMatchObject({
      people: ['aylin'],
      props: { cake: true, setting: true },
    });
    expect(sceneForMoment('bowl-5', 'bowling').people).toEqual(['ece', 'murat']);
    expect(sceneForMoment('lunch-12', 'yard').people).toEqual([]);
  });

  it('falls back to the place alone for an id it has never seen', () => {
    expect(sceneForMoment('something-new-99', 'depot')).toEqual({
      place: 'depot',
      people: [],
      props: { ...PLACE_PROPS.depot },
    });
    expect(sceneForMoment('something-new-99', 'nowhere').place).toBe('home');
    expect(sceneForMoment('alarm-1', 'depot').props.alarm).toBeUndefined();
  });

  it('does not add rain to the bus', () => {
    expect(sceneForMoment('bus-11', 'bus').props.rain).toBe(false);
  });
});

describe('objects', () => {
  it('keeps only the objects a place has, with the right type', () => {
    const props = resolveProps('home', { shelf: 3, gymBag: false, pins: 4, letter: 1 as unknown as boolean });
    expect(props.shelf).toBe(3);
    expect(props.gymBag).toBe(false);
    expect(props.letter).toBe(false);
    expect('pins' in props).toBe(false);
  });

  it('resolves a spec the game passes', () => {
    const spec = resolveSpec({
      place: 'gym',
      minuteOfDay: 1445,
      day: 5,
      people: ['aylin', 'dilan', 'nobody', 'aylin'],
      mood: { tired: 3 },
    });
    expect(spec).toMatchObject({ place: 'home', minute: 5, people: ['aylin'], mood: { tired: 1, tense: 0 } });
  });
});

describe('light by minute of day', () => {
  const blue = (hex: string) => Number.parseInt(hex.slice(5, 7), 16);
  const red = (hex: string) => Number.parseInt(hex.slice(1, 3), 16);

  it('is dark blue with the lamps off at 06:40', () => {
    const l = lightAt(6 * 60 + 40);
    expect(l.phase).toBe('predawn');
    expect(l.lamp).toBe(0);
    expect(l.daylight).toBeLessThan(0.2);
    expect(blue(l.skyTop)).toBeGreaterThan(red(l.skyTop) * 2);
  });

  it('is full day at noon, warm at dusk and lamplit at night', () => {
    expect(lightAt(12 * 60 + 40)).toMatchObject({ phase: 'day', daylight: 1, lamp: 0, moon: false });
    const dusk = lightAt(18 * 60 + 10);
    expect(dusk.phase).toBe('dusk');
    expect(red(dusk.skyLow)).toBeGreaterThan(blue(dusk.skyLow));
    expect(dusk.lamp).toBeGreaterThan(0.3);
    expect(lightAt(21 * 60 + 30)).toMatchObject({ phase: 'night', daylight: 0, lamp: 1, moon: true });
  });

  it('never jumps, wraps at midnight and always gives colours', () => {
    for (let m = 0; m < 1440; m++) {
      const a = lightAt(m);
      const b = lightAt(m + 1);
      expect(Math.abs(a.daylight - b.daylight)).toBeLessThan(0.03);
      expect(a.skyTop).toMatch(/^#[0-9a-f]{6}$/);
      expect(a.skyLow).toMatch(/^#[0-9a-f]{6}$/);
      expect(a.orbX).toBeGreaterThanOrEqual(0);
      expect(a.orbX).toBeLessThanOrEqual(1);
      expect(a.orbY).toBeGreaterThanOrEqual(0);
      expect(a.orbY).toBeLessThanOrEqual(1);
    }
    expect(lightAt(1440)).toEqual(lightAt(0));
    expect(lightAt(-60)).toEqual(lightAt(1380));
  });
});

describe('what an answer looks like', () => {
  it('maps every verdict the simulation has', () => {
    expect(actForAnswer({ verdict: 'assented' })).toBe('agree');
    expect(actForAnswer({ verdict: 'complied' })).toBe('agree');
    expect(actForAnswer({ verdict: 'complied', insisted: true })).toBe('insisted');
    expect(actForAnswer({ verdict: 'commanded' })).toBe('insisted');
    expect(actForAnswer({ verdict: 'deferred' })).toBe('later');
    expect(actForAnswer({ verdict: 'modified', insisted: true })).toBe('own');
    expect(actForAnswer({ verdict: 'refused' })).toBe('refuse');
  });

  it('tells running out of time from choosing silence', () => {
    expect(actForAnswer({ quiet: 'timeout' })).toBe('timeout');
    expect(actForAnswer({ quiet: 'explicit' })).toBe('own');
    expect(actForAnswer({})).toBe('own');
  });

  // Lying down, "agree" sits her up and "own" rolls her to the wall, so at the alarm the act must follow
  // what she did, not whether she took your advice.
  it('at the alarm, shows her getting up only when she got up', () => {
    const at = (chosen: string, rest: Parameters<typeof actForAnswer>[0]) =>
      actForAnswer({ moment: 'alarm-1', chosen, ...rest });
    expect(at('snooze', { verdict: 'assented' })).toBe('own');
    expect(at('snooze', { verdict: 'complied', insisted: true })).toBe('own');
    expect(at('snooze', { verdict: 'refused' })).toBe('refuse');
    expect(at('snooze', { quiet: 'explicit' })).toBe('own');
    expect(at('up', { verdict: 'assented' })).toBe('agree');
    expect(at('up', { verdict: 'complied', insisted: true })).toBe('insisted');
    expect(at('up', { verdict: 'refused' })).toBe('agree');
    expect(at('up', { verdict: 'modified' })).toBe('agree');
    expect(at('up', { quiet: 'explicit' })).toBe('agree');
    expect(at('up', { quiet: 'timeout' })).toBe('timeout');
    // Elsewhere the act still follows the verdict.
    expect(actForAnswer({ moment: 'bus-1', chosen: 'scroll', verdict: 'refused' })).toBe('refuse');
  });

  it('only ever returns a known kind', () => {
    for (const verdict of [
      'assented',
      'complied',
      'deferred',
      'modified',
      'refused',
      'commanded',
      'unheard-of',
    ])
      for (const insisted of [true, false]) expect(ACT_KINDS).toContain(actForAnswer({ verdict, insisted }));
  });
});

describe('sounds on arriving', () => {
  it('rings the alarm only when it is ringing', () => {
    expect(soundsFor('bed', sceneForMoment('alarm-1', 'bed').props).cues).toEqual(['alarm']);
    // On Friday the other voice has switched it off.
    expect(soundsFor('bed', sceneForMoment('alarm-5', 'bed').props).cues).toEqual([]);
    expect(soundsFor('bed', sceneForMoment('bed-2', 'bed').props).cues).toEqual([]);
  });
  it('hums only on the bus', () => {
    for (const place of PLACES)
      expect(soundsFor(place, PLACE_PROPS[place]).ambience).toBe(place === 'bus' ? 'bus' : null);
    expect(soundsFor('depot', PLACE_PROPS.depot).cues).toEqual(['scanner']);
    expect(soundsFor('aylin', PLACE_PROPS.aylin).cues).toEqual(['clink']);
  });
});
